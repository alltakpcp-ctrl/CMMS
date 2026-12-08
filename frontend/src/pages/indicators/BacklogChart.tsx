import { barGlow, barGradient } from "../../components/charts/gradients";
import { Priority } from "../../domain/enums";
import { PRIORITY_LABELS } from "../../domain/labels";
import { BacklogGroup } from "../../api/indicators";
import { Sector } from "../../api/sectors";

// Ordem categórica fixa (paleta validada — ver skill de dataviz): não ciclar.
const PRIORITY_ORDER: Priority[] = [Priority.BAIXA, Priority.MEDIA, Priority.ALTA, Priority.URGENTE];
const PRIORITY_COLOR: Record<Priority, string> = {
  BAIXA: "#2a78d6", // slot 1 azul
  MEDIA: "#008300", // slot 2 verde
  ALTA: "#e87ba4", // slot 3 magenta
  URGENTE: "#eda100", // slot 4 amarelo
};
const NO_PRIORITY_COLOR = "#c3c2b7"; // cinza neutro — bucket "Sem prioridade", fora da paleta categórica

interface Props {
  groups: BacklogGroup[];
  sectors: Sector[];
}

export function BacklogChart({ groups, sectors }: Props) {
  // Ordena pelos setores presentes no backlog, alfabeticamente por name (a
  // tabela Sector substitui a ordem fixa que existia para o enum antigo).
  const sectorOrder = [...sectors].sort((a, b) => a.name.localeCompare(b.name));

  const sectorsPresent = [
    ...sectorOrder.filter((s) => groups.some((g) => g.targetSectorId === s.id)).map((s) => s.id),
    ...(groups.some((g) => g.targetSectorId === null) ? ["SEM_SETOR" as const] : []),
  ];

  if (sectorsPresent.length === 0) {
    return <p className="text-sm text-muted-foreground">Sem dados de backlog para exibir.</p>;
  }

  const maxCount = Math.max(1, ...groups.map((g) => g.count));

  function countFor(sectorId: string | "SEM_SETOR", priority: Priority | null) {
    return groups.find(
      (g) =>
        (sectorId === "SEM_SETOR" ? g.targetSectorId === null : g.targetSectorId === sectorId) &&
        g.priority === priority
    )?.count ?? 0;
  }

  function labelFor(sectorId: string | "SEM_SETOR") {
    if (sectorId === "SEM_SETOR") return "Sem setor";
    return sectors.find((s) => s.id === sectorId)?.name ?? "—";
  }

  const seriesKeys: Array<Priority | null> = [
    ...PRIORITY_ORDER,
    ...(groups.some((g) => g.priority === null) ? [null] : []),
  ];

  return (
    <div>
      {/* legenda */}
      <div className="mb-4 flex flex-wrap gap-3 text-xs text-muted-foreground">
        {seriesKeys.map((key) => (
          <div key={key ?? "none"} className="flex items-center gap-1.5">
            <span
              className="inline-block h-2.5 w-2.5 rounded-full"
              style={{ background: barGradient(key ? PRIORITY_COLOR[key] : NO_PRIORITY_COLOR, "vertical") }}
            />
            {key ? PRIORITY_LABELS[key] : "Sem prioridade"}
          </div>
        ))}
      </div>

      {/* gráfico */}
      <div
        className="flex items-end gap-8 border-b border-border pb-1"
        style={{
          height: 200,
          // linhas de grade tracejadas a cada 25%
          backgroundImage:
            "repeating-linear-gradient(to top, hsl(var(--border)) 0 1px, transparent 1px 25%)",
          backgroundSize: "100% 100%",
        }}
      >
        {sectorsPresent.map((sectorId) => (
          <div key={sectorId} className="flex h-full flex-1 flex-col justify-end">
            <div className="flex h-full items-end justify-center gap-1">
              {seriesKeys.map((priority) => {
                const count = countFor(sectorId, priority);
                const heightPct = (count / maxCount) * 100;
                return (
                  <div key={priority ?? "none"} className="flex flex-col items-center justify-end" style={{ height: "100%" }}>
                    {count > 0 && <span className="mb-1 text-xs font-medium tabular-nums text-foreground">{count}</span>}
                    <div
                      title={`${priority ? PRIORITY_LABELS[priority] : "Sem prioridade"}: ${count}`}
                      className="w-5 rounded-t-md transition-[height] duration-700 ease-out"
                      style={{
                        height: `${Math.max(count > 0 ? 4 : 0, heightPct)}%`,
                        background: barGradient(priority ? PRIORITY_COLOR[priority] : NO_PRIORITY_COLOR, "vertical"),
                        boxShadow: count > 0 ? barGlow(priority ? PRIORITY_COLOR[priority] : NO_PRIORITY_COLOR) : undefined,
                      }}
                    />
                  </div>
                );
              })}
            </div>
          </div>
        ))}
      </div>
      <div className="mt-2 flex gap-8">
        {sectorsPresent.map((sectorId) => (
          <p key={sectorId} className="flex-1 text-center text-xs font-medium text-foreground">
            {labelFor(sectorId)}
          </p>
        ))}
      </div>
    </div>
  );
}
