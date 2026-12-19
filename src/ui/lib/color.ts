/**
 * UI-side colour helpers. The real conversions live in src/color; these wrappers
 * call them and fall back to small local implementations if they throw, so the UI
 * never breaks on a single bad value. HSV/OKLCH helpers are for the picker and hints.
 */
import * as color from '../../color';
import type { ParsedColor, RGB } from '../../types';

const clamp = (v: number, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, v));

export function normalizeHex(hex: string): string {
  let h = hex.trim().replace(/^#/, '').toLowerCase();
  if (h.length === 3 || h.length === 4) h = h.slice(0, 3).split('').map((c) => c + c).join('');
  if (h.length === 8) h = h.slice(0, 6);
  return /^[0-9a-f]{6}$/.test(h) ? `#${h}` : '#000000';
}

export function toRgb(hex: string): RGB {
  const h = normalizeHex(hex).slice(1);
  return { r: parseInt(h.slice(0, 2), 16), g: parseInt(h.slice(2, 4), 16), b: parseInt(h.slice(4, 6), 16) };
}

export function toHex({ r, g, b }: RGB): string {
  const c = (v: number) => Math.round(clamp(v, 0, 255)).toString(16).padStart(2, '0');
  return `#${c(r)}${c(g)}${c(b)}`;
}

function srgbToLinear(c: number) {
  const v = c / 255;
  return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
}

export function relLuminance(hex: string): number {
  try {
    return color.luminance(hex);
  } catch {
    const { r, g, b } = toRgb(hex);
    return 0.2126 * srgbToLinear(r) + 0.7152 * srgbToLinear(g) + 0.0722 * srgbToLinear(b);
  }
}

/** Legible ink over a colour. */
export function ink(hex: string): string {
  try {
    return color.inkFor(hex);
  } catch {
    return relLuminance(hex) > 0.18 ? '#111111' : '#ffffff';
  }
}

export function isLight(hex: string) {
  return relLuminance(hex) > 0.18;
}

export function parse(input: string): ParsedColor | null {
  const s = input.trim();
  if (!s) return null;
  try {
    return color.parseColor(s);
  } catch {
    // Minimal fallback: hex and rgb() only.
    const hex = s.match(/^#?([0-9a-f]{3}|[0-9a-f]{6})$/i);
    if (hex) return { hex: normalizeHex(hex[1]), format: 'hex' };
    const rgb = s.match(/^rgba?\(\s*(\d+)[\s,]+(\d+)[\s,]+(\d+)/i);
    if (rgb) return { hex: toHex({ r: +rgb[1], g: +rgb[2], b: +rgb[3] }), format: 'rgb' };
    return null;
  }
}

export interface Formats {
  hex: string;
  rgb: string;
  hsl: string;
  hsb: string;
  cmyk: string;
  lab: string;
}

export function formats(hex: string): Formats {
  try {
    return color.formatColor(hex);
  } catch {
    const { r, g, b } = toRgb(hex);
    const [h, s, v] = hexToHsv(hex);
    return {
      hex: normalizeHex(hex),
      rgb: `rgb(${r}, ${g}, ${b})`,
      hsl: '',
      hsb: `hsb(${Math.round(h)}, ${Math.round(s * 100)}%, ${Math.round(v * 100)}%)`,
      cmyk: '',
      lab: '',
    };
  }
}

// ─── HSV (picker) ───────────────────────────────────────────────────────────

/** h in 0–360, s and v in 0–1. */
export function hexToHsv(hex: string): [number, number, number] {
  const { r, g, b } = toRgb(hex);
  const R = r / 255, G = g / 255, B = b / 255;
  const max = Math.max(R, G, B), min = Math.min(R, G, B), d = max - min;
  let h = 0;
  if (d) {
    if (max === R) h = ((G - B) / d) % 6;
    else if (max === G) h = (B - R) / d + 2;
    else h = (R - G) / d + 4;
    h *= 60;
    if (h < 0) h += 360;
  }
  return [h, max ? d / max : 0, max];
}

export function hsvToHex(h: number, s: number, v: number): string {
  const f = (n: number) => {
    const k = (n + h / 60) % 6;
    return v - v * s * Math.max(0, Math.min(k, 4 - k, 1));
  };
  return toHex({ r: f(5) * 255, g: f(3) * 255, b: f(1) * 255 });
}

// ─── OKLab / OKLCH (hints, hue names) ───────────────────────────────────────

export function oklch(hex: string): { l: number; c: number; h: number } {
  const { r, g, b } = toRgb(hex);
  const R = srgbToLinear(r), G = srgbToLinear(g), B = srgbToLinear(b);
  const l = Math.cbrt(0.4122214708 * R + 0.5363325363 * G + 0.0514459929 * B);
  const m = Math.cbrt(0.2119034982 * R + 0.6806995451 * G + 0.1073969566 * B);
  const s = Math.cbrt(0.0883024619 * R + 0.2817188376 * G + 0.6299787005 * B);
  const L = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s;
  const A = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
  const Bb = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  let h = (Math.atan2(Bb, A) * 180) / Math.PI;
  if (h < 0) h += 360;
  return { l: L, c: Math.hypot(A, Bb), h };
}

export function hueName(hex: string): string {
  const { l, c, h } = oklch(hex);
  if (c < 0.03) return l > 0.85 ? 'white' : l < 0.3 ? 'black' : 'grey';
  if (h < 20 || h >= 350) return 'pink-red';
  if (h < 45) return 'red';
  if (h < 70) return 'orange';
  if (h < 85) return l < 0.6 ? 'brown' : 'orange';
  if (h < 115) return 'yellow';
  if (h < 165) return 'green';
  if (h < 200) return 'turquoise';
  if (h < 265) return 'blue';
  if (h < 310) return 'violet';
  return 'magenta';
}

/** Simple OKLab distance, used only for ranking hint candidates. */
export function okDistance(a: string, b: string) {
  const A = oklch(a), B = oklch(b);
  const ax = A.c * Math.cos((A.h * Math.PI) / 180), ay = A.c * Math.sin((A.h * Math.PI) / 180);
  const bx = B.c * Math.cos((B.h * Math.PI) / 180), by = B.c * Math.sin((B.h * Math.PI) / 180);
  return Math.hypot(A.l - B.l, ax - bx, ay - by);
}

/** Interpolate two hex colours in linear-light RGB (for the animation's blending). */
export function mixHex(a: string, b: string, t: number): string {
  const A = toRgb(a), B = toRgb(b);
  const lin = (x: number, y: number) => {
    const v = srgbToLinear(x) * (1 - t) + srgbToLinear(y) * t;
    const s = v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055;
    return s * 255;
  };
  return toHex({ r: lin(A.r, B.r), g: lin(A.g, B.g), b: lin(A.b, B.b) });
}
