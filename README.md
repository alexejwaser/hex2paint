# hex2paint

Turn any screen colour into a real acrylic paint recipe, using only the tubes you own.

Pick a colour (hex, rgb, hsl, hsb, cmyk, lab, oklch, CSS names, or a swatch file such as Adobe `.ase`), or drop in a reference image and use the eyedropper. hex2paint works out which of your paints to mix and in what ratio, e.g. `6 parts Titanium White · 1½ parts Yellow Ochre · ½ part Burnt Umber`, and predicts how close the mix will get (CIEDE2000 ΔE).

## How the mixing works

Paint does not mix like light. hex2paint models pigments physically:

- every paint is turned into a spectral reflectance curve (38 bands, 380–750 nm), with a gloss correction (Saunderson) and spectral priors for transparent pigments such as phthalos and quinacridones,
- mixtures are computed with **Kubelka-Munk** theory (K/S blending weighted by each paint's tinting strength), so blue + yellow gives green, phthalo overpowers white, and white tints lose chroma the way they do on a real palette,
- an inverse solver searches combinations of up to 2–4 paints from *your* palette, optimises the weights on CIEDE2000 and rounds them to parts you can actually measure out.

Details and sources: [`docs/ALGORITHM.md`](docs/ALGORITHM.md). Pigment data and a survey of similar tools: [`docs/RESEARCH.md`](docs/RESEARCH.md).

Recipes are a starting point: screen calibration, lighting and the darker shift of acrylics as they dry all matter. Mix a test swatch.

## Features

- **Palettes** of the paints you own: 54 common acrylics by pigment code, presets (Zorn, split primary, CMY, earth), custom paints.
- **Colour mode**: text input in any format, visual picker, swatch import (`.ase`, `.aco`, `.act`, `.gpl`, Procreate `.swatches`, text/CSS/JSON).
- **Image mode**: loupe eyedropper with 1px / 3×3 / 5×5 sampling, dominant colours, pick markers.
- **Collections**: save recipes to general collections or to the collection of the image they came from; export as `.ase` or text.
- Everything is stored locally in your browser (localStorage + IndexedDB). No account, no server.

Keyboard: `/` colour field · `I` colour/image · `S` save · `C` copy recipe · `1–3` alternatives · `P` palette · `L` library · `?` all shortcuts.

## Development

```bash
npm install
npm run dev      # http://localhost:5173
npm test         # vitest: engine, colour parsing, swatch IO, data
npm run build
```

Stack: Vite, React, TypeScript, no UI libraries. Fonts: Instrument Serif + Uncut Sans (Fontsource).

```
src/engine   spectral Kubelka-Munk model, inverse solver, Web Worker client
src/color    colour parsing & formatting
src/io       swatch files, image loading & sampling
src/data     acrylic paint library and palette presets
src/store    local persistence
src/ui       components and styles
```

Oil paints are planned; the data model already carries a `medium`.
