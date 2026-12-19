/**
 * Adapter over the mixing engine. Prefers the Web Worker client; if the worker
 * path fails for any reason other than being superseded, falls back to running
 * the engine on the main thread so the user still gets a recipe.
 */
import { findMixturesAsync } from '../../engine/client';
import { findMixtures } from '../../engine';
import type { MixOptions, MixResult, Paint } from '../../types';

export function isAbort(e: unknown) {
  return !!e && typeof e === 'object' && (e as { name?: string }).name === 'AbortError';
}

let workerBroken = false;

export async function findMixes(hex: string, paints: Paint[], opts: MixOptions): Promise<MixResult[]> {
  if (!workerBroken) {
    try {
      return await findMixturesAsync(hex, paints, opts);
    } catch (e) {
      if (isAbort(e)) throw e;
      workerBroken = true;
      if (import.meta.env.DEV) console.warn('[hex2paint] worker engine failed, using main thread', e);
    }
  }
  await new Promise((r) => setTimeout(r, 0));
  return findMixtures(hex, paints, opts);
}

/** Let the worker path be retried (e.g. after hot reload of the engine). */
export function resetEngine() {
  workerBroken = false;
}
