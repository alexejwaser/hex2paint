/**
 * Defensive access to the paint library in src/data/paints.ts.
 * The data module may not export everything yet (PALETTE_PRESETS is optional),
 * so read through the namespace object and fall back gracefully.
 */
import * as paintsData from '../data/paints';
import type { Paint } from '../types';

export interface PalettePreset {
  id: string;
  name: string;
  description?: string;
  paintIds: string[];
}

let override: { library: Paint[]; starter: string[]; presets: PalettePreset[] } | null = null;

/** Development only: lets src/ui/dev inject a mock library while the data module is a stub. */
export function setLibraryOverride(o: typeof override) {
  override = o;
}

function read<T>(key: string, fallback: T): T {
  try {
    const v = (paintsData as unknown as Record<string, unknown>)[key];
    return (v ?? fallback) as T;
  } catch {
    return fallback;
  }
}

export function getLibrary(): Paint[] {
  const lib = read<Paint[]>('ACRYLIC_LIBRARY', []);
  if (lib.length === 0 && override) return override.library;
  return lib;
}

export function getStarterIds(): string[] {
  const ids = read<string[]>('STARTER_PALETTE_IDS', []);
  if (ids.length === 0 && override) return override.starter;
  return ids;
}

export function getPresets(): PalettePreset[] {
  const presets = read<PalettePreset[]>('PALETTE_PRESETS', []);
  if ((!Array.isArray(presets) || presets.length === 0) && override) return override.presets;
  return Array.isArray(presets) ? presets : [];
}

export function paintsFromIds(ids: string[]): Paint[] {
  const lib = getLibrary();
  const byId = new Map(lib.map((p) => [p.id, p]));
  return ids.map((id) => byId.get(id)).filter((p): p is Paint => !!p);
}
