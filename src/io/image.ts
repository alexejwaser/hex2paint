// STUB — owned by the color/io agent.

export interface LoadedImage {
  /** Downscaled working copy (long edge ≤ maxSize) for sampling. */
  canvas: HTMLCanvasElement;
  width: number;
  height: number;
  /** JPEG/WebP blob of the working copy, suitable for IndexedDB. */
  blob: Blob;
  name: string;
}

export function loadImageFile(file: File | Blob, maxSize?: number, name?: string): Promise<LoadedImage> {
  void file; void maxSize; void name; throw new Error('not implemented');
}
/** Average colour in a (2*radius+1)^2 square around pixel (x, y). */
export function sampleColor(canvas: HTMLCanvasElement, x: number, y: number, radius?: number): string {
  void canvas; void x; void y; void radius; throw new Error('not implemented');
}
/** Dominant colours (k-means in Lab), most prominent first. */
export function extractPalette(canvas: HTMLCanvasElement, count?: number): string[] {
  void canvas; void count; throw new Error('not implemented');
}
