import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { hexToHsv, hsvToHex } from '../lib/color';

interface Props {
  hex: string;
  onChange: (hex: string) => void;
  onCommit?: (hex: string) => void;
}

/** Saturation/brightness plane + hue rail. Keeps hue stable through greys. */
export function ColorPicker({ hex, onChange, onCommit }: Props) {
  const [hsv, setHsv] = useState<[number, number, number]>(() => hexToHsv(hex));
  const plane = useRef<HTMLDivElement>(null);
  const rail = useRef<HTMLDivElement>(null);
  const frame = useRef(0);

  // Sync from outside unless the change came from us.
  useEffect(() => {
    if (hsvToHex(...hsv).toLowerCase() === hex.toLowerCase()) return;
    const [h, s, v] = hexToHsv(hex);
    setHsv(([ph]) => [s === 0 || v === 0 ? ph : h, s, v]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hex]);

  const emit = (next: [number, number, number]) => {
    setHsv(next);
    cancelAnimationFrame(frame.current);
    frame.current = requestAnimationFrame(() => onChange(hsvToHex(...next)));
  };

  const fromPlane = (e: PointerEvent) => {
    const r = plane.current!.getBoundingClientRect();
    const s = Math.min(1, Math.max(0, (e.clientX - r.left) / r.width));
    const v = 1 - Math.min(1, Math.max(0, (e.clientY - r.top) / r.height));
    emit([hsv[0], s, v]);
  };
  const fromRail = (e: PointerEvent) => {
    const r = rail.current!.getBoundingClientRect();
    const h = Math.min(359.9, Math.max(0, ((e.clientX - r.left) / r.width) * 360));
    emit([h, hsv[1], hsv[2]]);
  };

  const drag = (fn: (e: PointerEvent) => void) => ({
    onPointerDown: (e: PointerEvent) => {
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
      fn(e);
    },
    onPointerMove: (e: PointerEvent) => {
      if ((e.currentTarget as HTMLElement).hasPointerCapture(e.pointerId)) fn(e);
    },
    onPointerUp: () => onCommit?.(hsvToHex(...hsv)),
  });

  const planeKey = (e: KeyboardEvent) => {
    const step = e.shiftKey ? 0.1 : 0.01;
    let [h, s, v] = hsv;
    if (e.key === 'ArrowRight') s += step;
    else if (e.key === 'ArrowLeft') s -= step;
    else if (e.key === 'ArrowUp') v += step;
    else if (e.key === 'ArrowDown') v -= step;
    else return;
    e.preventDefault();
    s = Math.min(1, Math.max(0, s));
    v = Math.min(1, Math.max(0, v));
    emit([h, s, v]);
  };
  const railKey = (e: KeyboardEvent) => {
    const step = e.shiftKey ? 10 : 1;
    let h = hsv[0];
    if (e.key === 'ArrowRight' || e.key === 'ArrowUp') h += step;
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') h -= step;
    else return;
    e.preventDefault();
    emit([(h + 360) % 360, hsv[1], hsv[2]]);
  };

  const [h, s, v] = hsv;
  const pure = hsvToHex(h, 1, 1);
  const current = hsvToHex(h, s, v);

  return (
    <div className="picker">
      <div
        ref={plane}
        className="picker__plane"
        style={{ background: `linear-gradient(to top, #000, transparent), linear-gradient(to right, #fff, ${pure})` }}
        role="slider"
        tabIndex={0}
        aria-label="Saturation and brightness"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(s * 100)}
        aria-valuetext={`Saturation ${Math.round(s * 100)}%, brightness ${Math.round(v * 100)}%`}
        onKeyDown={planeKey}
        onKeyUp={(e) => e.key.startsWith('Arrow') && onCommit?.(current)}
        {...drag(fromPlane)}
      >
        <span className="picker__thumb" style={{ left: `${s * 100}%`, top: `${(1 - v) * 100}%`, background: current }} />
      </div>
      <div
        ref={rail}
        className="picker__rail"
        role="slider"
        tabIndex={0}
        aria-label="Hue"
        aria-valuemin={0}
        aria-valuemax={360}
        aria-valuenow={Math.round(h)}
        aria-valuetext={`Hue ${Math.round(h)}°`}
        onKeyDown={railKey}
        onKeyUp={(e) => e.key.startsWith('Arrow') && onCommit?.(current)}
        {...drag(fromRail)}
      >
        <span className="picker__thumb picker__thumb--rail" style={{ left: `${(h / 360) * 100}%`, background: pure }} />
      </div>
    </div>
  );
}
