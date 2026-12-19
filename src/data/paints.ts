/**
 * hex2paint — acrylic paint library.
 *
 * Each entry is a generic artist-quality acrylic colour (no specific brand),
 * identified by common name + Colour Index pigment code(s).
 *
 * hex  = MASSTONE colour (dried, applied opaquely ~10 mil / thick), in sRGB.
 *        Converted from CIELAB (assumed D65). Out-of-gamut colours (strong yellows,
 *        cadmium orange, ceruleans) are gamut-mapped: hue kept, nearest sRGB colour.
 *        Transparent pigments (phthalos, quinacridones, dioxazine, PY150...) have
 *        very dark, low-chroma masstones: their brilliance only appears in tints.
 * tintingStrength = relative scale, 1 ≈ average earth (burnt sienna). Values are
 *        a consensus estimate from handprint.com / manufacturer descriptions;
 *        no published dataset gives one comparable number for all pigments.
 *        (Golden's "Tint Strength" figure is a different, undocumented scale and
 *        was NOT used directly.)
 *
 * Data confidence per entry:
 *   [measured]  CIELAB published by Golden Artist Colors for its Heavy Body line
 *               (product pages, Pigment Detail Chart, justpaint.org Munsell/CIELAB
 *               table), found via search snippets in Dec 2026. A good proxy for
 *               the generic pigment but still one manufacturer's batch.
 *   [estimated] Lab chosen by the data agent from pigment knowledge, placed
 *               relative to the measured entries. Treat as ±5–10 ΔE.
 * No spectral reflectance curves are included: none could be retrieved verbatim,
 * and invented spectra are worse than letting the engine upsample from hex.
 *
 * Sources:
 *   https://www.goldenpaints.com/technicaldata/pigment
 *   https://justpaint.org/munsell-and-cielab-for-golden-hb-and-fluid-acrylics-w-light-and-new-colors-032921
 *   https://goldenartistcolors.com/products/heavy-body-acrylic-color-<name>
 *   https://www.handprint.com/HP/WCL/pigmt1.html (tinting strength / opacity ratings)
 * See docs/RESEARCH.md for details.
 *
 * Generated values; edit by hand freely.
 */
import type { Paint } from '../types';

export const ACRYLIC_LIBRARY: Paint[] = [
  // ── Whites ─────────────────────────────────────────────
  // Titanium: Golden HB #1380 L*98.28 a*-0.9 b*1.67 (measured). Zinc / mixing white: estimated.
  // Tinting strength: titanium ~4x zinc (Golden, handprint).
  { id: 'titanium-white', name: 'Titanium White', hex: '#fafaf7', tintingStrength: 1.8, medium: 'acrylic', pigments: ['PW6'], opacity: 'opaque' }, // [measured] Lab 98.28 -0.9 1.67
  { id: 'zinc-white', name: 'Zinc White', hex: '#f4f5f4', tintingStrength: 0.5, medium: 'acrylic', pigments: ['PW4'], opacity: 'semi-transparent' }, // [estimated] Lab 96.5 -0.6 0.6
  { id: 'mixing-white', name: 'Mixing White (Titanium-Zinc)', hex: '#f7f8f6', tintingStrength: 1.2, medium: 'acrylic', pigments: ['PW6', 'PW4'], opacity: 'semi-opaque' }, // [estimated] Lab 97.6 -0.8 1.2
  // ── Blacks ─────────────────────────────────────────────
  // Mars Black: Golden HB #1200 L*25.47 a*0.81 b*0.42 (measured; glossy film incl. specular, hence
  // L*≈25 not 0). Ivory/Carbon: estimated relative to Mars Black (ivory warmer & weaker, carbon
  // cooler & stronger).
  { id: 'mars-black', name: 'Mars Black', hex: '#3e3c3c', tintingStrength: 2.5, medium: 'acrylic', pigments: ['PBk11'], opacity: 'opaque' }, // [measured] Lab 25.47 0.81 0.42
  { id: 'ivory-black', name: 'Ivory Black', hex: '#3c3a38', tintingStrength: 1.6, medium: 'acrylic', pigments: ['PBk9'], opacity: 'semi-opaque' }, // [estimated] Lab 24.6 0.6 1.4
  { id: 'carbon-black', name: 'Carbon Black', hex: '#383839', tintingStrength: 3, medium: 'acrylic', pigments: ['PBk7'], opacity: 'opaque' }, // [estimated] Lab 23.6 0.2 -0.6
  // ── Yellows ─────────────────────────────────────────────
  // Measured (Golden HB / justpaint.org table): Cadmium Yellow Light L*88.89 a*-1.72 b*94.38,
  // Cadmium Yellow Medium L*83.91 a*15.55 b*94.46, Hansa Yellow Light L*86.94 a*-3.48 b*87.5 (column
  // labelling in source ambiguous -> medium confidence), Hansa Yellow Opaque PY74 L*85.41 a*11.09
  // b*93.99, Yellow Ochre L*57.53 a*16.17 b*37.79. Out-of-sRGB yellows are gamut-mapped (hue kept).
  // Others estimated.
  { id: 'hansa-yellow-light', name: 'Hansa Yellow Light', hex: '#fdd800', tintingStrength: 1.2, medium: 'acrylic', pigments: ['PY3'], opacity: 'semi-transparent' }, // [measured] Lab 86.94 -3.48 87.5 (gamut-clipped)
  { id: 'hansa-yellow-medium', name: 'Hansa Yellow Medium', hex: '#fec400', tintingStrength: 1.3, medium: 'acrylic', pigments: ['PY73'], opacity: 'semi-transparent' }, // [estimated] Lab 83 8 90 (gamut-clipped)
  { id: 'azo-yellow-medium', name: 'Azo Yellow Medium', hex: '#ffc000', tintingStrength: 1.4, medium: 'acrylic', pigments: ['PY74'], opacity: 'semi-opaque' }, // [measured] Lab 85.41 11.09 93.99 (gamut-clipped) — Golden Hansa Yellow Opaque (PY74) values used
  { id: 'cadmium-yellow-light', name: 'Cadmium Yellow Light', hex: '#ffd600', tintingStrength: 1.6, medium: 'acrylic', pigments: ['PY35'], opacity: 'opaque' }, // [measured] Lab 88.89 -1.72 94.38 (gamut-clipped)
  { id: 'cadmium-yellow-medium', name: 'Cadmium Yellow Medium', hex: '#feb900', tintingStrength: 1.7, medium: 'acrylic', pigments: ['PY35'], opacity: 'opaque' }, // [measured] Lab 83.91 15.55 94.46 (gamut-clipped)
  { id: 'primary-yellow', name: 'Primary Yellow', hex: '#ffd000', tintingStrength: 1.3, medium: 'acrylic', pigments: ['PY74'], opacity: 'semi-opaque' }, // [estimated] Lab 87 1.5 91 (gamut-clipped)
  { id: 'nickel-azo-yellow', name: 'Nickel Azo Yellow', hex: '#ad862b', tintingStrength: 1.2, medium: 'acrylic', pigments: ['PY150'], opacity: 'transparent' }, // [estimated] Lab 58 6 52
  { id: 'bismuth-vanadate-yellow', name: 'Bismuth Vanadate Yellow', hex: '#f9db00', tintingStrength: 1.3, medium: 'acrylic', pigments: ['PY184'], opacity: 'opaque' }, // [estimated] Lab 87.5 -6.5 88 (gamut-clipped)
  { id: 'yellow-ochre', name: 'Yellow Ochre', hex: '#b77e48', tintingStrength: 0.8, medium: 'acrylic', pigments: ['PY43'], opacity: 'opaque' }, // [measured] Lab 57.53 16.17 37.79
  { id: 'raw-sienna', name: 'Raw Sienna', hex: '#946232', tintingStrength: 0.7, medium: 'acrylic', pigments: ['PBr7'], opacity: 'semi-transparent' }, // [estimated] Lab 46 15 35
  // ── Oranges ─────────────────────────────────────────────
  // Measured: Golden HB Cadmium Orange (#1070) L*63.85 a*53.5 b*63.6, Pyrrole Orange L*55.97 a*59.52
  // b*53.43 (cadmium orange gamut-mapped).
  { id: 'cadmium-orange', name: 'Cadmium Orange', hex: '#ff6a23', tintingStrength: 1.7, medium: 'acrylic', pigments: ['PO20'], opacity: 'opaque' }, // [measured] Lab 63.85 53.5 63.6 (gamut-clipped)
  { id: 'pyrrole-orange', name: 'Pyrrole Orange', hex: '#ee4f2a', tintingStrength: 2, medium: 'acrylic', pigments: ['PO73'], opacity: 'semi-opaque' }, // [measured] Lab 55.97 59.52 53.43
  // ── Reds & magentas ─────────────────────────────────────────────
  // Measured (Golden HB): Cadmium Red Medium #1100 L*42.93 a*51.21 b*29.2; Pyrrole Red #1277 L*42.26
  // a*54.6 b*31.25; Quinacridone Magenta #1305 L*31.41 a*27.69 b*2.75; Quinacridone Red (PV19) #1310
  // L*37.74 a*40.88 b*15.2; Quinacridone Crimson L*28.5 a*14.39 b*3.26 (thin-film reading, medium
  // confidence); Medium Magenta L*51.76 a*47.31 b*-17.15 (used for Primary Magenta). Others
  // estimated.
  { id: 'cadmium-red-light', name: 'Cadmium Red Light', hex: '#ce3e31', tintingStrength: 1.7, medium: 'acrylic', pigments: ['PR108'], opacity: 'opaque' }, // [estimated] Lab 48 56 40
  { id: 'cadmium-red-medium', name: 'Cadmium Red Medium', hex: '#b73738', tintingStrength: 1.7, medium: 'acrylic', pigments: ['PR108'], opacity: 'opaque' }, // [measured] Lab 42.93 51.21 29.2
  { id: 'pyrrole-red', name: 'Pyrrole Red', hex: '#b92f34', tintingStrength: 2, medium: 'acrylic', pigments: ['PR254'], opacity: 'opaque' }, // [measured] Lab 42.26 54.6 31.25
  { id: 'naphthol-red-light', name: 'Naphthol Red Light', hex: '#c2373c', tintingStrength: 1.6, medium: 'acrylic', pigments: ['PR112'], opacity: 'semi-transparent' }, // [estimated] Lab 45 55 30
  { id: 'quinacridone-red', name: 'Quinacridone Red', hex: '#983842', tintingStrength: 2.2, medium: 'acrylic', pigments: ['PV19'], opacity: 'transparent' }, // [measured] Lab 37.74 40.88 15.2
  { id: 'permanent-rose', name: 'Permanent Rose', hex: '#983658', tintingStrength: 2.2, medium: 'acrylic', pigments: ['PV19'], opacity: 'transparent' }, // [estimated] Lab 38 44 2
  { id: 'quinacridone-magenta', name: 'Quinacridone Magenta', hex: '#723747', tintingStrength: 2.5, medium: 'acrylic', pigments: ['PR122'], opacity: 'transparent' }, // [measured] Lab 31.41 27.69 2.75
  { id: 'quinacridone-crimson', name: 'Quinacridone Crimson', hex: '#5a3b3f', tintingStrength: 2.3, medium: 'acrylic', pigments: ['PR206'], opacity: 'transparent' }, // [measured] Lab 28.5 14.39 3.26
  { id: 'alizarin-crimson-hue', name: 'Alizarin Crimson Hue', hex: '#60353a', tintingStrength: 2, medium: 'acrylic', pigments: ['PR206', 'PV19'], opacity: 'transparent' }, // [estimated] Lab 27.5 20 5
  { id: 'primary-magenta', name: 'Primary Magenta', hex: '#ba599a', tintingStrength: 1.8, medium: 'acrylic', pigments: ['PR122', 'PW6'], opacity: 'semi-opaque' }, // [measured] Lab 51.76 47.31 -17.15 — Golden Medium Magenta values used; student "primary magenta" is usually PR122 reduced with white
  // ── Earths ─────────────────────────────────────────────
  // Measured: Burnt Sienna L*33.67 a*16.86 b*12.58 (Golden Fluid #2020 page), Raw Umber Golden HB
  // #1350 L*29.25 a*1.04 b*2.67. Others estimated. Iron oxides vary a lot by source/brand.
  { id: 'burnt-sienna', name: 'Burnt Sienna', hex: '#6e453c', tintingStrength: 1, medium: 'acrylic', pigments: ['PBr7'], opacity: 'semi-opaque' }, // [measured] Lab 33.67 16.86 12.58
  { id: 'raw-umber', name: 'Raw Umber', hex: '#484441', tintingStrength: 1, medium: 'acrylic', pigments: ['PBr7'], opacity: 'opaque' }, // [measured] Lab 29.25 1.04 2.67
  { id: 'burnt-umber', name: 'Burnt Umber', hex: '#4c3e37', tintingStrength: 1, medium: 'acrylic', pigments: ['PBr7'], opacity: 'opaque' }, // [estimated] Lab 27.5 5 6.5
  { id: 'red-oxide', name: 'Red Oxide', hex: '#83463a', tintingStrength: 1.2, medium: 'acrylic', pigments: ['PR101'], opacity: 'opaque' }, // [estimated] Lab 37 25 19
  { id: 'venetian-red', name: 'Venetian Red', hex: '#924e3e', tintingStrength: 1.1, medium: 'acrylic', pigments: ['PR101'], opacity: 'opaque' }, // [estimated] Lab 41 27 22
  { id: 'transparent-red-iron-oxide', name: 'Transparent Red Iron Oxide', hex: '#6c392a', tintingStrength: 1.1, medium: 'acrylic', pigments: ['PR101'], opacity: 'transparent' }, // [estimated] Lab 30 21 19
  // ── Violets ─────────────────────────────────────────────
  // Dioxazine Purple: Golden HB #1150 L*25.04 a*2.62 b*1.33 (measured; masstone reads almost black).
  // Ultramarine Violet: estimated.
  { id: 'dioxazine-purple', name: 'Dioxazine Purple', hex: '#403a39', tintingStrength: 4.5, medium: 'acrylic', pigments: ['PV23'], opacity: 'transparent' }, // [measured] Lab 25.04 2.62 1.33
  { id: 'ultramarine-violet', name: 'Ultramarine Violet', hex: '#4f4063', tintingStrength: 0.7, medium: 'acrylic', pigments: ['PV15'], opacity: 'semi-transparent' }, // [estimated] Lab 30 14 -18
  // ── Blues ─────────────────────────────────────────────
  // Measured (Golden HB / justpaint.org 1/4" disc): Ultramarine Blue #1400 L*24.11 a*14.01 b*-27.81;
  // Phthalo Blue GS L*25.61 a*6.98 b*-18.05; Cobalt Blue L*36.63 a*9.51 b*-46.66; Cerulean Blue
  // Chromium (PB36) L*42.76 a*-12.04 b*-32.29. Others estimated.
  { id: 'ultramarine-blue', name: 'Ultramarine Blue', hex: '#353463', tintingStrength: 1.3, medium: 'acrylic', pigments: ['PB29'], opacity: 'semi-transparent' }, // [measured] Lab 24.11 14.01 -27.81
  { id: 'phthalo-blue-gs', name: 'Phthalo Blue (Green Shade)', hex: '#383a58', tintingStrength: 5.5, medium: 'acrylic', pigments: ['PB15:3'], opacity: 'transparent' }, // [measured] Lab 25.61 6.98 -18.05
  { id: 'phthalo-blue-rs', name: 'Phthalo Blue (Red Shade)', hex: '#35355c', tintingStrength: 5, medium: 'acrylic', pigments: ['PB15:1'], opacity: 'transparent' }, // [estimated] Lab 24 11 -23
  { id: 'cobalt-blue', name: 'Cobalt Blue', hex: '#1156a2', tintingStrength: 0.7, medium: 'acrylic', pigments: ['PB28'], opacity: 'semi-transparent' }, // [measured] Lab 36.63 9.51 -46.66
  { id: 'cerulean-blue', name: 'Cerulean Blue', hex: '#006d95', tintingStrength: 0.9, medium: 'acrylic', pigments: ['PB36'], opacity: 'opaque' }, // [measured] Lab 42.76 -12.04 -32.29 (gamut-clipped)
  { id: 'prussian-blue', name: 'Prussian Blue', hex: '#2e3843', tintingStrength: 4, medium: 'acrylic', pigments: ['PB27'], opacity: 'transparent' }, // [estimated] Lab 23 -1 -8
  { id: 'indanthrone-blue', name: 'Indanthrone Blue', hex: '#373648', tintingStrength: 2.5, medium: 'acrylic', pigments: ['PB60'], opacity: 'semi-transparent' }, // [estimated] Lab 23.5 5 -11
  { id: 'manganese-blue-hue', name: 'Manganese Blue Hue', hex: '#0090ae', tintingStrength: 2, medium: 'acrylic', pigments: ['PB15:3', 'PW6'], opacity: 'semi-transparent' }, // [estimated] Lab 55 -25 -30 (gamut-clipped)
  { id: 'primary-cyan', name: 'Primary Cyan', hex: '#0081a8', tintingStrength: 2.5, medium: 'acrylic', pigments: ['PB15:3', 'PW6'], opacity: 'semi-opaque' }, // [estimated] Lab 50 -20 -38 (gamut-clipped)
  // ── Greens ─────────────────────────────────────────────
  // Measured: Phthalo Green BS Golden HB #1270 L*27.19 a*-8.89 b*-4.8; Chromium Oxide Green L*44.19
  // a*-15.5 b*16.04 (justpaint.org). Others estimated; convenience greens are multi-pigment and vary
  // by brand (pigments listed are typical, not universal).
  { id: 'phthalo-green-bs', name: 'Phthalo Green (Blue Shade)', hex: '#2b4447', tintingStrength: 5, medium: 'acrylic', pigments: ['PG7'], opacity: 'transparent' }, // [measured] Lab 27.19 -8.89 -4.8
  { id: 'phthalo-green-ys', name: 'Phthalo Green (Yellow Shade)', hex: '#2a5044', tintingStrength: 4.5, medium: 'acrylic', pigments: ['PG36'], opacity: 'transparent' }, // [estimated] Lab 31 -17 3
  { id: 'chromium-oxide-green', name: 'Chromium Oxide Green', hex: '#586f4d', tintingStrength: 0.9, medium: 'acrylic', pigments: ['PG17'], opacity: 'opaque' }, // [measured] Lab 44.19 -15.5 16.04
  { id: 'viridian', name: 'Viridian', hex: '#31544f', tintingStrength: 0.7, medium: 'acrylic', pigments: ['PG18'], opacity: 'transparent' }, // [estimated] Lab 33 -14 -1
  { id: 'sap-green', name: 'Sap Green', hex: '#475134', tintingStrength: 2, medium: 'acrylic', pigments: ['PG7', 'PY150'], opacity: 'semi-transparent' }, // [estimated] Lab 33 -10 16
  { id: 'permanent-green-light', name: 'Permanent Green Light', hex: '#69b248', tintingStrength: 2, medium: 'acrylic', pigments: ['PG7', 'PY3', 'PW6'], opacity: 'semi-opaque' }, // [estimated] Lab 66 -42 46
  { id: 'hookers-green', name: 'Hooker\'s Green', hex: '#36473b', tintingStrength: 3, medium: 'acrylic', pigments: ['PG7', 'PO48'], opacity: 'semi-transparent' }, // [estimated] Lab 28.5 -10 5
  // ── Greys ─────────────────────────────────────────────
  // Estimated. Payne's Grey is usually ultramarine/phthalo + black; Neutral Grey modelled as a
  // Munsell N5 equivalent (Golden sells N2–N8 neutral greys).
  { id: 'paynes-grey', name: 'Payne\'s Grey', hex: '#3a434d', tintingStrength: 2.5, medium: 'acrylic', pigments: ['PB29', 'PBk9'], opacity: 'semi-opaque' }, // [estimated] Lab 28 -1 -7
  { id: 'neutral-grey', name: 'Neutral Grey (N5)', hex: '#797979', tintingStrength: 1, medium: 'acrylic', pigments: ['PBk7', 'PW6'], opacity: 'opaque' }, // [estimated] Lab 51 0 0
];

/** Classic "Zorn-plus" split-primary starter that most acrylic painters already own. */
export const STARTER_PALETTE_IDS: string[] = [
  'titanium-white',
  'mars-black',
  'hansa-yellow-light',
  'yellow-ochre',
  'cadmium-red-medium',
  'quinacridone-magenta',
  'ultramarine-blue',
  'phthalo-blue-gs',
  'burnt-sienna',
  'burnt-umber',
];

export interface PalettePreset {
  id: string;
  name: string;
  description: string;
  paintIds: string[];
}

/** Well-known limited palettes the user can start from. */
export const PALETTE_PRESETS: PalettePreset[] = [
  {
    id: 'starter',
    name: 'Starter',
    description: 'Split-primary basics plus earths: covers most subjects with ten common tubes.',
    paintIds: STARTER_PALETTE_IDS,
  },
  {
    id: 'zorn',
    name: 'Zorn',
    description:
      'Anders Zorn’s four-colour palette: ochre, red, black and white. Warm, harmonious skin tones; black acts as a muted blue.',
    paintIds: ['titanium-white', 'yellow-ochre', 'cadmium-red-light', 'ivory-black'],
  },
  {
    id: 'split-primary',
    name: 'Split primary',
    description:
      'A warm and a cool version of each primary plus white, so you can mix clean secondaries without muddying.',
    paintIds: [
      'titanium-white',
      'hansa-yellow-light',
      'cadmium-yellow-medium',
      'cadmium-red-light',
      'quinacridone-magenta',
      'ultramarine-blue',
      'phthalo-blue-gs',
    ],
  },
  {
    id: 'cmy',
    name: 'CMY primaries',
    description:
      'Printer-style cyan, magenta and yellow with white and black: the widest gamut from the fewest tubes.',
    paintIds: ['primary-cyan', 'primary-magenta', 'primary-yellow', 'titanium-white', 'carbon-black'],
  },
  {
    id: 'earth',
    name: 'Earth',
    description:
      'Iron-oxide earths with ultramarine, black and white: low-chroma, natural landscapes and portraits.',
    paintIds: [
      'titanium-white',
      'yellow-ochre',
      'raw-sienna',
      'burnt-sienna',
      'red-oxide',
      'raw-umber',
      'burnt-umber',
      'ultramarine-blue',
      'mars-black',
    ],
  },
];
