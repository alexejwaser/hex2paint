/**
 * Shared contracts for hex2paint. Every module (engine, color, io, data, ui)
 * codes against these types. Change them only with care: all agents depend on them.
 */

/** sRGB, each channel 0–255 (may be fractional inside the engine). */
export interface RGB {
  r: number;
  g: number;
  b: number;
}

export type PaintMedium = 'acrylic' | 'oil';

export type Opacity = 'opaque' | 'semi-opaque' | 'semi-transparent' | 'transparent';

/**
 * One tube of paint the user owns (or a library entry).
 * `hex` is the masstone (straight from the tube, dried, applied opaquely) as seen on screen.
 * `tintingStrength` is relative pigment strength: 1 = average earth pigment.
 *   e.g. Phthalo Blue ≈ 4–6, Titanium White ≈ 1.6, Zinc White ≈ 0.5, Yellow Ochre ≈ 0.8.
 */
export interface Paint {
  id: string;
  name: string;
  hex: string;
  tintingStrength: number;
  medium: PaintMedium;
  /** Colour Index pigment codes, e.g. ["PB15:3"]. */
  pigments?: string[];
  opacity?: Opacity;
  brand?: string;
  /** Optional measured/estimated spectral reflectance (38 samples, 380–750nm step 10). */
  reflectance?: number[];
  /** True for paints the user created themselves rather than picking from the library. */
  custom?: boolean;
}

export interface Palette {
  id: string;
  name: string;
  medium: PaintMedium;
  paints: Paint[];
  createdAt: number;
  updatedAt: number;
}

/** One ingredient of a mixture. */
export interface MixComponent {
  paint: Paint;
  /** Volume fraction, 0–1. All weights of a mixture sum to 1. */
  weight: number;
  /** Simplified practical parts, e.g. 3, 1, 0.5 (smallest > 0, readable ratios). */
  parts: number;
}

export type MatchQuality = 'exact' | 'close' | 'approximate' | 'far';

export interface MixResult {
  targetHex: string;
  /** Sorted by weight, descending. */
  components: MixComponent[];
  /** Predicted colour of the physical mixture. */
  resultHex: string;
  /** CIEDE2000 between target and predicted result. */
  deltaE: number;
  /** exact: ΔE<2, close: <5, approximate: <10, far: ≥10 */
  quality: MatchQuality;
}

export interface MixOptions {
  /** Max distinct paints per mixture (default 3). */
  maxPaints?: number;
  /** How many alternative mixtures to return (default 3), best first. */
  alternatives?: number;
  /** Smallest increment of parts used for the readable ratio (default 0.5). */
  partStep?: number;
}

/** A colour parsed from user input or a swatch file. */
export interface ParsedColor {
  hex: string; // normalised "#rrggbb", lowercase
  name?: string;
  /** Which syntax the input was recognised as, e.g. 'hex' | 'rgb' | 'hsl' | 'cmyk' | 'lab' | 'oklch' | 'named'. */
  format?: string;
}

/** A saved formula. */
export interface SavedMix {
  id: string;
  name?: string;
  targetHex: string;
  result: MixResult;
  paletteId: string;
  collectionId: string;
  /** Where in the source image the colour was picked (normalised 0–1), if any. */
  imagePoint?: { x: number; y: number };
  note?: string;
  createdAt: number;
}

export type CollectionKind = 'general' | 'image';

export interface Collection {
  id: string;
  name: string;
  kind: CollectionKind;
  /** For kind === 'image': key of the image blob in IndexedDB. */
  imageId?: string;
  createdAt: number;
  updatedAt: number;
}
