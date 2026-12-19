/**
 * Spectral priors for transparent, high-strength pigments.
 *
 * Why: a measured masstone of a transparent pigment (phthalo blue, quinacridone magenta,
 * dioxazine…) is dark and dull — mostly gloss plus a little coloured light — so it carries
 * almost no information about *where* in the spectrum the pigment reflects. Yet that is
 * exactly what decides the colour of its tints and mixtures (phthalo tints are a clean
 * green-leaning blue, dioxazine tints are violet, even though the masstones look nearly
 * black). Generic sRGB upsampling puts the colour of a dull masstone in the wrong place.
 *
 * What: for a few Colour Index pigments we give a smooth, qualitative *body reflectance shape*
 * (position of the reflectance window / absorption bands, from published pigment spectra
 * descriptions, e.g. handprint.com pigment pages, Berns "Color Science and the Visual Arts").
 * The shape (scaled to the masstone's luminance) defines the pigment's absorption K(λ);
 * the mixer then derives a wavelength-dependent scattering S(λ) = K / (K/S)_masstone so the
 * measured masstone is still reproduced (within bounds). Physically: small transparent
 * pigment particles scatter short wavelengths more, which is why e.g. a phthalo masstone
 * looks violet-black while its tints are greenish blue.
 *
 * These are approximations, not measurements. A paint with `reflectance` data bypasses them.
 */
import { CMF_Y, SIZE } from './spectral';

const lambda = (i: number) => 380 + 10 * i;
const gauss = (l: number, mu: number, sigma: number) => Math.exp(-0.5 * ((l - mu) / sigma) ** 2);
const rise = (l: number, mid: number, width: number) => 1 / (1 + Math.exp(-(l - mid) / width));

type Shape = (l: number) => number;

/** Body reflectance shapes (relative, 0..1) keyed by CI code. */
const SHAPES: Record<string, Shape> = {
  // Phthalocyanine blues: reflectance window ~430–520 nm, strong absorption 560–700, NIR rise.
  'PB15': (l) => gauss(l, 460, 40) + 0.35 * rise(l, 735, 15),
  'PB15:1': (l) => gauss(l, 455, 38) + 0.35 * rise(l, 735, 15),
  'PB15:3': (l) => gauss(l, 452, 42) + 0.35 * rise(l, 715, 15),
  'PB15:4': (l) => gauss(l, 467, 40) + 0.3 * rise(l, 740, 15),
  'PB15:6': (l) => gauss(l, 458, 40) + 0.35 * rise(l, 735, 15),
  // Prussian blue: broad, dull blue-green window.
  'PB27': (l) => 0.8 * gauss(l, 480, 55) + 0.15 * rise(l, 720, 20),
  // Ultramarine: violet-blue window plus a red/deep-red rise (its reddish cast).
  'PB29': (l) => gauss(l, 438, 36) + 0.6 * rise(l, 670, 18),
  // Indanthrone: dark violet-blue.
  'PB60': (l) => gauss(l, 440, 38) + 0.3 * rise(l, 700, 20),
  // Phthalo greens.
  'PG7': (l) => gauss(l, 505, 38) + 0.15 * rise(l, 740, 15),
  'PG36': (l) => gauss(l, 525, 40) + 0.12 * rise(l, 740, 15),
  // Viridian (hydrated chromium oxide): blue-green window.
  'PG18': (l) => gauss(l, 505, 50) + 0.3 * rise(l, 720, 20),
  // Quinacridones: absorption band in the green, reflect red and (magenta) some violet-blue.
  'PR122': (l) => rise(l, 600, 18) + 0.5 * gauss(l, 415, 35),
  'PV19': (l) => rise(l, 590, 16) + 0.22 * gauss(l, 410, 30),
  'PR206': (l) => 0.9 * rise(l, 612, 18) + 0.12 * gauss(l, 410, 30),
  'PR202': (l) => rise(l, 600, 18) + 0.4 * gauss(l, 415, 35),
  // Dioxazine violet: violet window + deep-red rise.
  'PV23': (l) => gauss(l, 425, 35) + 0.8 * rise(l, 680, 18),
};

export function hasPrior(pigments: string[] | undefined): boolean {
  return !!pigments && pigments.length === 1 && pigments[0].toUpperCase().replace(/\s/g, '') in SHAPES;
}

/**
 * Body reflectance implied by the pigment's prior shape, scaled so its luminous reflectance
 * equals `yBody` (the body luminance of the measured masstone).
 */
export function priorBodyReflectance(pigment: string, yBody: number): Float64Array {
  const shape = SHAPES[pigment.toUpperCase().replace(/\s/g, '')];
  const s = Float64Array.from({ length: SIZE }, (_, i) => shape(lambda(i)));
  const FLOOR = 0.0015;
  const body = (a: number) => Float64Array.from(s, (v) => Math.min(0.98, FLOOR + a * v));
  const lum = (R: Float64Array) => { let y = 0; for (let i = 0; i < SIZE; i++) y += CMF_Y[i] * R[i]; return y; };
  let lo = 0, hi = 1;
  while (lum(body(hi)) < yBody && hi < 64) hi *= 2;
  for (let k = 0; k < 40; k++) {
    const mid = (lo + hi) / 2;
    if (lum(body(mid)) < yBody) lo = mid; else hi = mid;
  }
  return body((lo + hi) / 2);
}
