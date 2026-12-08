import { Prisma } from "@prisma/client";
import { prisma } from "../../config/prisma";
import { AppError } from "../../lib/AppError";
import { WorkOrderStatus } from "../../domain/enums";
import {
  effectiveStockStatus,
  INBOUND_TYPES,
  stockStatusSchema,
  StockAdjustInput,
  StockEntryInput,
  StockMovementType,
  StockReturnInput,
} from "./schema";

// Peça sem SAIDA registrada há mais desse número de dias entra na lista de
// "sem giro" do dashboard (ver getStockDashboard) — limiar arbitrário de
// negócio, não derivado de nenhuma constante existente.
const DEAD_STOCK_DAYS = 90;

/** Extrai o rótulo de armário a partir do texto livre de `Part.location`
 * (gerado por `parseLocation` em `scripts/import-parts-controle.ts`, formato
 * "Armário X" ou "Armário X, Prateleira Y"). Peças com `location` em outro
 * formato (ex.: só "Prateleira Y") ou sem `location` caem em "Sem armário". */
function extractArmario(location: string | null): string {
  if (!location) return "Sem armário";
  const match = location.match(/^Armário\s+([^,]+)/i);
  return match ? `Armário ${match[1].trim()}` : "Sem armário";
}

export interface RecordStockMovementInput {
  partId: string;
  type: StockMovementType;
  quantity: number;
  workOrderId?: string;
  partRequestId?: string;
  withdrawalRequestId?: string;
  userId?: string;
  reason?: string;
  unitCost?: number;
  statusSnapshot?: string;
  orderRef?: string;
}

export async function recordStockMovement(tx: Prisma.TransactionClient, input: RecordStockMovementInput) {
  const {
    partId,
    type,
    quantity,
    workOrderId,
    partRequestId,
    withdrawalRequestId,
    userId,
    reason,
    unitCost,
    statusSnapshot,
    orderRef,
  } = input;

  if (quantity <= 0) {
    throw new AppError(422, "INVALID_MOVEMENT_QTY", "Quantidade da movimentação deve ser maior que zero.");
  }

  const part = await tx.part.findUnique({ where: { id: partId } });
  if (!part) {
    throw new AppError(404, "PART_NOT_FOUND", "Peça não encontrada.");
  }

  const delta = INBOUND_TYPES.includes(type) ? quantity : -quantity;

  // Incremento atômico no banco (não "lê saldo → grava saldo"): duas
  // movimentações simultâneas da mesma peça liam o mesmo stockQty e a segunda
  // sobrescrevia a primeira — o kardex ganhava 2 linhas e o saldo só caía 1.
  // Saldo negativo é detectado depois do update e desfaz a transação inteira.
  const { stockQty: balanceAfter } = await tx.part.update({
    where: { id: partId },
    data: { stockQty: { increment: delta } },
    select: { stockQty: true },
  });

  if (balanceAfter < 0) {
    throw new AppError(422, "INSUFFICIENT_STOCK", `Saldo insuficiente para a peça ${part.description}.`);
  }

  return tx.stockMovement.create({
    data: {
      partId,
      type,
      quantity,
      balanceAfter,
      workOrderId,
      partRequestId,
      withdrawalRequestId,
      userId,
      reason,
      unitCost: unitCost ?? part.unitCost ?? undefined,
      statusSnapshot,
      orderRef,
    },
  });
}

export function stockEntry(input: StockEntryInput, userId: string) {
  return prisma.$transaction((tx) =>
    recordStockMovement(tx, {
      partId: input.partId,
      type: "ENTRADA",
      quantity: input.quantity,
      reason: input.reason,
      unitCost: input.unitCost,
      userId,
    })
  );
}

export function stockReturn(input: StockReturnInput, userId: string) {
  return prisma.$transaction((tx) =>
    recordStockMovement(tx, {
      partId: input.partId,
      type: "DEVOLUCAO",
      quantity: input.quantity,
      reason: input.reason,
      workOrderId: input.workOrderId,
      userId,
    })
  );
}

export async function stockAdjust(input: StockAdjustInput, userId: string) {
  const type: StockMovementType = input.direction === "increase" ? "ENTRADA" : "AJUSTE";

  return prisma.$transaction(async (tx) => {
    // Persistir override manual na Part, se enviado (null limpa; undefined mantém).
    if (input.stockStatusOverride !== undefined) {
      await tx.part.update({
        where: { id: input.partId },
        data: { stockStatusOverride: input.stockStatusOverride },
      });
    }

    const movement = await recordStockMovement(tx, {
      partId: input.partId,
      type,
      quantity: input.quantity,
      reason: input.reason,
      userId,
      orderRef: input.orderRef,
    });

    // Snapshot do status EFETIVO após o movimento (usa saldo já atualizado).
    const part = await tx.part.findUnique({ where: { id: input.partId } });
    if (part) {
      const status = effectiveStockStatus(
        part.stockQty,
        part.minStock,
        part.maxStock,
        part.stockStatusOverride
      );
      await tx.stockMovement.update({
        where: { id: movement.id },
        data: { statusSnapshot: status },
      });
      return { ...movement, statusSnapshot: status };
    }
    return movement;
  });
}

export function listLowStockParts() {
  return prisma.part
    .findMany({
      where: {
        active: true,
        minStock: { not: null },
      },
      orderBy: { code: "asc" },
    })
    .then((parts) =>
      parts
        .filter((p) => p.minStock !== null && p.stockQty <= p.minStock)
        .map((p) => ({
          ...p,
          stockStatus: effectiveStockStatus(p.stockQty, p.minStock, p.maxStock, p.stockStatusOverride),
        }))
    );
}

export async function getPartLedger(partId: string) {
  const part = await prisma.part.findUnique({ where: { id: partId } });
  if (!part) {
    throw new AppError(404, "PART_NOT_FOUND", "Peça não encontrada.");
  }

  return prisma.stockMovement.findMany({
    where: { partId },
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      type: true,
      quantity: true,
      balanceAfter: true,
      unitCost: true,
      reason: true,
      workOrderId: true,
      userId: true,
      createdAt: true,
    },
  });
}

const COST_WINDOW_DAYS = 90;

/**
 * Indicadores de custo das peças (08/12/2026). `Part.unitCost` = último custo sem ICMS do Sankhya
 * (scripts/update-unit-cost-sankhya.ts). Consumo é valorado pelo custo ATUAL da peça (não há custo
 * histórico gravado no StockMovement de SAIDA); peças sem custo ficam fora das somas e são contadas
 * à parte, para a tela mostrar a cobertura.
 */
async function buildCostIndicators(
  parts: { id: string; code: string; description: string; unit: string; stockQty: number; unitCost: unknown }[],
  saidas: {
    partId: string;
    quantity: number;
    createdAt: Date;
    workOrder: { assetId: string; asset: { code: string; name: string } } | null;
  }[]
) {
  const costById = new Map<string, number>();
  for (const p of parts) if (p.unitCost !== null && p.unitCost !== undefined) costById.set(p.id, Number(p.unitCost));

  // saídas podem ser de peça inativa (fora de `parts`) — buscar o custo delas também
  const missingIds = [...new Set(saidas.map((s) => s.partId))].filter((id) => !costById.has(id) && !parts.some((p) => p.id === id));
  if (missingIds.length) {
    const extra = await prisma.part.findMany({ where: { id: { in: missingIds } }, select: { id: true, unitCost: true } });
    for (const p of extra) if (p.unitCost !== null) costById.set(p.id, Number(p.unitCost));
  }

  const withCost = parts.filter((p) => costById.has(p.id));
  const stockValue = withCost.reduce((sum, p) => sum + p.stockQty * costById.get(p.id)!, 0);
  const topPartsByStockValue = withCost
    .filter((p) => p.stockQty > 0)
    .map((p) => ({
      partId: p.id,
      code: p.code,
      description: p.description,
      unit: p.unit,
      stockQty: p.stockQty,
      unitCost: costById.get(p.id)!,
      stockValue: p.stockQty * costById.get(p.id)!,
    }))
    .sort((a, b) => b.stockValue - a.stockValue)
    .slice(0, 10);

  const windowStart = Date.now() - COST_WINDOW_DAYS * 86_400_000;
  let consumedValueTotal = 0;
  let consumedValueWindow = 0;
  let outboundWithoutCost = 0;
  const assetMap = new Map<string, { assetId: string; code: string; name: string; value: number; quantity: number }>();
  for (const s of saidas) {
    const cost = costById.get(s.partId);
    if (cost === undefined) {
      outboundWithoutCost += 1;
      continue;
    }
    const value = s.quantity * cost;
    consumedValueTotal += value;
    if (s.createdAt.getTime() >= windowStart) consumedValueWindow += value;
    if (s.workOrder) {
      const e = assetMap.get(s.workOrder.assetId) ?? {
        assetId: s.workOrder.assetId,
        code: s.workOrder.asset.code,
        name: s.workOrder.asset.name,
        value: 0,
        quantity: 0,
      };
      e.value += value;
      e.quantity += s.quantity;
      assetMap.set(s.workOrder.assetId, e);
    }
  }
  const round2 = (n: number) => Math.round(n * 100) / 100;

  return {
    windowDays: COST_WINDOW_DAYS,
    stockValue: round2(stockValue),
    partsWithCost: withCost.length,
    partsWithoutCost: parts.length - withCost.length,
    consumedValueTotal: round2(consumedValueTotal),
    consumedValueWindow: round2(consumedValueWindow),
    outboundTotal: saidas.length,
    outboundWithoutCost,
    topAssetsByCost: [...assetMap.values()]
      .sort((a, b) => b.value - a.value)
      .slice(0, 10)
      .map((a) => ({ ...a, value: round2(a.value) })),
    topPartsByStockValue: topPartsByStockValue.map((p) => ({ ...p, stockValue: round2(p.stockValue) })),
  };
}

export async function getStockDashboard() {
  const [parts, topUsedGroups, lastOutboundByPart, recentMovements, saidaWithAsset] = await Promise.all([
    prisma.part.findMany({
      where: { active: true },
      orderBy: { code: "asc" },
    }),
    prisma.stockMovement.groupBy({
      by: ["partId"],
      where: { type: "SAIDA" },
      _sum: { quantity: true },
      orderBy: { _sum: { quantity: "desc" } },
      take: 20,
    }),
    prisma.stockMovement.groupBy({
      by: ["partId"],
      where: { type: "SAIDA" },
      _max: { createdAt: true },
    }),
    prisma.stockMovement.findMany({
      orderBy: { createdAt: "desc" },
      take: 15,
      include: {
        part: { select: { code: true, description: true } },
        user: { select: { name: true } },
        workOrder: { select: { assignedTo: { select: { name: true } } } },
      },
    }),
    // Peça SAIDA sempre carrega workOrderId (StockWithdrawalRequest.workOrderId
    // é obrigatório — ver CLAUDE.md §5) e WorkOrder.assetId é obrigatório, então
    // dá pra atrelar consumo de peça à máquina sem nenhum campo novo no schema.
    prisma.stockMovement.findMany({
      where: { type: "SAIDA", workOrderId: { not: null } },
      select: {
        partId: true,
        quantity: true,
        createdAt: true,
        workOrder: { select: { assetId: true, asset: { select: { code: true, name: true } } } },
      },
    }),
  ]);

  const partsWithStatus = parts.map((p) => ({
    ...p,
    stockStatus: effectiveStockStatus(p.stockQty, p.minStock, p.maxStock, p.stockStatusOverride),
  }));

  const totalStockQty = partsWithStatus.reduce((sum, p) => sum + p.stockQty, 0);
  const totalValue = partsWithStatus.reduce(
    (sum, p) => sum + p.stockQty * (p.unitCost ? Number(p.unitCost) : 0),
    0
  );
  const partsWithoutCost = partsWithStatus.filter((p) => p.stockQty > 0 && p.unitCost === null).length;

  const byStatus = stockStatusSchema.options.map((status) => {
    const inStatus = partsWithStatus.filter((p) => p.stockStatus === status);
    return {
      status,
      count: inStatus.length,
      stockQty: inStatus.reduce((sum, p) => sum + p.stockQty, 0),
    };
  });

  const armarioMap = new Map<string, { count: number; stockQty: number }>();
  for (const p of partsWithStatus) {
    const label = extractArmario(p.location);
    const entry = armarioMap.get(label) ?? { count: 0, stockQty: 0 };
    entry.count += 1;
    entry.stockQty += p.stockQty;
    armarioMap.set(label, entry);
  }
  const byArmario = [...armarioMap.entries()]
    .map(([armario, v]) => ({ armario, ...v }))
    .sort((a, b) => b.stockQty - a.stockQty);

  const assetConsumptionMap = new Map<
    string,
    { assetId: string; code: string; name: string; totalQuantity: number; partTotals: Map<string, number> }
  >();
  for (const m of saidaWithAsset) {
    if (!m.workOrder) continue;
    const { assetId, asset } = m.workOrder;
    const entry = assetConsumptionMap.get(assetId) ?? {
      assetId,
      code: asset.code,
      name: asset.name,
      totalQuantity: 0,
      partTotals: new Map<string, number>(),
    };
    entry.totalQuantity += m.quantity;
    entry.partTotals.set(m.partId, (entry.partTotals.get(m.partId) ?? 0) + m.quantity);
    assetConsumptionMap.set(assetId, entry);
  }
  const topAssetsRaw = [...assetConsumptionMap.values()]
    .sort((a, b) => b.totalQuantity - a.totalQuantity)
    .slice(0, 10)
    .map((a) => {
      let topPartId: string | null = null;
      let topPartQty = 0;
      for (const [partId, qty] of a.partTotals) {
        if (qty > topPartQty) {
          topPartId = partId;
          topPartQty = qty;
        }
      }
      return { ...a, topPartId, topPartQty };
    });
  const topPartsForAssetsById = new Map(
    (
      await prisma.part.findMany({
        where: { id: { in: topAssetsRaw.map((a) => a.topPartId).filter((id): id is string => id !== null) } },
        select: { id: true, code: true, description: true },
      })
    ).map((p) => [p.id, p])
  );
  const topConsumingAssets = topAssetsRaw.map((a) => {
    const bestPart = a.topPartId ? topPartsForAssetsById.get(a.topPartId) : undefined;
    return {
      assetId: a.assetId,
      assetCode: a.code,
      assetName: a.name,
      totalQuantity: a.totalQuantity,
      distinctPartsCount: a.partTotals.size,
      topPart: bestPart ? { code: bestPart.code, description: bestPart.description, quantity: a.topPartQty } : null,
    };
  });

  const costs = await buildCostIndicators(partsWithStatus, saidaWithAsset);

  const topUsedPartIds = topUsedGroups.map((g) => g.partId);
  const topUsedPartsById = new Map(
    (await prisma.part.findMany({ where: { id: { in: topUsedPartIds } } })).map((p) => [p.id, p])
  );
  const topUsedParts = topUsedGroups
    .map((g) => {
      const part = topUsedPartsById.get(g.partId);
      if (!part) return null;
      return {
        partId: part.id,
        code: part.code,
        description: part.description,
        unit: part.unit,
        totalQuantity: g._sum.quantity ?? 0,
      };
    })
    .filter((x): x is NonNullable<typeof x> => x !== null);

  // Quem validou o encerramento de cada OS presente nas movimentações recentes
  // não é gravado em nenhum campo do WorkOrder — só existe como transição
  // AGUARDANDO_VALIDACAO -> ENCERRADA no StatusHistory (pode não existir ainda,
  // ou existir mais de uma vez se a OS foi reprovada e reencerrada depois).
  const recentWorkOrderIds = [
    ...new Set(recentMovements.map((m) => m.workOrderId).filter((id): id is string => id !== null)),
  ];
  const closureHistories = recentWorkOrderIds.length
    ? await prisma.statusHistory.findMany({
        where: { workOrderId: { in: recentWorkOrderIds }, toStatus: WorkOrderStatus.ENCERRADA },
        orderBy: { changedAt: "desc" },
        include: { changedBy: { select: { name: true } } },
      })
    : [];
  const validatorNameByWorkOrderId = new Map<string, string>();
  for (const h of closureHistories) {
    if (!validatorNameByWorkOrderId.has(h.workOrderId)) {
      validatorNameByWorkOrderId.set(h.workOrderId, h.changedBy.name);
    }
  }

  const lastOutboundByPartId = new Map(
    lastOutboundByPart.map((g) => [g.partId, g._max.createdAt as Date | null])
  );
  const now = Date.now();
  const deadStock = partsWithStatus
    .filter((p) => p.stockQty > 0)
    .map((p) => {
      const lastOut = lastOutboundByPartId.get(p.id) ?? null;
      const daysSinceLastOutbound = lastOut ? Math.floor((now - lastOut.getTime()) / 86_400_000) : null;
      return { ...p, daysSinceLastOutbound };
    })
    .filter((p) => p.daysSinceLastOutbound === null || p.daysSinceLastOutbound >= DEAD_STOCK_DAYS)
    .sort((a, b) => {
      if (a.daysSinceLastOutbound === null && b.daysSinceLastOutbound === null) return 0;
      if (a.daysSinceLastOutbound === null) return -1;
      if (b.daysSinceLastOutbound === null) return 1;
      return b.daysSinceLastOutbound - a.daysSinceLastOutbound;
    })
    .slice(0, 20)
    .map((p) => ({
      id: p.id,
      code: p.code,
      description: p.description,
      stockQty: p.stockQty,
      daysSinceLastOutbound: p.daysSinceLastOutbound,
    }));

  return {
    summary: {
      totalParts: partsWithStatus.length,
      totalStockQty,
      totalValue,
      partsWithoutCost,
    },
    byStatus,
    byArmario,
    costs,
    topConsumingAssets,
    topUsedParts,
    deadStock,
    recentMovements: recentMovements.map((m) => ({
      id: m.id,
      type: m.type,
      quantity: m.quantity,
      balanceAfter: m.balanceAfter,
      reason: m.reason,
      createdAt: m.createdAt,
      partCode: m.part.code,
      partDescription: m.part.description,
      workOrderId: m.workOrderId,
      // Técnico responsável = responsável principal da OS (WorkOrder.assignedTo),
      // independente de a baixa ter vindo do encerramento técnico da OS toda
      // ou da conclusão de uma subtask específica. Fallback para userId
      // (quem executou a ação) só em movimentações sem OS (entrada/ajuste/
      // devolução manual) ou sem responsável principal atribuído.
      technicianName: m.workOrder?.assignedTo?.name ?? m.user?.name ?? null,
      // Quem validou o encerramento da OS (AGUARDANDO_VALIDACAO -> ENCERRADA).
      // null quando a movimentação não tem OS associada (m.workOrderId null,
      // tratado no frontend como "—"), OU quando a OS ainda não foi validada
      // (m.workOrderId presente mas sem entrada no map, tratado como "Aguardando
      // validação" — o frontend distingue os dois casos por workOrderId).
      validatorName: m.workOrderId ? validatorNameByWorkOrderId.get(m.workOrderId) ?? null : null,
    })),
  };
}
