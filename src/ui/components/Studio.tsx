import { useEffect, useState, type DragEvent } from 'react';
import { activePalette, clearViewingSaved, pushRecent, setSwatches, toast, useStore } from '../../store';
import { useMixture } from '../hooks/useMixture';
import { ColorInput } from './ColorInput';
import { ImageInput, importImageFile } from './ImageInput';
import { MixPanel } from './MixPanel';
import { parseSwatchFile } from '../../io/swatches';

export function Studio() {
  const mode = useStore((s) => s.session.mode);
  const targetHex = useStore((s) => s.data.targetHex);
  const palette = useStore((s) => activePalette(s));
  const maxPaints = useStore((s) => s.data.settings.maxPaints);
  const viewingSaved = useStore((s) => s.session.viewingSaved);
  const [dragging, setDragging] = useState(false);

  const mix = useMixture(targetHex, palette.paints, maxPaints, !viewingSaved);

  // Remember a colour once the user has settled on it for a moment.
  useEffect(() => {
    const t = setTimeout(() => pushRecent(targetHex), 1600);
    return () => clearTimeout(t);
  }, [targetHex]);

  // Leaving a saved mix: any new target recomputes live.
  useEffect(() => {
    if (viewingSaved && viewingSaved.targetHex !== targetHex) clearViewingSaved();
  }, [targetHex, viewingSaved]);

  const onDrop = async (e: DragEvent) => {
    e.preventDefault();
    setDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (!file) return;
    if (file.type.startsWith('image/')) {
      await importImageFile(file);
      return;
    }
    try {
      const colors = await parseSwatchFile(file);
      if (!colors.length) throw new Error('No colours found in that file.');
      setSwatches({ fileName: file.name, colors });
    } catch (err) {
      toast(`Couldn’t read ${file.name}. ${err instanceof Error ? err.message : ''}`);
    }
  };

  return (
    <div
      className={`studio${dragging ? ' is-dragging' : ''}`}
      onDragOver={(e) => {
        if (e.dataTransfer.types.includes('Files')) {
          e.preventDefault();
          setDragging(true);
        }
      }}
      onDragLeave={(e) => {
        if (e.currentTarget === e.target || !e.currentTarget.contains(e.relatedTarget as Node)) setDragging(false);
      }}
      onDrop={onDrop}
    >
      <h1 className="visually-hidden">hex2paint studio: mix any colour from your own paints</h1>
      <section className="studio__input" aria-label={mode === 'color' ? 'Colour input' : 'Image input'}>
        {mode === 'color' ? <ColorInput /> : <ImageInput />}
      </section>
      <section className="studio__mix" aria-label="Paint mixture">
        <MixPanel mix={mix} palette={palette} />
      </section>
      {dragging && (
        <div className="drop-overlay" aria-hidden="true">
          <p className="serif">Drop an image or a swatch file</p>
          <span>JPEG · PNG · WebP · .ase · .aco · .gpl · .txt · .json · .css</span>
        </div>
      )}
    </div>
  );
}
