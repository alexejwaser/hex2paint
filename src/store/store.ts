/**
 * App store: one external store read through useSyncExternalStore.
 * `data` is persisted to localStorage (versioned key); `session` is in-memory only.
 * Image blobs live in IndexedDB (see idb.ts), referenced by id.
 */
import { useSyncExternalStore } from 'react';
import type { Collection, MixResult, Paint, PaintMedium, Palette, ParsedColor, SavedMix } from '../types';
import { uid } from './ids';
import { deleteImage, listImageIds, putImage } from './idb';
import { getLibrary, getStarterIds, paintsFromIds } from './library';

export const STORAGE_KEY = 'hex2paint:v1';

export type Theme = 'system' | 'light' | 'dark';
export type MaxPaints = 2 | 3 | 4;
/** Sample radius in pixels: 0 = 1px, 1 = 3x3, 2 = 5x5. */
export type SampleRadius = 0 | 1 | 2;

export interface Settings {
  maxPaints: MaxPaints;
  theme: Theme;
  sampleRadius: SampleRadius;
}

/** The image currently open in Image mode (blob stored in IndexedDB under imageId). */
export interface SessionImageRef {
  imageId: string;
  name: string;
  width: number;
  height: number;
  /** Collection created for this image once something was saved from it. */
  collectionId?: string;
}

export interface PersistedData {
  version: 1;
  palettes: Palette[];
  activePaletteId: string;
  collections: Collection[];
  mixes: SavedMix[];
  settings: Settings;
  /** Last target colour, so a reload lands where you left off. */
  targetHex: string;
  recents: string[];
  image?: SessionImageRef;
  /** id of the auto-created starter palette while it is still untouched. */
  starterPaletteId?: string;
}

export type Mode = 'color' | 'image';
export type View = 'studio' | 'library';

export interface PickedPoint {
  id: string;
  x: number; // 0–1
  y: number; // 0–1
  hex: string;
}

export interface Session {
  mode: Mode;
  view: View;
  openCollectionId: string | null;
  /** Where the current target came from. */
  source: { kind: 'manual' | 'swatch' | 'image' | 'saved'; point?: { x: number; y: number }; name?: string };
  swatches: { fileName: string; colors: ParsedColor[] } | null;
  picks: PickedPoint[];
  /** A saved mix opened from the library: shown as-is until recomputed. */
  viewingSaved: SavedMix | null;
  paletteOpen: boolean;
  shortcutsOpen: boolean;
  toast: { id: number; text: string } | null;
}

export interface State {
  data: PersistedData;
  session: Session;
}

const DEFAULT_TARGET = '#b5651d';

function now() {
  return Date.now();
}

function makePalette(name: string, paints: Paint[], medium: PaintMedium = 'acrylic'): Palette {
  const t = now();
  return { id: uid('pal'), name, medium, paints, createdAt: t, updatedAt: t };
}

function makeCollection(name: string, kind: Collection['kind'] = 'general', imageId?: string): Collection {
  const t = now();
  return { id: uid('col'), name, kind, imageId, createdAt: t, updatedAt: t };
}

function initialData(): PersistedData {
  const starter = makePalette('Starter palette', paintsFromIds(getStarterIds()));
  return {
    version: 1,
    palettes: [starter],
    activePaletteId: starter.id,
    collections: [makeCollection('My mixes')],
    mixes: [],
    settings: { maxPaints: 3, theme: 'system', sampleRadius: 1 },
    targetHex: DEFAULT_TARGET,
    recents: [],
    starterPaletteId: starter.id,
  };
}

/** Refresh library paints from the current library (data fixes propagate), seed an untouched empty starter. */
function reconcile(data: PersistedData): PersistedData {
  const lib = getLibrary();
  const byId = new Map(lib.map((p) => [p.id, p]));
  let palettes = data.palettes.map((pal) => ({
    ...pal,
    paints: pal.paints.map((p) => (!p.custom && byId.has(p.id) ? { ...byId.get(p.id)!, id: p.id } : p)),
  }));
  if (data.starterPaletteId) {
    palettes = palettes.map((pal) =>
      pal.id === data.starterPaletteId && pal.paints.length === 0
        ? { ...pal, paints: paintsFromIds(getStarterIds()) }
        : pal,
    );
  }
  if (palettes.length === 0) palettes = [makePalette('Starter palette', paintsFromIds(getStarterIds()))];
  const activePaletteId = palettes.some((p) => p.id === data.activePaletteId) ? data.activePaletteId : palettes[0].id;
  let collections = data.collections;
  if (collections.length === 0) collections = [makeCollection('My mixes')];
  return { ...data, palettes, activePaletteId, collections };
}

function load(): PersistedData {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return initialData();
    const parsed = JSON.parse(raw) as Partial<PersistedData>;
    if (parsed.version !== 1 || !Array.isArray(parsed.palettes)) return initialData();
    const base = initialData();
    return reconcile({
      ...base,
      ...parsed,
      settings: { ...base.settings, ...(parsed.settings ?? {}) },
    } as PersistedData);
  } catch {
    return initialData();
  }
}

let state: State = {
  data: load(),
  session: {
    mode: 'color',
    view: 'studio',
    openCollectionId: null,
    source: { kind: 'manual' },
    swatches: null,
    picks: [],
    viewingSaved: null,
    paletteOpen: false,
    shortcutsOpen: false,
    toast: null,
  },
};
if (state.data.image) state = { ...state, session: { ...state.session, mode: 'image' } };

const listeners = new Set<() => void>();
let saveTimer: ReturnType<typeof setTimeout> | null = null;

function persist() {
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state.data));
    } catch {
      /* quota or private mode: keep working in memory */
    }
  }, 150);
}

function setData(fn: (d: PersistedData) => PersistedData) {
  state = { ...state, data: fn(state.data) };
  persist();
  emit();
}

function setSession(fn: (s: Session) => Session) {
  state = { ...state, session: fn(state.session) };
  emit();
}

function emit() {
  for (const l of listeners) l();
}

export function subscribe(l: () => void) {
  listeners.add(l);
  return () => listeners.delete(l);
}

export function getState() {
  return state;
}

export function useStore<T>(selector: (s: State) => T): T {
  return useSyncExternalStore(subscribe, () => selector(state), () => selector(state));
}

/** Re-run reconciliation (e.g. once the paint library module becomes available). */
export function refreshLibrary() {
  setData(reconcile);
}

// ─── Selectors ──────────────────────────────────────────────────────────────

export function activePalette(s: State = state): Palette {
  return s.data.palettes.find((p) => p.id === s.data.activePaletteId) ?? s.data.palettes[0];
}

// ─── Target colour ──────────────────────────────────────────────────────────

export function setTarget(hex: string, source: Session['source'] = { kind: 'manual' }) {
  const h = hex.toLowerCase();
  setData((d) => (d.targetHex === h ? d : { ...d, targetHex: h }));
  setSession((s) => ({ ...s, source, viewingSaved: source.kind === 'saved' ? s.viewingSaved : null }));
}

/** Remember a colour in the recents strip (call on commit, not on every drag frame). */
export function pushRecent(hex: string) {
  const h = hex.toLowerCase();
  setData((d) => ({ ...d, recents: [h, ...d.recents.filter((x) => x !== h)].slice(0, 12) }));
}

// ─── Session UI ─────────────────────────────────────────────────────────────

export function setMode(mode: Mode) {
  setSession((s) => ({ ...s, mode, view: 'studio' }));
}
export function setView(view: View, openCollectionId: string | null = null) {
  setSession((s) => ({ ...s, view, openCollectionId }));
}
export function setPaletteOpen(open: boolean) {
  setSession((s) => ({ ...s, paletteOpen: open }));
}
export function setShortcutsOpen(open: boolean) {
  setSession((s) => ({ ...s, shortcutsOpen: open }));
}
export function setSwatches(sw: Session['swatches']) {
  setSession((s) => ({ ...s, swatches: sw }));
}
let toastId = 0;
export function toast(text: string) {
  const id = ++toastId;
  setSession((s) => ({ ...s, toast: { id, text } }));
  setTimeout(() => {
    if (state.session.toast?.id === id) setSession((s) => ({ ...s, toast: null }));
  }, 2400);
}

export function setSettings(patch: Partial<Settings>) {
  setData((d) => ({ ...d, settings: { ...d.settings, ...patch } }));
}

// ─── Palettes ───────────────────────────────────────────────────────────────

function touchPalette(id: string, fn: (p: Palette) => Palette) {
  setData((d) => ({
    ...d,
    starterPaletteId: d.starterPaletteId === id ? undefined : d.starterPaletteId,
    palettes: d.palettes.map((p) => (p.id === id ? { ...fn(p), updatedAt: now() } : p)),
  }));
}

export function setActivePalette(id: string) {
  setData((d) => ({ ...d, activePaletteId: id }));
}

export function createPalette(name: string, paints: Paint[] = []) {
  const pal = makePalette(name, paints);
  setData((d) => ({ ...d, palettes: [...d.palettes, pal], activePaletteId: pal.id }));
  return pal;
}

export function renamePalette(id: string, name: string) {
  touchPalette(id, (p) => ({ ...p, name: name.trim() || p.name }));
}

export function deletePalette(id: string) {
  setData((d) => {
    const palettes = d.palettes.filter((p) => p.id !== id);
    if (palettes.length === 0) palettes.push(makePalette('My palette', []));
    return {
      ...d,
      palettes,
      activePaletteId: d.activePaletteId === id ? palettes[0].id : d.activePaletteId,
      starterPaletteId: d.starterPaletteId === id ? undefined : d.starterPaletteId,
    };
  });
}

export function addPaint(paletteId: string, paint: Paint) {
  touchPalette(paletteId, (p) => (p.paints.some((x) => x.id === paint.id) ? p : { ...p, paints: [...p.paints, paint] }));
}

export function removePaint(paletteId: string, paintId: string) {
  touchPalette(paletteId, (p) => ({ ...p, paints: p.paints.filter((x) => x.id !== paintId) }));
}

export function updatePaint(paletteId: string, paint: Paint) {
  touchPalette(paletteId, (p) => ({ ...p, paints: p.paints.map((x) => (x.id === paint.id ? paint : x)) }));
}

export function newCustomPaintId() {
  return uid('custom');
}

// ─── Collections & saved mixes ──────────────────────────────────────────────

export function createCollection(name: string): Collection {
  const c = makeCollection(name.trim() || 'Untitled collection');
  setData((d) => ({ ...d, collections: [...d.collections, c] }));
  return c;
}

export function renameCollection(id: string, name: string) {
  setData((d) => ({
    ...d,
    collections: d.collections.map((c) => (c.id === id ? { ...c, name: name.trim() || c.name, updatedAt: now() } : c)),
  }));
}

export function deleteCollection(id: string) {
  const col = state.data.collections.find((c) => c.id === id);
  setData((d) => {
    let collections = d.collections.filter((c) => c.id !== id);
    if (collections.length === 0) collections = [makeCollection('My mixes')];
    return {
      ...d,
      collections,
      mixes: d.mixes.filter((m) => m.collectionId !== id),
      image: d.image?.collectionId === id ? { ...d.image, collectionId: undefined } : d.image,
    };
  });
  if (col?.imageId && col.imageId !== state.data.image?.imageId) deleteImage(col.imageId).catch(() => {});
  if (state.session.openCollectionId === id) setView('library', null);
}

/** Ensure the collection for the open image exists; returns its id. */
export function ensureImageCollection(): string | null {
  const img = state.data.image;
  if (!img) return null;
  if (img.collectionId && state.data.collections.some((c) => c.id === img.collectionId)) return img.collectionId;
  const base = img.name.replace(/\.[a-z0-9]+$/i, '') || 'Image';
  const c = makeCollection(base, 'image', img.imageId);
  setData((d) => ({ ...d, collections: [...d.collections, c], image: d.image ? { ...d.image, collectionId: c.id } : d.image }));
  return c.id;
}

export function saveMix(input: {
  result: MixResult;
  collectionId: string;
  name?: string;
  imagePoint?: { x: number; y: number };
}): SavedMix {
  const mix: SavedMix = {
    id: uid('mix'),
    name: input.name?.trim() || undefined,
    targetHex: input.result.targetHex,
    result: input.result,
    paletteId: state.data.activePaletteId,
    collectionId: input.collectionId,
    imagePoint: input.imagePoint,
    createdAt: now(),
  };
  setData((d) => ({
    ...d,
    mixes: [...d.mixes, mix],
    collections: d.collections.map((c) => (c.id === input.collectionId ? { ...c, updatedAt: now() } : c)),
  }));
  return mix;
}

export function deleteMix(id: string) {
  setData((d) => ({ ...d, mixes: d.mixes.filter((m) => m.id !== id) }));
}

export function renameMix(id: string, name: string) {
  setData((d) => ({ ...d, mixes: d.mixes.map((m) => (m.id === id ? { ...m, name: name.trim() || undefined } : m)) }));
}

export function openSavedMix(mix: SavedMix) {
  const col = state.data.collections.find((c) => c.id === mix.collectionId);
  setData((d) => ({ ...d, targetHex: mix.targetHex }));
  setSession((s) => ({
    ...s,
    view: 'studio',
    mode: col?.kind === 'image' && d_imageIs(col.imageId) ? 'image' : 'color',
    source: { kind: 'saved', point: mix.imagePoint },
    viewingSaved: mix,
  }));
}

function d_imageIs(imageId?: string) {
  return !!imageId && state.data.image?.imageId === imageId;
}

export function clearViewingSaved() {
  setSession((s) => ({ ...s, viewingSaved: null, source: s.source.kind === 'saved' ? { kind: 'manual' } : s.source }));
}

// ─── Image ──────────────────────────────────────────────────────────────────

/** Store a freshly imported image and make it the open image. */
export function newImageId() {
  return uid('img');
}

export async function openNewImage(blob: Blob, meta: { name: string; width: number; height: number }, imageId = uid('img')) {
  await putImage(imageId, blob).catch(() => {});
  setData((d) => ({ ...d, image: { imageId, ...meta } }));
  setSession((s) => ({ ...s, picks: [], mode: 'image' }));
  void collectOrphanImages();
  return imageId;
}

/** Re-open an image collection's image (from the library). */
export function openImageCollection(col: Collection, meta: { width: number; height: number }) {
  if (!col.imageId) return;
  setData((d) => ({ ...d, image: { imageId: col.imageId!, name: col.name, collectionId: col.id, ...meta } }));
  setSession((s) => ({ ...s, picks: [], mode: 'image', view: 'studio' }));
}

export function closeImage() {
  setData((d) => ({ ...d, image: undefined }));
  setSession((s) => ({ ...s, picks: [], mode: 'image' }));
  void collectOrphanImages();
}

export function addPick(p: Omit<PickedPoint, 'id'>) {
  const pick = { ...p, id: uid('pt') };
  setSession((s) => ({ ...s, picks: [...s.picks.slice(-23), pick] }));
  return pick;
}

/** Delete image blobs no collection or open image references. */
export async function collectOrphanImages() {
  try {
    const ids = await listImageIds();
    const used = new Set(state.data.collections.map((c) => c.imageId).filter(Boolean) as string[]);
    if (state.data.image) used.add(state.data.image.imageId);
    await Promise.all(ids.filter((id) => !used.has(id)).map((id) => deleteImage(id)));
  } catch {
    /* ignore */
  }
}
