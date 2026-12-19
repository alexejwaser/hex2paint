import { useEffect, useRef, useState } from 'react';
import type { MixResult, Paint } from '../../types';
import { findMixes, isAbort } from '../lib/engine';

export type MixState =
  | { status: 'idle' }
  | { status: 'empty-palette' }
  | { status: 'loading'; previous: MixResult[] | null }
  | { status: 'ready'; results: MixResult[]; key: string }
  | { status: 'error'; message: string };

/** Debounced, cancel-safe mixture computation for the current target. */
export function useMixture(targetHex: string, paints: Paint[], maxPaints: number, enabled = true): MixState {
  const [state, setState] = useState<MixState>({ status: 'idle' });
  const reqId = useRef(0);
  const last = useRef<MixResult[] | null>(null);
  const paintKey = paints.map((p) => `${p.id}:${p.hex}:${p.tintingStrength}`).join('|');

  useEffect(() => {
    if (!enabled) return;
    if (paints.length === 0) {
      setState({ status: 'empty-palette' });
      return;
    }
    const id = ++reqId.current;
    const key = `${targetHex}|${maxPaints}|${paintKey}`;
    // Only show a loading state if the engine takes a moment.
    const slow = setTimeout(() => {
      if (id === reqId.current) setState({ status: 'loading', previous: last.current });
    }, 160);
    const debounce = setTimeout(() => {
      findMixes(targetHex, paints, { maxPaints, alternatives: 3 })
        .then((results) => {
          if (id !== reqId.current) return;
          clearTimeout(slow);
          last.current = results;
          if (results.length === 0) setState({ status: 'error', message: 'No mixture found for this colour.' });
          else setState({ status: 'ready', results, key });
        })
        .catch((e) => {
          if (isAbort(e) || id !== reqId.current) return;
          clearTimeout(slow);
          setState({ status: 'error', message: e instanceof Error ? e.message : String(e) });
        });
    }, 40);
    return () => {
      clearTimeout(debounce);
      clearTimeout(slow);
    };
    // paints is tracked through paintKey
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [targetHex, maxPaints, paintKey, enabled]);

  return state;
}
