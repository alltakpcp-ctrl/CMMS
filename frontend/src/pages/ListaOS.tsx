import { useEffect, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { useAuth } from "../auth/AuthContext";
import { WorkOrderStatus, WorkOrderType } from "../domain/enums";
import { PRIORITY_COLORS, PRIORITY_LABELS, STATUS_COLORS, STATUS_LABELS, TYPE_LABELS } from "../domain/labels";
import * as assetsApi from "../api/assets";
import * as workOrdersApi from "../api/workorders";
import { Asset, WorkOrder } from "../types";
import { Select } from "../components/Select";
import { SearchableSelect } from "../components/SearchableSelect";
import { Button } from "../components/Button";
import { Badge } from "../components/Badge";
import { Table } from "../components/Table";
import { EmptyState } from "../components/EmptyState";
import { Pagination } from "../components/Pagination";
import { formatDate } from "../lib/format";
import { getErrorMessage } from "../lib/errors";
import { useToast } from "../components/ToastProvider";
import { useTecnicos } from "../hooks/useTecnicos";

const PAGE_SIZE = 50;

export default function ListaOS() {
  const { token, user } = useAuth();
  const { showError } = useToast();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const [items, setItems] = useState<WorkOrder[]>([]);
  const [assets, setAssets] = useState<Asset[]>([]);
  const [loading, setLoading] = useState(true);
  const initialStatus = searchParams.get("status");
  const [status, setStatus] = useState<WorkOrderStatus | "">(
    initialStatus && (Object.values(WorkOrderStatus) as string[]).includes(initialStatus)
      ? (initialStatus as WorkOrderStatus)
      : ""
  );
  const [type, setType] = useState<WorkOrderType | "">("");
  const [assetId, setAssetId] = useState("");
  const [onlyMine, setOnlyMine] = useState(false);
  // Filtra pelo responsável principal (assignedToId). Manutentores de apoio
  // não entram — a API não filtra apoio de outro usuário.
  const [technicianId, setTechnicianId] = useState("");
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);

  // A lista de técnicos (GET /users/tecnicos) é só TECNICO/SUPERVISOR.
  const canFilterByTechnician = user?.role !== "OPERADOR";
  const { tecnicos } = useTecnicos();

  // Filtro novo sempre volta para a 1ª página.
  useEffect(() => {
    setPage(1);
  }, [status, type, assetId, onlyMine, technicianId]);

  useEffect(() => {
    if (!token) return;
    assetsApi
      .listAssets(token)
      .then(setAssets)
      .catch((err) => showError(getErrorMessage(err)));
  }, [token, showError]);

  useEffect(() => {
    if (!token || !user) return;
    setLoading(true);

    const filters: workOrdersApi.ListWorkOrdersFilters = {
      page,
      pageSize: PAGE_SIZE,
      ...(status && { status }),
      ...(type && { type }),
      ...(assetId && { assetId }),
    };

    if (onlyMine) {
      if (user.role === "TECNICO") filters.assignedToId = user.id;
      else filters.requesterId = user.id;
    } else if (technicianId) {
      filters.assignedToId = technicianId;
    }

    // Trocar filtro dispara 2 buscas seguidas (filtro + volta à página 1);
    // a resposta da busca obsoleta é descartada para não sobrescrever a atual.
    let stale = false;
    workOrdersApi
      .listWorkOrders(token, filters)
      .then((result) => {
        if (stale) return;
        setItems(result.items);
        setTotal(result.total);
      })
      .catch((err) => !stale && showError(getErrorMessage(err)))
      .finally(() => !stale && setLoading(false));
    return () => {
      stale = true;
    };
  }, [token, user, status, type, assetId, onlyMine, technicianId, page, showError]);

  useEffect(() => {
    if (status) {
      setSearchParams({ status }, { replace: true });
    } else {
      setSearchParams({}, { replace: true });
    }
  }, [status, setSearchParams]);

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-semibold text-foreground">Ordens de serviço</h1>
        <p className="text-sm text-muted-foreground">Todas as OS visíveis para o seu perfil.</p>
      </div>

      <div className="flex flex-wrap items-end gap-3">
        <div className="w-44">
          <Select
            label="Status"
            value={status}
            onChange={(e) => setStatus(e.target.value as WorkOrderStatus | "")}
          >
            <option value="">Todos</option>
            {Object.values(WorkOrderStatus).map((value) => (
              <option key={value} value={value}>
                {STATUS_LABELS[value]}
              </option>
            ))}
          </Select>
        </div>

        <div className="w-40">
          <Select label="Tipo" value={type} onChange={(e) => setType(e.target.value as WorkOrderType | "")}>
            <option value="">Todos</option>
            {Object.values(WorkOrderType).map((value) => (
              <option key={value} value={value}>
                {TYPE_LABELS[value]}
              </option>
            ))}
          </Select>
        </div>

        <div className="w-48">
          <SearchableSelect
            label="Ativo"
            value={assetId}
            onChange={setAssetId}
            options={[
              { value: "", label: "Todos" },
              ...assets.map((asset) => ({ value: asset.id, label: `${asset.code} — ${asset.name}` })),
            ]}
          />
        </div>

        {canFilterByTechnician && (
          <div className="w-48">
            <SearchableSelect
              label="Técnico"
              value={technicianId}
              onChange={(value) => {
                setTechnicianId(value);
                // Técnico escolhido e "Minhas OS" usam o mesmo filtro
                // (assignedToId) — um desliga o outro.
                if (value) setOnlyMine(false);
              }}
              options={[
                { value: "", label: "Todos" },
                ...tecnicos.map((tecnico) => ({ value: tecnico.id, label: tecnico.name })),
              ]}
            />
          </div>
        )}

        <Button
          variant={onlyMine ? "primary" : "secondary"}
          type="button"
          onClick={() => {
            setOnlyMine((v) => !v);
            setTechnicianId("");
          }}
        >
          Minhas OS
        </Button>
      </div>

      {loading && <p className="text-sm text-muted-foreground">Carregando…</p>}

      {!loading && items.length === 0 && (
        <EmptyState title="Nenhuma OS encontrada" description="Ajuste os filtros ou abra uma nova solicitação." />
      )}

      {!loading && items.length > 0 && (
        <Table
          rows={items}
          rowKey={(wo) => wo.id}
          onRowClick={(wo) => navigate(`/ordens/${wo.id}`)}
          columns={[
            { header: "Número", cell: (wo) => <span className="font-medium text-foreground">{wo.number}</span> },
            { header: "Título", cell: (wo) => wo.title },
            { header: "Ativo", cell: (wo) => wo.asset.name },
            { header: "Tipo", cell: (wo) => TYPE_LABELS[wo.type] },
            {
              header: "Status",
              cell: (wo) => <Badge color={STATUS_COLORS[wo.status]}>{STATUS_LABELS[wo.status]}</Badge>,
            },
            {
              header: "Prioridade",
              cell: (wo) =>
                wo.priority ? <Badge color={PRIORITY_COLORS[wo.priority]}>{PRIORITY_LABELS[wo.priority]}</Badge> : "—",
            },
            { header: "Setor", cell: (wo) => wo.targetSector?.name ?? "—" },
            { header: "Responsável", cell: (wo) => wo.assignedTo?.name ?? "—" },
            { header: "Prazo", cell: (wo) => (wo.scheduledEnd ? formatDate(wo.scheduledEnd) : "—") },
          ]}
        />
      )}

      {!loading && <Pagination page={page} pageSize={PAGE_SIZE} total={total} onPageChange={setPage} />}
    </div>
  );
}
