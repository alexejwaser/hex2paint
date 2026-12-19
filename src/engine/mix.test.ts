import { describe, expect, it } from 'vitest';
import { deltaE, mixPaints } from './index';
import { hexToLab } from './spectral';
import type { Paint } from '../types';
import { ACRYLIC_LIBRARY } from '../data/paints';

const P = (id: string, hex: string, tintingStrength: number, pigments?: string[]): Paint =>
  ({ id, name: id, hex, tintingStrength, medium: 'acrylic', pigments });

const lch = (hex: string) => {
  const [L, a, b] = hexToLab(hex);
  return { L, C: Math.hypot(a, b), h: ((Math.atan2(b, a) * 180) / Math.PI + 360) % 360 };
};
const mix = (...c: [Paint, number][]) => mixPaints(c.map(([paint, weight]) => ({ paint, weight })));

// Inline test paints (screen-colour style, no pigment priors)
const white = P('white', '#f4f3ee', 1.8);
const phthalo = P('phthalo', '#0f3a72', 5);
const hansa = P('hansa', '#f5d000', 1.2);
const ultramarine = P('ultra', '#1f2f8a', 1.3);
const sienna = P('sienna', '#7a3b22', 1);
const red = P('red', '#c8102e', 1.6);
const ochre = P('ochre', '#c8902a', 0.8);

describe('forward model: inline paints', () => {
  it('mixing a paint with itself returns itself', () => {
    for (const p of [white, phthalo, hansa, ultramarine, sienna, red, ochre]) {
      expect(deltaE(mix([p, 1], [p, 3]), p.hex)).toBeLessThan(0.5);
    }
  });

  it('weights need not be normalised', () => {
    expect(mix([phthalo, 1], [white, 4])).toBe(mix([phthalo, 0.2], [white, 0.8]));
  });

  it('blue + yellow makes green, not grey', () => {
    const g = lch(mix([phthalo, 1], [hansa, 10]));
    expect(g.h).toBeGreaterThan(120);
    expect(g.h).toBeLessThan(200);
    expect(g.C).toBeGreaterThan(15);
  });

  it('adding white raises lightness monotonically and phthalo dominates white', () => {
    let lastL = -1;
    for (const r of [0, 1, 4, 10, 40]) {
      const { L } = lch(r === 0 ? phthalo.hex : mix([phthalo, 1], [white, r]));
      expect(L).toBeGreaterThan(lastL);
      lastL = L;
    }
    // equal parts phthalo + white is still a dark blue (far below the midpoint lightness)
    const half = lch(mix([phthalo, 1], [white, 1]));
    expect(half.L).toBeLessThan(45);
    expect(half.h).toBeGreaterThan(240);
    expect(half.h).toBeLessThan(310);
  });

  it('ultramarine + burnt sienna is a near-neutral dark', () => {
    const n = lch(mix([ultramarine, 1], [sienna, 1]));
    expect(n.L).toBeLessThan(40);
    expect(n.C).toBeLessThan(15);
  });

  it('red + white gives a lighter, pinker (cooler, less chromatic per lightness) red', () => {
    const r = lch(red.hex);
    const pink = lch(mix([red, 1], [white, 6]));
    expect(pink.L).toBeGreaterThan(r.L + 10);
    // hue shifts toward pink/magenta (lower hue angle)
    expect(pink.h).toBeLessThan(r.h + 3);
  });

  it('ochre + ultramarine gives a dull green-grey, much less chromatic than phthalo + hansa', () => {
    const muddy = lch(mix([ochre, 2], [ultramarine, 1]));
    const vivid = lch(mix([phthalo, 1], [hansa, 15]));
    expect(muddy.C).toBeLessThan(vivid.C);
  });
});

describe('forward model: real library (src/data/paints.ts)', () => {
  const lib = (id: string) => {
    const p = ACRYLIC_LIBRARY.find((x) => x.id === id);
    if (!p) throw new Error(`missing library paint ${id}`);
    return p;
  };
  const tw = lib('titanium-white');

  it('every library paint mixed with itself stays close to its masstone', () => {
    for (const p of ACRYLIC_LIBRARY) expect(deltaE(mix([p, 1]), p.hex), p.id).toBeLessThan(2.5);
  });

  it('phthalo blue GS + titanium white 1:10 is a clearly saturated mid blue', () => {
    const c = lch(mix([lib('phthalo-blue-gs'), 1], [tw, 10]));
    expect(c.C).toBeGreaterThan(35);
    expect(c.L).toBeGreaterThan(38);
    expect(c.L).toBeLessThan(65);
    expect(c.h).toBeGreaterThan(250);
    expect(c.h).toBeLessThan(290);
    // far more chromatic than its dull masstone
    expect(c.C).toBeGreaterThan(lch(lib('phthalo-blue-gs').hex).C + 15);
  });

  it('quinacridone magenta + white is a clear pink', () => {
    const c = lch(mix([lib('quinacridone-magenta'), 1], [tw, 10]));
    expect(c.L).toBeGreaterThan(48);
    expect(c.C).toBeGreaterThan(40);
    expect(c.h > 330 || c.h < 10).toBe(true);
  });

  it('dioxazine purple + white is violet even though its masstone looks near-black', () => {
    const c = lch(mix([lib('dioxazine-purple'), 1], [tw, 10]));
    expect(c.C).toBeGreaterThan(40);
    expect(c.h).toBeGreaterThan(280);
    expect(c.h).toBeLessThan(330);
  });

  it('ultramarine + burnt sienna is a near-neutral dark', () => {
    const c = lch(mix([lib('ultramarine-blue'), 1], [lib('burnt-sienna'), 1]));
    expect(c.L).toBeLessThan(35);
    expect(c.C).toBeLessThan(8);
  });

  it('hansa yellow + phthalo blue is a vivid green', () => {
    const c = lch(mix([lib('hansa-yellow-light'), 20], [lib('phthalo-blue-gs'), 1]));
    expect(c.h).toBeGreaterThan(130);
    expect(c.h).toBeLessThan(175);
    expect(c.C).toBeGreaterThan(40);
  });

  it('mars black + white is a neutral grey', () => {
    for (const r of [2, 10]) {
      const c = lch(mix([lib('mars-black'), 1], [tw, r]));
      expect(c.C).toBeLessThan(8);
      expect(c.L).toBeGreaterThan(30);
      expect(c.L).toBeLessThan(85);
    }
  });
});

/**
 * Published real-world reference mixes (tolerant ballpark expectations, not exact colours).
 * Sources (search snippets, Dec 2026):
 *  [O] trycolors "how to mix orange": equal parts yellow + red -> standard orange; more red ->
 *      red-orange; more yellow -> golden; suggested start 5 yellow : 1 red ("red is much stronger").
 *      https://trycolors.com/learn/how-to-mix-orange
 *  [W] Winsor & Newton Professional Acrylic Cadmium Orange: cadmium yellow + cadmium red make orange.
 *      https://eu.winsornewton.com/en-row/products/professional-acrylic-cadmium-orange
 *  [P] Acrylic painting school tester: ultramarine + quinacridone magenta 1:1 -> purple; adding
 *      titanium white (1:1:1 and up) -> lavender. https://acrylicpaintingschool.com/?p=14016
 *  [B] Black + yellow make an earthy, muted green (olive), unlike fresh blue + yellow greens.
 *      https://www.oocities.org/stevebruntlett@btopenworld.com/Documents/Mixinggreen2Web.htm
 *  [T] Winsor & Newton: titanium white "lightens, pastelizes and mutes the colour".
 *      https://eu.winsornewton.com/blogs/masterclass/mixing-white-vs-titanium-white
 *  [N] justpaint.org: complementary pairs mix toward neutral. https://justpaint.org/the-value-of-painting-with-neutral-grays
 */
describe('published reference mixes (real library)', () => {
  const lib = (id: string) => ACRYLIC_LIBRARY.find((x) => x.id === id)!;
  const tw = lib('titanium-white');

  it('[O][W] cadmium yellow + cadmium red 1:1 is orange; more yellow moves toward golden', () => {
    const one = lch(mix([lib('cadmium-yellow-light'), 1], [lib('cadmium-red-medium'), 1]));
    const two = lch(mix([lib('cadmium-yellow-light'), 2], [lib('cadmium-red-medium'), 1]));
    const five = lch(mix([lib('cadmium-yellow-light'), 5], [lib('cadmium-red-medium'), 1]));
    expect(one.h).toBeGreaterThan(38);
    expect(one.h).toBeLessThan(60);
    expect(one.C).toBeGreaterThan(55);
    expect(two.h).toBeGreaterThan(one.h);
    expect(five.h).toBeGreaterThan(two.h);
    expect(five.h).toBeLessThan(80); // still orange, not yellow
  });

  it('[O] hansa yellow + cadmium red: a red-orange needs roughly as much red as yellow, not a touch', () => {
    // 10 : 1 yellow : red must already be a clear orange, far from red-orange (h ≈ 43)
    expect(lch(mix([lib('hansa-yellow-light'), 10], [lib('cadmium-red-medium'), 1])).h).toBeGreaterThan(55);
    expect(lch(mix([lib('hansa-yellow-light'), 1], [lib('cadmium-red-medium'), 1])).h).toBeLessThan(50);
  });

  it('[P] ultramarine + quinacridone magenta 1:1 is purple; with white it is lavender', () => {
    const p = lch(mix([lib('ultramarine-blue'), 1], [lib('quinacridone-magenta'), 1]));
    expect(p.h).toBeGreaterThan(290);
    expect(p.h).toBeLessThan(345);
    expect(p.C).toBeGreaterThan(12);
    // both pigments are strong, so equal white only lifts it a little; more white gives lavender
    const lav1 = lch(mix([lib('ultramarine-blue'), 1], [lib('quinacridone-magenta'), 1], [tw, 1]));
    expect(lav1.L).toBeGreaterThan(p.L + 2);
    expect(lav1.C).toBeGreaterThan(p.C);
    const lav = lch(mix([lib('ultramarine-blue'), 1], [lib('quinacridone-magenta'), 1], [tw, 6]));
    expect(lav.L).toBeGreaterThan(p.L + 12);
    expect(lav.h).toBeGreaterThan(285);
    expect(lav.h).toBeLessThan(345);
  });

  it('[B] yellow + black is a muted olive green; ochre + black an olive-brown', () => {
    const olive = lch(mix([lib('cadmium-yellow-light'), 4], [lib('mars-black'), 1]));
    expect(olive.h).toBeGreaterThan(95);
    expect(olive.h).toBeLessThan(130);
    expect(olive.C).toBeLessThan(40);
    const brown = lch(mix([lib('yellow-ochre'), 4], [lib('mars-black'), 1]));
    expect(brown.h).toBeGreaterThan(70);
    expect(brown.h).toBeLessThan(115);
    expect(brown.C).toBeLessThan(25);
  });

  it('[T] titanium white pastelises: tints lose chroma and red tints shift cooler', () => {
    const red = lch(lib('cadmium-red-medium').hex);
    const tint = lch(mix([lib('cadmium-red-medium'), 1], [tw, 4]));
    expect(tint.L).toBeGreaterThan(red.L);
    expect(tint.C).toBeLessThan(red.C);
    expect(tint.h).toBeLessThan(red.h);
    const ochreTint = lch(mix([lib('yellow-ochre'), 1], [tw, 4]));
    expect(ochreTint.C).toBeLessThan(lch(lib('yellow-ochre').hex).C);
  });

  it('[N] complementary pairs neutralise', () => {
    expect(lch(mix([lib('cadmium-red-medium'), 1], [lib('phthalo-green-bs'), 1])).C).toBeLessThan(15);
    expect(lch(mix([lib('ultramarine-blue'), 1], [lib('burnt-sienna'), 1])).C).toBeLessThan(8);
  });
});

