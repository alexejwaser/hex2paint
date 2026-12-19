/**
 * The mixing moment. Dollops of each paint (sized by volume) drop into the well,
 * fold into one another under a metaball filter while their colour turns toward
 * the predicted mix, and the merged colour opens out to fill the field.
 * rAF-driven, interruptible, never blocks input. Reduced motion: a crossfade.
 */
import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import type { MixResult } from '../../types';
import { ink, mixHex } from '../lib/color';

export type PlayMode = 'full' | 'subtle' | 'live';

interface Props {
  result: MixResult | null;
  playKey: string;
  mode: PlayMode;
}

export const FULL_MS = 1250;
export const REVEAL_AT = 880;

const easeOutExpo = (t: number) => (t >= 1 ? 1 : 1 - Math.pow(2, -10 * t));
const easeInOutCubic = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const clamp01 = (t: number) => Math.min(1, Math.max(0, t));
const smooth = (a: number, b: number, t: number) => {
  const x = clamp01((t - a) / (b - a));
  return x * x * (3 - 2 * x);
};

export function prefersReducedMotion() {
  return typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export function MixStage({ result, playKey, mode: requested }: Props) {
  const filterId = useId().replace(/:/g, '');
  const field = useRef<HTMLDivElement>(null);
  const blobRefs = useRef<(SVGCircleElement | null)[]>([]);
  const reveal = useRef<SVGCircleElement>(null);
  const raf = useRef(0);
  const shown = useRef<string | null>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  const [settled, setSettled] = useState(true);

  useLayoutEffect(() => {
    const el = field.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setSize({ w: el.clientWidth, h: el.clientHeight }));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    const el = field.current;
    if (!el || !result) return;
    cancelAnimationFrame(raf.current);
    const to = result.resultHex;
    const from = shown.current;
    const blobs = blobRefs.current;
    const rv = reveal.current;
    const hideAll = () => {
      blobs.forEach((b) => b?.setAttribute('r', '0'));
      rv?.setAttribute('r', '0');
    };
    const finish = () => {
      el.style.transition = 'none';
      el.style.backgroundColor = to;
      hideAll();
      shown.current = to;
      setSettled(true);
    };

    const reduced = prefersReducedMotion();
    if (requested === 'live' || reduced || size.w === 0) {
      hideAll();
      el.style.transition = requested === 'live' ? 'background-color 90ms linear' : reduced ? 'background-color 260ms ease' : 'none';
      el.style.backgroundColor = to;
      shown.current = to;
      setSettled(true);
      return;
    }
    const mode: PlayMode = from ? requested : "full";

    const W = size.w;
    const H = size.h;
    const cx = W / 2;
    const cy = H / 2;
    const m = Math.min(W, H);
    const diag = Math.hypot(W, H) / 2 + 4;

    if (mode === 'subtle') {
      setSettled(false);
      el.style.transition = 'none';
      el.style.backgroundColor = from ?? to;
      rv?.setAttribute('fill', to);
      rv?.setAttribute('cx', String(cx));
      rv?.setAttribute('cy', String(cy));
      const t0 = performance.now();
      const D = 520;
      const tick = (now: number) => {
        const t = clamp01((now - t0) / D);
        rv?.setAttribute('r', String(easeOutExpo(t) * diag));
        if (t < 1) raf.current = requestAnimationFrame(tick);
        else finish();
      };
      raf.current = requestAnimationFrame(tick);
      return () => cancelAnimationFrame(raf.current);
    }

    // Full mix.
    setSettled(false);
    const comps = result.components.slice(0, 5);
    const n = comps.length;
    const R0 = m * 0.24;
    const Rbase = m * 0.2;
    const Rm = m * 0.22;
    const spec = comps.map((c, i) => {
      const a = -Math.PI / 2 + (i / n) * Math.PI * 2 + (n === 2 ? Math.PI / 6 : 0);
      return {
        hex: c.paint.hex,
        r: Math.max(9, Math.min(Rbase, Math.sqrt(c.weight) * Rbase * 1.25)),
        a,
        delay: i * 70,
      };
    });
    el.style.transition = 'background-color 200ms ease';
    el.style.backgroundColor = 'var(--well)';
    rv?.setAttribute('r', '0');
    rv?.setAttribute('fill', to);
    rv?.setAttribute('cx', String(cx));
    rv?.setAttribute('cy', String(cy));

    const t0 = performance.now();
    const tick = (now: number) => {
      const t = now - t0;
      const swirl = easeInOutCubic(clamp01((t - 360) / 640));
      spec.forEach((s, i) => {
        const b = blobs[i];
        if (!b) return;
        const drop = easeOutExpo(clamp01((t - s.delay) / 460));
        const angle = s.a + swirl * Math.PI * 2.2;
        const ring = R0 * (1 - swirl);
        const tx = cx + Math.cos(angle) * ring;
        const ty = cy + Math.sin(angle) * ring;
        const startY = -s.r - 16;
        const x = tx;
        const y = startY + (ty - startY) * drop;
        const r = (s.r * (0.55 + 0.45 * drop)) * (1 - swirl) + Rm * swirl;
        b.setAttribute('cx', x.toFixed(2));
        b.setAttribute('cy', y.toFixed(2));
        b.setAttribute('r', (drop > 0 ? r : 0).toFixed(2));
        b.setAttribute('fill', mixHex(s.hex, to, smooth(0.15, 0.95, swirl)));
      });
      const rp = clamp01((t - REVEAL_AT) / (FULL_MS - REVEAL_AT));
      if (rp > 0) rv?.setAttribute('r', String(Rm + (diag - Rm) * easeOutExpo(rp)));
      if (t < FULL_MS) raf.current = requestAnimationFrame(tick);
      else finish();
    };
    raf.current = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf.current);
    // playKey drives replays; result is read through it
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playKey, size.w > 0]);

  const comps = result?.components ?? [];
  const hex = result?.resultHex ?? '#888888';
  return (
    <div ref={field} className={`mix-field${settled ? ' is-settled' : ''}`}>
      <svg className="mix-field__svg" width={size.w} height={size.h} aria-hidden="true">
        <defs>
          <filter id={`goo-${filterId}`} x="-20%" y="-20%" width="140%" height="140%" colorInterpolationFilters="sRGB">
            <feGaussianBlur in="SourceGraphic" stdDeviation="9" result="blur" />
            <feColorMatrix in="blur" mode="matrix" values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 22 -9" result="goo" />
            <feComposite in="SourceGraphic" in2="goo" operator="atop" />
          </filter>
        </defs>
        <g filter={`url(#goo-${filterId})`}>
          {comps.slice(0, 5).map((c, i) => (
            <circle key={i} ref={(el) => void (blobRefs.current[i] = el)} r={0} fill={c.paint.hex} />
          ))}
        </g>
        <circle ref={reveal} r={0} />
      </svg>
      <div className="mix-field__label" style={{ color: ink(hex) }}>
        <span>Your mix</span>
        <strong className="num">{hex.toUpperCase()}</strong>
      </div>
    </div>
  );
}
