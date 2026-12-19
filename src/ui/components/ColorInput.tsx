import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { pushRecent, setSwatches, setTarget, toast, useStore } from '../../store';
import { parseSwatchFile } from '../../io/swatches';
import { formats, ink, parse } from '../lib/color';
import { copyText } from '../lib/download';
import { ColorPicker } from './ColorPicker';
import { IconClose, IconUpload } from './Icons';

const FORMAT_LABEL: Record<string, string> = {
  hex: 'HEX',
  rgb: 'RGB',
  hsl: 'HSL',
  hsb: 'HSB',
  hsv: 'HSB',
  cmyk: 'CMYK',
  lab: 'LAB',
  lch: 'LCH',
  oklch: 'OKLCH',
  oklab: 'OKLAB',
  named: 'CSS name',
};

export function TargetField({ hex, caption }: { hex: string; caption?: string }) {
  const f = formats(hex);
  const fg = ink(hex);
  const rows: [string, string][] = [
    ['RGB', f.rgb],
    ['HSL', f.hsl],
    ['CMYK', f.cmyk],
    ['LAB', f.lab],
  ].filter(([, v]) => !!v) as [string, string][];

  return (
    <div className="target-field" style={{ background: hex, color: fg }}>
      {caption && <p className="target-field__caption">{caption}</p>}
      <div className="target-field__body">
        <button
          className="target-field__hex serif num"
          onClick={async () => {
            if (await copyText(hex.toUpperCase())) toast(`Copied ${hex.toUpperCase()}`);
          }}
          title="Copy hex"
          aria-label={`Target colour ${hex.toUpperCase()}. Copy`}
        >
          {hex.toUpperCase()}
        </button>
        <dl className="target-field__formats">
          {rows.map(([k, v]) => (
            <div key={k}>
              <dt>{k}</dt>
              <dd>
                <button
                  className="num"
                  onClick={async () => {
                    if (await copyText(v)) toast(`Copied ${v}`);
                  }}
                  title={`Copy ${k}`}
                >
                  {v.replace(/^[a-z]+\(|\)$/gi, '')}
                </button>
              </dd>
            </div>
          ))}
        </dl>
      </div>
    </div>
  );
}

export function ColorInput() {
  const hex = useStore((s) => s.data.targetHex);
  const source = useStore((s) => s.session.source);
  const swatches = useStore((s) => s.session.swatches);
  const recents = useStore((s) => s.data.recents);
  const [text, setText] = useState(hex.toUpperCase());
  const [detected, setDetected] = useState<string | null>('hex');
  const [invalid, setInvalid] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  // Mirror external changes (picker, swatches) into the text field when it isn't being edited.
  useEffect(() => {
    if (document.activeElement !== inputRef.current) {
      setText(hex.toUpperCase());
      setDetected('hex');
      setInvalid(false);
    }
  }, [hex]);

  useEffect(() => {
    const focus = () => {
      inputRef.current?.focus();
      inputRef.current?.select();
    };
    window.addEventListener('h2p:focus-input', focus);
    return () => window.removeEventListener('h2p:focus-input', focus);
  }, []);

  const onText = (v: string) => {
    setText(v);
    const p = parse(v);
    if (p) {
      setDetected(p.format ?? null);
      setInvalid(false);
      setTarget(p.hex);
    } else {
      setDetected(null);
    }
  };

  const commit = () => {
    const p = parse(text);
    if (p) {
      pushRecent(p.hex);
      setInvalid(false);
    } else if (text.trim()) {
      setInvalid(true);
    }
  };

  const onKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      commit();
    } else if (e.key === 'Escape') {
      setText(hex.toUpperCase());
      setInvalid(false);
      inputRef.current?.blur();
    }
  };

  const importFile = async (file: File) => {
    try {
      const colors = await parseSwatchFile(file);
      if (!colors.length) throw new Error('No colours found in that file.');
      setSwatches({ fileName: file.name, colors });
      setTarget(colors[0].hex, { kind: 'swatch', name: colors[0].name });
      pushRecent(colors[0].hex);
    } catch (err) {
      toast(`Couldn’t read ${file.name}. ${err instanceof Error ? err.message : ''}`.trim());
    }
  };

  const strip = swatches?.colors ?? recents.map((h) => ({ hex: h, name: undefined as string | undefined }));

  return (
    <div className="color-input">
      <TargetField
        hex={hex}
        caption={
          source.kind === 'swatch' && swatches
            ? `${source.name ? `${source.name} · ` : ''}${swatches.fileName}`
            : source.kind === 'saved'
              ? 'Saved mix'
              : undefined
        }
      />

      <div className="dock">
        <div className="dock__picker">
          <ColorPicker hex={hex} onChange={(h) => setTarget(h)} onCommit={(h) => pushRecent(h)} />
        </div>

        <div className="dock__main">
          <label className="field color-text">
            <span>
              Colour value
              <kbd aria-hidden="true">/</kbd>
            </span>
            <div className="color-text__row">
              <input
                ref={inputRef}
                className="input input--lg num"
                value={text}
                onChange={(e) => onText(e.target.value)}
                onKeyDown={onKey}
                onBlur={commit}
                spellCheck={false}
                autoComplete="off"
                autoCapitalize="off"
                placeholder="#B5651D, rgb(181 101 29), oklch(…), sienna"
                aria-invalid={invalid}
                aria-describedby="color-text-help"
              />
              <span className="color-text__format" aria-live="polite">
                {detected ? (FORMAT_LABEL[detected] ?? detected.toUpperCase()) : text.trim() ? '…' : ''}
              </span>
            </div>
            <small id="color-text-help" className={invalid ? 'color-text__err' : 'muted'}>
              {invalid
                ? 'Not a colour format I recognise. Try #RRGGBB, rgb(), hsl(), cmyk(), lab(), oklch() or a CSS name.'
                : 'Hex, RGB, HSL, HSB, CMYK, Lab, OKLCH or a CSS colour name.'}
            </small>
          </label>

          <div className="strip-block">
            <div className="strip-block__head">
              <span className="label">
                {swatches ? (
                  <>
                    {swatches.fileName} <span className="muted num">· {swatches.colors.length}</span>
                  </>
                ) : recents.length ? (
                  'Recent'
                ) : (
                  'Swatches'
                )}
              </span>
              <div className="strip-block__actions">
                {swatches && (
                  <button className="icon-btn icon-btn--sm" onClick={() => setSwatches(null)} aria-label="Close swatch file">
                    <IconClose size={15} />
                  </button>
                )}
                <button className="btn btn--sm" onClick={() => fileRef.current?.click()}>
                  <IconUpload size={15} />
                  Import swatches
                </button>
                <input
                  ref={fileRef}
                  type="file"
                  hidden
                  accept=".ase,.aco,.gpl,.txt,.json,.css,.csv,.hex,text/plain,application/json,text/css"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) void importFile(f);
                    e.target.value = '';
                  }}
                />
              </div>
            </div>
            {strip.length > 0 ? (
              <SwatchStrip
                colors={strip}
                current={hex}
                onPick={(h, name) => {
                  setTarget(h, swatches ? { kind: 'swatch', name } : { kind: 'manual' });
                }}
              />
            ) : (
              <p className="strip-empty muted">
                Load an Adobe .ase, Photoshop .aco, GIMP .gpl, or any text, JSON or CSS file with colours in it. Its swatches
                appear here to click through.
              </p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

export function SwatchStrip({
  colors,
  current,
  onPick,
  label = 'Swatches',
}: {
  colors: { hex: string; name?: string }[];
  current: string;
  onPick: (hex: string, name?: string) => void;
  label?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) return;
    const btns = Array.from(ref.current?.querySelectorAll<HTMLButtonElement>('button') ?? []);
    const i = btns.indexOf(document.activeElement as HTMLButtonElement);
    let n = i;
    if (e.key === 'ArrowRight') n = Math.min(btns.length - 1, i + 1);
    if (e.key === 'ArrowLeft') n = Math.max(0, i - 1);
    if (e.key === 'Home') n = 0;
    if (e.key === 'End') n = btns.length - 1;
    if (n !== i && btns[n]) {
      e.preventDefault();
      btns[n].focus();
      btns[n].click();
    }
  };
  return (
    <div className="strip" ref={ref} role="group" aria-label={label} onKeyDown={onKey}>
      {colors.map((c, i) => {
        const active = c.hex.toLowerCase() === current.toLowerCase();
        return (
          <button
            key={`${c.hex}-${i}`}
            className="strip__sw"
            style={{ background: c.hex, color: ink(c.hex) }}
            aria-pressed={active}
            aria-label={`${c.name ? `${c.name}, ` : ''}${c.hex.toUpperCase()}`}
            title={`${c.name ? `${c.name} · ` : ''}${c.hex.toUpperCase()}`}
            onClick={() => onPick(c.hex, c.name)}
          >
            <span className="strip__hex num">{c.hex.replace('#', '').toUpperCase()}</span>
          </button>
        );
      })}
    </div>
  );
}
