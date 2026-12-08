import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../auth/AuthContext";
import { Role, WorkOrderStatus } from "../domain/enums";
import { STATUS_LABELS, TYPE_LABELS } from "../domain/labels";
import * as workOrdersApi from "../api/workorders";
import * as stockApi from "../api/stock";
import * as indicatorsApi from "../api/indicators";
import type { Overview } from "../api/indicators";
import { Card } from "../components/Card";
import { Button } from "../components/Button";
import { getErrorMessage } from "../lib/errors";
import { useToast } from "../components/ToastProvider";
import { formatDate } from "../lib/format";
import { barGradient } from "../components/charts/gradients";

// Cores por tipo de OS — as mesmas do painel de técnicos (TechnicianEfficiencyPanel), cor segue a entidade.
const TYPE_CHART_COLORS: Record<string, string> = {
  CORRETIVA: "#eb6834",
  PREVENTIVA: "#1baf7a",
  PREDITIVA: "#2a78d6",
  MELHORIA: "#7c5cbf",
};

const SHEETS_PER_REAM = 500;

const STATUS_ORDER: WorkOrderStatus[] = [
  WorkOrderStatus.ABERTA,
  WorkOrderStatus.TRIAGEM,
  WorkOrderStatus.PLANEJADA,
  WorkOrderStatus.PROGRAMADA,
  WorkOrderStatus.EM_EXECUCAO,
  WorkOrderStatus.AGUARDANDO_VALIDACAO,
  WorkOrderStatus.ENCERRADA,
  WorkOrderStatus.CANCELADA,
];

export default function Dashboard() {
  const { user, token } = useAuth();
  const { showError } = useToast();
  const [counts, setCounts] = useState<Record<string, number> | null>(null);
  const [loading, setLoading] = useState(true);
  const [lowStockCount, setLowStockCount] = useState(0);
  const [overview, setOverview] = useState<Overview | null>(null);

  useEffect(() => {
    if (!token || !user) return;

    const filters =
      user.role === Role.OPERADOR
        ? { requesterId: user.id }
        : user.role === Role.TECNICO
        ? { assignedToId: user.id }
        : {};

    // Contagem agregada no backend — antes contava só a 1ª página de 100 OS
    // e os cards travavam em ~100 conforme a base crescia.
    workOrdersApi
      .countWorkOrdersByStatus(token, filters)
      .then(setCounts)
      .catch((err) => showError(getErrorMessage(err)))
      .finally(() => setLoading(false));
  }, [token, user, showError]);

  useEffect(() => {
    if (!token) return;
    if (user?.role !== Role.SUPERVISOR && user?.role !== Role.TECNICO) return;
    stockApi
      .getLowStock(token)
      .then((parts) => setLowStockCount(parts.length))
      .catch((err) => showError(getErrorMessage(err)));
  }, [token, user?.role]);

  useEffect(() => {
    if (!token) return;
    if (user?.role !== Role.SUPERVISOR && user?.role !== Role.TECNICO) return;
    indicatorsApi
      .getOverview(token)
      .then(setOverview)
      .catch((err) => showError(getErrorMessage(err)));
  }, [token, user?.role, showError]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold text-foreground">
          Olá, {user?.name?.split(" ")[0]}
        </h1>
        <p className="text-sm text-muted-foreground">
          {user?.role === Role.OPERADOR && "Acompanhe suas solicitações de manutenção."}
          {user?.role === Role.TECNICO && "Suas ordens de serviço atribuídas, por status."}
          {user?.role === Role.SUPERVISOR && "Visão geral de todas as ordens de serviço."}
        </p>
      </div>

      <div className="flex flex-wrap gap-3">
        {(user?.role === Role.OPERADOR || user?.role === Role.SUPERVISOR) && (
          <Link to="/solicitacoes/nova">
            <Button>Nova solicitação</Button>
          </Link>
        )}
        <Link to="/ordens">
          <Button variant="secondary">Ver todas as OS</Button>
        </Link>
        {(user?.role === Role.TECNICO || user?.role === Role.SUPERVISOR) && (
          <Link to="/fila">
            <Button variant="secondary">Fila de triagem</Button>
          </Link>
        )}
        {user?.role === Role.TECNICO && (
          <Link to="/minhas-os">
            <Button variant="secondary">Minhas OS</Button>
          </Link>
        )}
        {user?.role === Role.SUPERVISOR && (
          <Link to="/agenda">
            <Button variant="secondary">Agenda</Button>
          </Link>
        )}
      </div>

      {overview && (
        <div className="space-y-3">
          <h2 className="text-sm font-semibold text-foreground">Overview do sistema</h2>

          <Card className="destaque-gradiente border-status-ok/30">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <div>
                <p className="text-sm text-status-ok">Papel economizado desde {formatDate(overview.firstWorkOrderAt)}</p>
                <p className="mt-1 text-3xl font-semibold text-status-ok">
                  {overview.totalWorkOrders.toLocaleString("pt-BR")} folhas
                </p>
              </div>
              {overview.totalWorkOrders >= SHEETS_PER_REAM && (
                <p className="text-sm text-status-ok">
                  ≈ {Math.floor(overview.totalWorkOrders / SHEETS_PER_REAM).toLocaleString("pt-BR")}{" "}
                  {Math.floor(overview.totalWorkOrders / SHEETS_PER_REAM) === 1 ? "resma" : "resmas"} de papel
                </p>
              )}
            </div>
            <p className="mt-1 text-xs text-status-ok">
              Cada OS aberta no sistema substitui uma folha que antes seria impressa ou preenchida à mão.
            </p>
          </Card>

          <div className="kpi-grid onda grid grid-cols-2 gap-4 sm:grid-cols-4">
            <Card>
              <p className="text-2xl font-semibold tracking-tight tabular-nums text-foreground">{overview.totalWorkOrders}</p>
              <p className="text-sm text-muted-foreground">OS desde o início</p>
              {overview.daysSinceFirst !== null && (
                <p className="text-xs text-muted-foreground">{overview.daysSinceFirst} dias de operação</p>
              )}
            </Card>
            <Card>
              <p className="text-2xl font-semibold tracking-tight tabular-nums text-foreground">{overview.closedWorkOrders}</p>
              <p className="text-sm text-muted-foreground">OS encerradas</p>
              {overview.totalWorkOrders > 0 && (
                <p className="text-xs text-muted-foreground">
                  {((overview.closedWorkOrders / overview.totalWorkOrders) * 100).toFixed(0)}% do total
                </p>
              )}
            </Card>
            <Card>
              <p className="text-2xl font-semibold tracking-tight tabular-nums text-foreground">{overview.backlogTotal}</p>
              <p className="text-sm text-muted-foreground">Backlog atual</p>
            </Card>
            <Card>
              <p className="text-2xl font-semibold tracking-tight tabular-nums text-foreground">
                {overview.daysSinceFirst ? (overview.totalWorkOrders / overview.daysSinceFirst).toFixed(1) : "—"}
              </p>
              <p className="text-sm text-muted-foreground">OS abertas por dia (média)</p>
            </Card>
          </div>

          {overview.byType.length > 0 && (
            <Card>
              <p className="text-sm text-muted-foreground">OS por tipo, desde o início</p>
              {(() => {
                const totalTipos = overview.byType.reduce((sum, e) => sum + e.count, 0);
                return totalTipos > 0 ? (
                  <div className="mt-3 flex h-3 w-full gap-0.5 overflow-hidden rounded-full bg-muted">
                    {overview.byType.map((entry) => (
                      <div
                        key={entry.type}
                        title={`${TYPE_LABELS[entry.type as keyof typeof TYPE_LABELS] ?? entry.type}: ${entry.count}`}
                        className="first:rounded-l-full last:rounded-r-full"
                        style={{
                          width: `${(entry.count / totalTipos) * 100}%`,
                          background: barGradient(TYPE_CHART_COLORS[entry.type] ?? "#c3c2b7"),
                        }}
                      />
                    ))}
                  </div>
                ) : null;
              })()}
              <div className="mt-3 flex flex-wrap gap-6">
                {overview.byType.map((entry) => (
                  <div key={entry.type} className="flex items-start gap-2">
                    <span
                      className="mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full"
                      style={{ background: barGradient(TYPE_CHART_COLORS[entry.type] ?? "#c3c2b7", "vertical") }}
                    />
                    <div>
                    <p className="text-lg font-semibold tabular-nums text-foreground">{entry.count}</p>
                    <p className="text-xs text-muted-foreground">
                      {TYPE_LABELS[entry.type as keyof typeof TYPE_LABELS] ?? entry.type}
                    </p>
                  </div>
                  </div>
                ))}
              </div>
            </Card>
          )}
        </div>
      )}

      {lowStockCount > 0 && (
        <Link to="/estoque" className="block">
          <Card className="border-destructive/30 bg-destructive/10 hover:bg-destructive/15 transition-colors">
            <p className="text-2xl font-semibold text-destructive">{lowStockCount}</p>
            <p className="text-sm text-destructive">
              {lowStockCount === 1 ? "peça em reposição" : "peças em reposição"}
            </p>
          </Card>
        </Link>
      )}

      {loading && <p className="text-sm text-muted-foreground">Carregando indicadores…</p>}

      {!loading && counts && (
        <div className="kpi-grid onda grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
          {STATUS_ORDER.map((status) => (
            <Link key={status} to={`/ordens?status=${status}`}>
              <Card>
                <p className="text-2xl font-semibold tracking-tight tabular-nums text-foreground">{counts[status] ?? 0}</p>
                <p className="text-sm text-muted-foreground">{STATUS_LABELS[status]}</p>
              </Card>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
