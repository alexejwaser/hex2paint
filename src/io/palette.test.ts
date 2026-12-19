import { describe, expect, it } from 'vitest';
import { averageColor, kmeansLab, paletteFromPixels, samplePixelsLab } from './palette';
import * as image from './image';

function pixels(spec: [number, number, number, number][]): Uint8ClampedArray {
  // spec: [r, g, b, count]
  const total = spec.reduce((s, x) => s + x[3], 0);
  const d = new Uint8ClampedArray(total * 4);
  let o = 0;
  for (const [r, g, b, n] of spec) {
    for (let i = 0; i < n; i++, o += 4) {
      d[o] = r; d[o + 1] = g; d[o + 2] = b; d[o + 3] = 255;
    }
  }
  return d;
}

describe('palette extraction', () => {
  it('finds dominant colours in size order', () => {
    const data = pixels([
      [200, 30, 30, 5000],
      [30, 60, 200, 3000],
      [240, 220, 40, 1000],
      [202, 32, 28, 500], // near-duplicate of red
    ]);
    const pal = paletteFromPixels(data, 3);
    expect(pal.map((c) => c.hex)).toHaveLength(3);
    expect(pal[0].hex).toMatch(/^#c[89a][12][0-9a-f]1[0-9a-f]$/);
    expect(pal[1].hex).toBe('#1e3cc8');
    expect(pal[2].hex).toBe('#f0dc28');
    expect(pal[0].weight).toBeGreaterThan(pal[1].weight);
  });

  it('merges near-duplicates and handles flat images', () => {
    const pal = paletteFromPixels(pixels([[100, 100, 100, 2000], [103, 101, 99, 2000]]), 6);
    expect(pal).toHaveLength(1);
    expect(paletteFromPixels(new Uint8ClampedArray(0), 6)).toEqual([]);
  });

  it('skips transparent pixels and is deterministic', () => {
    const d = pixels([[255, 0, 0, 100], [0, 255, 0, 100]]);
    for (let i = 400; i < 800; i += 4) d[i + 3] = 0;
    expect(samplePixelsLab(d).length).toBe(300);
    const a = paletteFromPixels(pixels([[10, 20, 30, 300], [200, 100, 50, 300], [90, 180, 90, 300]]), 3);
    const b = paletteFromPixels(pixels([[10, 20, 30, 300], [200, 100, 50, 300], [90, 180, 90, 300]]), 3);
    expect(a).toEqual(b);
    expect(kmeansLab(new Float64Array([50, 0, 0]), 5)).toHaveLength(1);
  });
});

describe('averageColor', () => {
  // 3×1 image: black, white, black
  const d = new Uint8ClampedArray([0, 0, 0, 255, 255, 255, 255, 255, 0, 0, 0, 255]);
  it('samples a single pixel', () => {
    expect(averageColor(d, 3, 1, 1, 0)).toBe('#ffffff');
    expect(averageColor(d, 3, 1, 10, -4)).toBe('#000000'); // clamped
  });
  it('averages in linear light', () => {
    // mean linear = 1/3 → sRGB ≈ 0.6136 → 156
    expect(averageColor(d, 3, 1, 1, 0, 1)).toBe('#9c9c9c');
  });
});

describe('image module', () => {
  it('imports in node without touching the DOM', () => {
    expect(typeof image.loadImageFile).toBe('function');
    expect(typeof image.sampleColor).toBe('function');
  });
});
