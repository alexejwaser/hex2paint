/**
 * hex2paint mixing engine — public API.
 * Physical (Kubelka-Munk) pigment mixing model + inverse recipe solver. See docs/ALGORITHM.md.
 */
import type { MixOptions, MixResult, Paint } from '../types';
import { ciede2000, hexToLab } from './spectral';
import { mixWeightsHex, opticalFor } from './mix';
import { findMixturesImpl } from './optimize';

/** Find the best physical mixtures of `paints` that reproduce `targetHex`. Best first. */
export function findMixtures(targetHex: string, paints: Paint[], options?: MixOptions): MixResult[] {
  return findMixturesImpl(targetHex, paints, options);
}

/** Predict the screen colour of mixing paints at the given volume weights (need not sum to 1). */
export function mixPaints(components: { paint: Paint; weight: number }[]): string {
  const used = components.filter((c) => c.weight > 0);
  if (used.length === 0) throw new Error('mixPaints: no components with positive weight');
  return mixWeightsHex(used.map((c) => opticalFor(c.paint)), used.map((c) => c.weight));
}

/** CIEDE2000 colour difference between two hex colours. */
export function deltaE(hexA: string, hexB: string): number {
  return ciede2000(hexToLab(hexA), hexToLab(hexB));
}

export { quality } from './optimize';
