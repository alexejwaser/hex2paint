// STUB — owned by the color/io agent.
import type { ParsedColor, RGB } from '../types';

/** Parse any supported colour syntax (hex, rgb(), "r g b", hsl(), hsv/hsb, cmyk(), lab(), oklch(), CSS names). null if invalid. */
export function parseColor(input: string): ParsedColor | null { void input; throw new Error('not implemented'); }
export function hexToRgb(hex: string): RGB { void hex; throw new Error('not implemented'); }
export function rgbToHex(rgb: RGB): string { void rgb; throw new Error('not implemented'); }
/** Display strings for a colour in several formats, keyed by format name. */
export function formatColor(hex: string): { hex: string; rgb: string; hsl: string; hsb: string; cmyk: string; lab: string } {
  void hex; throw new Error('not implemented');
}
/** WCAG relative luminance 0–1, for choosing legible text on a swatch. */
export function luminance(hex: string): number { void hex; throw new Error('not implemented'); }
/** Readable text colour (#111 or #fff ink) over a background. */
export function inkFor(hex: string): string { void hex; throw new Error('not implemented'); }
