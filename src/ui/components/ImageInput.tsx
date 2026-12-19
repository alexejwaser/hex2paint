import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import {
  addPick,
  closeImage,
  newImageId,
  openNewImage,
  openSavedMix,
  pushRecent,
  setSettings,
  setTarget,
  toast,
  useStore,
  type SampleRadius,
} from '../../store';
import { loadImageFile, sampleColor } from '../../io/image';
import { ink } from '../lib/color';
import { cacheLoaded, loadCached, paletteOf, WORKING_SIZE, type CachedImage } from '../lib/imageCache';
import { SwatchStrip } from './ColorInput';
import { IconClose, IconEyedropper, IconImage, IconUpload } from './Icons';

export async function importImageFile(file: File) {
  try {
    const img = await loadImageFile(file, WORKING_SIZE, file.name);
    const id = newImageId();
    const entry = cacheLoaded(id, img);
    await openNewImage(img.blob, { name: file.name, width: img.width, height: img.height }, id);
    // Start on the image's most prominent colour so the mixer has something to show.
    const first = paletteOf(entry)[0];
    if (first) setTarget(first, { kind: 'image' });
  } catch (err) {
    toast(err instanceof Error ? err.message : 'That image could not be opened.');
  }
}

const RADII: { v: SampleRadius; label: string; title: string }[] = [
  { v: 0, label: '1 px', title: 'Single pixel' },
  { v: 1, label: '3×3', title: 'Average of 3 × 3 pixels' },
  { v: 2, label: '5×5', title: 'Average of 5 × 5 pixels' },
];

const LOUPE = 132; // css px
const LOUPE_CELLS = 11;

export function ImageInput() {
  const image = useStore((s) => s.data.image);
  const fileRef = useRef<HTMLInputElement>(null);
  const [entry, setEntry] = useState<CachedImage | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    setError(null);
    if (!image) {
      setEntry(null);
      return;
    }
    loadCached(image.imageId, image.name)
      .then((e) => live && setEntry(e))
      .catch((err) => live && setError(err instanceof Error ? err.message : String(err)));
    return () => {
      live = false;
    };
  }, [image]);

  const choose = () => fileRef.current?.click();
  const fileInput = (
    <input
      ref={fileRef}
      type="file"
      accept="image/*"
      hidden
      onChange={(e) => {
        const f = e.target.files?.[0];
        if (f) void importImageFile(f);
        e.target.value = '';
      }}
    />
  );

  if (!image) {
    return (
      <div className="image-empty">
        <div className="image-empty__inner">
          <h2 className="serif">Mix from a reference image</h2>
          <p>
            Open a photo or painting reference, then pick colours straight off it with the eyedropper. Each picked colour turns
            into a recipe, and saves into a collection for that image.
          </p>
          <div className="image-empty__actions">
            <button className="btn btn--primary" onClick={choose}>
              <IconUpload size={16} />
              Choose image
            </button>
            <span className="muted">or drop it anywhere</span>
          </div>
          <small className="muted">JPEG, PNG, WebP. The image never leaves this device.</small>
        </div>
        {fileInput}
      </div>
    );
  }

  return (
    <div className="image-input">
      {error ? (
        <div className="image-empty">
          <div className="image-empty__inner">
            <h2 className="serif">Image unavailable</h2>
            <p>{error}</p>
            <div className="image-empty__actions">
              <button className="btn btn--primary" onClick={choose}>
                Choose another image
              </button>
              <button className="btn" onClick={closeImage}>
                Close
              </button>
            </div>
          </div>
        </div>
      ) : entry ? (
        <ImageStage entry={entry} />
      ) : (
        <div className="image-stage image-stage--loading" aria-busy="true">
          <div className="skeleton" />
        </div>
      )}

      <div className="image-bar">
        <div className="image-bar__row">
          <p className="image-bar__name" title={image.name}>
            <IconImage size={15} />
            <span>{image.name}</span>
            <span className="muted num">
              {image.width}×{image.height}
            </span>
          </p>
          <div className="image-bar__actions">
            <SampleSize />
            <button className="btn btn--sm" onClick={choose}>
              <IconUpload size={15} />
              Replace
            </button>
            <button className="icon-btn icon-btn--sm" onClick={closeImage} aria-label="Close image" title="Close image">
              <IconClose size={15} />
            </button>
          </div>
        </div>
        {entry && <ImagePalette entry={entry} />}
      </div>
      {fileInput}
    </div>
  );
}

function SampleSize() {
  const radius = useStore((s) => s.data.settings.sampleRadius);
  return (
    <div className="seg seg--sm" role="radiogroup" aria-label="Eyedropper sample size">
      {RADII.map((r) => (
        <button
          key={r.v}
          role="radio"
          aria-checked={radius === r.v}
          title={r.title}
          onClick={() => setSettings({ sampleRadius: r.v })}
        >
          {r.label}
        </button>
      ))}
    </div>
  );
}

function ImagePalette({ entry }: { entry: CachedImage }) {
  const hex = useStore((s) => s.data.targetHex);
  const colors = paletteOf(entry);
  if (!colors.length) return null;
  return (
    <div className="image-palette">
      <span className="label">Dominant colours</span>
      <SwatchStrip
        label="Dominant colours in this image"
        colors={colors.map((h) => ({ hex: h }))}
        current={hex}
        onPick={(h) => {
          setTarget(h, { kind: 'image' });
          pushRecent(h);
        }}
      />
    </div>
  );
}

function ImageStage({ entry }: { entry: CachedImage }) {
  const image = useStore((s) => s.data.image)!;
  const radius = useStore((s) => s.data.settings.sampleRadius);
  const source = useStore((s) => s.session.source);
  const picks = useStore((s) => s.session.picks);
  const mixes = useStore((s) => s.data.mixes);
  const saved = useMemo(
    () => (image.collectionId ? mixes.filter((m) => m.collectionId === image.collectionId && m.imagePoint) : []),
    [mixes, image.collectionId],
  );
  const stage = useRef<HTMLDivElement>(null);
  const loupeCanvas = useRef<HTMLCanvasElement>(null);
  const [fit, setFit] = useState({ w: 0, h: 0 });
  const [hover, setHover] = useState<{ x: number; y: number; hex: string; touch: boolean } | null>(null);
  const [cursor, setCursor] = useState<{ x: number; y: number } | null>(null); // keyboard cursor, normalised
  const { canvas } = entry.img;

  useLayoutEffect(() => {
    const el = stage.current;
    if (!el) return;
    const ro = new ResizeObserver(() => {
      const r = el.getBoundingClientRect();
      const pad = 0;
      const k = Math.min((r.width - pad) / canvas.width, (r.height - pad) / canvas.height);
      setFit({ w: Math.floor(canvas.width * k), h: Math.floor(canvas.height * k) });
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [canvas]);

  const sample = useCallback(
    (nx: number, ny: number) => {
      const px = Math.min(canvas.width - 1, Math.max(0, Math.floor(nx * canvas.width)));
      const py = Math.min(canvas.height - 1, Math.max(0, Math.floor(ny * canvas.height)));
      try {
        return sampleColor(canvas, px, py, radius);
      } catch {
        return '#808080';
      }
    },
    [canvas, radius],
  );

  const drawLoupe = useCallback(
    (nx: number, ny: number, hex: string) => {
      const c = loupeCanvas.current;
      if (!c) return;
      const dpr = window.devicePixelRatio || 1;
      if (c.width !== LOUPE * dpr) {
        c.width = LOUPE * dpr;
        c.height = LOUPE * dpr;
      }
      const ctx = c.getContext('2d')!;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.imageSmoothingEnabled = false;
      const px = Math.floor(nx * canvas.width);
      const py = Math.floor(ny * canvas.height);
      const half = Math.floor(LOUPE_CELLS / 2);
      const cell = LOUPE / LOUPE_CELLS;
      ctx.fillStyle = '#000';
      ctx.fillRect(0, 0, LOUPE, LOUPE);
      ctx.drawImage(canvas, px - half, py - half, LOUPE_CELLS, LOUPE_CELLS, 0, 0, LOUPE, LOUPE);
      ctx.strokeStyle = 'rgba(0,0,0,0.12)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let i = 1; i < LOUPE_CELLS; i++) {
        ctx.moveTo(i * cell + 0.5, 0);
        ctx.lineTo(i * cell + 0.5, LOUPE);
        ctx.moveTo(0, i * cell + 0.5);
        ctx.lineTo(LOUPE, i * cell + 0.5);
      }
      ctx.stroke();
      // Sample area outline
      const span = radius * 2 + 1;
      const x0 = (half - radius) * cell;
      ctx.lineWidth = 2;
      ctx.strokeStyle = ink(hex);
      ctx.strokeRect(x0 + 1, x0 + 1, span * cell - 2, span * cell - 2);
    },
    [canvas, radius],
  );

  const norm = (e: PointerEvent) => {
    const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
    return {
      x: Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)),
      y: Math.min(1, Math.max(0, (e.clientY - r.top) / r.height)),
    };
  };

  const frame = useRef(0);
  const move = (e: PointerEvent) => {
    const { x, y } = norm(e);
    const touch = e.pointerType !== 'mouse';
    if (touch && e.buttons === 0 && e.type === 'pointermove') return;
    cancelAnimationFrame(frame.current);
    frame.current = requestAnimationFrame(() => {
      const hex = sample(x, y);
      setHover({ x, y, hex, touch });
      drawLoupe(x, y, hex);
    });
  };

  const pick = (x: number, y: number) => {
    const hex = sample(x, y);
    setTarget(hex, { kind: 'image', point: { x, y } });
    addPick({ x, y, hex });
    pushRecent(hex);
  };

  const onKey = (e: KeyboardEvent) => {
    const c = cursor ?? { x: 0.5, y: 0.5 };
    const step = (e.shiftKey ? 10 : 1) / Math.max(canvas.width, canvas.height);
    let { x, y } = c;
    if (e.key === 'ArrowLeft') x -= step;
    else if (e.key === 'ArrowRight') x += step;
    else if (e.key === 'ArrowUp') y -= step;
    else if (e.key === 'ArrowDown') y += step;
    else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      e.stopPropagation();
      pick(c.x, c.y);
      return;
    } else return;
    e.preventDefault();
    x = Math.min(1, Math.max(0, x));
    y = Math.min(1, Math.max(0, y));
    setCursor({ x, y });
    const hex = sample(x, y);
    setHover({ x, y, hex, touch: false });
    requestAnimationFrame(() => drawLoupe(x, y, hex));
  };

  const activePoint = source.kind === 'image' || source.kind === 'saved' ? source.point : undefined;
  const loupe = hover;
  // Loupe sits up-right of the pointer, flipping near edges; above the finger on touch.
  let lx = 0;
  let ly = 0;
  if (loupe) {
    const px = loupe.x * fit.w;
    const py = loupe.y * fit.h;
    const gap = loupe.touch ? 56 : 22;
    lx = px + gap;
    ly = py - gap - LOUPE;
    if (loupe.touch) lx = px - LOUPE / 2;
    if (lx + LOUPE > fit.w) lx = px - gap - LOUPE;
    if (loupe.touch) lx = Math.min(Math.max(lx, -8), fit.w - LOUPE + 8);
    if (ly < 0) ly = loupe.touch ? Math.max(py - gap - LOUPE, -LOUPE / 2) : py + gap;
  }

  return (
    <div className="image-stage" ref={stage} style={{ ['--ar' as string]: `${canvas.width} / ${canvas.height}` }}>
      <div
        className="image-frame"
        style={{ width: fit.w, height: fit.h }}
        tabIndex={0}
        role="application"
        aria-label={`Eyedropper on ${image.name}. Use the arrow keys to move, Shift for bigger steps, Enter to pick the colour.`}
        aria-describedby="eyedropper-readout"
        onPointerMove={move}
        onPointerDown={(e) => {
          (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
          move(e);
        }}
        onPointerUp={(e) => {
          const { x, y } = norm(e);
          pick(x, y);
          if (e.pointerType !== 'mouse') setHover(null);
        }}
        onPointerLeave={(e) => {
          if (e.pointerType === 'mouse') setHover(null);
        }}
        onPointerCancel={() => setHover(null)}
        onKeyDown={onKey}
        onFocus={(e) => {
          if (e.currentTarget.matches(':focus-visible')) {
            const c = cursor ?? activePoint ?? { x: 0.5, y: 0.5 };
            setCursor(c);
            const hex = sample(c.x, c.y);
            setHover({ ...c, hex, touch: false });
            requestAnimationFrame(() => drawLoupe(c.x, c.y, hex));
          }
        }}
        onBlur={() => {
          setCursor(null);
          setHover(null);
        }}
      >
        <img src={entry.url} alt="" draggable={false} />

        {saved.map((m) => (
          <button
            key={m.id}
            className={`marker marker--saved${activePoint && activePoint.x === m.imagePoint!.x && activePoint.y === m.imagePoint!.y ? ' is-active' : ''}`}
            style={{ left: `${m.imagePoint!.x * 100}%`, top: `${m.imagePoint!.y * 100}%`, ['--c' as string]: m.targetHex }}
            onPointerDown={(e) => e.stopPropagation()}
            onPointerUp={(e) => e.stopPropagation()}
            onClick={() => openSavedMix(m)}
            aria-label={`Saved mix ${m.name ?? m.targetHex.toUpperCase()}`}
            title={`Saved: ${m.name ?? m.targetHex.toUpperCase()}`}
            tabIndex={-1}
          />
        ))}
        {picks.map((p) => (
          <button
            key={p.id}
            className={`marker${activePoint && activePoint.x === p.x && activePoint.y === p.y ? ' is-active' : ''}`}
            style={{ left: `${p.x * 100}%`, top: `${p.y * 100}%`, ['--c' as string]: p.hex }}
            onPointerDown={(e) => e.stopPropagation()}
            onPointerUp={(e) => e.stopPropagation()}
            onClick={() => setTarget(p.hex, { kind: 'image', point: { x: p.x, y: p.y } })}
            aria-label={`Picked ${p.hex.toUpperCase()}`}
            title={p.hex.toUpperCase()}
            tabIndex={-1}
          />
        ))}
        {cursor && (
          <span className="kbd-cursor" style={{ left: `${cursor.x * 100}%`, top: `${cursor.y * 100}%` }} aria-hidden="true" />
        )}

        <div
          className={`loupe${loupe ? ' is-on' : ''}`}
          style={{ transform: `translate(${lx}px, ${ly}px)` }}
          aria-hidden="true"
        >
          <canvas ref={loupeCanvas} style={{ width: LOUPE, height: LOUPE }} />
          {loupe && (
            <span className="loupe__hex num" style={{ background: loupe.hex, color: ink(loupe.hex) }}>
              {loupe.hex.toUpperCase()}
            </span>
          )}
        </div>
        <p className="image-hint" aria-hidden="true">
          <IconEyedropper size={14} /> Click to pick · arrows and Enter with the keyboard
        </p>
      </div>
      <p id="eyedropper-readout" className="visually-hidden" aria-live="polite">
        {hover ? `Colour under eyedropper ${hover.hex.toUpperCase()}` : ''}
      </p>
    </div>
  );
}
