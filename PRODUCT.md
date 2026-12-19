# Product

<!-- impeccable:product-schema 1 -->

> Written headless from the commissioning brief (no interview was possible). Facts marked *(inferred)* are my reading of the brief, not confirmed answers.

## Platform

web

## Users

Painters who work from digital references: illustrators, muralists, hobby and professional acrylic painters, art students. They sit at a desk or easel with a laptop or phone propped nearby, a reference photo or a brand colour on screen, and a limited set of real tubes in front of them. Their job: "tell me how to mix *this* colour from the paints I actually own, in ratios I can measure with a palette knife." *(inferred: professionals who already know Adobe Color / Coolors.)*

## Product Purpose

hex2paint turns any screen colour into a real paint mixture. The user picks a colour (typed in any format, picked visually, taken from a swatch file, or sampled from an imported image) and gets the exact parts of each of *their own* paints to mix, with an honest prediction of how close the physical mix will be. Success: a painter mixes the recipe and lands on the colour first time, and can come back to the saved formula later.

## Positioning

Mixes are computed from the user's own palette with a pigment-aware model (tinting strength, opacity, subtractive mixing), not from RGB averaging and not from a fixed set of "ideal primaries". The result says plainly when a colour is outside what the palette can reach and which kind of paint would help.

## Operating Context

- Used beside a physical palette, often with paint on the hands: big targets, readable numbers, keyboard shortcuts on desktop, touch on phone.
- Inputs: hex/rgb/hsl/hsb/cmyk/lab/oklch/CSS names; Adobe .ase, Photoshop .aco, GIMP .gpl, text/JSON/CSS swatch lists; JPEG/PNG/WebP reference images.
- Outputs: recipe in parts ("6 parts Titanium White · ½ part Burnt Umber"), copied as text, saved into collections, exported as .ase or plain text.

## Capabilities and Constraints

- Acrylic only in v1. The data model carries `medium` so oil paint can follow; oil is shown as "coming soon".
- Palettes: several, each a list of owned paints from a built-in acrylic library or custom paints (name, colour, tinting strength, opacity). A starter palette exists on first run.
- Collections: general collections, plus one collection per imported image that remembers where each colour was picked.
- Fully client-side: localStorage for palettes/collections/mixes, IndexedDB for image blobs. No accounts, no backend.
- Mixing runs in a Web Worker; results stream in as the colour changes.

## Brand Commitments

- Name: hex2paint.
- Type pairing pinned by the brief: Instrument Serif (display) + Uncut Sans (UI).
- UI is mostly monochromatic so the only saturated colour on screen belongs to the user's colours and paints.
- Professionals should feel at home: cues from Adobe Color and Coolors (edge-to-edge colour fields, compact toolbar, hex codes, shortcuts).
- Getting a mixture should feel satisfying: one clean, quick mixing animation.

## Evidence on Hand

No testimonials, user counts, or accuracy benchmarks exist. Do not claim any. Paint data comes from manufacturer-published masstone colours and pigment codes compiled in `src/data/paints.ts`.

## Product Principles

1. The user's colours are the only colour. Chrome stays ink-on-paper.
2. Honest prediction beats flattering prediction: always show the predicted mix next to the target and say how far off it is.
3. Recipes are for hands, not spreadsheets: readable parts, fractions, few paints.
4. Their palette, not ours: everything is computed from what they own, and editing that palette is always one click away.
5. Nothing blocks the work: animation never delays interaction; everything has a keyboard path.

## Accessibility & Inclusion

WCAG 2.2 AA for chrome. Text on user colours uses computed ink for contrast. Full keyboard operation including the image eyedropper. `prefers-reduced-motion` replaces the mixing animation with a crossfade. Colour values are always also given as text (hex, names), never colour alone.
