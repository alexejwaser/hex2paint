/// <reference lib="webworker" />
// Web Worker: runs the inverse solver off the main thread.
import { findMixtures } from './index';
import type { MixOptions, Paint } from '../types';

export interface MixRequest {
  id: number;
  targetHex: string;
  paints: Paint[];
  options?: MixOptions;
}

self.onmessage = (e: MessageEvent<MixRequest>) => {
  const { id, targetHex, paints, options } = e.data;
  try {
    const results = findMixtures(targetHex, paints, options);
    self.postMessage({ id, results });
  } catch (err) {
    self.postMessage({ id, error: err instanceof Error ? err.message : String(err) });
  }
};
