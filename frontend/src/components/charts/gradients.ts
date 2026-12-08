// Gradientes dos gráficos (08/12/2026). Mesma ideia das cores de rede do CRM HOTEIS (`--rede-*-topo` / `-base`):
// cada cor sólida da paleta vira um degradê "topo claro → base na cor → fim um pouco mais escuro". A cor continua
// seguindo a entidade (status, tipo, prioridade), só ganha profundidade — a legenda e a tabela seguem com o mesmo
// tom, então nenhuma informação depende só do degradê.

const NEUTRAL = "#c3c2b7";

// Cor ausente (ex.: payload de tooltip sem `color`) nunca pode derrubar a tela inteira — cai no cinza neutro.
function parseHex(hex: string | undefined | null): [number, number, number] {
  const h = (typeof hex === "string" && /^#?[0-9a-f]{3}([0-9a-f]{3})?$/i.test(hex) ? hex : NEUTRAL).replace("#", "");
  const full = h.length === 3 ? h.split("").map((c) => c + c).join("") : h;
  const n = parseInt(full, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function toHex([r, g, b]: [number, number, number]): string {
  return `#${[r, g, b].map((v) => Math.round(Math.min(255, Math.max(0, v))).toString(16).padStart(2, "0")).join("")}`;
}

/** Mistura a cor com branco (`amount` 0–1). */
export function tint(hex: string, amount: number): string {
  const [r, g, b] = parseHex(hex);
  return toHex([r + (255 - r) * amount, g + (255 - g) * amount, b + (255 - b) * amount]);
}

/** Mistura a cor com preto (`amount` 0–1). */
export function shade(hex: string, amount: number): string {
  const [r, g, b] = parseHex(hex);
  return toHex([r * (1 - amount), g * (1 - amount), b * (1 - amount)]);
}

/** Cor com transparência (para brilho/sombra colorida). */
export function alpha(hex: string, a: number): string {
  const [r, g, b] = parseHex(hex);
  return `rgb(${r} ${g} ${b} / ${a})`;
}

/** As três paradas do degradê de uma cor. */
export function gradientStops(hex: string): { from: string; via: string; to: string } {
  return { from: tint(hex, 0.38), via: hex, to: shade(hex, 0.12) };
}

/** `background` CSS de uma barra: horizontal (esquerda clara → direita cheia) ou vertical (topo claro → base). */
export function barGradient(hex: string, direction: "horizontal" | "vertical" = "horizontal"): string {
  const { from, via, to } = gradientStops(hex);
  const angle = direction === "horizontal" ? "90deg" : "180deg";
  return `linear-gradient(${angle}, ${from} 0%, ${via} 70%, ${to} 100%)`;
}

/** Sombra colorida suave sob a barra (dá o "brilho" dos dashboards modernos). */
export function barGlow(hex: string): string {
  return `0 2px 10px -2px ${alpha(hex, 0.45)}`;
}

/** Id estável para um <linearGradient> do SVG a partir da cor. */
export function gradientId(prefix: string, hex: string): string {
  return `${prefix}-${(hex || NEUTRAL).replace("#", "")}`;
}
