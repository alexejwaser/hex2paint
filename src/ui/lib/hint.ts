/**
 * Plain-language hint for a mixture that misses: what the palette lacks,
 * and which library paint would most likely close the gap.
 */
import type { MixResult, Paint } from '../../types';
import { getLibrary } from '../../store';
import { hueName, oklch, okDistance } from './color';

export interface Hint {
  text: string;
  suggestion?: Paint;
}

export function missHint(result: MixResult, palette: Paint[]): Hint | null {
  if (result.quality !== 'far' && result.quality !== 'approximate') return null;
  const t = oklch(result.targetHex);
  const r = oklch(result.resultHex);
  const owned = new Set(palette.map((p) => p.id));
  const lib = getLibrary().filter((p) => !owned.has(p.id) && p.medium === 'acrylic');

  const tooLight = r.l - t.l > 0.08;
  const tooDark = t.l - r.l > 0.1;
  const tooDull = t.c - r.c > 0.04;
  const name = hueName(result.targetHex);

  let text: string;
  let pick: Paint | undefined;

  if (tooDull && t.c > 0.06) {
    text = `Your paints can’t reach a ${name} this saturated. A stronger, cleaner ${name} pigment would get you closer.`;
    pick = best(lib, (p) => {
      const o = oklch(p.hex);
      const tint = Math.min(o.c / Math.max(t.c, 0.01), 1.5);
      return hueGap(o.h, t.h) / 30 + (o.c < t.c * 0.6 ? 1 : 0) - tint * 0.2;
    });
  } else if (tooLight) {
    text = 'Your palette can’t go this dark. A deep, transparent dark (or a black) would help.';
    pick = best(lib, (p) => {
      const o = oklch(p.hex);
      return o.l * 3 + (t.c > 0.05 ? hueGap(o.h, t.h) / 90 : o.c * 4);
    });
  } else if (tooDark) {
    text = 'Your palette can’t go this light and clean. A white with more tinting power, or a lighter version of this hue, would help.';
    pick = best(lib, (p) => {
      const o = oklch(p.hex);
      return (1 - o.l) * 3 + hueGap(o.h, t.h) / 120;
    });
  } else {
    text = `The nearest your palette gets is off in hue. A ${name} paint would close the gap.`;
    pick = best(lib, (p) => okDistance(p.hex, result.targetHex));
  }
  return { text, suggestion: pick };
}

function hueGap(a: number, b: number) {
  const d = Math.abs(a - b) % 360;
  return d > 180 ? 360 - d : d;
}

function best(list: Paint[], score: (p: Paint) => number): Paint | undefined {
  let top: Paint | undefined;
  let s = Infinity;
  for (const p of list) {
    const v = score(p);
    if (v < s) {
      s = v;
      top = p;
    }
  }
  return top;
}
