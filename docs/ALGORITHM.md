# hex2paint mixing algorithm

How the engine (`src/engine/`) turns a screen colour into a real acrylic recipe, built only from the paints the user owns.

## 1. Why RGB averaging is wrong

Paint mixes **subtractively**. Each pigment absorbs part of the spectrum, and the mixture reflects only the light that *none* of its pigments absorb. Averaging RGB gives grey for blue + yellow. Real paint gives green, because both pigments reflect the green band. Three other effects matter just as much for painters:

- **Tinting strength.** Phthalo blue overwhelms white. One part in ten still gives a strong mid-blue. Earths and zinc white are weak.
- **Tints change hue and chroma.** Red + white goes pink and cooler, not "light red". Dull, near-black masstones (phthalo, quinacridone, dioxazine) turn into clean, brilliant tints.
- **Complements neutralise.** Ultramarine + burnt sienna gives a near-neutral dark. Ochre + ultramarine gives a muddy green, while phthalo + hansa yellow gives a vivid one.

The industry-standard model for all of this is **Kubelka–Munk (KM)** two-flux theory. Coatings colour-matching software has used it for decades, and it underlies both Mixbox and spectral.js.

## 2. Kubelka–Munk in brief

For an opaque layer (thick enough to hide the ground) with absorption K(λ) and scattering S(λ), the body reflectance is

```
R∞ = 1 + K/S − √((K/S)² + 2·K/S)        and inversely        K/S = (1 − R∞)² / (2·R∞)
```

**Two-constant KM** mixes K and S linearly by concentration c_i:

```
(K/S)_mix(λ) = Σ c_i K_i(λ) / Σ c_i S_i(λ)
```

**Single-constant KM** assumes every pigment scatters the same (S_i constant), so K/S itself mixes linearly. It needs only R∞, but it cannot tell a transparent pigment from an opaque one.

**Saunderson correction.** A spectrophotometer, or a photo of a glossy paint-out, also sees light reflected by the binder surface itself:

```
R_measured = k1 + (1 − k1)(1 − k2)·R∞ / (1 − k2·R∞)
```

Here k1 ≈ 0.04 (Fresnel, n ≈ 1.5, specular included) and k2 ≈ 0.4–0.6 (internal diffuse reflection). The correction is standardised in ISO 18314‑2.

## 3. The model we chose

A **reduced two-constant KM with Saunderson correction and spectral priors**, on 38 bands from 380 to 750 nm (10 nm steps).

1. **Reflectance from hex.** If a paint has no measured `reflectance`, its masstone hex is converted to linear sRGB. That is upsampled to a smooth spectrum as a non-negative combination of 7 basis spectra: white, cyan, magenta, yellow, red, green and blue. This is the spectral.js approach (MIT; basis curves and D65-weighted CIE 1931 2° CMFs ported with attribution). It round-trips exactly back to the same sRGB.
2. **Remove the gloss (Saunderson).** The library's hex values are *measured* masstones, so very absorbing paints bottom out at about L* 25 (#383a58 for phthalo blue). That is mostly surface reflection. Subtracting it reveals a strongly coloured, very dark body. Each paint gets its own k1 (`paintK1`): the full 0.04 for colours at or above the gloss floor, fading to 0 for colours darker than half of it. Such colours (e.g. a user-typed `#111`) cannot contain gloss. A mixture uses the volume-weighted k1, so mixing a paint with itself always returns its own hex. We use k2 = 0.6.
3. **K and S from tinting strength.** The masstone fixes only K/S(λ). We pick one scattering scalar per paint, relative to titanium white (S = 1), so that the absorption magnitude matches the paint's `tintingStrength` T:
   `K_lum = ALPHA · T` (ALPHA = 1.5), giving `S = min(T / 1.8, ALPHA·T / (K/S)_lum)`.
   Whites (K/S ≈ 0) get S proportional to their whitening power, so zinc ≈ ¼ of titanium. Dark, strong paints get a small S and a large K. That is why phthalo dominates white and why black + white gives a proper grey ramp.
4. **Spectral priors for transparent pigments** (`pigments.ts`). For a single-pigment paint with CI code PB15:x, PB27, PB29, PB60, PG7, PG36, PG18, PR122, PV19, PR202, PR206 or PV23, the dull masstone says almost nothing about *where* the pigment absorbs. We take a smooth qualitative body-reflectance shape for the pigment (reflectance window and absorption bands, e.g. phthalo blue: window around 450 nm plus a near-infrared rise). We scale it to the masstone's luminance and use it to define **K(λ)**. Then **S(λ) = K / (K/S)_masstone**, bounded to 1/64–64 × its mean, so the measured masstone is still reproduced (all library masstones round-trip within ΔE < 1).

   The physical reading: small transparent pigment particles scatter short wavelengths more. That is why a phthalo masstone looks violet-black while its tints are a clean greenish blue, and why dioxazine's near-neutral masstone gives violet tints. Paints with measured `reflectance` skip the prior.
5. **Mixing.** Volume weights w_i give `(K/S)_mix = Σ w_i K_i / Σ w_i S_i`. Then R∞, then forward Saunderson, then XYZ (D65), then linear sRGB, clipped to the gamut.

**Validated behaviours** (unit tests, real library):

| Mix | Result |
|---|---|
| phthalo blue GS : white 1:10 | `#0072b8` (L46 C44, saturated mid blue) |
| quinacridone magenta : white 1:10 | `#ca5f96` (clear pink) |
| dioxazine : white 1:10 | `#7152da` (violet) |
| ultramarine + burnt sienna 1:1 | `#453d38` (C 5, near-neutral dark) |
| hansa yellow : phthalo 20:1 | `#007646` (vivid green) |
| mars black : white 1:4 | `#7d7070` (neutral grey) |
| ochre + ultramarine | dull grey-green (C 5) |
| hansa + black | olive |

## 4. Inverse problem: target colour to recipe

Industry practice is to start from candidate colorant sets, then iteratively adjust concentrations with a KM forward model, minimising a colour difference under constraints such as min/max amounts and the number of colorants. That is what we do:

1. **Subsets.** Enumerate all paint subsets of size 1 to `maxPaints` (default 3). If C(n,k) exceeds a budget (560 triples, 330 quads), keep only the most useful paints: those ranked best in the 2-paint search, plus the lightest and darkest.
2. **Coarse grid.** Concentrations use a log-ratio (softmax) parameterisation z, so weights always stay on the simplex. A coarse grid evaluates every subset with a cheap CIE94-like distance.
3. **Refinement.** Nelder–Mead in z-space on the true **CIEDE2000** refines the best 24 pairs, 30 triples and 20 quads. A steep penalty keeps every component ≥ 0.2 % by volume (a "touch"). Recipes that still fall below it are dropped, and the smaller subset competes instead.
4. **Practical parts.** Weights become parts: the smallest component is anchored at ¼, ½, 1… part. Amounts below 1 snap to ¼, below 10 to `partStep` (½), below 50 to whole parts, and above that to fives. Integer ratios are reduced by their GCD. We choose the shortest recipe (total ≤ 20 parts preferred) within 0.3 ΔE of the best rounding. **`resultHex` and `deltaE` are recomputed from the rounded parts**, so what is shown is what the painter will get.
5. **Ranking and diversity.** Score = ΔE + 0.7 per extra paint + a small penalty (≤ 1.5) for long recipes. Alternatives must use different paint sets, and a superset of an already chosen set must beat it by > 1 ΔE.

**Quality buckets:** exact < 2, close < 5, approximate < 10, far ≥ 10 (CIEDE2000).

**Performance** (node, this container): 15 paints, maxPaints 3 ≈ 110 ms. 25 paints ≈ 140 ms. All 54 library paints ≈ 180 ms (pruned). maxPaints 4 ≈ 330 ms. `findMixturesAsync` runs in a module Web Worker, latest call wins.

**Accuracy** (10-paint starter palette, 24 everyday targets): median ΔE00 1.3, mean 2.1. Sky blue `#87ceeb` gives 118 white : ¼ phthalo, ΔE 1.4. Out-of-gamut targets such as `#00ff00` or a saturated purple are flagged *far*.

## 5. Limits (worth surfacing in the UI)

- **Gamut.** A screen colour outside the gamut of the user's palette cannot be matched; the best available colour is returned and flagged. The UI should suggest which paint would help, for example "add a phthalo green".
- **Screens are not paint.** Monitor calibration, viewing light and the dry-shift of acrylics (they darken slightly as they dry) all move the real result. Recipes are a starting point. Mix, then test a swatch.
- **Data quality.** Library masstones are partly estimates, tinting strengths are consensus values, and the spectral priors are qualitative shapes, not measurements. Brands differ. Custom paints entered from a screen colour inherit all of these errors.
- **Opaque layers only.** The model predicts paint applied opaquely. Glazes and washes over a ground need the full KM layer equations and are not modelled.
- **Extreme ratios.** Strong pigments legitimately need tiny amounts (1:100+). The UI should phrase sub-1 parts as "a touch". A practical tip for painters: pre-mix a tint first.
- **Oil paint.** It will need its own k1/k2 (different binder index) and recalibrated strengths. The model structure stays the same.

## 6. Sources

- Kubelka–Munk theory: https://en.wikipedia.org/wiki/Kubelka%E2%80%93Munk_theory
- spectral.js (single-constant KM, 7-basis sRGB to reflectance, MIT): https://github.com/rvanwijnen/spectral.js
- Sochorová & Jamriška, *Practical Pigment Mixing for Digital Painting*, ACM TOG 40(6), 2021. KM with a latent pigment space, used for ideas only; Mixbox is CC BY-NC and is not used: https://dcgi.fel.cvut.cz/wp-content/wpallimport-dist/publications/pdf/publications-2021-sochorova-tog-pigments-paper.pdf
- ISO 18314-2:2023, Saunderson correction, KM solutions, tinting strength, hiding power: https://committee.iso.org/standard/81971.html
- Saunderson k1 = 0.04, k2 = 0.4 used in coatings practice (US patent 4005244): https://image-ppubs.uspto.gov/dirsearch-public/print/downloadPdf/4005244
- Multi-flux / KM colour matching; two-flux KM is adequate for opaque pigmented coatings but breaks down for highly transparent pigments (US 9830429): https://image-ppubs.uspto.gov/dirsearch-public/print/downloadPdf/9830429
- KM is sound for opaque coatings, and modifications do not improve match prediction (J. Coat. Technol. Res. 2018): https://link.springer.com/content/pdf/10.1007%2Fs11998-018-0056-5.pdf
- Iterative recipe search with KM forward model and concentration constraints (colour-management patents): https://image-ppubs.uspto.gov/dirsearch-public/print/downloadPdf/10574859 , https://image-ppubs.uspto.gov/dirsearch-public/print/downloadPdf/11381711
- Single-constant KM recipe optimisation for spot colours (JIST 2025): https://library.imaging.org/jist/articles/70/3/030402
- Neural-net vs KM recipe prediction for coatings (ICANN 2022): https://eprints-gro.gold.ac.uk/32816/2/icann22.pdf
- Golden Artist Colors' Virtual Paint Mixer (MXR), an existing tool doing image-pick to recipe from a chosen palette: https://goldenartistcolors.com/mixer-overview , https://goldenartistcolors.com/news/enhanced-golden-paint-mxr
- Sharma, Wu & Dalal (2005), *The CIEDE2000 color-difference formula: implementation notes, supplementary test data* (test pairs used in `spectral.test.ts`): https://hajim.rochester.edu/ece/sites/gsharma/ciede2000/
- Pigment absorption-band positions and tinting strength and opacity background: https://www.handprint.com/HP/WCL/pigmt1.html
