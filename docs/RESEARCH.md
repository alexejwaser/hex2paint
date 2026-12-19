# hex2paint: research notes

Background research for the paint library (`src/data/paints.ts`) and the mixing engine.
Compiled December 2026. Direct page fetches from this environment were blocked, so figures
come from search-engine snippets of the cited pages. Treat numbers as "published by the
source, not re-verified by hand".

## 1. Why screen colour is not paint colour

- **Screen colour adds light; paint takes it away.** RGB averaging models coloured lights.
  Pigments absorb and scatter light, so blue + yellow paint gives green, not grey, and
  mixtures lose chroma and value in ways RGB cannot predict. ([Mixbox / Sochorová & Jamriška 2021](https://dcgi.fel.cvut.cz/wp-content/wpallimport-dist/publications/pdf/publications-2021-sochorova-tog-pigments-paper.pdf), [Hackaday summary](https://hackaday.com/2025/01/30/digital-paint-mixing-has-been-greatly-improved-with-1930s-math))
- **Kubelka-Munk (KM) theory (1931)** is the standard physical model. Each pigment has an
  absorption K(λ) and a scattering S(λ). A mixture's K and S are concentration-weighted sums,
  and reflectance follows from K/S. The **two-constant** form (separate K and S per pigment) is
  what paint labs use. The **single-constant** form (only K/S) is what Spectral.js uses, and
  it works when one strongly scattering white dominates. ([Wikipedia](https://en.wikipedia.org/wiki/Kubelka%E2%80%93Munk_theory), [Spectral.js](https://npmjs.com/package/spectral.js))
- **Acrylic-specific KM work.** Rochester Institute of Technology (RIT) built a spectral and
  colorimetric database of artist acrylics ([Okumura 2005 thesis](https://repository.rit.edu/theses/8126/)).
  Zhao & Berns compared ways to derive K and S for acrylic-emulsion paints: black-white,
  infinite, masstone-tint and two-region ([Col. Res. Appl.](https://zendy.io/title/10.1002/col.20525)).
  Berns (2022) used spectra of **58 Golden Heavy Body acrylics** to compute 831 masstones,
  tints and tones with two-constant KM ([IS&T Archiving](https://library.imaging.org/archiving/articles/19/1/10)).
  The K/S tables themselves are not freely downloadable. Manufacturers treat K and S curves as
  intellectual property ([open-km README](https://www.github.com/lwander/open-km)). Golden reportedly
  released its spectra free when researchers asked ([Real-Time Rendering blog](https://www.realtimerendering.com/blog/?p=3788)).
  A request to Golden is the most promising route to real data.
- **Tinting strength dominates real recipes.** Phthalo blue overwhelms white or yellow at tiny
  ratios. Cobalt and zinc white barely shift a mix. One gram of phthalo is not one gram of
  ochre, so a recipe must account for strength, not just hue.
- **Masstone vs. undertone.** Transparent pigments (phthalos, quinacridones, dioxazine, PY150)
  look nearly black in masstone, as Golden's measured L* values of about 25 show. Their chroma
  only appears in tints. A single hex per paint therefore under-describes them. This is the
  main reason a spectral or K+S model beats hex-only mixing.

## 2. Data used for the paint library

| Source | What it provides | Used for |
|---|---|---|
| [Golden Heavy Body Pigment Detail Chart](https://www.goldenpaints.com/technicaldata/pigment) and product pages (`goldenartistcolors.com/products/heavy-body-acrylic-color-*`) | Spectrophotometer CIELAB, Munsell, Golden "Tint Strength", CI pigment | Measured masstone Lab for 24 paints |
| [justpaint.org Munsell/CIELAB table, Golden HB and Fluid](https://justpaint.org/munsell-and-cielab-for-golden-hb-and-fluid-acrylics-w-light-and-new-colors-032921) | Readings at 10 mil drawdowns and 1/4" discs | Cross-check, plus cobalt, cerulean, chromium oxide, cadmium yellows |
| [Golden Munsell listing](https://goldenartistcolors.com/resources/munsell-notation-listing-heavy-body-acrylics) | Munsell notation (sometimes conflicts with CIELAB) | Sanity check only |
| handprint.com (B. MacEvoy pigment pages), retailer descriptions | Qualitative tinting strength, opacity | `tintingStrength` and `opacity` estimates |

Examples of the measured values (Golden HB, L*a*b*): Titanium White 98.28 / -0.9 / 1.67;
Ultramarine Blue 24.11 / 14.01 / -27.81; Phthalo Blue GS 25.61 / 6.98 / -18.05;
Quinacridone Magenta 31.41 / 27.69 / 2.75; Cadmium Red Medium 42.93 / 51.21 / 29.2;
Pyrrole Red 42.26 / 54.6 / 31.25; Yellow Ochre 57.53 / 16.17 / 37.79;
Cadmium Yellow Light 88.89 / -1.72 / 94.38; Mars Black 25.47 / 0.81 / 0.42;
Dioxazine Purple 25.04 / 2.62 / 1.33; Cobalt Blue 36.63 / 9.51 / -46.66.

Caveats:
- **Sources disagree by 1–3 ΔE.** Golden's product page and pigment chart differ for Pyrrole
  Red and Ultramarine, likely different batches.
- **Golden's "Tint Strength" is not a relative-strength ratio.** Titanium scores 42 and Raw
  Sienna 88 on an undocumented scale, so it was not used.
- **Black readings include gloss.** Blacks read L* ≈ 25 because glossy films are measured
  including specular reflection. Keep that in mind when comparing against a "#000" target.
- **Yellows and some blues exceed sRGB.** Strong yellows, cadmium orange and the ceruleans lie
  outside the sRGB gamut. They were gamut-mapped (hue kept, nearest sRGB colour), so the
  on-screen swatch is slightly duller or darker than the real paint.
- **About half the library is estimated.** Each entry is tagged `[measured]` or `[estimated]`
  in the source file.
- **No spectral curves were included,** because none could be retrieved verbatim.

## 3. Survey of existing tools

| Tool | What it does | How it mixes | Good | Missing / weak |
|---|---|---|---|---|
| **[Golden Paint MXR (Virtual Paint Mixer)](https://goldenartistcolors.com/mixer-overview)** | Mix Golden acrylics and, since 2024, Williamsburg oils on screen. Match a target colour. | Spectrophotometric data from thousands of measured mixes ([justpaint](https://justpaint.org/golden-and-will), [news](https://goldenartistcolors.com/news/enhanced-golden-paint-mxr)) | Real measured data, brand-accurate, the industry reference. | Locked to one brand. No image picking or saved collections. Golden itself notes monitor limits ([justpaint](https://justpaint.org/?p=7501)). |
| **[Mixbox](https://cdn.jsdelivr.net/gh/scrtwpns/mixbox@master/README.md)** (Secret Weapons; in Rebelle and Flip/Procreate-style apps) | Realistic digital pigment mixing. RGB in, RGB out. | KM with a latent space of 4 measured "primary" pigments ([paper](https://dcgi.fel.cvut.cz/wp-content/wpallimport-dist/publications/pdf/publications-2021-sochorova-tog-pigments-paper.pdf)) | Fast. Blue + yellow gives a convincing green. | Simulates mixing, not recipes. Does not know which tubes you own. Licence is non-commercial. |
| **[Spectral.js](https://npmjs.com/package/spectral.js)** (MIT) | Mixes colours in JS/GLSL. | Single-constant KM on 7-band reflectance upsampled from RGB | Easy to use, permissive licence | No per-paint tinting strength or K/S data. Not an inverse (recipe) solver. |
| **[Color Mixing Tools / Color2Drop](https://zsolt-kovacs.unibs.it/colormixingtools)** (Zsolt Kovacs, Univ. Brescia) | RGB, Lab or Munsell to drop-count recipes for measured paint lines | KM from measured paint bases. 25 brand lines plus the Kremer historical pigment database. | Real inverse solver with real data. Recipes in drops. | Desktop, access on request, dated UI. |
| **Real Paint Mixing Tools** ([iOS](https://apps.apple.com/app/id1593248741)) | Opaque recipes for Golden, Liquitex and other lines, from an image picker | Measured brand data (KM-type) | Brand-accurate | Subscription-gated. Mobile only. |
| **Mixable, HueBuddy, Paletio, schirleMix, Undertint** ([Mixable](https://apps.apple.com/app/id6769655280), [HueBuddy](https://apps.apple.com/us/app/id6746095358)) | Pick a colour from a photo and get a recipe from "paints you own" | Mixable states KM. The others are unspecified. | Same core idea as hex2paint, so the market exists. | Mostly mobile, paywalled, opaque about accuracy. Few show ΔE or warn when a colour is unreachable. |
| **[miciwan/PaintMixing](https://github.com/miciwan/PaintMixing)**, **[SpectralNN recipe builder](https://rtarik.github.io/spectralnn-paint-mixer)** | Experimental open-source recipe solvers | Spectral / KM, NN | Good references for an inverse solver | Research-grade |
| **Coolors / Adobe Color** | Palette generation and extraction from images | Screen colour only (HSB, harmony rules) | The UI conventions professionals know: big full-bleed swatches, hex under each swatch, spacebar or keyboard flow, image picker with draggable loupes, saved libraries | No physical mixing |
| Encycolorpedia and similar "nearest paint" sites | Nearest single commercial paint to a hex code | Lookup by ΔE | Quick | No mixing at all |

## 4. Design implications for hex2paint

1. **Model tinting strength explicitly.** Use KM, ideally two-constant, with white as the main
   scatterer. Scale each paint's K by `tintingStrength` and give transparent pigments low S.
   Never mix in RGB or RYB.
2. **Recipes in parts, not just percentages.** Painters measure in parts, like "6 white : 1
   ochre : a touch of phthalo". Round to simple parts. Phrase tiny amounts (<3%) as "a touch"
   or "a speck". Put the dominant paint (usually white) first.
3. **Prefer fewer paints.** Two or three tubes per mix is the professional norm, and every
   extra pigment lowers chroma. Penalise recipes that add a paint for under about 1 ΔE of
   gain. Offer 2-, 3- and 4-paint alternatives.
4. **Show the honest error.** Display the predicted mix next to the target with ΔE2000.
   - **Out-of-gamut warning.** If the palette cannot reach the target (ΔE > ~5), say so and
     suggest which library paint would close the gap, for example "add Quinacridone Magenta".
5. **Acrylics dry darker.** The wet binder is milky and clears on drying, so wet acrylic
   reads lighter. The shift is most noticeable in darks and transparent colours, typically a
   small step of value (a few L* units). Golden advises mixing a step lighter, and some brands
   (Winsor & Newton, Liquitex) design to minimise it. Show a hint like "mix slightly lighter
   than the swatch; it will darken as it dries." ([justpaint](https://justpaint.org/?p=15107),
   [Winsor & Newton](https://winsornewton.com/blogs/guides/acrylic-colour-shift),
   [Liquitex](https://www.liquitex.com/us/knowledge/what-is-acrylic-paint/))
6. **Screen and lighting caveats.** Uncalibrated screens, photo white balance and studio light
   (warm bulbs vs. daylight) all shift perceived colour. Recommend a calibrated sRGB display
   and daylight-balanced (D65-ish) light. Let users tweak a paint's hex to match their own
   swatch.
7. **Custom paints and brand variation.** The same CI pigment varies by brand in hue, strength
   and opacity (PB15 especially). Generic library entries are starting points. Let users
   swatch their tube and enter or eyedrop its colour.
8. **Data roadmap.** For a big accuracy jump, obtain measured K/S curves (Golden on request,
   the Berns 2022 dataset, or Kovacs' paint data) and fill `Paint.reflectance` or a future
   K/S field. Until then, hex-upsampled reflectance plus tinting strength is a reasonable
   approximation.
9. **UI conventions to borrow** (Coolors / Adobe Color): full-height swatch columns, hex
   labels in monospace, an image picker with draggable sample points, copy-on-click, and
   keyboard shortcuts. Keep the chrome monochrome so the paint colours carry the page.
