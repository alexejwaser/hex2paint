import { describe, expect, it } from 'vitest';
import { ciede2000, hexToLab, hexToLinear, labToXyz, linearToHex, linearToReflectance, linearToXyz, reflectanceToXyz, xyzToLab, xyzToLinear } from './spectral';
import { deltaE } from './index';

const HEXES = ['#000000', '#ffffff', '#ff0000', '#00ff00', '#0000ff', '#808080', '#123456', '#f5d000', '#0f3a72', '#c8102e', '#7a3b22', '#e0c090'];

describe('colour conversions', () => {
  it('hex -> linear -> hex round-trips', () => {
    for (const h of HEXES) expect(linearToHex(hexToLinear(h))).toBe(h);
  });

  it('XYZ <-> Lab and linear <-> XYZ round-trip', () => {
    for (const h of HEXES) {
      const lin = hexToLinear(h);
      const xyz = linearToXyz(lin);
      const back = xyzToLinear(labToXyz(xyzToLab(xyz)));
      for (let i = 0; i < 3; i++) expect(back[i]).toBeCloseTo(lin[i], 6);
    }
  });

  it('white is L=100, a=b=0', () => {
    const [L, a, b] = hexToLab('#ffffff');
    expect(L).toBeCloseTo(100, 3);
    expect(Math.abs(a)).toBeLessThan(0.01);
    expect(Math.abs(b)).toBeLessThan(0.01);
  });

  it('upsampled reflectance reproduces the original colour', () => {
    for (const h of HEXES) {
      const R = linearToReflectance(hexToLinear(h));
      const back = linearToHex(xyzToLinear(reflectanceToXyz(R)));
      expect(deltaE(back, h)).toBeLessThan(0.5);
    }
  });
});

describe('CIEDE2000 (Sharma, Wu & Dalal 2005 test data)', () => {
  const cases: [number[], number[], number][] = [
    [[50, 2.6772, -79.7751], [50, 0, -82.7485], 2.0425],
    [[50, 0, 0], [50, -1, 2], 2.3669],
    [[50, 2.49, -0.001], [50, -2.49, 0.0009], 7.1792],
    [[50, 2.5, 0], [73, 25, -18], 27.1492],
    [[60.2574, -34.0099, 36.2677], [60.4626, -34.1751, 39.4387], 1.2644],
    [[63.0109, -31.0961, -5.8663], [62.8187, -29.7946, -4.0864], 1.263],
    [[2.0776, 0.0795, -1.135], [0.9033, -0.0636, -0.5514], 0.9082],
  ];
  it.each(cases)('pair %#', (a, b, expected) => {
    expect(ciede2000(a as [number, number, number], b as [number, number, number])).toBeCloseTo(expected, 3);
    expect(ciede2000(b as [number, number, number], a as [number, number, number])).toBeCloseTo(expected, 3);
  });
  it('deltaE(hex, hex) is 0 for identical colours', () => {
    expect(deltaE('#abcdef', '#ABCDEF')).toBe(0);
  });
});
