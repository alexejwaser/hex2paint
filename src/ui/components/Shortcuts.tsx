import { useEffect, useRef } from 'react';
import { setShortcutsOpen, useStore } from '../../store';
import { IconClose } from './Icons';

const isMac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform);

const ROWS: [string[], string][] = [
  [['/'], 'Type a colour'],
  [[isMac ? '⌘' : 'Ctrl', 'K'], 'Type a colour (from anywhere)'],
  [['I'], 'Switch between Colour and Image'],
  [['S'], 'Save the mix'],
  [['Space'], 'Save the mix'],
  [['C'], 'Copy the recipe'],
  [['1', '2', '3'], 'Switch alternatives'],
  [['P'], 'Edit your palette'],
  [['L'], 'Open the library'],
  [['←', '→', '↑', '↓'], 'Move the eyedropper or picker (Shift: bigger steps)'],
  [['Enter'], 'Pick the colour under the eyedropper'],
  [['Esc'], 'Close panels'],
];

export function Shortcuts() {
  const open = useStore((s) => s.session.shortcutsOpen);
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
      className="modal"
      aria-labelledby="shortcuts-title"
      onClose={() => setShortcutsOpen(false)}
      onClick={(e) => e.target === e.currentTarget && setShortcutsOpen(false)}
    >
      <div className="modal__inner">
        <header className="sheet__head">
          <h2 id="shortcuts-title" className="serif">
            Keyboard shortcuts
          </h2>
          <button className="icon-btn" onClick={() => setShortcutsOpen(false)} aria-label="Close">
            <IconClose />
          </button>
        </header>
        <dl className="shortcuts">
          {ROWS.map(([keys, what]) => (
            <div key={what + keys.join()}>
              <dt>
                {keys.map((k) => (
                  <kbd key={k}>{k}</kbd>
                ))}
              </dt>
              <dd>{what}</dd>
            </div>
          ))}
        </dl>
      </div>
    </dialog>
  );
}
