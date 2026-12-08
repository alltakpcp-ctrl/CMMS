import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { useAuth } from "../../auth/AuthContext";
import { Role, WorkOrderStatus } from "../../domain/enums";
import {
  EXECUTION_OUTCOME_LABELS,
  PRIORITY_COLORS,
  PRIORITY_LABELS,
  STATUS_COLORS,
  STATUS_LABELS,
  STOCK_WITHDRAWAL_STATUS_COLORS,
  STOCK_WITHDRAWAL_STATUS_LABELS,
  TYPE_LABELS,
} from "../../domain/labels";
import * as workOrdersApi from "../../api/workorders";
import { WorkOrder } from "../../types";
import { Card } from "../../components/Card";
import { Badge } from "../../components/Badge";
import { Button } from "../../components/Button";
import { Modal } from "../../components/Modal";
import { formatDateTime } from "../../lib/format";
import { getErrorMessage } from "../../lib/errors";
import { useToast } from "../../components/ToastProvider";
import { useNotificacoes } from "../../notificacoes/NotificacoesContext";
import { TriagemForm } from "./actions/TriagemForm";
import { PlanejamentoForm } from "./actions/PlanejamentoForm";
import { ProgramacaoForm } from "./actions/ProgramacaoForm";
import { IniciarForm } from "./actions/IniciarForm";
import { RegistrarForm } from "./actions/RegistrarForm";
import { EncerramentoForm } from "./actions/EncerramentoForm";
import { ValidarForm } from "./actions/ValidarForm";
import { CancelarForm } from "./actions/CancelarForm";
import { ExcluirForm } from "./actions/ExcluirForm";
import { MoverFaseForm } from "./actions/MoverFaseForm";
import { SubtaskPanel } from "./subtasks/SubtaskPanel";

type ActionKey =
  | "triagem"
  | "planejamento"
  | "programacao"
  | "iniciar"
  | "registrar"
  | "encerramento"
  | "validar"
  | "cancelar"
  | "excluir"
  | "moverFase";

const ACTION_LABELS: Record<ActionKey, string> = {
  triagem: "Fazer triagem",
  planejamento: "Planejar",
  programacao: "Programar",
  iniciar: "Iniciar execução",
  registrar: "Adicionar registro",
  encerramento: "Encerramento técnico",
  validar: "Validar",
  cancelar: "Cancelar OS",
  excluir: "Excluir OS",
  moverFase: "Mover fase",
};

function getAvailableActions(wo: WorkOrder, role: Role, userId: string): ActionKey[] {
  // OS excluída fica congelada (§5.2 do CLAUDE.md) — nenhuma ação, nem o
  // backend aceitaria (409 ALREADY_EXCLUDED em qualquer transição).
  if (wo.excludedAt) return [];

  const actions: ActionKey[] = [];
  const isAssignedTech =
    role === Role.TECNICO &&
    (userId === wo.assignedToId || wo.assignees.some((a) => a.userId === userId));

  if (wo.status === WorkOrderStatus.ABERTA && (role === Role.TECNICO || role === Role.SUPERVISOR)) {
    actions.push("triagem");
  }
  if (wo.status === WorkOrderStatus.TRIAGEM && (role === Role.TECNICO || role === Role.SUPERVISOR)) {
    actions.push("planejamento");
  }
  // Em qualquer prioridade, o próprio TECNICO pode iniciar direto da triagem
  // ou do planejamento, sem passar pela programação do SUPERVISOR
  // (ver workOrderStateMachine.ts).
  if (
    (wo.status === WorkOrderStatus.TRIAGEM || wo.status === WorkOrderStatus.PLANEJADA) &&
    role === Role.TECNICO
  ) {
    actions.push("iniciar");
  }
  if (wo.status === WorkOrderStatus.PLANEJADA && role === Role.SUPERVISOR) {
    actions.push("programacao");
  }
  // Iniciar (PROGRAMADA → EM_EXECUCAO) e encerramento técnico (EM_EXECUCAO →
  // AGUARDANDO_VALIDACAO) são só do TECNICO na máquina de estados do backend
  // (workOrderStateMachine.ts) — o SUPERVISOR recebia 403 ROLE_FORBIDDEN ao
  // clicar. Para destravar uma OS, o supervisor tem "Mover fase".
  if (wo.status === WorkOrderStatus.PROGRAMADA && isAssignedTech) {
    actions.push("iniciar");
  }
  if (wo.status === WorkOrderStatus.EM_EXECUCAO && (isAssignedTech || role === Role.SUPERVISOR)) {
    // registrar() aceita o técnico responsável/apoio ou um supervisor.
    actions.push("registrar");
  }
  if (wo.status === WorkOrderStatus.EM_EXECUCAO && isAssignedTech) {
    actions.push("encerramento");
  }
  if (wo.status === WorkOrderStatus.AGUARDANDO_VALIDACAO && role === Role.SUPERVISOR) {
    actions.push("validar");
  }
  if (
    role === Role.SUPERVISOR &&
    wo.status !== WorkOrderStatus.ENCERRADA &&
    wo.status !== WorkOrderStatus.CANCELADA
  ) {
    actions.push("cancelar");
  }
  // Exclusão (§5.2 do CLAUDE.md): ajuste 2026-09-17 — antes só valia pra OS
  // que nunca saiu de ABERTA; agora vale em qualquer status, exceto
  // ENCERRADA (histórico definitivo, nunca excluída). Convive com "cancelar"
  // no mesmo status — são ações independentes, o supervisor escolhe.
  if (wo.status !== WorkOrderStatus.ENCERRADA && role === Role.SUPERVISOR) {
    actions.push("excluir");
  }
  // Override de timeline: SUPERVISOR pode mover a OS para qualquer fase,
  // em qualquer status, inclusive ENCERRADA/CANCELADA (fora da máquina de
  // estados normal — ver PATCH /:id/timeline no backend).
  if (role === Role.SUPERVISOR) {
    actions.push("moverFase");
  }

  return actions;
}

export default function DetalheOS() {
  const { id } = useParams<{ id: string }>();
  const { token, user } = useAuth();
  const { showError, showSuccess } = useToast();
  const { refetch: refetchNotificacoes } = useNotificacoes();

  const [workOrder, setWorkOrder] = useState<WorkOrder | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeAction, setActiveAction] = useState<ActionKey | null>(null);

  function reload() {
    if (!token || !id) return;
    setLoading(true);
    workOrdersApi
      .getWorkOrder(token, id)
      .then(setWorkOrder)
      .catch((err) => showError(getErrorMessage(err)))
      .finally(() => setLoading(false));
  }

  useEffect(reload, [token, id]);

  function handleActionSuccess(updated: WorkOrder) {
    setWorkOrder(updated);
    setActiveAction(null);
    showSuccess("Ação registrada com sucesso.");
    reload();
    refetchNotificacoes();
  }

  if (loading) return <p className="text-sm text-muted-foreground">Carregando…</p>;
  if (!workOrder || !user) return <p className="text-sm text-muted-foreground">OS não encontrada.</p>;

  const actions = getAvailableActions(workOrder, user.role, user.id);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold text-foreground">{workOrder.number}</h1>
          <p className="text-sm text-muted-foreground">{workOrder.title}</p>
        </div>
        <div className="flex gap-2">
          {workOrder.excludedAt && <Badge color="red">Excluída</Badge>}
          <Badge color={STATUS_COLORS[workOrder.status]}>{STATUS_LABELS[workOrder.status]}</Badge>
          {workOrder.priority && (
            <Badge color={PRIORITY_COLORS[workOrder.priority]}>{PRIORITY_LABELS[workOrder.priority]}</Badge>
          )}
        </div>
      </div>

      {workOrder.excludedAt && (
        <div className="rounded-md border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive">
          <p className="font-medium">Esta OS foi excluída — sem ação disponível.</p>
          <p className="mt-1">
            Motivo: "{workOrder.exclusionReason}" — {workOrder.excludedBy?.name ?? "—"} ·{" "}
            {formatDateTime(workOrder.excludedAt)}
          </p>
        </div>
      )}

      {actions.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {actions.map((action) => (
            <Button
              key={action}
              variant={action === "cancelar" || action === "excluir" ? "danger" : "primary"}
              onClick={() => setActiveAction(action)}
            >
              {ACTION_LABELS[action]}
            </Button>
          ))}
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <Card>
            <h2 className="mb-3 text-sm font-semibold text-foreground">Dados da solicitação</h2>
            <dl className="grid grid-cols-1 gap-x-4 gap-y-2 text-sm sm:grid-cols-2">
              <dt className="text-muted-foreground">Tipo</dt>
              <dd className="text-foreground">{TYPE_LABELS[workOrder.type]}</dd>
              <dt className="text-muted-foreground">Ativo</dt>
              <dd className="text-foreground">
                {workOrder.asset.code} — {workOrder.asset.name}
              </dd>
              <dt className="text-muted-foreground">Setor destino</dt>
              <dd className="text-foreground">{workOrder.targetSector?.name ?? "—"}</dd>
              <dt className="text-muted-foreground">Solicitante</dt>
              <dd className="text-foreground">{workOrder.requester.name}</dd>
              <dt className="text-muted-foreground">Responsável</dt>
              <dd className="text-foreground">{workOrder.assignedTo?.name ?? "—"}</dd>
              {workOrder.assignees.length > 0 && (
                <>
                  <dt className="text-muted-foreground">Apoio</dt>
                  <dd className="flex flex-wrap gap-1">
                    {workOrder.assignees.map((assignee) => (
                      <span
                        key={assignee.id}
                        className="rounded-md bg-muted px-2 py-0.5 text-xs font-medium text-foreground"
                      >
                        {assignee.user.name}
                      </span>
                    ))}
                  </dd>
                </>
              )}
              <dt className="text-muted-foreground">Programação</dt>
              <dd className="text-foreground">
                {workOrder.scheduledStart ? formatDateTime(workOrder.scheduledStart) : "—"}
                {workOrder.scheduledEnd ? ` até ${formatDateTime(workOrder.scheduledEnd)}` : ""}
              </dd>
            </dl>
            <div className="mt-4">
              <p className="text-sm font-medium text-foreground">Descrição</p>
              <p className="mt-1 whitespace-pre-wrap text-sm text-muted-foreground">{workOrder.description}</p>
            </div>
            {workOrder.plan && (
              <div className="mt-4">
                <p className="text-sm font-medium text-foreground">Plano</p>
                <p className="mt-1 whitespace-pre-wrap text-sm text-muted-foreground">{workOrder.plan}</p>
              </div>
            )}
          </Card>

          {workOrder.status === WorkOrderStatus.EM_EXECUCAO ? (
            <SubtaskPanel workOrder={workOrder} />
          ) : (
            // Histórico das subtarefas depois que a OS sai da execução (a
            // listagem no backend é só TECNICO/SUPERVISOR).
            (user?.role === Role.TECNICO || user?.role === Role.SUPERVISOR) &&
            workOrder.executions.length > 0 && <SubtaskPanel workOrder={workOrder} readOnly />
          )}

          {workOrder.executions.length > 0 &&
            workOrder.executions.map((execution, index) => (
              <Card key={execution.id}>
                <h2 className="mb-3 text-sm font-semibold text-foreground">
                  Execução — Ciclo {index + 1}
                  {execution.startedAt ? ` (${formatDateTime(execution.startedAt)})` : ""}
                </h2>
                <dl className="grid grid-cols-1 gap-x-4 gap-y-2 text-sm sm:grid-cols-2">
                  <dt className="text-muted-foreground">Início</dt>
                  <dd className="text-foreground">
                    {formatDateTime(execution.startedAt)}
                    {execution.startedBy && <span className="text-muted-foreground"> · {execution.startedBy.name}</span>}
                  </dd>
                  <dt className="text-muted-foreground">Fim</dt>
                  <dd className="text-foreground">
                    {formatDateTime(execution.finishedAt)}
                    {execution.endedBy && <span className="text-muted-foreground"> · {execution.endedBy.name}</span>}
                    {execution.finishedAt && !execution.endedBy && (
                      <span className="text-muted-foreground"> · encerrada automaticamente</span>
                    )}
                  </dd>
                  {execution.outcome && (
                    <>
                      <dt className="text-muted-foreground">Resultado</dt>
                      <dd className="text-foreground">{EXECUTION_OUTCOME_LABELS[execution.outcome] ?? execution.outcome}</dd>
                    </>
                  )}
                  <dt className="text-muted-foreground">5S / Limpeza</dt>
                  <dd className="text-foreground">{execution.cleanupDone ? "Sim" : "Não"}</dd>
                </dl>
                {execution.riskAnalysis && (
                  <div className="mt-3">
                    <p className="text-sm font-medium text-foreground">Análise de risco</p>
                    <p className="mt-1 whitespace-pre-wrap text-sm text-muted-foreground">{execution.riskAnalysis}</p>
                  </div>
                )}
                {execution.rootCause && (
                  <div className="mt-3">
                    <p className="text-sm font-medium text-foreground">Causa raiz</p>
                    <p className="mt-1 whitespace-pre-wrap text-sm text-muted-foreground">{execution.rootCause}</p>
                  </div>
                )}
                {execution.repairDescription && (
                  <div className="mt-3">
                    <p className="text-sm font-medium text-foreground">Reparo realizado</p>
                    <p className="mt-1 whitespace-pre-wrap text-sm text-muted-foreground">
                      {execution.repairDescription}
                    </p>
                  </div>
                )}
                {execution.logs.length > 0 && (
                  <div className="mt-3">
                    <p className="text-sm font-medium text-foreground">Histórico de registros</p>
                    <ul className="mt-1 space-y-2">
                      {execution.logs.map((log) => (
                        <li key={log.id} className="border-l-2 border-border pl-2">
                          <p className="whitespace-pre-line text-sm text-muted-foreground">{log.note}</p>
                          <p className="mt-0.5 text-xs text-muted-foreground">
                            {log.author.name} — {formatDateTime(log.createdAt)}
                          </p>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
                {execution.startNote && (
                  <div className="mt-3">
                    <p className="text-sm font-medium text-foreground">Nota de início</p>
                    <p className="mt-1 whitespace-pre-wrap text-sm text-muted-foreground">{execution.startNote}</p>
                  </div>
                )}
                {execution.testNotes && (
                  <div className="mt-3">
                    <p className="text-sm font-medium text-foreground">Notas de teste</p>
                    <p className="mt-1 whitespace-pre-wrap text-sm text-muted-foreground">{execution.testNotes}</p>
                  </div>
                )}
                {execution.endNote && (
                  <div className="mt-3">
                    <p className="text-sm font-medium text-foreground">Nota de encerramento</p>
                    <p className="mt-1 whitespace-pre-wrap text-sm text-muted-foreground">{execution.endNote}</p>
                  </div>
                )}
              </Card>
            ))}

          {workOrder.parts.length > 0 && (
            <Card>
              <h2 className="mb-3 text-sm font-semibold text-foreground">Peças utilizadas</h2>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="text-xs uppercase text-muted-foreground">
                    <tr>
                      <th className="pb-2">Peça</th>
                      <th className="pb-2">Quantidade</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {workOrder.parts.map((wp) => (
                      <tr key={wp.id}>
                        <td className="py-2">
                          {wp.part.code} — {wp.part.description}
                        </td>
                        <td className="py-2">
                          {wp.quantity} {wp.part.unit}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>
          )}

          {workOrder.stockWithdrawalRequests.length > 0 && (
            <Card>
              <h2 className="mb-3 text-sm font-semibold text-foreground">Solicitações de baixa de estoque</h2>
              <ul className="space-y-2">
                {workOrder.stockWithdrawalRequests.map((wr) => (
                  <li key={wr.id} className="rounded-md border border-border p-2 text-sm">
                    <div className="flex items-center justify-between">
                      <span>
                        {wr.notApplicable
                          ? "Nenhuma peça utilizada"
                          : `${wr.items.length} item(ns) declarado(s)`}
                      </span>
                      <Badge color={STOCK_WITHDRAWAL_STATUS_COLORS[wr.status]}>
                        {STOCK_WITHDRAWAL_STATUS_LABELS[wr.status]}
                      </Badge>
                    </div>
                    {wr.reviewNotes && (
                      <p className="mt-1 text-xs text-muted-foreground">Motivo: {wr.reviewNotes}</p>
                    )}
                  </li>
                ))}
              </ul>
            </Card>
          )}
        </div>

        <Card>
          <h2 className="mb-3 text-sm font-semibold text-foreground">Linha do tempo</h2>
          <ol className="space-y-4">
            {workOrder.statusHistory?.map((entry) => (
              <li key={entry.id} className="border-l-2 border-border pl-3">
                <p className="text-sm font-medium text-foreground">
                  {entry.fromStatus ? `${STATUS_LABELS[entry.fromStatus]} → ` : ""}
                  {STATUS_LABELS[entry.toStatus]}
                </p>
                <p className="text-xs text-muted-foreground">
                  {entry.changedBy.name} · {formatDateTime(entry.changedAt)}
                </p>
                {entry.note && <p className="mt-1 text-xs text-muted-foreground">"{entry.note}"</p>}
              </li>
            ))}
          </ol>
        </Card>
      </div>

      {activeAction === "triagem" && (
        <Modal title={ACTION_LABELS.triagem} onClose={() => setActiveAction(null)}>
          <TriagemForm workOrder={workOrder} onSuccess={handleActionSuccess} onClose={() => setActiveAction(null)} />
        </Modal>
      )}
      {activeAction === "planejamento" && (
        <Modal title={ACTION_LABELS.planejamento} onClose={() => setActiveAction(null)}>
          <PlanejamentoForm
            workOrder={workOrder}
            onSuccess={handleActionSuccess}
            onClose={() => setActiveAction(null)}
          />
        </Modal>
      )}
      {activeAction === "programacao" && (
        <Modal title={ACTION_LABELS.programacao} onClose={() => setActiveAction(null)}>
          <ProgramacaoForm
            workOrder={workOrder}
            onSuccess={handleActionSuccess}
            onClose={() => setActiveAction(null)}
          />
        </Modal>
      )}
      {activeAction === "iniciar" && (
        <Modal title={ACTION_LABELS.iniciar} onClose={() => setActiveAction(null)}>
          <IniciarForm workOrder={workOrder} onSuccess={handleActionSuccess} onClose={() => setActiveAction(null)} />
        </Modal>
      )}
      {activeAction === "registrar" && (
        <Modal title={ACTION_LABELS.registrar} onClose={() => setActiveAction(null)}>
          <RegistrarForm
            workOrder={workOrder}
            onSuccess={handleActionSuccess}
            onClose={() => setActiveAction(null)}
          />
        </Modal>
      )}
      {activeAction === "encerramento" && (
        <Modal title={ACTION_LABELS.encerramento} onClose={() => setActiveAction(null)}>
          <EncerramentoForm
            workOrder={workOrder}
            onSuccess={handleActionSuccess}
            onClose={() => setActiveAction(null)}
          />
        </Modal>
      )}
      {activeAction === "validar" && (
        <Modal title={ACTION_LABELS.validar} onClose={() => setActiveAction(null)}>
          <ValidarForm workOrder={workOrder} onSuccess={handleActionSuccess} onClose={() => setActiveAction(null)} />
        </Modal>
      )}
      {activeAction === "cancelar" && (
        <Modal title={ACTION_LABELS.cancelar} onClose={() => setActiveAction(null)}>
          <CancelarForm workOrder={workOrder} onSuccess={handleActionSuccess} onClose={() => setActiveAction(null)} />
        </Modal>
      )}
      {activeAction === "excluir" && (
        <Modal title={ACTION_LABELS.excluir} onClose={() => setActiveAction(null)}>
          <ExcluirForm workOrder={workOrder} onSuccess={handleActionSuccess} onClose={() => setActiveAction(null)} />
        </Modal>
      )}
      {activeAction === "moverFase" && (
        <Modal title={ACTION_LABELS.moverFase} onClose={() => setActiveAction(null)}>
          <MoverFaseForm
            workOrder={workOrder}
            onSuccess={handleActionSuccess}
            onClose={() => setActiveAction(null)}
          />
        </Modal>
      )}
    </div>
  );
}
