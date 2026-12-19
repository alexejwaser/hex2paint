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
