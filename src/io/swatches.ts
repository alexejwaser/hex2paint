/**
 * Swatch file import/export. Pure ArrayBuffer/string parsers are exported for
 * testing; `parseSwatchFile` dispatches on extension and magic bytes.
 *
 * Supported: Adobe Swatch Exchange (.ase), Photoshop swatches (.aco),
 * Adobe Color Table (.act), GIMP/Inkscape/Krita palettes (.gpl),
 * Procreate (.swatches, ZIP), and any text (txt/csv/json/css/scss/hex/…).
 */
import type { ParsedColor } from '../types';
import {
  cmykToSrgb,
  hsvToSrgb,
  labToSrgb,
  normalizeHex,
  parseColor,
  srgbToHex,
} from '../color';

/* ------------------------------------------------------------------ */
/* helpers                                                             */
/* ------------------------------------------------------------------ */

function readUtf16BE(view: DataView, offset: number, units: number): string {
  let s = '';
  for (let i = 0; i < units; i++) {
    const c = view.getUint16(offset + i * 2, false);
    if (c === 0) break;
    s += String.fromCharCode(c);
  }
  return s;
}

/** Remove duplicates by hex, keeping first occurrence; a later name fills a missing one. */
export function dedupeColors(colors: ParsedColor[]): ParsedColor[] {
  const map = new Map<string, ParsedColor>();
  for (const c of colors) {
    const prev = map.get(c.hex);
    if (!prev) map.set(c.hex, { ...c });
    else if (!prev.name && c.name) prev.name = c.name;
  }
  return [...map.values()];
}

function withName(hex: string, name: string | undefined, format: string): ParsedColor {
  const n = name?.trim();
  return n ? { hex, name: n, format } : { hex, format };
}

function corrupt(kind: string): Error {
  return new Error(`This ${kind} file looks damaged or incomplete, so no colours could be read from it.`);
}

/* ------------------------------------------------------------------ */
/* Adobe Swatch Exchange (.ase)                                        */
/* ------------------------------------------------------------------ */

const ASE_GROUP_START = 0xc001;
const ASE_GROUP_END = 0xc002;
const ASE_COLOR = 0x0001;

/** Colours in an .ase file. Group names are not part of ParsedColor and are discarded; see `parseASEGroups`. */
export function parseASE(buf: ArrayBuffer): ParsedColor[] {
  return parseASEGroups(buf).flatMap((g) => g.colors);
}

/** Like parseASE but keeps the group structure (ungrouped colours get group name ''). */
export function parseASEGroups(buf: ArrayBuffer): { name: string; colors: ParsedColor[] }[] {
  const view = new DataView(buf);
  if (buf.byteLength < 12 || view.getUint32(0, false) !== 0x41534546 /* ASEF */) {
    throw new Error('Not an Adobe Swatch Exchange file (missing “ASEF” header).');
  }
  const count = view.getUint32(8, false);
  const groups: { name: string; colors: ParsedColor[] }[] = [{ name: '', colors: [] }];
  let current = groups[0];
  let p = 12;
  try {
    for (let i = 0; i < count && p + 6 <= buf.byteLength; i++) {
      const type = view.getUint16(p, false);
      const len = view.getUint32(p + 2, false);
      const start = p + 6;
      const end = start + len;
      if (end > buf.byteLength) throw corrupt('ASE');
      p = end;
      if (type === ASE_GROUP_END) {
        current = groups[0];
        continue;
      }
      if (len < 2) continue;
      const nameLen = view.getUint16(start, false);
      const name = readUtf16BE(view, start + 2, nameLen);
      let q = start + 2 + nameLen * 2;
      if (type === ASE_GROUP_START) {
        current = { name, colors: [] };
        groups.push(current);
        continue;
      }
      if (type !== ASE_COLOR) continue;
      const model = String.fromCharCode(
        view.getUint8(q), view.getUint8(q + 1), view.getUint8(q + 2), view.getUint8(q + 3),
      ).trim().toUpperCase();
      q += 4;
      const f = (k: number) => view.getFloat32(q + k * 4, false);
      let hex: string | null = null;
      switch (model) {
        case 'RGB':
          hex = srgbToHex([f(0), f(1), f(2)]);
          break;
        case 'CMYK':
          hex = srgbToHex(cmykToSrgb(f(0), f(1), f(2), f(3)));
          break;
        case 'LAB':
          hex = srgbToHex(labToSrgb([f(0) * 100, f(1), f(2)]));
          break;
        case 'GRAY': {
          const g = f(0);
          hex = srgbToHex([g, g, g]);
          break;
        }
      }
      if (hex) current.colors.push(withName(hex, name, 'ase'));
    }
  } catch (e) {
    if (e instanceof RangeError) throw corrupt('ASE');
    throw e;
  }
  const out = groups.filter((g) => g.colors.length);
  if (!out.length) throw new Error('This swatch file contains no RGB, CMYK, Lab or grey colours.');
  return out;
}

/** Build an Adobe Swatch Exchange (.ase) file. */
export function writeASE(colors: ParsedColor[], groupName?: string): Blob {
  return new Blob([buildASE(colors, groupName)], { type: 'application/octet-stream' });
}

/** Same as writeASE but returns the raw bytes. */
export function buildASE(colors: ParsedColor[], groupName?: string): ArrayBuffer {
  const nameBytes = (s: string) => 2 + (s.length + 1) * 2;
  const entries = colors
    .map((c) => ({ hex: normalizeHex(c.hex), name: c.name?.trim() || '' }))
    .filter((c): c is { hex: string; name: string } => !!c.hex)
    .map((c) => ({ ...c, name: c.name || c.hex.toUpperCase() }));
  const group = groupName?.trim();
  let size = 12;
  if (group) size += 6 + nameBytes(group) + 6;
  for (const e of entries) size += 6 + nameBytes(e.name) + 4 + 12 + 2;

  const buf = new ArrayBuffer(size);
  const v = new DataView(buf);
  let p = 0;
  const u16 = (n: number) => { v.setUint16(p, n, false); p += 2; };
  const u32 = (n: number) => { v.setUint32(p, n, false); p += 4; };
  const str = (s: string) => {
    u16(s.length + 1);
    for (let i = 0; i < s.length; i++) u16(s.charCodeAt(i));
    u16(0);
  };
  u32(0x41534546);
  u16(1);
  u16(0);
  u32(entries.length + (group ? 2 : 0));
  if (group) {
    u16(ASE_GROUP_START);
    u32(nameBytes(group));
    str(group);
  }
  for (const e of entries) {
    u16(ASE_COLOR);
    u32(nameBytes(e.name) + 4 + 12 + 2);
    str(e.name);
    for (const ch of 'RGB ') v.setUint8(p++, ch.charCodeAt(0));
    for (let i = 0; i < 3; i++) {
      v.setFloat32(p, parseInt(e.hex.slice(1 + i * 2, 3 + i * 2), 16) / 255, false);
      p += 4;
    }
    u16(0); // global
  }
  if (group) {
    u16(ASE_GROUP_END);
    u32(0);
  }
  return buf;
}

/* ------------------------------------------------------------------ */
/* Photoshop swatches (.aco)                                           */
/* ------------------------------------------------------------------ */

function acoColor(space: number, w: number, x: number, y: number, z: number): string | null {
  const s16 = (n: number) => (n > 32767 ? n - 65536 : n);
  switch (space) {
    case 0: // RGB 0–65535
      return srgbToHex([w / 65535, x / 65535, y / 65535]);
    case 1: // HSB, all 0–65535
      return srgbToHex(hsvToSrgb((w / 65535) * 360, x / 65535, y / 65535));
    case 2: // CMYK, 0 = 100% ink
      return srgbToHex(cmykToSrgb(1 - w / 65535, 1 - x / 65535, 1 - y / 65535, 1 - z / 65535));
    case 7: // Lab: L 0–10000, a/b signed ×100
      return srgbToHex(labToSrgb([w / 100, s16(x) / 100, s16(y) / 100]));
    case 8: { // Grayscale 0–10000 (amount of black)
      const g = 1 - Math.min(10000, w) / 10000;
      return srgbToHex([g, g, g]);
    }
    case 9: // Wide CMYK 0–10000, 10000 = 100% ink
      return srgbToHex(cmykToSrgb(w / 10000, x / 10000, y / 10000, z / 10000));
    default:
      return null;
  }
}

export function parseACO(buf: ArrayBuffer): ParsedColor[] {
  const v = new DataView(buf);
  if (buf.byteLength < 4) throw corrupt('ACO');
  const readSection = (p: number, version: number) => {
    const count = v.getUint16(p + 2, false);
    p += 4;
    const out: ParsedColor[] = [];
    for (let i = 0; i < count; i++) {
      if (p + 10 > buf.byteLength) throw corrupt('ACO');
      const space = v.getUint16(p, false);
      const vals = [1, 2, 3, 4].map((k) => v.getUint16(p + k * 2, false));
      p += 10;
      let name: string | undefined;
      if (version === 2) {
        const len = v.getUint32(p, false);
        p += 4;
        if (p + len * 2 > buf.byteLength) throw corrupt('ACO');
        name = readUtf16BE(v, p, len);
        p += len * 2;
      }
      const hex = acoColor(space, vals[0], vals[1], vals[2], vals[3]);
      if (hex) out.push(withName(hex, name, 'aco'));
    }
    return { out, end: p };
  };
  const ver = v.getUint16(0, false);
  if (ver !== 1 && ver !== 2) throw new Error('Not a Photoshop swatch (.aco) file.');
  const first = readSection(0, ver);
  let colors = first.out;
  if (ver === 1 && first.end + 4 <= buf.byteLength && v.getUint16(first.end, false) === 2) {
    try {
      colors = readSection(first.end, 2).out;
    } catch {
      /* keep v1 colours */
    }
  }
  if (!colors.length) throw new Error('This Photoshop swatch file contains no supported colours.');
  return colors;
}

/* ------------------------------------------------------------------ */
/* Adobe Color Table (.act)                                            */
/* ------------------------------------------------------------------ */

export function parseACT(buf: ArrayBuffer): ParsedColor[] {
  const b = new Uint8Array(buf);
  if (b.length !== 768 && b.length !== 772) throw new Error('Not an Adobe Color Table (.act) file.');
  let n = 256;
  if (b.length === 772) n = Math.min(256, (b[768] << 8) | b[769]) || 256;
  const out: ParsedColor[] = [];
  for (let i = 0; i < n; i++) out.push({ hex: srgbToHex([b[i * 3] / 255, b[i * 3 + 1] / 255, b[i * 3 + 2] / 255]), format: 'act' });
  return dedupeColors(out);
}

/* ------------------------------------------------------------------ */
/* GIMP palette (.gpl)                                                 */
/* ------------------------------------------------------------------ */

export function parseGPL(text: string): ParsedColor[] {
  const lines = text.replace(/^\uFEFF/, '').split(/\r?\n/);
  if (!/^GIMP Palette/i.test(lines[0]?.trim() ?? '')) throw new Error('Not a GIMP palette (missing “GIMP Palette” header).');
  const out: ParsedColor[] = [];
  for (const raw of lines.slice(1)) {
    const line = raw.trim();
    if (!line || line.startsWith('#') || /^(name|columns)\s*:/i.test(line)) continue;
    const m = /^(\d{1,3})\s+(\d{1,3})\s+(\d{1,3})(?:\s+(.*))?$/.exec(line);
    if (!m) continue;
    const hex = srgbToHex([+m[1] / 255, +m[2] / 255, +m[3] / 255]);
    const name = m[4]?.trim();
    out.push(withName(hex, name && !/^untitled$/i.test(name) ? name : undefined, 'gpl'));
  }
  if (!out.length) throw new Error('This GIMP palette contains no colours.');
  return out;
}

/* ------------------------------------------------------------------ */
/* Procreate (.swatches) — ZIP containing Swatches.json                */
/* ------------------------------------------------------------------ */

/** Minimal ZIP reader: returns the uncompressed bytes of entries matching `want`. */
export async function readZipEntries(buf: ArrayBuffer, want: (name: string) => boolean): Promise<Map<string, Uint8Array>> {
  const v = new DataView(buf);
  const bytes = new Uint8Array(buf);
  let eocd = -1;
  for (let i = buf.byteLength - 22; i >= Math.max(0, buf.byteLength - 65557); i--) {
    if (v.getUint32(i, true) === 0x06054b50) {
      eocd = i;
      break;
    }
  }
  if (eocd < 0) throw new Error('Not a valid ZIP archive.');
  const total = v.getUint16(eocd + 10, true);
  let p = v.getUint32(eocd + 16, true);
  const out = new Map<string, Uint8Array>();
  for (let i = 0; i < total; i++) {
    if (v.getUint32(p, true) !== 0x02014b50) throw new Error('Not a valid ZIP archive.');
    const method = v.getUint16(p + 10, true);
    const csize = v.getUint32(p + 20, true);
    const nlen = v.getUint16(p + 28, true);
    const elen = v.getUint16(p + 30, true);
    const clen = v.getUint16(p + 32, true);
    const local = v.getUint32(p + 42, true);
    const name = new TextDecoder().decode(bytes.subarray(p + 46, p + 46 + nlen));
    p += 46 + nlen + elen + clen;
    if (!want(name)) continue;
    const dataStart = local + 30 + v.getUint16(local + 26, true) + v.getUint16(local + 28, true);
    const data = bytes.subarray(dataStart, dataStart + csize);
    if (method === 0) out.set(name, data);
    else if (method === 8) out.set(name, await inflateRaw(data));
    else throw new Error('This archive uses an unsupported compression method.');
  }
  return out;
}

async function inflateRaw(data: Uint8Array): Promise<Uint8Array> {
  if (typeof DecompressionStream === 'undefined') throw new Error('Your browser cannot unpack this file.');
  const stream = new Blob([data as BlobPart]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

interface ProcreateSwatch {
  hue?: number;
  saturation?: number;
  brightness?: number;
}

export async function parseProcreate(buf: ArrayBuffer): Promise<ParsedColor[]> {
  const entries = await readZipEntries(buf, (n) => /(^|\/)swatches\.json$/i.test(n));
  const json = entries.values().next().value;
  if (!json) throw new Error('This Procreate file has no swatch data.');
  let data: unknown;
  try {
    data = JSON.parse(new TextDecoder().decode(json));
  } catch {
    throw corrupt('Procreate');
  }
  const palettes = (Array.isArray(data) ? data : [data]) as { name?: string; swatches?: (ProcreateSwatch | null)[] }[];
  const out: ParsedColor[] = [];
  for (const pal of palettes) {
    for (const s of pal?.swatches ?? []) {
      if (!s || typeof s.hue !== 'number') continue;
      out.push({ hex: srgbToHex(hsvToSrgb(s.hue * 360, s.saturation ?? 0, s.brightness ?? 0)), format: 'procreate' });
    }
  }
  if (!out.length) throw new Error('This Procreate palette is empty.');
  return dedupeColors(out);
}

/* ------------------------------------------------------------------ */
/* Plain text / CSV / JSON / CSS                                       */
/* ------------------------------------------------------------------ */

const FN_RE = /\b(?:rgba?|hsla?|hsva?|hsba?|hwb|cmyk|device-cmyk|lab|lch|oklab|oklch)\s*\([^()]*\)/gi;
const HEX_RE = /(?:#|\b0x)(?:[0-9a-f]{8}|[0-9a-f]{6}|[0-9a-f]{3,4})\b/gi;
const BARE_HEX_LINE = /^\s*([0-9a-f]{6}|[0-9a-f]{8})\s*$/i;
const CSS_PROPS = /^(?:color|colour|background(?:-color)?|fill|stroke|border(?:-\w+)?-color|outline-color|text-decoration-color|caret-color|accent-color|stop-color|flood-color|lighting-color|column-rule-color|hex|value|rgb|code)$/i;

function cleanName(residual: string): string | undefined {
  let s = residual
    .replace(/\/\*|\*\/|\/\/|<!--|-->/g, ' ')
    .replace(/[{};"'`]/g, ' ')
    .replace(/!important/gi, ' ')
    .trim();
  s = s.replace(/^(?:--|\$|@)/, '').replace(/[:=,\-–—\s]+$/, '').replace(/^[:=,\-–—\s]+/, '').trim();
  if (!s || s.length > 48) return undefined;
  if (CSS_PROPS.test(s)) return undefined;
  if (!/^[\p{L}\p{N}][\p{L}\p{N} _\-'.()&/+]*$/u.test(s)) return undefined;
  return s;
}

function colorsFromLine(line: string): ParsedColor[] {
  const found: { index: number; length: number; color: ParsedColor }[] = [];
  const push = (m: RegExpExecArray) => {
    const c = parseColor(m[0]);
    if (c) found.push({ index: m.index, length: m[0].length, color: c });
  };
  for (const m of line.matchAll(FN_RE)) push(m as RegExpExecArray);
  for (const m of line.matchAll(HEX_RE)) {
    // skip hex inside an already matched function (none expected) or URL fragments like "page#abc"
    if (m.index! > 0 && /[\w/]/.test(line[m.index! - 1]) && m[0].startsWith('#')) continue;
    if (found.some((f) => m.index! >= f.index && m.index! < f.index + f.length)) continue;
    push(m as RegExpExecArray);
  }
  if (!found.length) {
    const bare = BARE_HEX_LINE.exec(line);
    if (bare) {
      const c = parseColor(bare[1]);
      if (c) return [{ ...c, format: 'hex' }];
    }
    // CSV-like: "Name, 12, 34, 56" or "12\t34\t56"
    const cells = line.split(/\s*[,;\t]\s*|\s{2,}/).map((c) => c.trim()).filter(Boolean);
    for (let i = 0; i + 2 < cells.length; i++) {
      const tri = cells.slice(i, i + 3);
      if (tri.every((c) => /^\d{1,3}$/.test(c) && +c <= 255) && !/^\d{1,3}$/.test(cells[i + 3] ?? '')) {
        const hex = srgbToHex([+tri[0] / 255, +tri[1] / 255, +tri[2] / 255]);
        const rest = [...cells.slice(0, i), ...cells.slice(i + 3)].join(' ');
        return [withName(hex, cleanName(rest), 'rgb')];
      }
    }
    return [];
  }
  found.sort((a, b) => a.index - b.index);
  if (found.length === 1) {
    const f = found[0];
    const residual = line.slice(0, f.index) + ' ' + line.slice(f.index + f.length);
    const name = cleanName(residual);
    return [name ? { ...f.color, name } : f.color];
  }
  return found.map((f) => f.color);
}

function colorsFromJSON(data: unknown): ParsedColor[] {
  const out: ParsedColor[] = [];
  const visit = (node: unknown, keyName?: string, depth = 0) => {
    if (depth > 12 || node == null) return;
    if (typeof node === 'string') {
      const c = parseColor(node);
      // Free-standing words like "Tan" are too ambiguous in JSON prose; only accept explicit syntaxes.
      if (c && c.format !== 'named') out.push(keyName && !/^\d+$/.test(keyName) && !CSS_PROPS.test(keyName) ? { ...c, name: keyName } : c);
      return;
    }
    if (Array.isArray(node)) {
      // [r, g, b] numeric triple
      if (node.length >= 3 && node.length <= 4 && node.every((n) => typeof n === 'number')) {
        const max = Math.max(...node.slice(0, 3));
        const s = max <= 1 ? 1 : 255;
        out.push(withName(srgbToHex([node[0] / s, node[1] / s, node[2] / s]), keyName && !/^\d+$/.test(keyName) ? keyName : undefined, 'rgb'));
        return;
      }
      node.forEach((n) => visit(n, undefined, depth + 1));
      return;
    }
    if (typeof node === 'object') {
      const o = node as Record<string, unknown>;
      const colorKey = ['hex', 'color', 'colour', 'value', 'rgb', 'code', '$value'].find((k) => typeof o[k] === 'string' && parseColor(o[k] as string));
      if (colorKey) {
        const nameVal = ['name', 'title', 'label', 'id'].map((k) => o[k]).find((v) => typeof v === 'string') as string | undefined;
        const c = parseColor(o[colorKey] as string)!;
        out.push(withName(c.hex, nameVal ?? (keyName && !/^\d+$/.test(keyName) ? keyName : undefined), c.format ?? 'hex'));
        return;
      }
      if (typeof o.r === 'number' && typeof o.g === 'number' && typeof o.b === 'number') {
        const s = Math.max(o.r, o.g, o.b) <= 1 ? 1 : 255;
        const nm = typeof o.name === 'string' ? o.name : keyName;
        out.push(withName(srgbToHex([o.r / s, o.g / s, o.b / s]), nm, 'rgb'));
        return;
      }
      for (const [k, v] of Object.entries(o)) visit(v, k, depth + 1);
    }
  };
  visit(data);
  return out;
}

/** Extract every colour token from arbitrary text (hex, CSS functions, JSON, CSV rows). De-duplicated, order preserved. */
export function parseTextColors(text: string): ParsedColor[] {
  const t = text.replace(/^\uFEFF/, '');
  const trimmed = t.trim();
  if (/^[[{]/.test(trimmed)) {
    try {
      const json = colorsFromJSON(JSON.parse(trimmed));
      if (json.length) return dedupeColors(json);
    } catch {
      /* not JSON – fall through to line scanning */
    }
  }
  if (/^GIMP Palette/i.test(trimmed)) return dedupeColors(parseGPL(t));
  const out: ParsedColor[] = [];
  for (const line of t.split(/\r?\n/)) out.push(...colorsFromLine(line));
  return dedupeColors(out);
}

/* ------------------------------------------------------------------ */
/* dispatcher                                                          */
/* ------------------------------------------------------------------ */

/** Parse swatch bytes, detecting the format from magic bytes and the file name. */
export async function parseSwatchBuffer(buf: ArrayBuffer, fileName = ''): Promise<ParsedColor[]> {
  const ext = /\.([a-z0-9]+)$/i.exec(fileName)?.[1]?.toLowerCase() ?? '';
  const b = new Uint8Array(buf);
  if (!b.length) throw new Error('This file is empty.');
  const magic = String.fromCharCode(...b.subarray(0, 4));

  if (magic === 'ASEF') return dedupeColors(parseASE(buf));
  if (magic === 'PK\u0003\u0004') {
    if (ext && ext !== 'swatches' && ext !== 'zip') throw new Error(`.${ext} files are not supported.`);
    return parseProcreate(buf);
  }
  if (ext === 'aco') return dedupeColors(parseACO(buf));
  if (ext === 'act') return parseACT(buf);
  if (ext === 'ase') throw new Error('Not an Adobe Swatch Exchange file (missing “ASEF” header).');

  // Heuristic: looks binary?
  const head = b.subarray(0, Math.min(b.length, 512));
  const binary = head.some((x) => x === 0) || head.filter((x) => x < 9 || (x > 13 && x < 32)).length > head.length * 0.1;
  if (binary) {
    if (b.length >= 4 && (b[0] << 8 | b[1]) <= 2 && (b[0] << 8 | b[1]) >= 1) {
      try {
        return dedupeColors(parseACO(buf));
      } catch {
        /* fall through */
      }
    }
    if (b.length === 768 || b.length === 772) return parseACT(buf);
    throw new Error('Unsupported file. Try an Adobe .ase/.aco, GIMP .gpl, Procreate .swatches, or a text file with hex codes.');
  }

  const text = new TextDecoder('utf-8').decode(buf);
  const colors = ext === 'gpl' || /^\uFEFF?GIMP Palette/.test(text) ? dedupeColors(parseGPL(text)) : parseTextColors(text);
  if (!colors.length) throw new Error('No colours found in this file. Use hex codes (#A1B2C3), rgb(), hsl() or one of the supported swatch formats.');
  return colors;
}

/** Read a swatch file: Adobe .ase, Photoshop .aco, GIMP .gpl, plain text/CSV/JSON lists of colours. */
export async function parseSwatchFile(file: File): Promise<ParsedColor[]> {
  if (file.size > 20 * 1024 * 1024) throw new Error('This file is too large to be a swatch file.');
  let buf: ArrayBuffer;
  try {
    buf = await file.arrayBuffer();
  } catch {
    throw new Error('The file could not be read.');
  }
  try {
    return await parseSwatchBuffer(buf, file.name);
  } catch (e) {
    if (e instanceof RangeError) throw new Error('This file looks damaged or incomplete.');
    throw e;
  }
}
