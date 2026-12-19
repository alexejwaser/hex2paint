import { useEffect, useMemo, useRef, useState } from 'react';
import type { MixResult, Palette } from '../../types';
import {
  clearViewingSaved,
  setPaletteOpen,
  setSettings,
  toast,
  useStore,
  type MaxPaints,
} from '../../store';
import type { MixState } from '../hooks/useMixture';
import { ink } from '../lib/color';
import { copyText } from '../lib/download';
import { missHint } from '../lib/hint';
import { fmtDelta, formatParts, partsWord, percent, QUALITY, recipeText } from '../lib/recipe';
import { FULL_MS, MixStage, prefersReducedMotion, REVEAL_AT, type PlayMode } from './MixStage';
import { SavePopover } from './SavePopover';
import { IconBookmark, IconCheck, IconCopy, IconPalette, IconRefresh } from './Icons';
import { chipStyle } from '../lib/tint';

interface Props {
  mix: MixState;
  palette: Palette;
}

export function MixPanel({ mix, palette }: Props) {
  const targetHex = useStore((s) => s.data.targetHex);
  const maxPaints = useStore((s) => s.data.settings.maxPaints);
  const viewingSaved = useStore((s) => s.session.viewingSaved);
  const collections = useStore((s) => s.data.collections);

  const results: MixResult[] | null = viewingSaved
    ? [viewingSaved.result]
    : mix.status === 'ready'
      ? mix.results
      : mix.status === 'loading'
        ? mix.previous
        : null;
  const resultsKey = viewingSaved ? `saved:${viewingSaved.id}` : mix.status === 'ready' ? mix.key : '';
  const [alt, setAlt] = useState(0);
  const [saveOpen, setSaveOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const [play, setPlay] = useState<{ key: string; mode: PlayMode }>({ key: '', mode: 'full' });
  const lastArrival = useRef(0);
  const settleTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Decide how to play each new result: a full mix, or live tracking while the colour is being dragged.
  useEffect(() => {
    if (!resultsKey) return;
    setAlt(0);
    const now = performance.now();
    const rapid = now - lastArrival.current < 420;
    lastArrival.current = now;
    if (settleTimer.current) clearTimeout(settleTimer.current);
    if (rapid) {
      setPlay({ key: `${resultsKey}:0`, mode: 'live' });
      settleTimer.current = setTimeout(() => setPlay({ key: `${resultsKey}:0:settle`, mode: 'full' }), 480);
    } else {
      setPlay({ key: `${resultsKey}:0`, mode: 'full' });
    }
  }, [resultsKey]);

  useEffect(() => () => void (settleTimer.current && clearTimeout(settleTimer.current)), []);

  const selectAlt = (i: number) => {
    if (!results || i >= results.length || i === alt) return;
    setAlt(i);
    setPlay({ key: `${resultsKey}:${i}`, mode: 'subtle' });
  };

  const result = results?.[Math.min(alt, (results?.length ?? 1) - 1)] ?? null;

  const copy = async () => {
    if (!result) return;
    const ok = await copyText(recipeText(result, palette.name));
    if (ok) {
      setCopied(true);
      setTimeout(() => setCopied(false), 1400);
    } else toast('Couldn’t copy to the clipboard.');
  };

  // Commands from global shortcuts.
  const handlers = useRef({ copy, selectAlt, open: () => setSaveOpen(true) });
  handlers.current = { copy, selectAlt, open: () => result && setSaveOpen(true) };
  useEffect(() => {
    const on = (e: Event) => {
      const cmd = (e as CustomEvent<string>).detail;
      if (cmd === 'save') handlers.current.open();
      else if (cmd === 'copy') void handlers.current.copy();
      else if (cmd.startsWith('alt-')) handlers.current.selectAlt(Number(cmd.slice(4)) - 1);
    };
    window.addEventListener('h2p:cmd', on);
    return () => window.removeEventListener('h2p:cmd', on);
  }, []);

  const isFull = play.mode === 'full' && !prefersReducedMotion();
  const savedIn = viewingSaved ? collections.find((c) => c.id === viewingSaved.collectionId) : undefined;
  const hint = useMemo(() => (result ? missHint(result, palette.paints) : null), [result, palette.paints]);

  if (mix.status === 'empty-palette' && !viewingSaved) {
    return (
      <div className="mix mix--empty">
        <div className="empty">
          <h3>Your palette is empty</h3>
          <p>
            Add the paints you actually own, and hex2paint will work out how to mix any colour from them. Two or three paints
            plus a white is enough to start.
          </p>
          <button className="btn btn--primary" onClick={() => setPaletteOpen(true)}>
            <IconPalette size={16} />
            Add paints
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className={`mix${mix.status === 'loading' ? ' is-loading' : ''}`}>
      {viewingSaved && (
        <div className="saved-banner">
          <span>
            Saved in <strong>{savedIn?.name ?? 'a collection'}</strong>
            <span className="muted"> · {new Date(viewingSaved.createdAt).toLocaleDateString()}</span>
          </span>
          <button className="btn btn--sm" onClick={clearViewingSaved} title="Mix this colour again from your current palette">
            <IconRefresh size={15} />
            Remix with {palette.name}
          </button>
        </div>
      )}

      <div className="compare">
        <div className="compare__target" style={{ background: targetHex, color: ink(targetHex) }}>
          <span>Target</span>
          <strong className="num">{targetHex.toUpperCase()}</strong>
        </div>
        {result ? (
          <MixStage result={result} playKey={play.key} mode={play.mode} />
        ) : (
          <div className="mix-field mix-field--pending">
            <div className="skeleton" />
          </div>
        )}
      </div>

      {mix.status === 'error' && !viewingSaved ? (
        <div className="mix-error" role="alert">
          <h3 className="serif">Couldn’t mix this colour</h3>
          <p className="muted">{mix.message}</p>
        </div>
      ) : result ? (
        <>
          <div className="verdict" key={`v-${play.key}`} data-full={isFull || undefined}>
            <div className="verdict__head">
              <h2 className="verdict__label serif">{QUALITY[result.quality].label}</h2>
              <p className="verdict__delta" title="CIEDE2000 colour difference. Under 2 is invisible to most people.">
                <span className="muted">ΔE</span>
                <CountUp value={result.deltaE} playKey={play.key} delay={isFull ? REVEAL_AT : 0} />
              </p>
            </div>
            <p className="verdict__line">{QUALITY[result.quality].line}</p>
            {hint && (
              <p className="verdict__hint">
                {hint.text}
                {hint.suggestion && (
                  <>
                    {' '}
                    <span className="hint-paint">
                      <span className="chip" style={{ ['--c' as string]: hint.suggestion.hex, ['--size' as string]: '12px' }} />
                      Try adding {hint.suggestion.name}.
                    </span>
                  </>
                )}
              </p>
            )}
          </div>

          <Recipe result={result} playKey={play.key} full={isFull} />

          {results && results.length > 1 && (
            <div className="alts">
              <span className="label" id="alts-label">
                Alternatives
              </span>
              <div className="alts__list" role="tablist" aria-labelledby="alts-label">
                {results.map((r, i) => (
                  <button
                    key={i}
                    role="tab"
                    aria-selected={i === alt}
                    className="alt"
                    onClick={() => selectAlt(i)}
                    title={`Alternative ${i + 1} (${i + 1})`}
                  >
                    <span className="alt__swatch" style={{ background: r.resultHex }} aria-hidden="true" />
                    <span className="alt__text">
                      <span>
                        {r.components.length} {r.components.length === 1 ? 'paint' : 'paints'}
                      </span>
                      <span className="muted num">ΔE {fmtDelta(r.deltaE)}</span>
                    </span>
                    <kbd aria-hidden="true">{i + 1}</kbd>
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="actions">
            <div className="actions__main">
              <div className="save-anchor">
                <button
                  className="btn btn--primary"
                  onClick={() => setSaveOpen((o) => !o)}
                  aria-expanded={saveOpen}
                  aria-haspopup="dialog"
                >
                  <IconBookmark size={16} />
                  Save mix
                  <kbd aria-hidden="true">S</kbd>
                </button>
                {saveOpen && <SavePopover result={result} onClose={() => setSaveOpen(false)} />}
              </div>
              <button className="btn" onClick={copy} aria-live="polite">
                {copied ? <IconCheck size={16} /> : <IconCopy size={16} />}
                {copied ? 'Copied' : 'Copy recipe'}
                <kbd aria-hidden="true">C</kbd>
              </button>
            </div>
            {!viewingSaved && (
              <div className="max-paints">
                <span className="label">Max paints</span>
                <span className="seg seg--sm" role="radiogroup" aria-label="Maximum paints per mixture">
                  {([2, 3, 4] as MaxPaints[]).map((n) => (
                    <button key={n} role="radio" aria-checked={maxPaints === n} onClick={() => setSettings({ maxPaints: n })}>
                      {n}
                    </button>
                  ))}
                </span>
              </div>
            )}
          </div>
        </>
      ) : (
        <div className="mix-skeleton" aria-busy="true" aria-label="Mixing">
          <div className="skeleton skeleton--line" style={{ width: '40%', height: 34 }} />
          <div className="skeleton skeleton--line" style={{ width: '70%' }} />
          <div className="skeleton skeleton--line" style={{ height: 10, marginTop: 20 }} />
          <div className="skeleton skeleton--line" style={{ height: 44 }} />
          <div className="skeleton skeleton--line" style={{ height: 44 }} />
        </div>
      )}

      <PaletteFooter palette={palette} />
    </div>
  );
}

function Recipe({ result, playKey, full }: { result: MixResult; playKey: string; full: boolean }) {
  const delays = result.components.map((_, i) => (full ? i * 70 : 0));
  return (
    <div className="recipe" key={playKey} data-full={full || undefined}>
      <div className="recipe__bar" role="img" aria-label={result.components.map((c) => `${percent(c.weight)} ${c.paint.name}`).join(', ')}>
        {result.components.map((c, i) => (
          <span
            key={c.paint.id}
            style={{ flexGrow: c.weight, background: c.paint.hex, animationDelay: `${delays[i] + 120}ms` }}
            title={`${c.paint.name} ${percent(c.weight)}`}
          />
        ))}
      </div>
      <ol className="recipe__list">
        {result.components.map((c, i) => (
          <li key={c.paint.id} style={{ animationDelay: `${delays[i] + 160}ms` }}>
            <span className="chip chip--split" style={chipStyle(c.paint, '30px')} aria-hidden="true" />
            <span className="recipe__parts serif num" aria-label={`${c.parts} ${partsWord(c.parts)}`}>
              {formatParts(c.parts)}
            </span>
            <span className="recipe__unit muted">{partsWord(c.parts)}</span>
            <span className="recipe__name">
              <span>{c.paint.name}</span>
              <small className="muted">
                {[c.paint.pigments?.join(' + '), c.paint.opacity].filter(Boolean).join(' · ') || (c.paint.custom ? 'Custom paint' : '')}
              </small>
            </span>
            <span className="recipe__pct num muted">{percent(c.weight)}</span>
          </li>
        ))}
      </ol>
    </div>
  );
}

function CountUp({ value, playKey, delay }: { value: number; playKey: string; delay: number }) {
  const [v, setV] = useState(value);
  useEffect(() => {
    if (prefersReducedMotion() || delay === 0) {
      setV(value);
      return;
    }
    let raf = 0;
    setV(0);
    const t0 = performance.now() + delay;
    const D = Math.min(520, FULL_MS - REVEAL_AT + 200);
    const tick = (now: number) => {
      const t = Math.min(1, Math.max(0, (now - t0) / D));
      setV(value * (1 - Math.pow(1 - t, 3)));
      if (t < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playKey]);
  return <strong className="serif num">{fmtDelta(v)}</strong>;
}

function PaletteFooter({ palette }: { palette: Palette }) {
  return (
    <button className="palette-footer" onClick={() => setPaletteOpen(true)} aria-label={`Mixing from ${palette.name}. Edit palette`}>
      <span className="palette-footer__text">
        <span className="muted">Mixing from</span> <strong>{palette.name}</strong>
        <span className="muted num"> · {palette.paints.length} paints · Acrylic</span>
      </span>
      <span className="palette-footer__chips" aria-hidden="true">
        {palette.paints.map((p) => (
          <span key={p.id} className="chip" style={{ ['--c' as string]: p.hex, ['--size' as string]: '18px' }} title={p.name} />
        ))}
      </span>
      <span className="palette-footer__edit">Edit</span>
    </button>
  );
}
