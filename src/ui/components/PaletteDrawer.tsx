import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import type { Opacity, Paint } from '../../types';
import {
  activePalette,
  addPaint,
  createPalette,
  deletePalette,
  getLibrary,
  getPresets,
  newCustomPaintId,
  paintsFromIds,
  removePaint,
  renamePalette,
  setActivePalette,
  setPaletteOpen,
  toast,
  useStore,
} from '../../store';
import { normalizeHex, parse } from '../lib/color';
import { IconCheck, IconClose, IconPencil, IconPlus, IconSearch, IconTrash } from './Icons';

const STRENGTHS: { label: string; value: number }[] = [
  { label: 'Low', value: 0.6 },
  { label: 'Medium', value: 1 },
  { label: 'High', value: 2 },
  { label: 'Very high', value: 4 },
];
const OPACITIES: Opacity[] = ['opaque', 'semi-opaque', 'semi-transparent', 'transparent'];

function strengthLabel(v: number) {
  if (v >= 3) return 'very strong';
  if (v >= 1.5) return 'strong';
  if (v >= 0.8) return 'medium';
  return 'weak';
}

function paintMeta(p: Paint) {
  return [p.pigments?.join(' + '), p.opacity, `${strengthLabel(p.tintingStrength)} tint`].filter(Boolean).join(' · ');
}

export function PaletteDrawer() {
  const open = useStore((s) => s.session.paletteOpen);
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      id="palette-drawer"
      className="sheet"
      aria-labelledby="palette-title"
      onClose={() => setPaletteOpen(false)}
      onClick={(e) => {
        if (e.target === e.currentTarget) setPaletteOpen(false);
      }}
    >
      {open && <PaletteEditor />}
    </dialog>
  );
}

function PaletteEditor() {
  const palettes = useStore((s) => s.data.palettes);
  const palette = useStore((s) => activePalette(s));
  const isStarter = useStore((s) => s.data.starterPaletteId === palette.id);
  const [renaming, setRenaming] = useState(false);
  const [tab, setTab] = useState<'library' | 'custom' | 'presets'>('library');

  return (
    <div className="sheet__inner">
      <header className="sheet__head">
        <h2 id="palette-title" className="serif">
          Your paints
        </h2>
        <button className="icon-btn" onClick={() => setPaletteOpen(false)} aria-label="Close palette">
          <IconClose />
        </button>
      </header>

      <div className="sheet__body">
        <div className="pal-switch">
          {renaming ? (
            <RenameField
              initial={palette.name}
              onDone={(v) => {
                if (v !== null) renamePalette(palette.id, v);
                setRenaming(false);
              }}
            />
          ) : (
            <label className="pal-switch__select">
              <span className="visually-hidden">Active palette</span>
              <select className="input" value={palette.id} onChange={(e) => setActivePalette(e.target.value)}>
                {palettes.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({p.paints.length})
                  </option>
                ))}
              </select>
            </label>
          )}
          {!renaming && (
            <>
              <button className="icon-btn" onClick={() => setRenaming(true)} aria-label="Rename palette" title="Rename">
                <IconPencil />
              </button>
              <button
                className="icon-btn"
                onClick={() => {
                  createPalette(`Palette ${palettes.length + 1}`);
                  setRenaming(true);
                }}
                aria-label="New empty palette"
                title="New palette"
              >
                <IconPlus />
              </button>
              <button
                className="icon-btn"
                onClick={() => {
                  if (confirm(`Delete “${palette.name}”? Saved mixes keep their recipes.`)) deletePalette(palette.id);
                }}
                aria-label="Delete palette"
                title="Delete palette"
              >
                <IconTrash />
              </button>
            </>
          )}
        </div>

        <div className="medium-row">
          <span className="label">Medium</span>
          <div className="seg seg--sm" role="radiogroup" aria-label="Paint medium">
            <button role="radio" aria-checked="true">
              Acrylic
            </button>
            <button role="radio" aria-checked="false" disabled title="Oil paint support is coming">
              Oil · soon
            </button>
          </div>
        </div>

        {isStarter && (
          <p className="note">
            A starter set of common acrylics to get you going. Remove the tubes you don’t own and add the ones you do; every
            recipe is worked out from this list.
          </p>
        )}

        <ul className="paint-list" aria-label={`Paints in ${palette.name}`}>
          {palette.paints.length === 0 && (
            <li className="paint-list__empty muted">No paints yet. Add the tubes you own from the library below.</li>
          )}
          {palette.paints.map((p) => (
            <li key={p.id} className="paint-row">
              <span className="chip" style={{ ['--c' as string]: p.hex, ['--size' as string]: '28px' }} aria-hidden="true" />
              <span className="paint-row__text">
                <span>
                  {p.name}
                  {p.custom && <span className="badge">Custom</span>}
                </span>
                <small className="muted">{paintMeta(p)}</small>
              </span>
              <button
                className="icon-btn icon-btn--sm paint-row__remove"
                onClick={() => removePaint(palette.id, p.id)}
                aria-label={`Remove ${p.name}`}
                title="Remove"
              >
                <IconClose size={15} />
              </button>
            </li>
          ))}
        </ul>

        <section className="add-paints" aria-label="Add paints">
          <div className="seg" role="tablist" aria-label="Add paints from">
            <button role="tab" aria-selected={tab === 'library'} onClick={() => setTab('library')}>
              Library
            </button>
            <button role="tab" aria-selected={tab === 'custom'} onClick={() => setTab('custom')}>
              Custom paint
            </button>
            <button role="tab" aria-selected={tab === 'presets'} onClick={() => setTab('presets')}>
              Presets
            </button>
          </div>
          {tab === 'library' && <LibraryPicker paletteId={palette.id} owned={palette.paints} />}
          {tab === 'custom' && <CustomPaintForm paletteId={palette.id} />}
          {tab === 'presets' && <Presets />}
        </section>
      </div>
    </div>
  );
}

function RenameField({ initial, onDone }: { initial: string; onDone: (v: string | null) => void }) {
  const [v, setV] = useState(initial);
  return (
    <form
      className="rename"
      onSubmit={(e) => {
        e.preventDefault();
        onDone(v);
      }}
    >
      <input
        className="input"
        autoFocus
        value={v}
        onChange={(e) => setV(e.target.value)}
        onFocus={(e) => e.target.select()}
        onKeyDown={(e) => {
          if (e.key === 'Escape') {
            e.preventDefault();
            e.stopPropagation();
            onDone(null);
          }
        }}
        onBlur={() => onDone(v)}
        aria-label="Palette name"
      />
      <button className="icon-btn" type="submit" aria-label="Save name">
        <IconCheck />
      </button>
    </form>
  );
}

function LibraryPicker({ paletteId, owned }: { paletteId: string; owned: Paint[] }) {
  const [q, setQ] = useState('');
  const lib = getLibrary();
  const ownedIds = new Set(owned.map((p) => p.id));
  const list = useMemo(() => {
    const s = q.trim().toLowerCase();
    if (!s) return lib;
    return lib.filter(
      (p) =>
        p.name.toLowerCase().includes(s) ||
        p.pigments?.some((g) => g.toLowerCase().replace(/\s/g, '').includes(s.replace(/\s/g, ''))) ||
        p.brand?.toLowerCase().includes(s),
    );
  }, [q, lib]);

  if (lib.length === 0) {
    return <p className="muted lib-empty">The paint library isn’t available right now. You can still add custom paints.</p>;
  }

  return (
    <div className="lib-picker">
      <label className="search">
        <IconSearch size={16} />
        <input
          className="input"
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Search by name or pigment, e.g. ochre or PB29"
          aria-label="Search paint library"
        />
      </label>
      <ul className="lib-list">
        {list.map((p) => {
          const has = ownedIds.has(p.id);
          return (
            <li key={p.id}>
              <button
                className="lib-item"
                onClick={() => (has ? removePaint(paletteId, p.id) : addPaint(paletteId, p))}
                aria-pressed={has}
                aria-label={`${has ? 'Remove' : 'Add'} ${p.name}`}
              >
                <span className="chip" style={{ ['--c' as string]: p.hex, ['--size' as string]: '24px' }} aria-hidden="true" />
                <span className="lib-item__text">
                  <span>{p.name}</span>
                  <small className="muted">{paintMeta(p)}</small>
                </span>
                <span className="lib-item__state" aria-hidden="true">
                  {has ? <IconCheck size={16} /> : <IconPlus size={16} />}
                </span>
              </button>
            </li>
          );
        })}
        {list.length === 0 && (
          <li className="muted lib-empty">
            Nothing matches “{q}”. Add it as a custom paint instead.
          </li>
        )}
      </ul>
    </div>
  );
}

function CustomPaintForm({ paletteId }: { paletteId: string }) {
  const [name, setName] = useState('');
  const [hexText, setHexText] = useState('#8a5a3c');
  const [strength, setStrength] = useState(1);
  const [opacity, setOpacity] = useState<Opacity>('semi-opaque');
  const [err, setErr] = useState<string | null>(null);
  const parsed = parse(hexText);
  const hex = parsed?.hex ?? '#8a5a3c';

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return setErr('Give the paint a name, as it reads on the tube.');
    if (!parsed) return setErr('That colour value isn’t recognised.');
    addPaint(paletteId, {
      id: newCustomPaintId(),
      name: name.trim(),
      hex: parsed.hex,
      tintingStrength: strength,
      opacity,
      medium: 'acrylic',
      custom: true,
    });
    toast(`Added ${name.trim()}`);
    setName('');
    setErr(null);
  };

  return (
    <form className="custom-form" onSubmit={submit} noValidate>
      <p className="muted">
        For a tube that isn’t in the library. Paint a thick swatch, let it dry, and match its colour on screen as closely as
        you can.
      </p>
      <label className="field">
        <span>Name</span>
        <input className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Golden Transparent Red Oxide" />
      </label>
      <div className="field">
        <span>Colour straight from the tube</span>
        <div className="custom-form__color">
          <input
            type="color"
            value={normalizeHex(hex)}
            onChange={(e) => setHexText(e.target.value)}
            aria-label="Pick paint colour"
          />
          <input
            className="input num"
            value={hexText}
            onChange={(e) => setHexText(e.target.value)}
            aria-label="Paint colour value"
            aria-invalid={!parsed}
          />
        </div>
      </div>
      <div className="custom-form__row">
        <label className="field">
          <span>Tinting strength</span>
          <select className="input" value={strength} onChange={(e) => setStrength(Number(e.target.value))}>
            {STRENGTHS.map((s) => (
              <option key={s.value} value={s.value}>
                {s.label}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          <span>Opacity</span>
          <select className="input" value={opacity} onChange={(e) => setOpacity(e.target.value as Opacity)}>
            {OPACITIES.map((o) => (
              <option key={o} value={o}>
                {o[0].toUpperCase() + o.slice(1)}
              </option>
            ))}
          </select>
        </label>
      </div>
      <small className="muted">
        Tinting strength: how far a little of it goes in white. Phthalos and quinacridones are very high, earths medium, zinc
        white low.
      </small>
      {err && (
        <p className="form-err" role="alert">
          {err}
        </p>
      )}
      <button type="submit" className="btn btn--primary">
        <IconPlus size={16} />
        Add to palette
      </button>
    </form>
  );
}

function Presets() {
  const presets = getPresets();
  if (presets.length === 0) return <p className="muted lib-empty">No presets available.</p>;
  return (
    <ul className="presets">
      {presets.map((p) => {
        const paints = paintsFromIds(p.paintIds);
        return (
          <li key={p.id}>
            <button
              className="preset"
              onClick={() => {
                createPalette(p.name, paints);
                toast(`Created “${p.name}” with ${paints.length} paints`);
              }}
            >
              <span className="preset__head">
                <span className="preset__name">{p.name}</span>
                <span className="muted num">{paints.length} paints</span>
              </span>
              {p.description && <small className="muted">{p.description}</small>}
              <span className="preset__chips" aria-hidden="true">
                {paints.map((x) => (
                  <span key={x.id} className="chip" style={{ ['--c' as string]: x.hex, ['--size' as string]: '16px' }} />
                ))}
              </span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}
