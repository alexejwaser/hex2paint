import { useEffect } from 'react';
import { useStore } from './store';
import { TopBar } from './ui/components/TopBar';
import { Studio } from './ui/components/Studio';
import { LibraryView } from './ui/components/LibraryView';
import { PaletteDrawer } from './ui/components/PaletteDrawer';
import { Shortcuts } from './ui/components/Shortcuts';
import { Toast } from './ui/components/Toast';
import { useGlobalShortcuts } from './ui/hooks/useShortcuts';
import './ui/styles/controls.css';
import './ui/styles/app.css';

export default function App() {
  const theme = useStore((s) => s.data.settings.theme);
  const view = useStore((s) => s.session.view);

  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'system') root.removeAttribute('data-theme');
    else root.setAttribute('data-theme', theme);
  }, [theme]);

  useGlobalShortcuts();

  return (
    <div className="app">
      <TopBar />
      <main className="app-main" id="main">
        {view === 'studio' ? <Studio /> : <LibraryView />}
      </main>
      <PaletteDrawer />
      <Shortcuts />
      <Toast />
    </div>
  );
}
