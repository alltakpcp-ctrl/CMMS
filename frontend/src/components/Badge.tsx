type Color = "slate" | "blue" | "sky" | "amber" | "yellow" | "orange" | "green" | "red";

// Selo no formato do design system do CRM HOTEIS (pílula com borda, fundo a 10%, texto no tom). As cores continuam
// sendo escolhidas por quem chama (prioridade, status...), com variante para o tema escuro.
const COLOR_CLASSES: Record<Color, string> = {
  slate: "border-border bg-muted text-muted-foreground",
  blue: "border-blue-500/30 bg-blue-500/10 text-blue-700 dark:text-blue-300",
  sky: "border-sky-500/30 bg-sky-500/10 text-sky-700 dark:text-sky-300",
  amber: "border-amber-500/40 bg-amber-500/10 text-amber-800 dark:text-amber-300",
  yellow: "border-yellow-500/40 bg-yellow-400/15 text-yellow-800 dark:text-yellow-300",
  orange: "border-orange-500/40 bg-orange-500/10 text-orange-800 dark:text-orange-300",
  green: "border-status-ok/40 bg-status-ok/10 text-status-ok",
  red: "border-status-critico/40 bg-status-critico/10 text-status-critico",
};

export function Badge({ children, color = "slate" }: { children: React.ReactNode; color?: Color }) {
  return (
    <span
      className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full border px-2.5 py-0.5 text-xs font-semibold ${COLOR_CLASSES[color]}`}
    >
      {children}
    </span>
  );
}
