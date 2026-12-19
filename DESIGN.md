---
name: hex2paint
mode: operate
direction: pinned by brief (monochrome chrome, Adobe Color / Coolors cues, Instrument Serif + Uncut Sans)
---

# Design system: hex2paint

## Thesis

The user's colour is the only colour. Chrome is ink on a neutral paper grey with no accent hue, so every saturated pixel on screen is a target, a paint, or a predicted mix. Familiar to people who live in Adobe Color and Coolors: edge-to-edge colour fields, hex codes as the headline, a compact toolbar, single-key shortcuts.

## Colour tokens (`src/index.css`)

Neutral ramp, hue 85 at chroma ≤ 0.005 (reads as a barely-warm grey, not cream). Light and dark are both first-class; `data-theme` on `<html>` overrides `prefers-color-scheme`.

| Token | Light | Dark | Role |
|---|---|---|---|
| `--paper` | oklch(97.2% .0025 85) | oklch(17.5% .003 85) | App ground, panels |
| `--paper-2` | oklch(94.6% .0035 85) | oklch(20.5% .0035 85) | Notes, hover rows, image stage |
| `--paper-3` | oklch(91.2% .004 85) | oklch(24.5% .004 85) | Segmented track, pressed states |
| `--well` | oklch(88.5% .0045 85) | oklch(27.5% .004 85) | Empty mixing well |
| `--line` / `--line-strong` | 87% / 76% | 29% / 40% | Hairlines, control borders |
| `--ink` / `--ink-2` / `--ink-3` | 20.5% / 40% / 51% | 94.5% / 78% / 66% | Text: primary, secondary, tertiary |
| `--danger` | oklch(50% .16 28) | oklch(70% .14 28) | Invalid input only |

Rules: no accent colour. Primary buttons are solid ink with inverse text. Text on user colours always uses `inkFor()` (src/color) at full opacity. Paint chips carry a 1px inner hairline so white paints read on paper.

## Typography

- **Instrument Serif 400** (display): target hex (56–96px), verdict ("Very close", 44px), ΔE value, recipe parts numerals (36px), sheet and library titles. Never on controls.
- **Uncut Sans 400/500/600** (UI): everything else. Base 14px, fixed rem scale 12 / 13 / 14 / 16 / 20 / 28 / 40 / 64.
- Hex codes and figures use `font-variant-numeric: tabular-nums` (`.num`).

## Shape, depth, spacing

- Radii: 5 (small controls), 8 (controls), 12 (panels, compare field, cards). Big colour fields in the studio bleed square to the edges.
- Depth: hairlines first. Shadows only on things that float (popover, sheet, loupe, toast).
- 4px base rhythm; panels pad 24–28px desktop, 16px phone.

## Components

- Buttons `.btn` (default outline, `--primary` ink fill, `--ghost`, `--sm`), `.icon-btn`, segmented `.seg` (radio/tab groups), `.input`, `.chip` (paint dollop, `--c` + `--size`), `.pop` surface. One vocabulary everywhere; kbd hints sit inside the button they trigger.
- Strip (`.strip`): Coolors-like row of edge-to-edge swatches; the selected one widens and shows its hex.
- Sheet: native `<dialog>` from the right for the palette; modal for shortcuts.

## Layout

Desktop: 52px toolbar, then two zones: input (left, ~54%) and mixture (right, min 440px), the palette as a right sheet, the library as its own view. ≤1080px the picker stacks above the value field; ≤820px everything stacks and the page scrolls; ≤560px the target field shrinks to 128px, labels compress, actions go full width.

## Motion

- Routine state: 120–220ms, `cubic-bezier(.16,1,.3,1)`.
- **The mixing well** (signature, `MixStage.tsx`): ~1.25s, rAF-driven. Dollops of each paint, sized by volume, drop into the well (expo-out, 70ms stagger), swirl together under an SVG metaball filter while their colour moves toward the predicted mix, then the merged colour opens out to fill the field; the verdict and ΔE count rise in as it settles. Proportional bar segments grow in step with the drops.
- While a colour is being dragged, results track live (90ms colour change); the full mix plays once the hand stops. Switching alternatives plays a quick circular reveal (520ms).
- `prefers-reduced-motion`: crossfade of the mix colour only; no drops, swirls or rises.
