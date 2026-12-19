/**
 * Image loading & sampling (browser). Safe to import in node: DOM APIs are only touched inside functions.
 */
import { averageColor, paletteFromPixels } from './palette';

export { averageColor, paletteFromPixels, kmeansLab, mergeClusters, samplePixelsLab } from './palette';
export type { PaletteCluster, PaletteOptions } from './palette';

export interface LoadedImage {
  /** Downscaled working copy (long edge ≤ maxSize) for sampling. */
  canvas: HTMLCanvasElement;
  width: number;
  height: number;
  /** JPEG/WebP blob of the working copy, suitable for IndexedDB. */
  blob: Blob;
  name: string;
}

const IMAGE_EXT = /\.(png|jpe?g|jfif|pjpeg|webp|gif|bmp|avif|heic|heif|svg|ico|tiff?)$/i;

type Drawable = ImageBitmap | HTMLImageElement;

async function decode(file: Blob): Promise<{ src: Drawable; w: number; h: number; release: () => void }> {
  if (typeof createImageBitmap === 'function') {
    try {
      const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' });
      return { src: bmp, w: bmp.width, h: bmp.height, release: () => bmp.close() };
    } catch {
      /* fall back to <img> (e.g. SVG, or older Safari) */
    }
  }
  const url = URL.createObjectURL(file);
  const img = new Image();
  img.decoding = 'async';
  img.src = url;
  try {
    await img.decode();
  } catch {
    URL.revokeObjectURL(url);
    throw new Error('This image could not be opened. Try a JPEG, PNG or WebP file.');
  }
  // <img> applies EXIF orientation by default (image-orientation: from-image).
  const w = img.naturalWidth || img.width;
  const h = img.naturalHeight || img.height;
  return { src: img, w, h, release: () => URL.revokeObjectURL(url) };
}

function make2d(canvas: HTMLCanvasElement, willRead = false): CanvasRenderingContext2D {
  const ctx = canvas.getContext('2d', { colorSpace: 'srgb', willReadFrequently: willRead, alpha: false } as CanvasRenderingContext2DSettings);
  if (!ctx) throw new Error('Your browser could not create a drawing surface for this image.');
  return ctx;
}

function toBlob(canvas: HTMLCanvasElement, type: string, quality: number): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob(resolve, type, quality));
}

/**
 * Decode an image file (EXIF orientation respected), downscale so the long edge is ≤ maxSize,
 * flatten onto white, and return a canvas plus a compressed blob of the working copy.
 */
export async function loadImageFile(file: File | Blob, maxSize = 1600, name?: string): Promise<LoadedImage> {
  const fileName = name ?? ('name' in file && typeof file.name === 'string' ? file.name : 'Image');
  const looksLikeImage = file.type ? file.type.startsWith('image/') : IMAGE_EXT.test(fileName);
  if (!looksLikeImage) throw new Error(`“${fileName}” is not an image. Choose a JPEG, PNG, WebP or similar file.`);
  if (file.size === 0) throw new Error('This image file is empty.');

  let decoded: Awaited<ReturnType<typeof decode>>;
  try {
    decoded = await decode(file);
  } catch (e) {
    const heic = /hei[cf]/i.test(file.type) || /\.hei[cf]$/i.test(fileName);
    if (heic) throw new Error('Your browser cannot open HEIC photos. Export the photo as JPEG and try again.');
    throw e instanceof Error ? e : new Error('This image could not be opened.');
  }

  const { src, w, h, release } = decoded;
  try {
    if (!w || !h) throw new Error('This image has no pixels.');
    const scale = Math.min(1, maxSize / Math.max(w, h));
    const tw = Math.max(1, Math.round(w * scale));
    const th = Math.max(1, Math.round(h * scale));

    // Step down by halves for large reductions: noticeably sharper than one big drawImage.
    let source: CanvasImageSource = src;
    let sw = w;
    let sh = h;
    while (sw / 2 >= tw * 1.01 && sh / 2 >= th * 1.01) {
      const nw = Math.round(sw / 2);
      const nh = Math.round(sh / 2);
      const step = document.createElement('canvas');
      step.width = nw;
      step.height = nh;
      const sctx = make2d(step);
      sctx.imageSmoothingEnabled = true;
      sctx.imageSmoothingQuality = 'high';
      sctx.drawImage(source, 0, 0, sw, sh, 0, 0, nw, nh);
      source = step;
      sw = nw;
      sh = nh;
    }

    const canvas = document.createElement('canvas');
    canvas.width = tw;
    canvas.height = th;
    const ctx = make2d(canvas, true);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, tw, th);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(source, 0, 0, sw, sh, 0, 0, tw, th);
    contexts.set(canvas, ctx);
    pixelCache.delete(canvas);

    let blob = await toBlob(canvas, 'image/webp', 0.9);
    if (!blob || blob.type !== 'image/webp') blob = await toBlob(canvas, 'image/jpeg', 0.9);
    if (!blob) throw new Error('The image could not be prepared for saving.');

    return { canvas, width: tw, height: th, blob, name: fileName.replace(/\.[a-z0-9]+$/i, '') || 'Image' };
  } finally {
    release();
  }
}

/* ---------------- sampling ---------------- */

const contexts = new WeakMap<HTMLCanvasElement, CanvasRenderingContext2D>();
const pixelCache = new WeakMap<HTMLCanvasElement, ImageData>();

function contextFor(canvas: HTMLCanvasElement): CanvasRenderingContext2D {
  let ctx = contexts.get(canvas);
  if (!ctx) {
    // If the canvas already has a context, getContext returns it (settings are ignored).
    ctx = make2d(canvas, true);
    contexts.set(canvas, ctx);
  }
  return ctx;
}

/** Cached full-canvas pixel data (refreshed when the canvas size changes). */
export function getPixels(canvas: HTMLCanvasElement): ImageData {
  let data = pixelCache.get(canvas);
  if (!data || data.width !== canvas.width || data.height !== canvas.height) {
    data = contextFor(canvas).getImageData(0, 0, canvas.width, canvas.height, { colorSpace: 'srgb' });
    pixelCache.set(canvas, data);
  }
  return data;
}

/** Call after drawing new content onto a canvas that has been sampled before. */
export function invalidateSampleCache(canvas: HTMLCanvasElement): void {
  pixelCache.delete(canvas);
}

/** Average colour in a (2*radius+1)^2 square around pixel (x, y), averaged in linear light. */
export function sampleColor(canvas: HTMLCanvasElement, x: number, y: number, radius = 0): string {
  const img = getPixels(canvas);
  if (!img.width || !img.height) return '#000000';
  return averageColor(img.data, img.width, img.height, x, y, radius);
}

/** Dominant colours (k-means in Lab), most prominent first. */
export function extractPalette(canvas: HTMLCanvasElement, count = 6): string[] {
  const img = getPixels(canvas);
  return paletteFromPixels(img.data, count).map((c) => c.hex);
}
