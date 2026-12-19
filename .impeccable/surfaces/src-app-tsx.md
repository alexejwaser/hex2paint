---
version: 1
slug: "src-app-tsx"
primary_target: "src/App.tsx"
related_targets: ["src/ui"]
---

# Surface brief: Studio (colour/image to paint mixture)

Scope: the whole single-page app (studio, palette sheet, library). Mode: Operate. Audience and job: see PRODUCT.md.
Constraints: brief-pinned type pairing (Instrument Serif + Uncut Sans), mostly monochromatic chrome, Adobe Color / Coolors familiarity, acrylic only.

## Direction contract

THESIS: The user's colour is the only colour. Chrome is ink on a neutral paper grey; every saturated pixel is a target, a paint, or a mix. Refuses the category default of a cheerful colour-tool UI with its own brand accent and rainbow chrome.

OWN-WORLD: Neutral, barely-warm grey ramp (paper, paper-2, paper-3, well) with near-black ink, no accent hue; primary actions are solid ink. Instrument Serif for the hex hero, verdict and recipe parts; Uncut Sans for every control. Edge-to-edge colour fields with square bleed (Coolors), round paint dollops for paints, hairline rules for recipe rows.

STORY: The painter sets a colour (types any format, drags the picker, clicks a swatch, or eyedrops an image), sees their own paints fold into a predicted mix beside the target, reads how close it will be and the parts to measure, then saves it to a collection or the image's collection.

FIRST VIEWPORT: Desktop: 52px toolbar (wordmark, Colour/Image segmented switch centred, Library, palette pill, theme). Left 54%: full-bleed target field with 96px serif hex, picker + value field + swatch strip docked beneath. Right: target/mix split field, verdict in serif with ΔE, proportional bar, recipe rows, alternatives, Save (primary) + Copy, sticky "Mixing from" palette strip. Phone: stacked, target field shrinks to 128px.

FORM: seed: none (pinned) — "simple, mostly monochromatic to focus on the colors… take inspiration from adobe color or coolors… instrument serif + uncut sans". Signature move: the mixing well, metaball dollops sized by volume swirling into the predicted colour.

FINISH: "unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance"
