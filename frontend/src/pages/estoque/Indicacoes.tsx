import { FormEvent, useCallback, useEffect, useState } from "react";
import { useAuth } from "../../auth/AuthContext";
import * as partsApi from "../../api/parts";
import * as partRequestsApi from "../../api/partRequests";
import * as workOrdersApi from "../../api/workorders";
import { Part, PartRequest, WorkOrder } from "../../types";
import { PartRequestItemType, WorkOrderStatus } from "../../domain/enums";
import {
  PART_REQUEST_ITEM_TYPE_LABELS,
  PART_REQUEST_STATUS_COLORS,
  PART_REQUEST_STATUS_LABELS,
} from "../../domain/labels";
import { Table } from "../../components/Table";
import { Button } from "../../components/Button";
import { Modal } from "../../components/Modal";
import { Input } from "../../components/Input";
import { Select } from "../../components/Select";
import { SearchableSelect } from "../../components/SearchableSelect";
import { Textarea } from "../../components/Textarea";
import { Badge } from "../../components/Badge";
import { EmptyState } from "../../components/EmptyState";
import { useToast } from "../../components/ToastProvider";
import { getErrorMessage } from "../../lib/errors";
import { formatDateTime } from "../../lib/format";

// Aba "Indicações" do Estoque (08/12/2026): porta de entrada do fluxo de compras (indicação → Montar Pedido →
// Revisão → Compras). Existia como aba "Indicar" da antiga tela de Peças e se perdeu quando ela foi unificada no
// Estoque (commit 594b110) — desde então nenhuma tela chamava POST /part-requests e o "Montar Pedido" ficava sempre
// vazio. Mesmo formulário de antes; a OS vinculada agora é escolhida numa lista (antes era o id digitado à mão).

const emptyForm = {
  itemType: PartRequestItemType.PECA as PartRequestItemType,
  partId: "",
  description: "",
  quantity: 1,
  notes: "",
  osId: "",
};

const CLOSED_STATUSES: string[] = [WorkOrderStatus.ENCERRADA, WorkOrderStatus.CANCELADA];

export function Indicacoes() {
  const { token } = useAuth();
  const { showError, showSuccess } = useToast();
  const [requests, setRequests] = useState<PartRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [parts, setParts] = useState<Part[]>([]);
  const [openOrders, setOpenOrders] = useState<WorkOrder[]>([]);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState(emptyForm);
  const [submitting, setSubmitting] = useState(false);

  const reload = useCallback(() => {
    if (!token) return;
    setLoading(true);
    partRequestsApi
      .listMyPartRequests(token)
      .then(setRequests)
      .catch((err) => showError(getErrorMessage(err)))
      .finally(() => setLoading(false));
  }, [token, showError]);

  useEffect(reload, [reload]);

  function openForm() {
    setForm(emptyForm);
    setShowForm(true);
    if (!token) return;
    // Listas de apoio do formulário: carregadas só ao abrir, para não pesar a aba.
    partsApi
      .listParts(token)
      .then(setParts)
      .catch((err) => showError(getErrorMessage(err)));
    workOrdersApi
      .listAllWorkOrders(token)
      .then((items) => setOpenOrders(items.filter((wo) => !CLOSED_STATUSES.includes(wo.status))))
      .catch((err) => showError(getErrorMessage(err)));
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!token) return;
    setSubmitting(true);
    try {
      await partRequestsApi.createPartRequest(token, {
        itemType: form.itemType,
        description: form.description,
        quantity: Number(form.quantity),
        partId: form.itemType === PartRequestItemType.PECA && form.partId ? form.partId : undefined,
        notes: form.notes || undefined,
        osId: form.osId || undefined,
      });
      showSuccess("Indicação registrada.");
      setShowForm(false);
      reload();
    } catch (err) {
      showError(getErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-muted-foreground">
          Indique peças ou ferramentas em falta. Quem monta pedidos de compra recebe a indicação.
        </p>
        <Button onClick={openForm}>Indicar peça/ferramenta</Button>
      </div>

      {loading && <p className="text-sm text-muted-foreground">Carregando…</p>}

      {!loading && requests.length === 0 && (
        <EmptyState title="Nenhuma indicação registrada" description="As suas indicações aparecem aqui." />
      )}

      {!loading && requests.length > 0 && (
        <Table
          rows={requests}
          rowKey={(r) => r.id}
          columns={[
            { header: "Item", cell: (r) => PART_REQUEST_ITEM_TYPE_LABELS[r.itemType] },
            { header: "Descrição", cell: (r) => r.description },
            { header: "Qtd", cell: (r) => r.quantity },
            {
              header: "Status",
              cell: (r) => (
                <Badge color={PART_REQUEST_STATUS_COLORS[r.status]}>{PART_REQUEST_STATUS_LABELS[r.status]}</Badge>
              ),
            },
            { header: "Data", cell: (r) => formatDateTime(r.createdAt) },
          ]}
        />
      )}

      {showForm && (
        <Modal title="Indicar peça/ferramenta em falta" onClose={() => setShowForm(false)}>
          <form onSubmit={handleSubmit} className="space-y-4">
            <Select
              id="indicacao-tipo"
              label="Tipo"
              value={form.itemType}
              onChange={(e) => setForm({ ...form, itemType: e.target.value as PartRequestItemType, partId: "" })}
            >
              {Object.values(PartRequestItemType).map((value) => (
                <option key={value} value={value}>
                  {PART_REQUEST_ITEM_TYPE_LABELS[value]}
                </option>
              ))}
            </Select>

            {form.itemType === PartRequestItemType.PECA && (
              <SearchableSelect
                id="indicacao-peca"
                label="Peça já cadastrada (opcional)"
                value={form.partId}
                onChange={(partId) => {
                  const part = parts.find((p) => p.id === partId);
                  setForm({ ...form, partId, description: form.description || part?.description || "" });
                }}
                options={[
                  { value: "", label: "Não cadastrada" },
                  ...parts.map((p) => ({ value: p.id, label: `${p.code} — ${p.description}` })),
                ]}
              />
            )}

            <Input
              id="indicacao-descricao"
              label="Descrição"
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              required
            />
            <Input
              id="indicacao-quantidade"
              label="Quantidade"
              type="number"
              min={1}
              value={form.quantity}
              onChange={(e) => setForm({ ...form, quantity: Number(e.target.value) })}
              required
            />
            <Textarea
              id="indicacao-obs"
              label="Observações (opcional)"
              value={form.notes}
              onChange={(e) => setForm({ ...form, notes: e.target.value })}
            />
            <SearchableSelect
              id="indicacao-os"
              label="OS vinculada (opcional)"
              value={form.osId}
              onChange={(osId) => setForm({ ...form, osId })}
              options={[
                { value: "", label: "Nenhuma" },
                ...openOrders.map((wo) => ({ value: wo.id, label: `${wo.number} — ${wo.title}` })),
              ]}
            />

            <div className="flex justify-end gap-2">
              <Button type="button" variant="secondary" onClick={() => setShowForm(false)}>
                Cancelar
              </Button>
              <Button type="submit" disabled={submitting}>
                {submitting ? "Enviando…" : "Enviar indicação"}
              </Button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
}
