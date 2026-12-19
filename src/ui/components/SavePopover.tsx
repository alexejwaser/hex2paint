import { useEffect, useRef, useState, type FormEvent } from 'react';
import type { MixResult } from '../../types';
import { createCollection, ensureImageCollection, saveMix, toast, useStore } from '../../store';
import { IconImage, IconLibrary, IconPlus } from './Icons';

let lastCollectionId: string | null = null;
const IMAGE = '__image__';
const NEW = '__new__';

export function SavePopover({ result, onClose }: { result: MixResult; onClose: () => void }) {
  const collections = useStore((s) => s.data.collections);
  const image = useStore((s) => s.data.image);
  const source = useStore((s) => s.session.source);
  const general = collections.filter((c) => c.kind === 'general');
  const imageCol = image?.collectionId ? collections.find((c) => c.id === image.collectionId) : undefined;
  const fromImage = !!image && source.kind === 'image';

  const initial = fromImage
    ? IMAGE
    : lastCollectionId && general.some((c) => c.id === lastCollectionId)
      ? lastCollectionId
      : (general[0]?.id ?? NEW);
  const [choice, setChoice] = useState<string>(initial);
  const [name, setName] = useState('');
  const [newName, setNewName] = useState('');
  const ref = useRef<HTMLFormElement>(null);
  const nameRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    nameRef.current?.focus();
    const onDown = (e: PointerEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node) && !(e.target as HTMLElement).closest('.save-anchor')) onClose();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    };
    document.addEventListener('pointerdown', onDown);
    document.addEventListener('keydown', onKey, true);
    return () => {
      document.removeEventListener('pointerdown', onDown);
      document.removeEventListener('keydown', onKey, true);
    };
  }, [onClose]);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    let collectionId: string | null = null;
    let label = '';
    if (choice === IMAGE) {
      collectionId = ensureImageCollection();
      label = image?.name.replace(/\.[a-z0-9]+$/i, '') ?? 'image';
    } else if (choice === NEW) {
      const c = createCollection(newName || 'Untitled collection');
      collectionId = c.id;
      label = c.name;
    } else {
      collectionId = choice;
      label = collections.find((c) => c.id === choice)?.name ?? '';
    }
    if (!collectionId) return;
    if (choice !== IMAGE) lastCollectionId = collectionId;
    saveMix({
      result,
      collectionId,
      name,
      imagePoint: choice === IMAGE && source.kind === 'image' ? source.point : undefined,
    });
    toast(`Saved to ${label}`);
    onClose();
  };

  return (
    <form ref={ref} className="pop save-pop" role="dialog" aria-label="Save mix" onSubmit={submit}>
      <div className="save-pop__head">
        <span className="save-pop__swatch" style={{ background: result.targetHex }} aria-hidden="true" />
        <label className="field save-pop__name">
          <span>Name (optional)</span>
          <input
            ref={nameRef}
            className="input"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder={result.targetHex.toUpperCase()}
          />
        </label>
      </div>

      <fieldset className="save-pop__list">
        <legend className="label">Save to</legend>
        {image && (
          <label className="save-opt">
            <input type="radio" name="col" checked={choice === IMAGE} onChange={() => setChoice(IMAGE)} />
            <IconImage size={16} />
            <span className="save-opt__name">{imageCol?.name ?? image.name.replace(/\.[a-z0-9]+$/i, '')}</span>
            <span className="muted save-opt__meta">{imageCol ? 'Image collection' : 'New image collection'}</span>
          </label>
        )}
        {general.map((c) => (
          <label key={c.id} className="save-opt">
            <input type="radio" name="col" checked={choice === c.id} onChange={() => setChoice(c.id)} />
            <IconLibrary size={16} />
            <span className="save-opt__name">{c.name}</span>
          </label>
        ))}
        <label className="save-opt">
          <input type="radio" name="col" checked={choice === NEW} onChange={() => setChoice(NEW)} />
          <IconPlus size={16} />
          {choice === NEW ? (
            <input
              className="input input--inline"
              autoFocus
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="New collection name"
              aria-label="New collection name"
            />
          ) : (
            <span className="save-opt__name">New collection</span>
          )}
        </label>
      </fieldset>

      <div className="save-pop__foot">
        <button type="button" className="btn btn--ghost btn--sm" onClick={onClose}>
          Cancel
        </button>
        <button type="submit" className="btn btn--primary btn--sm">
          Save
          <kbd aria-hidden="true">↵</kbd>
        </button>
      </div>
    </form>
  );
}
