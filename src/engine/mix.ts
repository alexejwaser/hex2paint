/**
 * Forward model: predict the colour of a physical paint mixture.
 *
 * Model (details and sources in docs/ALGORITHM.md):
 *   1. Each paint's masstone hex is upsampled to a 38-band reflectance curve R_m(λ)
 *      (or its measured `reflectance` is used). This is the *measured* reflectance,
 *      which includes light bounced off the glossy paint surface.
 *   2. Saunderson correction removes that surface contribution to get the body
 *      reflectance R∞ of the paint layer. This matters a lot for transparent,
 *      high-strength pigments (phthalos, quinacridones): their measured masstone is
 *      dark and dull (~4 % flat gloss reflection on top of a very absorbing body), but
 *      once the gloss is removed the body spectrum is strongly coloured, so their tints
 *      come out clean and saturated as in reality.
 *   3. Kubelka-Munk: K/S(λ) = (1 - R∞)² / 2R∞.
 *   4. Reduced two-constant KM: per paint a scattering S (scalar; titanium white = 1) is chosen
 *      so the absorption magnitude matches its tinting strength; K(λ) = S · K/S(λ).
 *      Transparent pigments with a spectral prior (pigments.ts) get K(λ) from the prior and a
 *      wavelength-dependent S(λ) that keeps the masstone.
 *   5. K/S_mix(λ) = Σ w_i K_i(λ) / Σ w_i S_i(λ)  (w = volume weights);  R∞ = 1 + K/S - √(K/S² + 2·K/S).
 *   6. Forward Saunderson (add the surface back, volume-weighted k1), R_m -> XYZ (D65, CIE 1931 2°)
 *      -> linear sRGB, clipped to the gamut.
 */
import type { Paint } from '../types';
import {
  SIZE, CMF_X, CMF_Y, CMF_Z, clamp01, hexToLinear, linearToHex, linearToReflectance,
  linearToLab, xyzToLinear, type Vec3,
} from './spectral';
import { hasPrior, priorBodyReflectance } from './pigments';

/**
 * Saunderson surface correction.
 * k1: external (specular) surface reflection — ~0.04 for a binder with n ≈ 1.5 measured
 *     with the specular component included, which matches measured gloss-acrylic masstones
 *     (blacks and phthalos bottom out around L* 23–26).
 * k2: internal reflection of diffuse light at the surface (0.4–0.6 in the literature).
 * Each paint gets its own k1 (paintK1): the full value for colours at or above the gloss floor
 * (measured gloss masstones), fading to 0 for paints darker than half of it — such colours
 * cannot contain the gloss, so they are treated as already-body reflectances (screen colours
 * a user typed in). A mixture uses the volume-weighted k1 of its paints, so mixing a paint
 * with itself always returns exactly its own colour.
 */
export const SAUNDERSON = { enabled: true, k1: 0.04, k2: 0.6 };
/**
 * Reduced two-constant KM. For each paint we know K/S(λ) from its masstone but not K and S
 * separately. We take S as one scalar per paint (relative to titanium white = 1) and fix it so
 * that the paint's absorption magnitude matches its tinting strength T:
 *   K_lum = ALPHA · T  (K at the body's luminous K/S),  S = K_lum / (K/S)_lum,
 * capped at T / T_REF_WHITE so whites (K/S ≈ 0) get S proportional to their whitening power.
 * Mixture: K/S_mix(λ) = Σ w_i S_i (K/S)_i(λ) / Σ w_i S_i  — so S_i acts as the effective
 * concentration multiplier.
 */
export const ALPHA = 1.5;
export const T_REF_WHITE = 1.8;

export function scatteringPower(tintingStrength: number, yBody: number): number {
  const y = Math.min(0.9995, Math.max(BODY_R_MIN, yBody));
  const ksLum = ((1 - y) * (1 - y)) / (2 * y);
  return tintingStrength * Math.min(1 / T_REF_WHITE, ALPHA / ksLum);
}

/** Bound on the wavelength variation of S for prior pigments. */
const S_RANGE = 64;
let WBUF = new Float64Array(8);
const KBUF = new Float64Array(SIZE);
const SBUF = new Float64Array(SIZE);

/** Body reflectance floor (avoids K/S → ∞). */
const BODY_R_MIN = 0.0005;
const BODY_R_MAX = 0.9995;

interface Source {
  /** Measured reflectance (including surface). */
  rm: Float64Array;
  minR: number;
  /** CI code with a spectral prior (transparent high-strength pigments). */
  prior: string;
}

export interface Optical {
  /** Absorption K per wavelength band (relative units; titanium white S = 1). */
  k: Float64Array;
  /** Scattering S per wavelength band (constant unless the paint has a spectral prior). */
  s: Float64Array;
  /** Mean scattering power: the solver's concentration scale (conc = volume weight × strength). */
  strength: number;
  /** Prior pigment code used for the K shape, if any. */
  prior?: string;
  /** Darkest measured reflectance sample of the paint. */
  minR: number;
  /** k1 the ks were computed with. */
  k1: number;
}

const sourceByKey = new Map<string, Source>();
const sourceByArray = new WeakMap<number[], Source>();
const opticalCache = new Map<string, Optical>();

function sourceFor(paint: Paint): Source {
  if (paint.reflectance && paint.reflectance.length === SIZE) {
    let s = sourceByArray.get(paint.reflectance);
    if (!s) {
      const rm = Float64Array.from(paint.reflectance, (v) => Math.max(0, v));
      s = { rm, minR: Math.min(...rm), prior: '' };
      sourceByArray.set(paint.reflectance, s);
    }
    return s;
  }
  const prior = SAUNDERSON.enabled && hasPrior(paint.pigments) ? paint.pigments![0] : '';
  const key = `${paint.hex.toLowerCase()}|${prior}`;
  let s = sourceByKey.get(key);
  if (!s) {
    const rm = linearToReflectance(hexToLinear(paint.hex));
    s = { rm, minR: Math.min(...rm), prior };
    if (sourceByKey.size > 4000) sourceByKey.clear();
    sourceByKey.set(key, s);
  }
  return s;
}

/** Surface reflection k1 attributed to a paint with darkest measured sample `minR`. */
export function paintK1(minR: number, bodyFloor = 0): number {
  if (!SAUNDERSON.enabled) return 0;
  const K1 = SAUNDERSON.k1;
  const t = Math.min(1, Math.max(0, (minR - 0.5 * K1) / (0.6 * K1)));
  let k1 = Math.min(K1, 0.98 * minR) * t;
  if (bodyFloor > 0) {
    // largest k1 that keeps the body reflectance of the darkest band >= bodyFloor
    const k2 = SAUNDERSON.k2;
    const A = (bodyFloor * (1 - k2)) / (1 - k2 * bodyFloor);
    k1 = Math.min(k1, Math.max(0, (minR - A) / (1 - A)));
  }
  return k1;
}

/**
 * Minimum body reflectance in a paint's absorption bands, by opacity class. Opaque pigments
 * (cadmiums, iron oxides, titanium) scatter strongly, so even where they absorb their body
 * reflects a few percent; attributing the whole dark floor of their measured masstone to gloss
 * would make them absurdly strong in mixtures (a cadmium red that turns any yellow red).
 * Transparent pigments really are near-black in their absorption bands.
 */
export const BODY_FLOOR: Record<string, number> = {
  opaque: 0.09,
  'semi-opaque': 0.05,
  'semi-transparent': 0.015,
  transparent: 0,
};
const DEFAULT_BODY_FLOOR = 0.03;

function bodyReflectance(rm: number, k1: number): number {
  let r = rm;
  if (SAUNDERSON.enabled) {
    const d = rm - k1;
    r = d <= 0 ? 0 : d / ((1 - k1) * (1 - SAUNDERSON.k2) + SAUNDERSON.k2 * d);
  }
  return r < BODY_R_MIN ? BODY_R_MIN : r > BODY_R_MAX ? BODY_R_MAX : r;
}


/**
 * Optical data (K, S, surface k1) for a paint (cached).
 */
export function opticalFor(paint: Paint): Optical {
  const src = sourceFor(paint);
  const floor = src.prior ? 0 : (paint.opacity ? BODY_FLOOR[paint.opacity] ?? DEFAULT_BODY_FLOOR : DEFAULT_BODY_FLOOR);
  const kk = paintK1(src.minR, floor);
  const strength = paint.tintingStrength > 0 && Number.isFinite(paint.tintingStrength) ? paint.tintingStrength : 1;
  const key = paint.reflectance ? null : `${paint.hex.toLowerCase()}|${strength}|${kk}|${src.prior}|${SAUNDERSON.enabled}|${SAUNDERSON.k2}`;
  if (key) {
    const hit = opticalCache.get(key);
    if (hit) return hit;
  }
  const ksM = new Float64Array(SIZE);
  let yBody = 0;
  for (let i = 0; i < SIZE; i++) {
    const r = bodyReflectance(src.rm[i], kk);
    ksM[i] = ((1 - r) * (1 - r)) / (2 * r);
    yBody += CMF_Y[i] * r;
  }
  const k = new Float64Array(SIZE);
  const sc = new Float64Array(SIZE);
  let o: Optical;
  if (src.prior) {
    // Two-constant: K(λ) from the pigment's spectral prior (governs tints and mixtures),
    // S(λ) = K / (K/S)_masstone so the masstone still matches the measured colour.
    // S is bounded to [S̄/S_RANGE, S̄·S_RANGE]; outside that the masstone gives way.
    const prior = priorBodyReflectance(src.prior, yBody);
    let yPrior = 0;
    for (let i = 0; i < SIZE; i++) yPrior += CMF_Y[i] * prior[i];
    const sMean = scatteringPower(strength, yPrior);
    for (let i = 0; i < SIZE; i++) {
      const r = prior[i];
      k[i] = (((1 - r) * (1 - r)) / (2 * r)) * sMean;
      sc[i] = Math.min(sMean * S_RANGE, Math.max(sMean / S_RANGE, k[i] / ksM[i]));
    }
    o = { k, s: sc, strength: sMean, minR: src.minR, k1: kk, prior: src.prior };
  } else {
    const sMean = scatteringPower(strength, yBody);
    for (let i = 0; i < SIZE; i++) { k[i] = ksM[i] * sMean; sc[i] = sMean; }
    o = { k, s: sc, strength: sMean, minR: src.minR, k1: kk };
  }
  if (key) {
    if (opticalCache.size > 4000) opticalCache.clear();
    opticalCache.set(key, o);
  }
  return o;
}

/**
 * Mix by *effective* concentrations (already multiplied by strength; need not be normalised).
 * Returns gamut-clipped linear sRGB.
 */
export function mixConcentrations(opticals: Optical[], conc: ArrayLike<number>): Vec3 {
  const n = opticals.length;
  // volume weights w_j = conc_j / strength_j;  K/S_mix = Σ w K / Σ w S
  const w = WBUF.length >= n ? WBUF : (WBUF = new Float64Array(n));
  let wSum = 0;
  for (let j = 0; j < n; j++) { w[j] = Math.max(0, conc[j]) / opticals[j].strength; wSum += w[j]; }
  if (!(wSum > 0)) { for (let j = 0; j < n; j++) w[j] = 1; wSum = n || 1; }
  let k1 = 0;
  for (let j = 0; j < n; j++) k1 += (w[j] / wSum) * opticals[j].k1;
  const KB = KBUF, SB = SBUF;
  KB.fill(0); SB.fill(0);
  for (let j = 0; j < n; j++) {
    const wj = w[j];
    if (wj === 0) continue;
    const ok = opticals[j].k, os = opticals[j].s;
    for (let i = 0; i < SIZE; i++) { KB[i] += wj * ok[i]; SB[i] += wj * os[i]; }
  }
  const sat = SAUNDERSON.enabled;
  const k2 = SAUNDERSON.k2, a = (1 - k1) * (1 - k2);
  let x = 0, y = 0, z = 0;
  for (let i = 0; i < SIZE; i++) {
    const ks = SB[i] > 0 ? KB[i] / SB[i] : 0;
    const ri = 1 + ks - Math.sqrt(ks * ks + 2 * ks);
    const r = sat ? k1 + (a * ri) / (1 - k2 * ri) : ri;
    x += CMF_X[i] * r; y += CMF_Y[i] * r; z += CMF_Z[i] * r;
  }
  const l = xyzToLinear([x, y, z]);
  return [clamp01(l[0]), clamp01(l[1]), clamp01(l[2])];
}

/** Convert volume weights to effective concentrations. */
export function weightsToConc(opticals: Optical[], weights: ArrayLike<number>): number[] {
  return opticals.map((o, j) => Math.max(0, weights[j]) * o.strength);
}

/** Convert effective concentrations back to normalised volume weights. */
export function concToWeights(opticals: Optical[], conc: ArrayLike<number>): number[] {
  const w = opticals.map((o, j) => Math.max(0, conc[j]) / o.strength);
  const s = w.reduce((a, b) => a + b, 0) || 1;
  return w.map((v) => v / s);
}

export function mixWeightsLinear(opticals: Optical[], weights: ArrayLike<number>): Vec3 {
  return mixConcentrations(opticals, weightsToConc(opticals, weights));
}

export function mixWeightsLab(opticals: Optical[], weights: ArrayLike<number>): Vec3 {
  return linearToLab(mixWeightsLinear(opticals, weights));
}

export function mixWeightsHex(opticals: Optical[], weights: ArrayLike<number>): string {
  return linearToHex(mixWeightsLinear(opticals, weights));
}
