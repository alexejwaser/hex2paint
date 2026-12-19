import { describe, expect, it } from 'vitest';
import { formatColor, hexToRgb, inkFor, luminance, parseColor, rgbToHex, NAMED_COLORS } from './index';

const hex = (s: string) => parseColor(s)?.hex ?? null;

describe('parseColor', () => {
  it('parses hex variants', () => {
    expect(parseColor('#A1B2C3')).toEqual({ hex: '#a1b2c3', format: 'hex' });
    expect(hex('a1b2c3')).toBe('#a1b2c3');
    expect(hex('#abc')).toBe('#aabbcc');
    expect(hex('abcd')).toBe('#aabbcc');
    expect(hex('#11223344')).toBe('#112233');
    expect(hex('0xFF8800')).toBe('#ff8800');
    expect(hex('  #FfF  ')).toBe('#ffffff');
    expect(hex('#12345')).toBeNull();
    expect(hex('#ggg')).toBeNull();
  });

  it('parses rgb()', () => {
    expect(parseColor('rgb(255, 0, 0)')).toEqual({ hex: '#ff0000', format: 'rgb' });
    expect(hex('rgba(0 128 255 / 0.5)')).toBe('#0080ff');
    expect(hex('RGB(100%, 50%, 0%)')).toBe('#ff8000');
    expect(hex('rgb(300, -5, 0)')).toBe('#ff0000');
    expect(hex('rgb 12 34 56')).toBe('#0c2238');
  });

  it('parses bare lists', () => {
    expect(hex('12, 34, 56')).toBe('#0c2238');
    expect(hex('12 34 56')).toBe('#0c2238');
    expect(parseColor('0 100 100 0')).toEqual({ hex: '#ff0000', format: 'cmyk' });
    expect(parseColor('200, 100, 50, 0.5')?.format).toBe('rgb');
  });

  it('parses hsl/hsv/hwb', () => {
    expect(hex('hsl(0, 100%, 50%)')).toBe('#ff0000');
    expect(hex('hsl(120deg 100% 25%)')).toBe('#008000');
    expect(hex('hsl(0.5turn, 100%, 50%)')).toBe('#00ffff');
    expect(hex(`hsl(${Math.PI}rad 100% 50%)`)).toBe('#00ffff');
    expect(hex('hsla(240, 100%, 50%, .3)')).toBe('#0000ff');
    expect(hex('hsb(210, 17%, 76%)')).toBe('#a1b1c2');
    expect(hex('hsv(0, 0%, 100%)')).toBe('#ffffff');
    expect(hex('hwb(0 0% 0%)')).toBe('#ff0000');
  });

  it('parses cmyk', () => {
    expect(hex('cmyk(0%, 100%, 100%, 0%)')).toBe('#ff0000');
    expect(hex('cmyk(0, 0, 0, 100)')).toBe('#000000');
    expect(hex('cmyk(0, 0.5, 1, 0)')).toBe('#ff8000');
  });

  it('parses lab/lch/oklab/oklch', () => {
    // CSS Color 4 reference: lab(54.29 80.8 69.89) ≈ #ff0000 (D50)
    expect(hex('lab(54.29 80.8 69.89)')).toBe('#ff0000');
    expect(hex('lab(53.2, 80.1, 67.2)')).toMatch(/^#f[a-f0-9]0[0-9a-f]0[0-9a-f]$/);
    expect(hex('lab(100 0 0)')).toBe('#ffffff');
    expect(hex('lch(54.29 106.84 40.85)')).toBe('#ff0000');
    expect(hex('oklab(0.628 0.2249 0.1258)')).toBe('#ff0000');
    expect(hex('oklch(62.8% 0.2577 29.23)')).toBe('#ff0000');
    expect(hex('oklch(0.7 0.4 150)')).toMatch(/^#/); // out of gamut → clamped
  });

  it('parses named colours', () => {
    expect(Object.keys(NAMED_COLORS)).toHaveLength(148);
    expect(parseColor('RebeccaPurple')).toEqual({ hex: '#663399', format: 'named' });
    expect(hex('light blue')).toBe('#add8e6');
  });

  it('rejects junk', () => {
    for (const s of ['', 'hello', 'rgb()', 'foo(1,2,3)', '1 2', 'rgb(a,b,c)']) expect(parseColor(s)).toBeNull();
  });
});

describe('helpers', () => {
  it('converts hex/rgb', () => {
    expect(hexToRgb('#a1b2c3')).toEqual({ r: 161, g: 178, b: 195 });
    expect(rgbToHex({ r: 161.4, g: 178, b: 300 })).toBe('#a1b2ff');
  });

  it('formats', () => {
    expect(formatColor('#a1b2c3')).toEqual({
      hex: '#A1B2C3',
      rgb: 'rgb(161, 178, 195)',
      hsl: 'hsl(210, 22%, 70%)',
      hsb: 'hsb(210, 17%, 76%)',
      cmyk: 'cmyk(17, 9, 0, 24)',
      lab: 'lab(72 -3 -11)',
    });
    expect(formatColor('#000000').lab).toBe('lab(0 0 0)');
  });

  it('round-trips formatted strings through the parser', () => {
    const f = formatColor('#3a7f5c');
    for (const k of ['hex', 'rgb'] as const) expect(hex(f[k])).toBe('#3a7f5c');
    for (const k of ['hsl', 'hsb', 'cmyk', 'lab'] as const) {
      const back = hexToRgb(hex(f[k])!);
      expect(Math.abs(back.r - 0x3a) + Math.abs(back.g - 0x7f) + Math.abs(back.b - 0x5c)).toBeLessThan(10);
    }
  });

  it('luminance and ink', () => {
    expect(luminance('#ffffff')).toBeCloseTo(1);
    expect(luminance('#000000')).toBe(0);
    expect(inkFor('#ffffff')).toBe('#111111');
    expect(inkFor('#000000')).toBe('#ffffff');
    expect(inkFor('#ffff00')).toBe('#111111');
    expect(inkFor('#0000ff')).toBe('#ffffff');
    expect(inkFor('#ff9900')).toBe('#111111');
  });
});
