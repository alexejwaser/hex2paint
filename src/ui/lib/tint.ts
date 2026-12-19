import { mixPaints } from '../../engine';
import { ACRYLIC_LIBRARY } from '../../data/paints';
import type { Paint } from '../../types';

/**
 * A paint's tint (1 part paint : 4 parts titanium white), as on a manufacturer colour chart.
 * Transparent, high-strength pigments have dark, dull masstones; the tint reveals their real hue.
 */
const cache = new Map<string, string>();
const WHITE: Paint =
  ACRYLIC_LIBRARY.find((p) => p.id === 'titanium-white') ??
  { id: 'titanium-white', name: 'Titanium White', hex: '#f4f3ef', tintingStrength: 1.6, medium: 'acrylic', opacity: 'opaque' };

export function tintOf(paint: Paint): string | undefined {
  if (paint.id === WHITE.id) return undefined;
  const key = `${paint.id}|${paint.hex}|${paint.tintingStrength}`;
  let t = cache.get(key);
  if (t === undefined) {
    try {
      t = mixPaints([{ paint, weight: 1 }, { paint: WHITE, weight: 4 }]);
    } catch {
      t = paint.hex;
    }
    cache.set(key, t);
  }
  return t;
}

/** Inline style for a `.chip` showing masstone and tint halves. */
export function chipStyle(paint: Paint, size: string): Record<string, string> {
  const t = tintOf(paint);
  return t ? { '--c': paint.hex, '--t': t, '--size': size } : { '--c': paint.hex, '--size': size };
}
