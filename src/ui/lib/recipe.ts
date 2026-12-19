import type { MatchQuality, MixComponent, MixResult } from '../../types';

const GLYPHS: Record<string, string> = { '0.25': '¼', '0.5': '½', '0.75': '¾', '0.33': '⅓', '0.67': '⅔' };

/** 2.5 -> "2½", 0.5 -> "½", 3 -> "3". */
export function formatParts(parts: number): string {
  const whole = Math.floor(parts + 1e-6);
  const frac = Math.round((parts - whole) * 100) / 100;
  if (frac < 0.01) return String(whole);
  const g = GLYPHS[frac.toFixed(2).replace(/0$/, '')] ?? GLYPHS[String(frac)];
  if (g) return whole ? `${whole}${g}` : g;
  return String(Math.round(parts * 10) / 10);
}

export function partsWord(parts: number) {
  return parts <= 1 ? 'part' : 'parts';
}

export function percent(weight: number) {
  const p = weight * 100;
  return p < 1 ? '<1%' : `${Math.round(p)}%`;
}

export function recipeLine(c: MixComponent) {
  return `${formatParts(c.parts)} ${partsWord(c.parts)} ${c.paint.name}`;
}

export function recipeSummary(r: MixResult) {
  return r.components.map(recipeLine).join(' · ');
}

export const QUALITY: Record<MatchQuality, { label: string; line: string }> = {
  exact: { label: 'Exact', line: 'Indistinguishable side by side.' },
  close: { label: 'Very close', line: 'Hard to tell apart once it dries.' },
  approximate: { label: 'Approximate', line: 'Same family, but a trained eye will see the difference.' },
  far: { label: 'Out of reach', line: 'Outside what your palette can mix.' },
};

export function recipeText(r: MixResult, paletteName?: string) {
  const lines = [
    `${r.targetHex.toUpperCase()}  →  mix ≈ ${r.resultHex.toUpperCase()}  (ΔE ${r.deltaE.toFixed(1)}, ${QUALITY[r.quality].label.toLowerCase()})`,
    ...r.components.map((c) => `${formatParts(c.parts).padStart(4)} ${partsWord(c.parts).padEnd(5)} ${c.paint.name}  (${percent(c.weight)})`),
  ];
  if (paletteName) lines.push(`Palette: ${paletteName}`);
  return lines.join('\n');
}

export function fmtDelta(d: number) {
  return d < 10 ? d.toFixed(1) : String(Math.round(d));
}
