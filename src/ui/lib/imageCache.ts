import { extractPalette, loadImageFile, type LoadedImage } from '../../io/image';
import { getImage } from '../../store';

export interface CachedImage {
  img: LoadedImage;
  url: string;
  palette: string[] | null;
}

const cache = new Map<string, CachedImage>();
const pending = new Map<string, Promise<CachedImage>>();

export const WORKING_SIZE = 1600;

export function cacheLoaded(imageId: string, img: LoadedImage): CachedImage {
  const entry: CachedImage = { img, url: URL.createObjectURL(img.blob), palette: null };
  cache.set(imageId, entry);
  return entry;
}

export function getCached(imageId: string) {
  return cache.get(imageId);
}

/** Load an image blob from IndexedDB into a working canvas (memoised). */
export function loadCached(imageId: string, name: string): Promise<CachedImage> {
  const hit = cache.get(imageId);
  if (hit) return Promise.resolve(hit);
  const inflight = pending.get(imageId);
  if (inflight) return inflight;
  const p = (async () => {
    const blob = await getImage(imageId);
    if (!blob) throw new Error('This image is no longer stored on this device.');
    const img = await loadImageFile(blob, WORKING_SIZE, name);
    return cacheLoaded(imageId, img);
  })();
  pending.set(imageId, p);
  p.finally(() => pending.delete(imageId));
  return p;
}

export function paletteOf(entry: CachedImage, count = 8): string[] {
  if (!entry.palette) {
    try {
      entry.palette = extractPalette(entry.img.canvas, count);
    } catch {
      entry.palette = [];
    }
  }
  return entry.palette;
}

/** Object URL for a stored image (thumbnails in the library). */
const thumbs = new Map<string, string>();
export async function thumbUrl(imageId: string): Promise<string | null> {
  const hit = cache.get(imageId);
  if (hit) return hit.url;
  const t = thumbs.get(imageId);
  if (t) return t;
  try {
    const blob = await getImage(imageId);
    if (!blob) return null;
    const url = URL.createObjectURL(blob);
    thumbs.set(imageId, url);
    return url;
  } catch {
    return null;
  }
}
