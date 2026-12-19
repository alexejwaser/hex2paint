import { useEffect, useMemo, useState } from 'react';
import type { Collection, SavedMix } from '../../types';
import {
  createCollection,
  deleteCollection,
  deleteMix,
  getState,
  openImageCollection,
  openSavedMix,
  renameCollection,
  setView,
  toast,
  useStore,
} from '../../store';
import { writeASE } from '../../io/swatches';
import { ink } from '../lib/color';
import { download, safeFileName } from '../lib/download';
import { loadCached, thumbUrl } from '../lib/imageCache';
import { fmtDelta, QUALITY, recipeSummary, recipeText } from '../lib/recipe';
import { IconArrowLeft, IconDownload, IconImage, IconPencil, IconPlus, IconTrash } from './Icons';

export function LibraryView() {
  const openId = useStore((s) => s.session.openCollectionId);
  const col = useStore((s) => s.data.collections.find((c) => c.id === openId));
  return col ? <CollectionDetail col={col} /> : <CollectionList />;
}

function CollectionList() {
  const collections = useStore((s) => s.data.collections);
  const mixes = useStore((s) => s.data.mixes);
  const sorted = [...collections].sort((a, b) => b.updatedAt - a.updatedAt);
  const [naming, setNaming] = useState(false);
  const [name, setName] = useState('');

  return (
    <div className="library">
      <header className="library__head">
        <div>
          <h1 className="serif">Library</h1>
          <p className="muted">
            {mixes.length} saved {mixes.length === 1 ? 'mix' : 'mixes'} in {collections.length}{' '}
            {collections.length === 1 ? 'collection' : 'collections'}
          </p>
        </div>
        {naming ? (
          <form
            className="rename"
            onSubmit={(e) => {
              e.preventDefault();
              const c = createCollection(name);
              setName('');
              setNaming(false);
              setView('library', c.id);
            }}
          >
            <input
              className="input"
              autoFocus
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Collection name"
              aria-label="Collection name"
              onKeyDown={(e) => e.key === 'Escape' && setNaming(false)}
            />
            <button className="btn btn--primary" type="submit">
              Create
            </button>
          </form>
        ) : (
          <button className="btn" onClick={() => setNaming(true)}>
            <IconPlus size={16} />
            New collection
          </button>
        )}
      </header>

      <ul className="col-grid">
        {sorted.map((c) => (
          <li key={c.id}>
            <CollectionCard col={c} mixes={mixes.filter((m) => m.collectionId === c.id)} />
          </li>
        ))}
      </ul>
    </div>
  );
}

function useThumb(imageId?: string) {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    if (imageId) thumbUrl(imageId).then((u) => live && setUrl(u));
    return () => {
      live = false;
    };
  }, [imageId]);
  return url;
}

function CollectionCard({ col, mixes }: { col: Collection; mixes: SavedMix[] }) {
  const thumb = useThumb(col.imageId);
  const recent = [...mixes].sort((a, b) => b.createdAt - a.createdAt).slice(0, 8);
  return (
    <button className="col-card" onClick={() => setView('library', col.id)}>
      <span className="col-card__art" aria-hidden="true">
        {col.kind === 'image' && thumb ? (
          <>
            <img src={thumb} alt="" />
            {mixes.map(
              (m) =>
                m.imagePoint && (
                  <span
                    key={m.id}
                    className="marker marker--saved marker--static"
                    style={{ left: `${m.imagePoint.x * 100}%`, top: `${m.imagePoint.y * 100}%`, ['--c' as string]: m.targetHex }}
                  />
                ),
            )}
          </>
        ) : recent.length ? (
          <span className="col-card__fields">
            {recent.map((m) => (
              <span key={m.id} style={{ background: m.targetHex }} />
            ))}
          </span>
        ) : (
          <span className="col-card__empty">Empty</span>
        )}
      </span>
      {col.kind === 'image' && recent.length > 0 && (
        <span className="col-card__strip" aria-hidden="true">
          {recent.map((m) => (
            <span key={m.id} style={{ background: m.targetHex }} />
          ))}
        </span>
      )}
      <span className="col-card__meta">
        <span className="col-card__name">
          {col.kind === 'image' && <IconImage size={15} />}
          {col.name}
        </span>
        <span className="muted num">
          {mixes.length} {mixes.length === 1 ? 'mix' : 'mixes'}
        </span>
      </span>
    </button>
  );
}

function CollectionDetail({ col }: { col: Collection }) {
  const allMixes = useStore((s) => s.data.mixes);
  const mixes = useMemo(() => allMixes.filter((m) => m.collectionId === col.id), [allMixes, col.id]);
  const palettes = useStore((s) => s.data.palettes);
  const thumb = useThumb(col.imageId);
  const [renaming, setRenaming] = useState(false);
  const [name, setName] = useState(col.name);
  const sorted = [...mixes].sort((a, b) => b.createdAt - a.createdAt);

  const exportAse = () => {
    try {
      const blob = writeASE(
        sorted.map((m) => ({ hex: m.targetHex, name: m.name ?? m.targetHex.toUpperCase() })),
        col.name,
      );
      download(blob, `${safeFileName(col.name)}.ase`);
    } catch (e) {
      toast(`Export failed. ${e instanceof Error ? e.message : ''}`);
    }
  };
  const exportTxt = () => {
    const text = [
      `${col.name}`,
      `${'='.repeat(col.name.length)}`,
      '',
      ...sorted.map((m) => {
        const pal = palettes.find((p) => p.id === m.paletteId);
        return `${m.name ? `${m.name}\n` : ''}${recipeText(m.result, pal?.name)}\n`;
      }),
      'Made with hex2paint',
    ].join('\n');
    download(new Blob([text], { type: 'text/plain' }), `${safeFileName(col.name)}-recipes.txt`);
  };

  const reopenImage = async () => {
    if (!col.imageId) return;
    try {
      const entry = await loadCached(col.imageId, col.name);
      openImageCollection(col, { width: entry.img.width, height: entry.img.height });
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Image unavailable');
    }
  };

  return (
    <div className="library">
      <header className="library__head library__head--detail">
        <button className="btn btn--ghost btn--sm" onClick={() => setView('library')}>
          <IconArrowLeft size={16} />
          Library
        </button>
        <div className="library__title">
          {renaming ? (
            <form
              className="rename"
              onSubmit={(e) => {
                e.preventDefault();
                renameCollection(col.id, name);
                setRenaming(false);
              }}
            >
              <input
                className="input input--title serif"
                autoFocus
                value={name}
                onChange={(e) => setName(e.target.value)}
                onBlur={() => {
                  renameCollection(col.id, name);
                  setRenaming(false);
                }}
                onKeyDown={(e) => e.key === 'Escape' && setRenaming(false)}
                aria-label="Collection name"
              />
            </form>
          ) : (
            <h1 className="serif">{col.name}</h1>
          )}
          <p className="muted">
            {col.kind === 'image' ? 'Image collection' : 'Collection'} · {mixes.length} {mixes.length === 1 ? 'mix' : 'mixes'}
          </p>
        </div>
        <div className="library__actions">
          <button className="icon-btn" onClick={() => setRenaming(true)} aria-label="Rename collection" title="Rename">
            <IconPencil />
          </button>
          <button className="btn btn--sm" onClick={exportAse} disabled={!mixes.length} title="Adobe Swatch Exchange">
            <IconDownload size={15} />
            .ase
          </button>
          <button className="btn btn--sm" onClick={exportTxt} disabled={!mixes.length}>
            <IconDownload size={15} />
            Recipes .txt
          </button>
          <button
            className="icon-btn"
            onClick={() => {
              if (confirm(`Delete “${col.name}” and its ${mixes.length} saved mixes?`)) deleteCollection(col.id);
            }}
            aria-label="Delete collection"
            title="Delete collection"
          >
            <IconTrash />
          </button>
        </div>
      </header>

      <div className={col.kind === 'image' ? 'col-detail col-detail--image' : 'col-detail'}>
      {col.kind === 'image' && (
        <div className="col-image">
          {thumb ? (
            <div className="col-image__frame">
              <img src={thumb} alt={`Reference image for ${col.name}`} />
              {sorted.map(
                (m) =>
                  m.imagePoint && (
                    <button
                      key={m.id}
                      className="marker marker--saved"
                      style={{ left: `${m.imagePoint.x * 100}%`, top: `${m.imagePoint.y * 100}%`, ['--c' as string]: m.targetHex }}
                      onClick={() => void openMix(m)}
                      aria-label={`Open ${m.name ?? m.targetHex.toUpperCase()}`}
                      title={m.name ?? m.targetHex.toUpperCase()}
                    />
                  ),
              )}
            </div>
          ) : (
            <p className="muted">The image for this collection isn’t stored on this device.</p>
          )}
          {thumb && (
            <button className="btn btn--sm" onClick={reopenImage}>
              <IconImage size={15} />
              Pick more colours from this image
            </button>
          )}
        </div>
      )}

      {sorted.length === 0 ? (
        <div className="empty library__empty">
          <h3>Nothing saved here yet</h3>
          <p>Mix a colour in the studio and press Save mix (or S) to keep its recipe here.</p>
          <button className="btn btn--primary" onClick={() => setView('studio')}>
            Back to the studio
          </button>
        </div>
      ) : (
        <ul className="mix-grid">
          {sorted.map((m) => (
            <li key={m.id}>
              <MixCard mix={m} />
            </li>
          ))}
        </ul>
      )}
      </div>
    </div>
  );
}

/** Open a saved mix in the studio; for image collections, bring their image back too. */
async function openMix(mix: SavedMix) {
  const col = getState().data.collections.find((c) => c.id === mix.collectionId);
  if (col?.kind === 'image' && col.imageId && getState().data.image?.imageId !== col.imageId) {
    try {
      const entry = await loadCached(col.imageId, col.name);
      openImageCollection(col, { width: entry.img.width, height: entry.img.height });
    } catch {
      /* image gone: still open the recipe */
    }
  }
  openSavedMix(mix);
}

function MixCard({ mix }: { mix: SavedMix }) {
  const r = mix.result;
  return (
    <article className="mix-card">
      <button className="mix-card__open" onClick={() => void openMix(mix)} aria-label={`Open ${mix.name ?? mix.targetHex.toUpperCase()}`}>
        <span className="mix-card__swatch" aria-hidden="true">
          <span style={{ background: r.targetHex }} />
          <span style={{ background: r.resultHex, color: ink(r.resultHex) }}>
            <span>mix</span>
          </span>
        </span>
        <span className="mix-card__body">
          <span className="mix-card__title">
            <span>{mix.name ?? r.targetHex.toUpperCase()}</span>
            <span className="muted num">
              {QUALITY[r.quality].label} · ΔE {fmtDelta(r.deltaE)}
            </span>
          </span>
          <span className="mix-card__bar" aria-hidden="true">
            {r.components.map((c) => (
              <span key={c.paint.id} style={{ flexGrow: c.weight, background: c.paint.hex }} />
            ))}
          </span>
          <span className="mix-card__recipe">{recipeSummary(r)}</span>
        </span>
      </button>
      <button
        className="icon-btn icon-btn--sm mix-card__del"
        onClick={() => deleteMix(mix.id)}
        aria-label={`Delete ${mix.name ?? r.targetHex.toUpperCase()}`}
        title="Delete"
      >
        <IconTrash size={15} />
      </button>
    </article>
  );
}
