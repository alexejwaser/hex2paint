// Off-main-thread wrapper around findMixtures (Vite module Web Worker).
import type { MixOptions, MixResult, Paint } from '../types';
import { findMixtures } from './index';

interface Pending {
  resolve: (r: MixResult[]) => void;
  reject: (e: unknown) => void;
}

let worker: Worker | null = null;
let workerBroken = false;
let nextId = 1;
let latestId = 0;
const pending = new Map<number, Pending>();

const abortError = () =>
  typeof DOMException !== 'undefined'
    ? new DOMException('Superseded by a newer mixture request', 'AbortError')
    : Object.assign(new Error('Superseded by a newer mixture request'), { name: 'AbortError' });

function getWorker(): Worker | null {
  if (worker || workerBroken) return worker;
  if (typeof Worker === 'undefined') { workerBroken = true; return null; }
  try {
    worker = new Worker(new URL('./mixer.worker.ts', import.meta.url), { type: 'module' });
    worker.onmessage = (e: MessageEvent<{ id: number; results?: MixResult[]; error?: string }>) => {
      const { id, results, error } = e.data;
      const p = pending.get(id);
      if (!p) return;
      pending.delete(id);
      if (error !== undefined) p.reject(new Error(error));
      else p.resolve(results ?? []);
    };
    worker.onerror = (e) => {
      // Worker failed (e.g. could not load): reject in-flight calls, fall back to sync from now on.
      workerBroken = true;
      worker?.terminate();
      worker = null;
      for (const [, p] of pending) p.reject(new Error(e.message || 'Mixer worker failed'));
      pending.clear();
    };
  } catch {
    workerBroken = true;
    worker = null;
  }
  return worker;
}

/** Same as findMixtures but runs in a Web Worker. Superseded calls reject with an AbortError. */
export function findMixturesAsync(targetHex: string, paints: Paint[], options?: MixOptions): Promise<MixResult[]> {
  const id = nextId++;
  latestId = id;
  // latest call wins: reject everything still in flight
  for (const [pid, p] of pending) {
    pending.delete(pid);
    p.reject(abortError());
  }
  const w = getWorker();
  if (!w) {
    // Synchronous fallback (tests / environments without Worker), still async-shaped.
    return new Promise((resolve, reject) => {
      queueMicrotask(() => {
        if (id !== latestId) { reject(abortError()); return; }
        try { resolve(findMixtures(targetHex, paints, options)); } catch (err) { reject(err); }
      });
    });
  }
  return new Promise((resolve, reject) => {
    pending.set(id, { resolve, reject });
    // Paints are plain data; strip anything non-cloneable defensively.
    w.postMessage({ id, targetHex, paints: paints.map((p) => ({ ...p })), options });
  });
}
