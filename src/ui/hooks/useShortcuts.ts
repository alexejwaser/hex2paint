import { useEffect } from 'react';
import { getState, setMode, setPaletteOpen, setShortcutsOpen, setView } from '../../store';

export function command(name: string) {
  window.dispatchEvent(new CustomEvent('h2p:cmd', { detail: name }));
}

function isTyping(el: Element | null) {
  if (!el) return false;
  const tag = el.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true;
  if ((el as HTMLElement).isContentEditable) return true;
  return false;
}

/** Keys that only act when focus isn't in a control that uses them. */
function ownsKeys(el: Element | null) {
  if (!el) return false;
  return !!el.closest('[role="slider"], [role="application"], button, a, [role="tab"], [role="radio"], dialog');
}

export function useGlobalShortcuts() {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented) return;
      const active = document.activeElement;
      const mod = e.metaKey || e.ctrlKey;

      if (mod && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        focusInput();
        return;
      }
      if (mod || e.altKey) return;
      if (isTyping(active)) return;
      const s = getState().session;
      // Inside a modal dialog only Escape (handled natively) applies.
      if (s.paletteOpen || s.shortcutsOpen) return;

      const key = e.key;
      if (key === '/') {
        e.preventDefault();
        focusInput();
      } else if (key === 'i' || key === 'I') {
        setMode(s.view === 'studio' && s.mode === 'color' ? 'image' : 'color');
      } else if (key === 'c' || key === 'C') {
        command('copy');
      } else if (key === 's' || key === 'S') {
        e.preventDefault();
        command('save');
      } else if ((key === ' ' || key === 'Enter') && !ownsKeys(active)) {
        e.preventDefault();
        command('save');
      } else if (key === '1' || key === '2' || key === '3') {
        command(`alt-${key}`);
      } else if (key === 'p' || key === 'P') {
        setPaletteOpen(true);
      } else if (key === 'l' || key === 'L') {
        setView(s.view === 'library' ? 'studio' : 'library');
      } else if (key === '?') {
        setShortcutsOpen(true);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
}

function focusInput() {
  const s = getState().session;
  if (s.view !== 'studio' || s.mode !== 'color') setMode('color');
  // Wait for the colour input to mount.
  requestAnimationFrame(() => window.dispatchEvent(new CustomEvent('h2p:focus-input')));
}
