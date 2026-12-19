// STUB — owned by the engine agent. Public API must keep these signatures.
import type { MixOptions, MixResult, Paint } from '../types';

/** Find the best physical mixtures of `paints` that reproduce `targetHex`. Best first. */
export function findMixtures(targetHex: string, paints: Paint[], options?: MixOptions): MixResult[] {
  void targetHex; void paints; void options;
  throw new Error('engine not implemented');
}

/** Predict the screen colour of mixing paints at the given volume weights (need not sum to 1). */
export function mixPaints(components: { paint: Paint; weight: number }[]): string {
  void components;
  throw new Error('engine not implemented');
}

/** CIEDE2000 colour difference between two hex colours. */
export function deltaE(hexA: string, hexB: string): number {
  void hexA; void hexB;
  throw new Error('engine not implemented');
}
