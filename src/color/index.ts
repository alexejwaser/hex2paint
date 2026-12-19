/**
 * Colour parsing & formatting for hex2paint.
 * Parsing is deliberately forgiving: whitespace/case tolerant, commas or spaces,
 * optional '#', bare number lists. Out-of-gamut values are clamped to sRGB.
 */
import type { ParsedColor, RGB } from '../types';
import {
  type Vec3,
  cmykToSrgb,
  hexToSrgb,
  hslToSrgb,
  hsvToSrgb,
  hwbToSrgb,
  labToSrgb,
  lchToLab,
  linearToSrgb,
  oklabToLinSrgb,
  srgbToCmyk,
  srgbToHex,
  srgbToHsl,
  srgbToHsv,
  srgbToLab,
  srgbToLinear,
} from './convert';
import { NAMED_COLORS } from './named';

export { NAMED_COLORS } from './named';
export * from './convert';

/* ---------------- tokens ---------------- */

interface Tok {
  v: number;
  unit: '' | '%' | 'deg' | 'rad' | 'grad' | 'turn';
}

const NUM_RE = /^([+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?)(%|deg|rad|grad|turn)?$/i;

function tokenize(body: string): Tok[] | null {
  const parts = body
    .trim()
    .split(/[\s,/]+/)
    .filter(Boolean);
  const out: Tok[] = [];
  for (const p of parts) {
    if (/^none$/i.test(p)) {
      out.push({ v: 0, unit: '' });
      continue;
    }
    const m = NUM_RE.exec(p);
    if (!m) return null;
    out.push({ v: parseFloat(m[1]), unit: (m[2]?.toLowerCase() ?? '') as Tok['unit'] });
  }
  return out;
}

function hueDeg(t: Tok): number {
  switch (t.unit) {
    case 'rad':
      return (t.v * 180) / Math.PI;
    case 'grad':
      return t.v * 0.9;
    case 'turn':
      return t.v * 360;
    default:
      return t.v;
  }
}

/** Percentage-ish component → 0–1; plain numbers are treated as percent numbers (CSS hsl()). */
const pct = (t: Tok) => t.v / 100;

/** Value where `%` maps 100% → `full`, plain number taken as-is. */
const ref = (t: Tok, full: number) => (t.unit === '%' ? (t.v / 100) * full : t.v);

/* ---------------- hex ---------------- */

function parseHex(s: string): string | null {
  let h = s.replace(/^#|^0x/i, '');
  if (!/^[0-9a-f]+$/i.test(h)) return null;
  if (h.length === 3 || h.length === 4) h = [...h.slice(0, 3)].map((c) => c + c).join('');
  else if (h.length === 8) h = h.slice(0, 6);
  else if (h.length !== 6) return null;
  return '#' + h.toLowerCase();
}

/* ---------------- functions ---------------- */

type FnParser = (t: Tok[]) => Vec3 | null;

const rgbFn: FnParser = (t) => {
  if (t.length < 3) return null;
  return [0, 1, 2].map((i) => (t[i].unit === '%' ? t[i].v / 100 : t[i].v / 255)) as Vec3;
};

const hslFn: FnParser = (t) => (t.length < 3 ? null : hslToSrgb(hueDeg(t[0]), pct(t[1]), pct(t[2])));
const hsvFn: FnParser = (t) => (t.length < 3 ? null : hsvToSrgb(hueDeg(t[0]), pct(t[1]), pct(t[2])));
const hwbFn: FnParser = (t) => (t.length < 3 ? null : hwbToSrgb(hueDeg(t[0]), pct(t[1]), pct(t[2])));

const cmykFn: FnParser = (t) => {
  if (t.length < 4) return null;
  const q = t.slice(0, 4);
  const fractions = q.every((x) => x.unit === '' && x.v <= 1) && q.some((x) => x.v > 0 && x.v < 1);
  const vals = q.map((x) => (x.unit === '%' ? x.v / 100 : fractions ? x.v : x.v / 100));
  return cmykToSrgb(vals[0], vals[1], vals[2], vals[3]);
};

const labFn: FnParser = (t) =>
  t.length < 3 ? null : labToSrgb([ref(t[0], 100), ref(t[1], 125), ref(t[2], 125)]);

const lchFn: FnParser = (t) =>
  t.length < 3 ? null : labToSrgb(lchToLab([ref(t[0], 100), ref(t[1], 150), hueDeg(t[2])]));

/** OKLab L accepts 0–1 or a percentage. Some users write 0–100 without %, accept that too. */
const okL = (t: Tok) => (t.unit === '%' ? t.v / 100 : t.v > 1 ? t.v / 100 : t.v);

const oklabFn: FnParser = (t) =>
  t.length < 3
    ? null
    : (oklabToLinSrgb([okL(t[0]), ref(t[1], 0.4), ref(t[2], 0.4)]).map(linearToSrgb) as Vec3);

const oklchFn: FnParser = (t) => {
  if (t.length < 3) return null;
  const C = ref(t[1], 0.4);
  const h = (hueDeg(t[2]) * Math.PI) / 180;
  return oklabToLinSrgb([okL(t[0]), C * Math.cos(h), C * Math.sin(h)]).map(linearToSrgb) as Vec3;
};

const FUNCTIONS: Record<string, [string, FnParser]> = {
  rgb: ['rgb', rgbFn],
  rgba: ['rgb', rgbFn],
  hsl: ['hsl', hslFn],
  hsla: ['hsl', hslFn],
  hsv: ['hsv', hsvFn],
  hsva: ['hsv', hsvFn],
  hsb: ['hsb', hsvFn],
  hsba: ['hsb', hsvFn],
  hwb: ['hwb', hwbFn],
  cmyk: ['cmyk', cmykFn],
  device_cmyk: ['cmyk', cmykFn],
  lab: ['lab', labFn],
  cielab: ['lab', labFn],
  lch: ['lch', lchFn],
  oklab: ['oklab', oklabFn],
  oklch: ['oklch', oklchFn],
};

/* ---------------- public API ---------------- */

/** Parse any supported colour syntax (hex, rgb(), "r g b", hsl(), hsv/hsb, cmyk(), lab(), oklch(), CSS names). null if invalid. */
export function parseColor(input: string): ParsedColor | null {
  if (typeof input !== 'string') return null;
  const s = input.trim().replace(/;$/, '').trim();
  if (!s) return null;
  const lower = s.toLowerCase();

  // CSS named colour (allow "Rebecca Purple", "light-blue")
  const compact = lower.replace(/[\s_-]+/g, '');
  if (NAMED_COLORS[compact]) return { hex: NAMED_COLORS[compact], format: 'named' };

  // hex
  if (/^(#|0x)?[0-9a-f]+$/i.test(s)) {
    const hex = parseHex(s);
    return hex ? { hex, format: 'hex' } : null;
  }

  // function form: name(...) or "name 1 2 3"
  const fm = /^([a-z][a-z-]*)\s*(?:\(\s*([^)]*?)\s*\)?|[:\s]\s*(.+))$/i.exec(lower);
  if (fm) {
    const name = fm[1].replace('-', '_');
    const entry = FUNCTIONS[name];
    if (!entry) return null;
    const toks = tokenize(fm[2] ?? fm[3] ?? '');
    if (!toks) return null;
    const rgb = entry[1](toks);
    if (!rgb || rgb.some((c) => !Number.isFinite(c))) return null;
    return { hex: srgbToHex(rgb), format: entry[0] };
  }

  // bare number list
  const toks = tokenize(s);
  if (!toks) return null;
  if (toks.length === 3 && toks.every((t) => t.unit === '' || t.unit === '%')) {
    return { hex: srgbToHex(rgbFn(toks)!), format: 'rgb' };
  }
  if (toks.length === 4 && toks.every((t) => t.unit === '' || t.unit === '%')) {
    const last = toks[3];
    const looksAlpha = last.unit === '' && last.v <= 1 && toks.slice(0, 3).some((t) => t.v > 100 || !Number.isInteger(last.v));
    if (!looksAlpha && toks.every((t) => t.v <= 100)) return { hex: srgbToHex(cmykFn(toks)!), format: 'cmyk' };
    if (last.v <= 1 && toks.slice(0, 3).every((t) => t.v <= 255)) {
      return { hex: srgbToHex(rgbFn(toks)!), format: 'rgb' };
    }
  }
  return null;
}

export function hexToRgb(hex: string): RGB {
  const h = parseHex(hex.trim()) ?? '#000000';
  const [r, g, b] = hexToSrgb(h);
  return { r: Math.round(r * 255), g: Math.round(g * 255), b: Math.round(b * 255) };
}

export function rgbToHex(rgb: RGB): string {
  return srgbToHex([rgb.r / 255, rgb.g / 255, rgb.b / 255]);
}

/** Normalise any hex-ish string to '#rrggbb', or null. */
export function normalizeHex(hex: string): string | null {
  return parseHex(hex.trim());
}

/** CIE Lab (D50) of a hex colour. */
export function hexToLab(hex: string): Vec3 {
  return srgbToLab(hexToSrgb(normalizeHex(hex) ?? '#000000'));
}

const r0 = (v: number) => {
  const n = Math.round(v);
  return n === 0 ? 0 : n; // no "-0"
};

/** Display strings for a colour in several formats, keyed by format name. */
export function formatColor(hex: string): { hex: string; rgb: string; hsl: string; hsb: string; cmyk: string; lab: string } {
  const h = normalizeHex(hex) ?? '#000000';
  const srgb = hexToSrgb(h);
  const { r, g, b } = hexToRgb(h);
  const [hh, ss, ll] = srgbToHsl(srgb);
  const [vh, vs, vv] = srgbToHsv(srgb);
  const cmyk = srgbToCmyk(srgb);
  const [L, A, B] = srgbToLab(srgb);
  return {
    hex: h.toUpperCase(),
    rgb: `rgb(${r}, ${g}, ${b})`,
    hsl: `hsl(${r0(hh) % 360}, ${r0(ss * 100)}%, ${r0(ll * 100)}%)`,
    hsb: `hsb(${r0(vh) % 360}, ${r0(vs * 100)}%, ${r0(vv * 100)}%)`,
    cmyk: `cmyk(${cmyk.map((c) => r0(c * 100)).join(', ')})`,
    lab: `lab(${r0(L)} ${r0(A)} ${r0(B)})`,
  };
}

/** WCAG relative luminance 0–1, for choosing legible text on a swatch. */
export function luminance(hex: string): number {
  const [r, g, b] = hexToSrgb(normalizeHex(hex) ?? '#000000').map(srgbToLinear);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** APCA (0.0.98G-4g) estimated screen luminance. */
function apcaY(hex: string): number {
  const [r, g, b] = hexToSrgb(normalizeHex(hex) ?? '#000000');
  let y = 0.2126729 * r ** 2.4 + 0.7151522 * g ** 2.4 + 0.072175 * b ** 2.4;
  if (y < 0.022) y += (0.022 - y) ** 1.414;
  return y;
}

/** APCA lightness contrast Lc (≈ −108…106) of `text` on `bg`. */
export function apcaContrast(text: string, bg: string): number {
  const yt = apcaY(text);
  const yb = apcaY(bg);
  if (Math.abs(yb - yt) < 0.0005) return 0;
  if (yb > yt) {
    const s = (yb ** 0.56 - yt ** 0.57) * 1.14;
    return s < 0.1 ? 0 : (s - 0.027) * 100;
  }
  const s = (yb ** 0.65 - yt ** 0.62) * 1.14;
  return s > -0.1 ? 0 : (s + 0.027) * 100;
}

/** WCAG 2 contrast ratio (1–21). */
export function contrastRatio(a: string, b: string): number {
  const la = luminance(a);
  const lb = luminance(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

/** Readable text colour (#111 or #fff ink) over a background. Chosen by APCA, which reads better on mid-tones. */
export function inkFor(hex: string): string {
  const dark = Math.abs(apcaContrast('#111111', hex));
  const light = Math.abs(apcaContrast('#ffffff', hex));
  return dark >= light ? '#111111' : '#ffffff';
}
