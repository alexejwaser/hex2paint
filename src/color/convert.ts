/**
 * Low-level colour space conversions (pure, no DOM).
 * Matrices and constants follow CSS Color Module Level 4.
 * Conventions: sRGB channels as 0–1 floats unless noted; hue in degrees.
 */

export type Vec3 = [number, number, number];

const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : Number.isNaN(v) ? 0 : v);
export const clamp = (v: number, lo: number, hi: number) => (v < lo ? lo : v > hi ? hi : v);

/* ---------- sRGB transfer ---------- */

export function srgbToLinear(c: number): number {
  const a = Math.abs(c);
  const v = a <= 0.04045 ? a / 12.92 : Math.pow((a + 0.055) / 1.055, 2.4);
  return c < 0 ? -v : v;
}

export function linearToSrgb(c: number): number {
  const a = Math.abs(c);
  const v = a <= 0.0031308 ? a * 12.92 : 1.055 * Math.pow(a, 1 / 2.4) - 0.055;
  return c < 0 ? -v : v;
}

/** 0–255 sRGB byte → linear-light 0–1, precomputed. */
export const SRGB8_TO_LINEAR: Float64Array = (() => {
  const t = new Float64Array(256);
  for (let i = 0; i < 256; i++) t[i] = srgbToLinear(i / 255);
  return t;
})();

/* ---------- matrices ---------- */

function mul(m: readonly number[], v: Vec3): Vec3 {
  return [
    m[0] * v[0] + m[1] * v[1] + m[2] * v[2],
    m[3] * v[0] + m[4] * v[1] + m[5] * v[2],
    m[6] * v[0] + m[7] * v[1] + m[8] * v[2],
  ];
}

const LIN_SRGB_TO_XYZ_D65 = [
  506752 / 1228815, 87881 / 245763, 12673 / 70218,
  87098 / 409605, 175762 / 245763, 12673 / 175545,
  7918 / 409605, 87881 / 737289, 1001167 / 1053270,
];
const XYZ_D65_TO_LIN_SRGB = [
  12831 / 3959, -329 / 214, -1974 / 3959,
  -851781 / 878810, 1648619 / 878810, 36519 / 878810,
  705 / 12673, -2585 / 12673, 705 / 667,
];
const D65_TO_D50 = [
  1.0479297925449969, 0.022946870601609652, -0.05019226628920524,
  0.02962780877005599, 0.9904344267538799, -0.017073799063418826,
  -0.009243040646204504, 0.015055191490298152, 0.7518742814281371,
];
const D50_TO_D65 = [
  0.955473421488075, -0.02309845494876471, 0.06325924320057072,
  -0.0283697093338637, 1.0099953980813041, 0.021041441191917323,
  0.012314014864481998, -0.020507649298898964, 1.330365926242124,
];
const D50_WHITE: Vec3 = [0.3457 / 0.3585, 1, (1 - 0.3457 - 0.3585) / 0.3585];

/* ---------- XYZ / Lab (D50, as CSS lab()) ---------- */

const EPS = 216 / 24389;
const KAPPA = 24389 / 27;

export function linSrgbToXyzD50(rgb: Vec3): Vec3 {
  return mul(D65_TO_D50, mul(LIN_SRGB_TO_XYZ_D65, rgb));
}

export function xyzD50ToLinSrgb(xyz: Vec3): Vec3 {
  return mul(XYZ_D65_TO_LIN_SRGB, mul(D50_TO_D65, xyz));
}

export function xyzD50ToLab(xyz: Vec3): Vec3 {
  const f = xyz.map((v, i) => {
    const x = v / D50_WHITE[i];
    return x > EPS ? Math.cbrt(x) : (KAPPA * x + 16) / 116;
  });
  return [116 * f[1] - 16, 500 * (f[0] - f[1]), 200 * (f[1] - f[2])];
}

export function labToXyzD50(lab: Vec3): Vec3 {
  const [L, a, b] = lab;
  const f1 = (L + 16) / 116;
  const f0 = a / 500 + f1;
  const f2 = f1 - b / 200;
  const x = f0 ** 3 > EPS ? f0 ** 3 : (116 * f0 - 16) / KAPPA;
  const y = L > KAPPA * EPS ? f1 ** 3 : L / KAPPA;
  const z = f2 ** 3 > EPS ? f2 ** 3 : (116 * f2 - 16) / KAPPA;
  return [x * D50_WHITE[0], y * D50_WHITE[1], z * D50_WHITE[2]];
}

/** Gamma-encoded sRGB 0–1 → CIE Lab (D50). */
export function srgbToLab(rgb: Vec3): Vec3 {
  return xyzD50ToLab(linSrgbToXyzD50(rgb.map(srgbToLinear) as Vec3));
}

/** CIE Lab (D50) → gamma-encoded sRGB 0–1 (unclamped). */
export function labToSrgb(lab: Vec3): Vec3 {
  return xyzD50ToLinSrgb(labToXyzD50(lab)).map(linearToSrgb) as Vec3;
}

export function lchToLab(lch: Vec3): Vec3 {
  const h = (lch[2] * Math.PI) / 180;
  return [lch[0], lch[1] * Math.cos(h), lch[1] * Math.sin(h)];
}

/* ---------- OKLab ---------- */

export function linSrgbToOklab([r, g, b]: Vec3): Vec3 {
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
}

export function oklabToLinSrgb([L, a, b]: Vec3): Vec3 {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ];
}

/* ---------- cylindrical sRGB models ---------- */

/** h 0–360, s/l 0–1 → sRGB 0–1. */
export function hslToSrgb(h: number, s: number, l: number): Vec3 {
  h = ((h % 360) + 360) % 360;
  s = clamp01(s);
  l = clamp01(l);
  const f = (n: number) => {
    const k = (n + h / 30) % 12;
    const a = s * Math.min(l, 1 - l);
    return l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1));
  };
  return [f(0), f(8), f(4)];
}

/** h 0–360, s/v 0–1 → sRGB 0–1. */
export function hsvToSrgb(h: number, s: number, v: number): Vec3 {
  h = ((h % 360) + 360) % 360;
  s = clamp01(s);
  v = clamp01(v);
  const f = (n: number) => {
    const k = (n + h / 60) % 6;
    return v - v * s * Math.max(0, Math.min(k, 4 - k, 1));
  };
  return [f(5), f(3), f(1)];
}

/** sRGB 0–1 → [h 0–360, s 0–1, l 0–1]. */
export function srgbToHsl([r, g, b]: Vec3): Vec3 {
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  const d = max - min;
  if (d === 0) return [0, 0, l];
  const s = d / (1 - Math.abs(2 * l - 1));
  return [hueOf(r, g, b, max, d), s, l];
}

/** sRGB 0–1 → [h 0–360, s 0–1, v 0–1]. */
export function srgbToHsv([r, g, b]: Vec3): Vec3 {
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const d = max - min;
  if (max === 0) return [0, 0, 0];
  return [d === 0 ? 0 : hueOf(r, g, b, max, d), d / max, max];
}

function hueOf(r: number, g: number, b: number, max: number, d: number): number {
  let h: number;
  if (max === r) h = ((g - b) / d) % 6;
  else if (max === g) h = (b - r) / d + 2;
  else h = (r - g) / d + 4;
  h *= 60;
  return h < 0 ? h + 360 : h;
}

/** Naive (device) CMYK 0–1 → sRGB 0–1. */
export function cmykToSrgb(c: number, m: number, y: number, k: number): Vec3 {
  const kk = 1 - clamp01(k);
  return [(1 - clamp01(c)) * kk, (1 - clamp01(m)) * kk, (1 - clamp01(y)) * kk];
}

/** sRGB 0–1 → naive CMYK 0–1. */
export function srgbToCmyk([r, g, b]: Vec3): [number, number, number, number] {
  const k = 1 - Math.max(r, g, b);
  if (k >= 1) return [0, 0, 0, 1];
  return [(1 - r - k) / (1 - k), (1 - g - k) / (1 - k), (1 - b - k) / (1 - k), k];
}

/** HWB (h deg, w/b 0–1) → sRGB 0–1. */
export function hwbToSrgb(h: number, w: number, bl: number): Vec3 {
  w = clamp01(w);
  bl = clamp01(bl);
  if (w + bl >= 1) {
    const g = w / (w + bl);
    return [g, g, g];
  }
  return hslToSrgb(h, 1, 0.5).map((c) => c * (1 - w - bl) + w) as Vec3;
}

/** Clamp sRGB 0–1 floats and encode as '#rrggbb'. */
export function srgbToHex(rgb: Vec3): string {
  return (
    '#' +
    rgb
      .map((c) => Math.round(clamp01(c) * 255).toString(16).padStart(2, '0'))
      .join('')
  );
}

/** '#rrggbb' (validated by caller) → sRGB 0–1. */
export function hexToSrgb(hex: string): Vec3 {
  const h = hex.replace('#', '');
  return [
    parseInt(h.slice(0, 2), 16) / 255,
    parseInt(h.slice(2, 4), 16) / 255,
    parseInt(h.slice(4, 6), 16) / 255,
  ];
}

/** CIE76 colour difference between two Lab triples. */
export function deltaE76(a: Vec3, b: Vec3): number {
  return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
}
