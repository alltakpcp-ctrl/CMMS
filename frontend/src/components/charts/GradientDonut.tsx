import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from "recharts";
import { alpha, barGradient, gradientId, gradientStops } from "./gradients";

export interface DonutSlice {
  key: string;
  label: string;
  value: number;
  color: string;
}

interface Props {
  data: DonutSlice[];
  /** Texto do valor na legenda e no tooltip (ex.: "10 peças"). Padrão: o número. */
  formatValue?: (value: number) => string;
  /** Rótulo sob o total no centro da rosca. */
  centerLabel: string;
  size?: number;
}

interface TooltipPayload {
  payload?: DonutSlice;
}

function DonutTooltip({
  active,
  payload,
  total,
  formatValue,
}: {
  active?: boolean;
  payload?: TooltipPayload[];
  total: number;
  formatValue: (v: number) => string;
}) {
  const slice = active ? payload?.[0]?.payload : undefined;
  // O anel cinza de fundo (trilho) também dispara o tooltip, com um payload sem cor/rótulo — ignorar.
  if (!slice || !slice.color || !slice.key) return null;
  const pct = total > 0 ? Math.round((slice.value / total) * 100) : 0;
  return (
    <div className="rounded-md border bg-popover px-3 py-2 text-xs text-popover-foreground shadow-md">
      <div className="flex items-center gap-2">
        <span className="h-2.5 w-2.5 rounded-full" style={{ background: barGradient(slice.color, "vertical") }} />
        <span className="font-medium">{slice.label}</span>
      </div>
      <p className="mt-1 tabular-nums text-muted-foreground">
        {formatValue(slice.value)} · {pct}%
      </p>
    </div>
  );
}

/**
 * Rosca moderna em degradê (08/12/2026): fatias com cantos arredondados e espaço entre elas, cada uma com o degradê
 * da sua cor, total no centro e legenda com barra de participação. Mesmos dados e cores fixas por entidade de antes.
 */
export function GradientDonut({ data, formatValue = (v) => String(v), centerLabel, size = 210 }: Props) {
  const total = data.reduce((sum, d) => sum + d.value, 0);
  const visible = data.filter((d) => d.value > 0);
  const colors = Array.from(new Set(data.map((d) => d.color)));

  return (
    <div className="flex flex-col items-center gap-6 sm:flex-row">
      <div className="relative shrink-0" style={{ width: size, height: size }}>
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <defs>
              {colors.map((color) => {
                const { from, via, to } = gradientStops(color);
                return (
                  <linearGradient key={color} id={gradientId("donut", color)} x1="0" y1="0" x2="1" y2="1">
                    <stop offset="0%" stopColor={from} />
                    <stop offset="60%" stopColor={via} />
                    <stop offset="100%" stopColor={to} />
                  </linearGradient>
                );
              })}
            </defs>
            {/* trilho de fundo */}
            <Pie
              data={[{ value: 1 }]}
              dataKey="value"
              innerRadius="64%"
              outerRadius="88%"
              fill="hsl(var(--muted))"
              stroke="none"
              isAnimationActive={false}
            />
            <Pie
              data={visible}
              dataKey="value"
              nameKey="label"
              innerRadius="64%"
              outerRadius="88%"
              paddingAngle={visible.length > 1 ? 3 : 0}
              cornerRadius={visible.length > 1 ? 6 : 0}
              stroke="none"
              startAngle={90}
              endAngle={-270}
              animationDuration={700}
            >
              {visible.map((entry) => (
                <Cell
                  key={entry.key}
                  fill={`url(#${gradientId("donut", entry.color)})`}
                  style={{ filter: `drop-shadow(0 3px 6px ${alpha(entry.color, 0.35)})` }}
                />
              ))}
            </Pie>
            <Tooltip content={<DonutTooltip total={total} formatValue={formatValue} />} />
          </PieChart>
        </ResponsiveContainer>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
          <span className="text-3xl font-semibold tabular-nums tracking-tight text-foreground">{total}</span>
          <span className="text-xs text-muted-foreground">{centerLabel}</span>
        </div>
      </div>

      <ul className="flex w-full flex-1 flex-col gap-2.5 text-sm">
        {data.map((entry) => {
          const pct = total > 0 ? (entry.value / total) * 100 : 0;
          return (
            <li key={entry.key}>
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span
                    className="h-2.5 w-2.5 shrink-0 rounded-full"
                    style={{ background: barGradient(entry.color, "vertical") }}
                  />
                  <span className="text-foreground">{entry.label}</span>
                </div>
                <span className="tabular-nums font-medium text-foreground">
                  {formatValue(entry.value)}
                  <span className="ml-1.5 text-xs font-normal text-muted-foreground">{Math.round(pct)}%</span>
                </span>
              </div>
              <div className="mt-1 h-1 w-full overflow-hidden rounded-full bg-muted">
                <div
                  className="h-full rounded-full transition-[width] duration-700 ease-out"
                  style={{ width: `${pct}%`, background: barGradient(entry.color) }}
                />
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
