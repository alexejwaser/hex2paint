import {
  activePalette,
  setMode,
  setPaletteOpen,
  setSettings,
  setShortcutsOpen,
  setView,
  useStore,
  type Theme,
} from '../../store';
import { IconAuto, IconDrop, IconImage, IconKeyboard, IconLibrary, IconMoon, IconSun } from './Icons';

const NEXT_THEME: Record<Theme, Theme> = { system: 'light', light: 'dark', dark: 'system' };
const THEME_LABEL: Record<Theme, string> = { system: 'Theme: system', light: 'Theme: light', dark: 'Theme: dark' };

export function TopBar() {
  const mode = useStore((s) => s.session.mode);
  const view = useStore((s) => s.session.view);
  const theme = useStore((s) => s.data.settings.theme);
  const palette = useStore((s) => activePalette(s));
  const paletteOpen = useStore((s) => s.session.paletteOpen);
  const mixCount = useStore((s) => s.data.mixes.length);

  return (
    <header className="topbar">
      <button
        className="wordmark"
        onClick={() => setView('studio')}
        aria-label="hex2paint, back to the studio"
      >
        <svg className="wordmark__mark" viewBox="0 0 22 16" aria-hidden="true">
          <circle cx="7" cy="8" r="6.25" fill="currentColor" />
          <circle cx="15" cy="8" r="6.25" fill="none" stroke="currentColor" strokeWidth="1.5" />
        </svg>
        <span className="serif">hex2paint</span>
      </button>

      <div className="seg topbar__modes" role="radiogroup" aria-label="Input">
        <button
          role="radio"
          aria-checked={view === 'studio' && mode === 'color'}
          onClick={() => setMode('color')}
          title="Colour (I toggles)"
        >
          <IconDrop size={15} />
          <span>Colour</span>
        </button>
        <button
          role="radio"
          aria-checked={view === 'studio' && mode === 'image'}
          onClick={() => setMode('image')}
          title="Image (I toggles)"
        >
          <IconImage size={15} />
          <span>Image</span>
        </button>
      </div>

      <nav className="topbar__right" aria-label="App">
        <button
          className="btn btn--ghost btn--sm topbar__lib"
          aria-current={view === 'library' ? 'page' : undefined}
          onClick={() => setView(view === 'library' ? 'studio' : 'library')}
          title="Library (L)"
        >
          <IconLibrary size={16} />
          <span className="hide-sm">Library</span>
          {mixCount > 0 && <span className="count num">{mixCount}</span>}
        </button>

        <button
          className="palette-btn"
          onClick={() => setPaletteOpen(!paletteOpen)}
          aria-expanded={paletteOpen}
          aria-controls="palette-drawer"
          title="Your palette (P)"
        >
          <span className="palette-btn__dots" aria-hidden="true">
            {palette.paints.slice(0, 6).map((p) => (
              <span key={p.id} className="chip" style={{ ['--c' as string]: p.hex, ['--size' as string]: '14px' }} />
            ))}
          </span>
          <span className="palette-btn__name">{palette.name}</span>
          <span className="palette-btn__n num">{palette.paints.length}</span>
        </button>

        <button
          className="icon-btn hide-sm"
          onClick={() => setShortcutsOpen(true)}
          aria-label="Keyboard shortcuts"
          title="Keyboard shortcuts (?)"
        >
          <IconKeyboard />
        </button>
        <button
          className="icon-btn"
          onClick={() => setSettings({ theme: NEXT_THEME[theme] })}
          aria-label={`${THEME_LABEL[theme]}. Switch theme`}
          title={THEME_LABEL[theme]}
        >
          {theme === 'system' ? <IconAuto /> : theme === 'light' ? <IconSun /> : <IconMoon />}
        </button>
      </nav>
    </header>
  );
}
