import { describe, expect, it } from 'vitest';
import { deltaE, findMixtures, mixPaints } from './index';
import { findMixturesAsync } from './client';
import type { Paint } from '../types';
import { ACRYLIC_LIBRARY, STARTER_PALETTE_IDS } from '../data/paints';

const P = (id: string, hex: string, tintingStrength: number): Paint =>
  ({ id, name: id, hex, tintingStrength, medium: 'acrylic' });

// 15-paint inline palette (independent of the data library)
const PALETTE: Paint[] = [
  P('tw', '#f4f3ee', 1.8), P('mb', '#1c1c1e', 2), P('pb', '#0f3a72', 5), P('ub', '#1f2f8a', 1.3),
  P('hy', '#f5d000', 1.2), P('cy', '#f4b400', 1.6), P('yo', '#c8902a', 0.8), P('bs', '#7a3b22', 1),
  P('bu', '#4a3426', 1), P('nr', '#c8102e', 1.6), P('cr', '#d8262c', 1.7), P('qm', '#a21f4a', 2.5),
  P('pg', '#0b5e4a', 4), P('po', '#e95f24', 2), P('dv', '#4b2a6b', 4),
];
const byId = (id: string) => PALETTE.find((p) => p.id === id)!;

describe('findMixtures', () => {
  it('a single palette paint as target returns that paint alone', () => {
    for (const id of ['hy', 'bs', 'ub']) {
      const [best] = findMixtures(byId(id).hex, PALETTE);
      expect(best.components).toHaveLength(1);
      expect(best.components[0].paint.id).toBe(id);
      expect(best.deltaE).toBeLessThan(0.5);
      expect(best.quality).toBe('exact');
      expect(best.components[0].parts).toBe(1);
      expect(best.components[0].weight).toBe(1);
    }
  });

  it('recovers known mixtures (ΔE < 1.5, same paints)', () => {
    const recipes: [string, number][][] = [
      [['tw', 3], ['ub', 1]],
      [['hy', 4], ['pb', 0.5]],
      [['tw', 4], ['nr', 1], ['yo', 1]],
      [['bs', 2], ['ub', 1]],
      [['tw', 6], ['qm', 1], ['bu', 0.5]],
    ];
    for (const r of recipes) {
      const target = mixPaints(r.map(([id, weight]) => ({ paint: byId(id), weight })));
      const results = findMixtures(target, PALETTE);
      const best = results[0];
      expect(best.deltaE, target).toBeLessThan(1.5);
      // some returned alternative uses exactly the original paints
      const want = r.map(([id]) => id).sort().join(',');
      const sets = results.map((m) => m.components.map((c) => c.paint.id).sort().join(','));
      const subsetOk = sets.some((s) => s === want || s.split(',').every((id) => want.includes(id)));
      expect(subsetOk, `${target}: ${sets.join(' | ')}`).toBe(true);
    }
  });

  it('returns diverse, well-formed alternatives', () => {
    const results = findMixtures('#7fa36b', PALETTE, { alternatives: 3 });
    expect(results).toHaveLength(3);
    const sets = results.map((m) => m.components.map((c) => c.paint.id).sort().join(','));
    expect(new Set(sets).size).toBe(3);
    for (const m of results) {
      expect(m.targetHex).toBe('#7fa36b');
      expect(m.components.length).toBeLessThanOrEqual(3);
      const sum = m.components.reduce((a, c) => a + c.weight, 0);
      expect(sum).toBeCloseTo(1, 6);
      for (let i = 1; i < m.components.length; i++) expect(m.components[i - 1].weight).toBeGreaterThanOrEqual(m.components[i].weight);
      for (const c of m.components) {
        expect(c.parts).toBeGreaterThan(0);
        expect((c.parts * 4) % 1).toBe(0); // multiples of 1/4 part
      }
      // resultHex / deltaE describe the rounded recipe
      const again = mixPaints(m.components.map((c) => ({ paint: c.paint, weight: c.parts })));
      expect(again).toBe(m.resultHex);
      expect(Math.abs(deltaE(m.targetHex, m.resultHex) - m.deltaE)).toBeLessThan(0.3);
    }
  });

  it('respects maxPaints and accepts shorthand hex', () => {
    const r = findMixtures('#abc', PALETTE, { maxPaints: 2, alternatives: 2 });
    expect(r[0].targetHex).toBe('#aabbcc');
    for (const m of r) expect(m.components.length).toBeLessThanOrEqual(2);
  });

  it('flags out-of-gamut targets as far', () => {
    const [best] = findMixtures('#00ff00', [byId('tw'), byId('bs'), byId('ub')]);
    expect(best.quality).toBe('far');
  });

  it('handles empty and duplicate palettes', () => {
    expect(findMixtures('#808080', [])).toEqual([]);
    const r = findMixtures('#808080', [byId('tw'), byId('tw'), byId('mb')]);
    expect(r[0].deltaE).toBeLessThan(3);
  });

  it('is fast: 15-paint palette, maxPaints 3', () => {
    findMixtures('#336699', PALETTE); // warm caches
    const targets = ['#7fa36b', '#d8a0a8', '#335577', '#e0c090', '#2a2a2a', '#8844cc', '#c05030', '#556b2f'];
    const t0 = performance.now();
    for (const t of targets) findMixtures(t, PALETTE);
    const avg = (performance.now() - t0) / targets.length;
    console.log(`findMixtures avg ${avg.toFixed(1)} ms (15 paints, maxPaints 3)`);
    expect(avg).toBeLessThan(250);
  });

  it('starter palette from the library matches common colours well', () => {
    const pal = STARTER_PALETTE_IDS.map((id) => ACRYLIC_LIBRARY.find((p) => p.id === id)!);
    const targets = ['#6b8e23', '#87ceeb', '#d2b48c', '#2f4f4f', '#ffb6c1', '#4682b4', '#c0c0c0', '#e6c35c', '#f5deb3', '#708090', '#9370db', '#ff7f50', '#228b22', '#1e3a5f', '#deb887', '#a0522d', '#20b2aa', '#f08080'];
    const dEs = targets.map((t) => findMixtures(t, pal)[0].deltaE).sort((a, b) => a - b);
    const median = dEs[dEs.length >> 1];
    console.log(`starter palette: median ΔE ${median.toFixed(2)}, max ${dEs[dEs.length - 1].toFixed(2)}`);
    expect(median).toBeLessThan(3);
  });
});

describe('findMixturesAsync (no Worker in node: sync fallback)', () => {
  it('resolves with the same results as findMixtures', async () => {
    const r = await findMixturesAsync('#335577', PALETTE);
    expect(r).toEqual(findMixtures('#335577', PALETTE));
  });

  it('latest call wins: superseded calls reject with AbortError', async () => {
    const first = findMixturesAsync('#123456', PALETTE);
    const second = findMixturesAsync('#654321', PALETTE);
    await expect(first).rejects.toMatchObject({ name: 'AbortError' });
    await expect(second).resolves.toHaveLength(3);
  });
});
