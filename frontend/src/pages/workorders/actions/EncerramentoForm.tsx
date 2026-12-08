import { FormEvent, useState } from "react";
import { useAuth } from "../../../auth/AuthContext";
import * as workOrdersApi from "../../../api/workorders";
import { Textarea } from "../../../components/Textarea";
import { Checkbox } from "../../../components/Checkbox";
import { Button } from "../../../components/Button";
import { PartsConsumptionFields, PartLine } from "../../../components/PartsConsumptionFields";
import { getErrorMessage } from "../../../lib/errors";
import { ActionFormProps } from "./types";

export function EncerramentoForm({ workOrder, onSuccess, onClose }: ActionFormProps) {
  const { token } = useAuth();
  const [testNotes, setTestNotes] = useState("");
  const [cleanupDone, setCleanupDone] = useState(false);
  const [lines, setLines] = useState<PartLine[]>([]);
  const [partsNotApplicable, setPartsNotApplicable] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const validLines = lines.filter((l) => l.partId && l.quantity > 0);
  const partsDeclared = partsNotApplicable || validLines.length > 0;

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!token) return;
    if (!partsDeclared) {
      setError("Informe as peças utilizadas ou marque que não houve consumo.");
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const updated = await workOrdersApi.encerramentoTecnico(token, workOrder.id, {
        testNotes,
        cleanupDone,
        parts: partsNotApplicable ? undefined : validLines,
        partsNotApplicable,
      });
      onSuccess(updated);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <Textarea
        label="Notas de teste com a operação"
        value={testNotes}
        onChange={(e) => setTestNotes(e.target.value)}
        required
      />
      <Checkbox
        label="Limpeza e organização do local (5S) realizada"
        checked={cleanupDone}
        onChange={(e) => setCleanupDone(e.target.checked)}
      />

      <PartsConsumptionFields
        lines={lines}
        notApplicable={partsNotApplicable}
        onLinesChange={setLines}
        onNotApplicableChange={setPartsNotApplicable}
      />

      {error && <p className="text-sm text-destructive">{error}</p>}

      <div className="flex justify-end gap-2">
        <Button type="button" variant="secondary" onClick={onClose}>
          Cancelar
        </Button>
        <Button type="submit" disabled={submitting}>
          {submitting ? "Salvando…" : "Enviar para validação"}
        </Button>
      </div>
    </form>
  );
}
