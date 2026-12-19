// STUB — owned by the engine agent. Off-main-thread wrapper around findMixtures (Web Worker).
import type { MixOptions, MixResult, Paint } from '../types';

/** Same as findMixtures but runs in a Web Worker. Superseded calls reject with an AbortError. */
export function findMixturesAsync(targetHex: string, paints: Paint[], options?: MixOptions): Promise<MixResult[]> {
  void targetHex; void paints; void options;
  return Promise.reject(new Error('engine not implemented'));
}
