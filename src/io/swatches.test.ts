import { describe, expect, it } from 'vitest';
import {
  buildASE,
  parseACO,
  parseACT,
  parseASE,
  parseASEGroups,
  parseGPL,
  parseSwatchBuffer,
  parseSwatchFile,
  parseTextColors,
  writeASE,
} from './swatches';

/* ---------- binary builders ---------- */

class W {
  bytes: number[] = [];
  u8(n: number) { this.bytes.push(n & 255); return this; }
  u16(n: number) { return this.u8(n >> 8).u8(n); }
  u32(n: number) { return this.u16(n >>> 16).u16(n & 0xffff); }
  u16le(n: number) { return this.u8(n).u8(n >> 8); }
  u32le(n: number) { return this.u16le(n & 0xffff).u16le(n >>> 16); }
  f32(n: number) { const b = new DataView(new ArrayBuffer(4)); b.setFloat32(0, n); for (let i = 0; i < 4; i++) this.u8(b.getUint8(i)); return this; }
  ascii(s: string) { for (const c of s) this.u8(c.charCodeAt(0)); return this; }
  raw(a: Uint8Array) { a.forEach((x) => this.u8(x)); return this; }
  utf16(s: string) { this.u16(s.length + 1); for (const c of s) this.u16(c.charCodeAt(0)); return this.u16(0); }
  buf() { return new Uint8Array(this.bytes).buffer; }
}

function aseBlock(w: W, name: string, model: string, vals: number[]) {
  const body = new W().utf16(name).ascii(model);
  vals.forEach((v) => body.f32(v));
  body.u16(2);
  w.u16(1).u32(body.bytes.length).raw(new Uint8Array(body.bytes));
}

describe('ASE', () => {
  it('round-trips writeASE -> parseASE with group', async () => {
    const colors = [
      { hex: '#ff0000', name: 'Cadmium Red' },
      { hex: '#00ff80' },
      { hex: '#123456', name: 'Ünïcödé ✓' },
    ];
    const blob = writeASE(colors, 'My Mixes');
    expect(blob).toBeInstanceOf(Blob);
    const buf = await blob.arrayBuffer();
    const groups = parseASEGroups(buf);
    expect(groups).toHaveLength(1);
    expect(groups[0].name).toBe('My Mixes');
    expect(parseASE(buf)).toEqual([
      { hex: '#ff0000', name: 'Cadmium Red', format: 'ase' },
      { hex: '#00ff80', name: '#00FF80', format: 'ase' },
      { hex: '#123456', name: 'Ünïcödé ✓', format: 'ase' },
    ]);
    expect(parseASE(buildASE(colors))).toHaveLength(3);
  });

  it('reads CMYK, LAB and Gray entries', () => {
    const w = new W().ascii('ASEF').u16(1).u16(0).u32(5);
    const g = new W().utf16('G');
    w.u16(0xc001).u32(g.bytes.length).raw(new Uint8Array(g.bytes));
    aseBlock(w, 'cyan', 'CMYK', [1, 0, 0, 0]);
    aseBlock(w, 'red', 'LAB ', [0.5429, 80.8, 69.89]);
    aseBlock(w, 'mid', 'Gray', [0.5]);
    w.u16(0xc002).u32(0);
    const out = parseASE(w.buf());
    expect(out.map((c) => c.hex)).toEqual(['#00ffff', '#ff0000', '#808080']);
    expect(out[1].name).toBe('red');
  });

  it('rejects garbage', () => {
    expect(() => parseASE(new TextEncoder().encode('hello world!!').buffer)).toThrow(/ASEF/);
  });
});

describe('ACO', () => {
  const v1 = () => new W().u16(1).u16(2)
    .u16(0).u16(65535).u16(0).u16(0).u16(0)      // red
    .u16(8).u16(10000).u16(0).u16(0).u16(0);     // gray 100% → black

  it('reads v1', () => {
    expect(parseACO(v1().buf()).map((c) => c.hex)).toEqual(['#ff0000', '#000000']);
  });

  it('prefers v2 names', () => {
    const w = v1();
    w.u16(2).u16(2);
    w.u16(0).u16(65535).u16(0).u16(0).u16(0).u32(4);
    for (const c of 'Red') w.u16(c.charCodeAt(0));
    w.u16(0);
    w.u16(2).u16(0).u16(65535).u16(65535).u16(65535).u32(5); // CMYK 100% cyan (inverted storage)
    for (const c of 'Cyan') w.u16(c.charCodeAt(0));
    w.u16(0);
    expect(parseACO(w.buf())).toEqual([
      { hex: '#ff0000', name: 'Red', format: 'aco' },
      { hex: '#00ffff', name: 'Cyan', format: 'aco' },
    ]);
  });

  it('reads HSB and Lab', () => {
    const w = new W().u16(1).u16(2)
      .u16(1).u16(Math.round((120 / 360) * 65535)).u16(65535).u16(65535).u16(0)
      .u16(7).u16(10000).u16(0).u16(0).u16(0);
    expect(parseACO(w.buf()).map((c) => c.hex)).toEqual(['#00ff00', '#ffffff']);
  });
});

describe('ACT', () => {
  it('reads with count trailer', () => {
    const b = new Uint8Array(772);
    b.set([255, 0, 0, 0, 0, 255], 0);
    b[768] = 0; b[769] = 2;
    expect(parseACT(b.buffer).map((c) => c.hex)).toEqual(['#ff0000', '#0000ff']);
  });
});

describe('GPL', () => {
  it('parses GIMP palettes', () => {
    const txt = 'GIMP Palette\nName: Test\nColumns: 4\n#\n255   0   0\tCadmium Red\n  0 128 255 Untitled\n';
    expect(parseGPL(txt)).toEqual([
      { hex: '#ff0000', name: 'Cadmium Red', format: 'gpl' },
      { hex: '#0080ff', format: 'gpl' },
    ]);
  });
});

describe('text colours', () => {
  it('extracts tokens and names from css', () => {
    const css = `:root {\n  --brand-red: #FF0000;\n  --ochre: rgb(204, 119, 34);\n}\n.btn { color: #ff0000; background: hsl(240 100% 50%) }\n$sea: #2e8b57;`;
    expect(parseTextColors(css)).toEqual([
      { hex: '#ff0000', name: 'brand-red', format: 'hex' },
      { hex: '#cc7722', name: 'ochre', format: 'rgb' },
      { hex: '#0000ff', format: 'hsl' },
      { hex: '#2e8b57', name: 'sea', format: 'hex' },
    ]);
  });

  it('handles "name #hex" and "#hex name" lines, bare hex files and csv', () => {
    expect(parseTextColors('Titanium White #F4F4F0\n#3B2F2F Burnt Umber\n')).toEqual([
      { hex: '#f4f4f0', name: 'Titanium White', format: 'hex' },
      { hex: '#3b2f2f', name: 'Burnt Umber', format: 'hex' },
    ]);
    expect(parseTextColors('ff0044\n00ff00\nff0044\n').map((c) => c.hex)).toEqual(['#ff0044', '#00ff00']);
    expect(parseTextColors('name,r,g,b\nYellow Ochre,204,153,51\n')).toEqual([{ hex: '#cc9933', name: 'Yellow Ochre', format: 'rgb' }]);
  });

  it('parses JSON shapes', () => {
    expect(parseTextColors(JSON.stringify([{ name: 'A', hex: '#111111' }, { title: 'B', color: 'rgb(2,2,2)' }]))).toEqual([
      { hex: '#111111', name: 'A', format: 'hex' },
      { hex: '#020202', name: 'B', format: 'rgb' },
    ]);
    expect(parseTextColors(JSON.stringify({ primary: '#ff0000', title: 'Tan', nested: { accent: '#00f' } }))).toEqual([
      { hex: '#ff0000', name: 'primary', format: 'hex' },
      { hex: '#0000ff', name: 'accent', format: 'hex' },
    ]);
    expect(parseTextColors('["#abc", "#abc", "#def"]').map((c) => c.hex)).toEqual(['#aabbcc', '#ddeeff']);
  });

  it('multiple colours per line keep no names', () => {
    expect(parseTextColors('palette: #111 #222 #333').map((c) => c.name)).toEqual([undefined, undefined, undefined]);
  });
});

describe('dispatcher', () => {
  it('detects by magic and extension', async () => {
    const ase = buildASE([{ hex: '#abcdef' }]);
    expect((await parseSwatchBuffer(ase, 'whatever.bin'))[0].hex).toBe('#abcdef');
    const file = new File([ase], 'x.ase');
    expect((await parseSwatchFile(file))[0].hex).toBe('#abcdef');
    const gpl = new File(['GIMP Palette\n1 2 3 a\n'], 'p.gpl');
    expect((await parseSwatchFile(gpl))[0].hex).toBe('#010203');
  });

  it('throws friendly errors', async () => {
    await expect(parseSwatchFile(new File([], 'a.ase'))).rejects.toThrow(/empty/);
    await expect(parseSwatchFile(new File(['no colours here'], 'a.txt'))).rejects.toThrow(/No colours/);
    await expect(parseSwatchFile(new File([new Uint8Array([0, 0, 0, 7, 9, 0, 1, 2])], 'a.bin'))).rejects.toThrow();
    await expect(parseSwatchFile(new File([new Uint8Array([0, 1, 0, 5, 0])], 'a.aco'))).rejects.toThrow(/damaged/);
  });

  it('reads Procreate .swatches (zip, deflate)', async () => {
    const json = new TextEncoder().encode(JSON.stringify([{ name: 'P', swatches: [{ hue: 0, saturation: 1, brightness: 1, alpha: 1, colorSpace: 0 }, null, { hue: 2 / 3, saturation: 1, brightness: 1 }] }]));
    const comp = new Uint8Array(await new Response(new Blob([json]).stream().pipeThrough(new CompressionStream('deflate-raw'))).arrayBuffer());
    const name = 'Swatches.json';
    const z = new W();
    z.u32le(0x04034b50).u16le(20).u16le(0).u16le(8).u16le(0).u16le(0).u32le(0).u32le(comp.length).u32le(json.length).u16le(name.length).u16le(0).ascii(name).raw(comp);
    const cd = z.bytes.length;
    z.u32le(0x02014b50).u16le(20).u16le(20).u16le(0).u16le(8).u16le(0).u16le(0).u32le(0).u32le(comp.length).u32le(json.length)
      .u16le(name.length).u16le(0).u16le(0).u16le(0).u16le(0).u32le(0).u32le(0).ascii(name);
    const cdSize = z.bytes.length - cd;
    z.u32le(0x06054b50).u16le(0).u16le(0).u16le(1).u16le(1).u32le(cdSize).u32le(cd).u16le(0);
    const out = await parseSwatchBuffer(z.buf(), 'p.swatches');
    expect(out.map((c) => c.hex)).toEqual(['#ff0000', '#0000ff']);
  });
});
