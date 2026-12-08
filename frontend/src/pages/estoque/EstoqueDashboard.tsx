import { useEffect, useState } from "react";
import { GradientDonut } from "../../components/charts/GradientDonut";
import { useAuth } from "../../auth/AuthContext";
import * as stockApi from "../../api/stock";
import { StockDashboard } from "../../types";
import { StockStatus } from "../../domain/enums";
import { STOCK_MOVEMENT_TYPE_COLORS, STOCK_MOVEMENT_TYPE_LABELS, STOCK_STATUS_LABELS } from "../../domain/labels";
import { Card } from "../../components/Card";
import { Table } from "../../components/Table";
import { Badge } from "../../components/Badge";
import { EmptyState } from "../../components/EmptyState";
import { useToast } from "../../components/ToastProvider";
import { getErrorMessage } from "../../lib/errors";
import { formatCurrency, formatDateTime } from "../../lib/format";
import { PhaseDurationChart, BarItem } from "../indicators/PhaseDurationChart";

// Mesma paleta categórica validada usada no donut de status de OS em
// Indicadores.tsx (ver skill de dataviz, references/palette.md) — reaproveitada
// aqui por severidade (URGENTE=crítico .. EXCESSO=informativo), não reciclada
// de outro papel.
const STATUS_DASHBOARD_COLORS: Record<StockStatus, string> = {
  URGENTE: "#e34948",
  ALERTA: "#eda100",
  BOM: "#1baf7a",
  EXCESSO: "#2a78d6",
};
const FALLBACK_COLOR = "#c3c2b7";

// Indicadores de custo (08/12/2026): valor unitário = último custo sem ICMS do Sankhya. Peças sem custo ficam
// fora das somas; a cobertura mostra quantas entraram, para ninguém ler o total como "estoque inteiro".
function CustosSection({ costs, totalParts }: { costs: StockDashboard["costs"]; totalParts: number }) {
  const coverage = totalParts > 0 ? Math.round((costs.partsWithCost / totalParts) * 100) : 0;
  const assetItems: BarItem[] = costs.topAssetsByCost.map((a) => ({
    key: a.assetId,
    label: `${a.code} — ${a.name}`,
    value: a.value,
    displayValue: formatCurrency(a.value),
    note: `${a.quantity} un.`,
  }));
  const partItems: BarItem[] = costs.topPartsByStockValue.map((p) => ({
    key: p.partId,
    label: `${p.code} — ${p.description}`,
    value: p.stockValue,
    displayValue: formatCurrency(p.stockValue),
    note: `${p.stockQty} ${p.unit} × ${formatCurrency(p.unitCost)}`,
  }));

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-base font-semibold text-foreground">Custos das peças</h2>
        <p className="text-xs text-muted-foreground">
          Valor unitário = último custo sem ICMS do Sankhya. Consumo valorado pelo custo atual da peça. Peças sem
          valor cadastrado não entram nas somas.
        </p>
      </div>
      <div className="kpi-grid onda grid grid-cols-2 gap-4 sm:grid-cols-4">
        <Card>
          <p className="text-sm text-muted-foreground">Valor em estoque</p>
          <p className="mt-1 text-2xl font-semibold tracking-tight tabular-nums text-foreground">{formatCurrency(costs.stockValue)}</p>
        </Card>
        <Card>
          <p className="text-sm text-muted-foreground">Consumo em OS ({costs.windowDays} dias)</p>
          <p className="mt-1 text-2xl font-semibold tracking-tight tabular-nums text-foreground">
            {formatCurrency(costs.consumedValueWindow)}
          </p>
        </Card>
        <Card>
          <p className="text-sm text-muted-foreground">Consumo em OS (total)</p>
          <p className="mt-1 text-2xl font-semibold tracking-tight tabular-nums text-foreground">
            {formatCurrency(costs.consumedValueTotal)}
          </p>
          {costs.outboundWithoutCost > 0 && (
            <p className="mt-1 text-xs text-muted-foreground">
              {costs.outboundWithoutCost} de {costs.outboundTotal} baixas sem valor
            </p>
          )}
        </Card>
        <Card>
          <p className="text-sm text-muted-foreground">Peças com valor</p>
          <p className="mt-1 text-2xl font-semibold tracking-tight tabular-nums text-foreground">
            {costs.partsWithCost} <span className="text-base font-normal text-muted-foreground">de {totalParts}</span>
          </p>
          <p className="mt-1 text-xs text-muted-foreground">{coverage}% do cadastro</p>
        </Card>
      </div>
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card>
          <h2 className="mb-3 text-sm font-semibold text-foreground">Top 10 ativos por custo de peças</h2>
          {assetItems.length > 0 ? (
            <PhaseDurationChart items={assetItems} barColor="#4a3aa7" />
          ) : (
            <EmptyState
              title="Nenhum consumo com valor ainda"
              description="Aparece quando houver baixas aprovadas de peças que já têm valor unitário."
            />
          )}
        </Card>
        <Card>
          <h2 className="mb-3 text-sm font-semibold text-foreground">Top 10 peças por valor em estoque</h2>
          {partItems.length > 0 ? (
            <PhaseDurationChart items={partItems} barColor="#1baf7a" />
          ) : (
            <EmptyState title="Nenhuma peça com saldo e valor cadastrado" />
          )}
        </Card>
      </div>
    </div>
  );
}

function situacaoGiro(days: number | null): string {
  if (days === null) return "Nunca teve saída";
  return `${days} dias sem saída`;
}

export function EstoqueDashboard() {
  const { token } = useAuth();
  const { showError } = useToast();
  const [data, setData] = useState<StockDashboard | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!token) return;
    setLoading(true);
    stockApi
      .getStockDashboard(token)
      .then(setData)
      .catch((err) => showError(getErrorMessage(err)))
      .finally(() => setLoading(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  if (loading) return <p className="text-sm text-muted-foreground">Carregando…</p>;
  if (!data) return <EmptyState title="Não foi possível carregar o dashboard" />;

  const armarioItems: BarItem[] = data.byArmario.map((a) => ({
    key: a.armario,
    label: a.armario,
    value: a.stockQty,
    displayValue: `${a.stockQty} un.`,
    note: `${a.count} peça(s)`,
  }));

  const topUsedItems: BarItem[] = data.topUsedParts.map((p) => ({
    key: p.partId,
    label: `${p.code} — ${p.description}`,
    value: p.totalQuantity,
    displayValue: `${p.totalQuantity} ${p.unit}`,
  }));

  const topConsumingAssetItems: BarItem[] = data.topConsumingAssets.map((a) => ({
    key: a.assetId,
    label: `${a.assetCode} — ${a.assetName}`,
    value: a.totalQuantity,
    displayValue: `${a.totalQuantity} un.`,
    note: a.topPart
      ? `mais consumida: ${a.topPart.code} — ${a.topPart.description} (${a.topPart.quantity} un.)`
      : `${a.distinctPartsCount} peça(s) diferentes`,
  }));

  const statusTotal = data.byStatus.reduce((sum, s) => sum + s.count, 0);
  const urgentCount = data.byStatus.find((s) => s.status === "URGENTE")?.count ?? 0;

  return (
    <div className="space-y-4">
      <div className="kpi-grid onda grid grid-cols-2 gap-4 sm:grid-cols-4">
        <Card>
          <p className="text-sm text-muted-foreground">Peças ativas</p>
          <p className="mt-1 text-3xl font-semibold tracking-tight tabular-nums text-foreground">{data.summary.totalParts}</p>
        </Card>
        <Card>
          <p className="text-sm text-muted-foreground">Saldo total (unidades)</p>
          <p className="mt-1 text-3xl font-semibold tracking-tight tabular-nums text-foreground">{data.summary.totalStockQty}</p>
        </Card>
        <Card>
          <p className="text-sm text-muted-foreground">Peças em urgência</p>
          <p className={`mt-1 text-3xl font-semibold tracking-tight tabular-nums ${urgentCount > 0 ? "text-destructive" : "text-foreground"}`}>
            {urgentCount}
          </p>
        </Card>
        <Card>
          <p className="text-sm text-muted-foreground">Sem giro (90+ dias)</p>
          <p className="mt-1 text-3xl font-semibold tracking-tight tabular-nums text-foreground">{data.deadStock.length}</p>
        </Card>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card>
          <h2 className="mb-3 text-sm font-semibold text-foreground">Status do estoque</h2>
          {statusTotal > 0 ? (
            <GradientDonut
              centerLabel="peças"
              formatValue={(v) => `${v} peças`}
              data={data.byStatus.map((entry) => ({
                key: entry.status,
                label: STOCK_STATUS_LABELS[entry.status],
                value: entry.count,
                color: STATUS_DASHBOARD_COLORS[entry.status] ?? FALLBACK_COLOR,
              }))}
            />
          ) : (
            <EmptyState title="Nenhuma peça cadastrada" />
          )}
        </Card>

        <Card>
          <h2 className="mb-3 text-sm font-semibold text-foreground">Top 10 ativos que mais consomem peças</h2>
          {topConsumingAssetItems.length > 0 ? (
            <PhaseDurationChart items={topConsumingAssetItems} barColor="#4a3aa7" />
          ) : (
            <EmptyState
              title="Nenhum consumo de peça registrado ainda"
              description="Calculado a partir das baixas de peças aprovadas, atreladas ao ativo da OS."
            />
          )}
        </Card>
      </div>

      {/* `costs` pode faltar enquanto o backend (Render) ainda não publicou a versão nova */}
      {data.costs && <CustosSection costs={data.costs} totalParts={data.summary.totalParts} />}

      <Card>
        <h2 className="mb-3 text-sm font-semibold text-foreground">Quantidade por armário</h2>
        {armarioItems.length > 0 ? (
          <PhaseDurationChart items={armarioItems} barColor="#2a78d6" />
        ) : (
          <EmptyState title="Nenhuma peça com localização cadastrada" />
        )}
      </Card>

      <Card>
        <h2 className="mb-3 text-sm font-semibold text-foreground">Peças mais utilizadas (Top 20)</h2>
        {topUsedItems.length > 0 ? (
          <PhaseDurationChart items={topUsedItems} barColor="#eb6834" />
        ) : (
          <EmptyState
            title="Nenhuma saída de estoque registrada ainda"
            description="O ranking é calculado a partir das baixas de peças aprovadas em OS."
          />
        )}
      </Card>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card>
          <h2 className="text-sm font-semibold text-foreground">Peças sem giro</h2>
          <p className="mb-3 mt-1 text-xs text-muted-foreground">
            Saldo positivo sem nenhuma saída nos últimos 90 dias (ou nunca movimentadas).
          </p>
          {data.deadStock.length > 0 ? (
            <Table
              rows={data.deadStock}
              rowKey={(p) => p.id}
              columns={[
                { header: "Peça", cell: (p) => `${p.code} — ${p.description}` },
                { header: "Saldo", cell: (p) => p.stockQty },
                { header: "Situação", cell: (p) => situacaoGiro(p.daysSinceLastOutbound) },
              ]}
            />
          ) : (
            <EmptyState title="Nenhuma peça parada" />
          )}
        </Card>

        <Card>
          <h2 className="mb-3 text-sm font-semibold text-foreground">Últimas movimentações</h2>
          {data.recentMovements.length > 0 ? (
            <Table
              rows={data.recentMovements}
              rowKey={(m) => m.id}
              columns={[
                { header: "Data", cell: (m) => formatDateTime(m.createdAt) },
                { header: "Peça", cell: (m) => `${m.partCode} — ${m.partDescription}` },
                {
                  header: "Tipo",
                  cell: (m) => (
                    <Badge color={STOCK_MOVEMENT_TYPE_COLORS[m.type]}>{STOCK_MOVEMENT_TYPE_LABELS[m.type]}</Badge>
                  ),
                },
                { header: "Qtd.", cell: (m) => m.quantity },
                { header: "Técnico", cell: (m) => m.technicianName ?? "—" },
                {
                  header: "Validador",
                  cell: (m) => {
                    if (m.validatorName) return m.validatorName;
                    if (m.workOrderId) return "Aguardando validação";
                    return "—";
                  },
                },
              ]}
            />
          ) : (
            <EmptyState title="Nenhuma movimentação registrada" />
          )}
        </Card>
      </div>
    </div>
  );
}
