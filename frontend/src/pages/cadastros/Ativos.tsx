import { FormEvent, useEffect, useState } from "react";
import { useAuth } from "../../auth/AuthContext";
import { useSectors } from "../../hooks/useSectors";
import * as assetsApi from "../../api/assets";
import { Asset } from "../../types";
import { Table } from "../../components/Table";
import { Button } from "../../components/Button";
import { Modal } from "../../components/Modal";
import { Input } from "../../components/Input";
import { EmptyState } from "../../components/EmptyState";
import { getErrorMessage } from "../../lib/errors";
import { useToast } from "../../components/ToastProvider";

interface AssetFormState {
  code: string;
  name: string;
  sectorIds: string[];
  location: string;
  criticality: number;
  preventivePeriodicityDays: string;
}

const emptyForm: AssetFormState = {
  code: "",
  name: "",
  sectorIds: [],
  location: "",
  criticality: 3,
  preventivePeriodicityDays: "",
};

export default function Ativos() {
  const { token } = useAuth();
  const { showError, showSuccess } = useToast();
  const { sectors, loading: loadingSectors } = useSectors(token);

  const [assets, setAssets] = useState<Asset[]>([]);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState<Asset | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState(emptyForm);
  const [submitting, setSubmitting] = useState(false);

  function reload() {
    if (!token) return;
    setLoading(true);
    assetsApi
      .listAssets(token)
      .then(setAssets)
      .catch((err) => showError(getErrorMessage(err)))
      .finally(() => setLoading(false));
  }

  useEffect(reload, [token]);

  function openCreate() {
    setEditing(null);
    setForm(emptyForm);
    setShowForm(true);
  }

  function openEdit(asset: Asset) {
    setEditing(asset);
    setForm({
      code: asset.code,
      name: asset.name,
      sectorIds:
        asset.sectors && asset.sectors.length > 0
          ? asset.sectors.map((s) => s.sector.id)
          : [asset.sectorId],
      location: asset.location,
      criticality: asset.criticality,
      preventivePeriodicityDays: asset.preventivePeriodicityDays?.toString() ?? "",
    });
    setShowForm(true);
  }

  function toggleSector(sectorId: string) {
    setForm((prev) => ({
      ...prev,
      sectorIds: prev.sectorIds.includes(sectorId)
        ? prev.sectorIds.filter((id) => id !== sectorId)
        : [...prev.sectorIds, sectorId],
    }));
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!token || form.sectorIds.length === 0) return;
    setSubmitting(true);
    try {
      const payload = {
        code: form.code,
        name: form.name,
        sectorIds: form.sectorIds,
        location: form.location,
        criticality: Number(form.criticality),
        preventivePeriodicityDays: form.preventivePeriodicityDays
          ? Number(form.preventivePeriodicityDays)
          : undefined,
      };
      if (editing) {
        await assetsApi.updateAsset(token, editing.id, payload);
        showSuccess("Ativo atualizado.");
      } else {
        await assetsApi.createAsset(token, payload);
        showSuccess("Ativo criado.");
      }
      setShowForm(false);
      reload();
    } catch (err) {
      showError(getErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDelete(asset: Asset) {
    if (!token) return;
    if (!confirm(`Remover o ativo ${asset.code}?`)) return;
    try {
      await assetsApi.deleteAsset(token, asset.id);
      showSuccess("Ativo removido.");
      reload();
    } catch (err) {
      showError(getErrorMessage(err));
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-semibold text-foreground">Ativos</h1>
          <p className="text-sm text-muted-foreground">Cadastro de equipamentos e instalações.</p>
        </div>
        <Button onClick={openCreate}>Novo ativo</Button>
      </div>

      {loading && <p className="text-sm text-muted-foreground">Carregando…</p>}

      {!loading && assets.length === 0 && <EmptyState title="Nenhum ativo cadastrado" />}

      {!loading && assets.length > 0 && (
        <Table
          rows={assets}
          rowKey={(a) => a.id}
          columns={[
            { header: "Código", cell: (a) => a.code },
            { header: "Nome", cell: (a) => a.name },
            {
              header: "Setor",
              cell: (a) =>
                a.sectors && a.sectors.length > 0
                  ? a.sectors.map((s) => s.sector.name).join(", ")
                  : a.sector?.name ?? "—",
            },
            { header: "Local", cell: (a) => a.location },
            { header: "Criticidade", cell: (a) => a.criticality },
            {
              header: "Ações",
              isActions: true,
              cell: (a) => (
                <div className="flex gap-2">
                  <Button variant="secondary" onClick={() => openEdit(a)}>
                    Editar
                  </Button>
                  <Button variant="danger" onClick={() => handleDelete(a)}>
                    Remover
                  </Button>
                </div>
              ),
            },
          ]}
        />
      )}

      {showForm && (
        <Modal title={editing ? "Editar ativo" : "Novo ativo"} onClose={() => setShowForm(false)}>
          <form onSubmit={handleSubmit} className="space-y-4">
            <Input label="Código" value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value })} required />
            <Input label="Nome" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required />
            <div>
              <label className="mb-1 block text-sm font-medium text-foreground">Setores</label>
              {loadingSectors && <p className="text-sm text-muted-foreground">Carregando setores...</p>}
              {!loadingSectors && (
                <div className="space-y-1 rounded-md border border-input p-2">
                  {sectors.map((sector) => (
                    <label key={sector.id} className="flex items-center gap-2 text-sm text-foreground">
                      <input
                        type="checkbox"
                        checked={form.sectorIds.includes(sector.id)}
                        onChange={() => toggleSector(sector.id)}
                      />
                      {sector.name}
                    </label>
                  ))}
                </div>
              )}
              {form.sectorIds.length === 0 && (
                <p className="mt-1 text-xs text-destructive">Selecione ao menos um setor.</p>
              )}
            </div>
            <Input
              label="Localização"
              value={form.location}
              onChange={(e) => setForm({ ...form, location: e.target.value })}
              required
            />
            <Input
              label="Criticidade (1–5)"
              type="number"
              min={1}
              max={5}
              value={form.criticality}
              onChange={(e) => setForm({ ...form, criticality: Number(e.target.value) })}
              required
            />
            <Input
              label="Periodicidade preventiva em dias (opcional)"
              type="number"
              min={1}
              value={form.preventivePeriodicityDays}
              onChange={(e) => setForm({ ...form, preventivePeriodicityDays: e.target.value })}
            />

            <div className="flex justify-end gap-2">
              <Button type="button" variant="secondary" onClick={() => setShowForm(false)}>
                Cancelar
              </Button>
              <Button type="submit" disabled={submitting}>
                {submitting ? "Salvando…" : "Salvar"}
              </Button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
}
