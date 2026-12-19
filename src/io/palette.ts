/**
 * Pure dominant-colour extraction (k-means++ in CIELAB). No DOM, testable in node.
 */
import { SRGB8_TO_LINEAR, deltaE76, labToSrgb, linearToSrgb, linSrgbToXyzD50, srgbToHex, xyzD50ToLab, type Vec3 } from '../color/convert';

export interface PaletteOptions {
  /** Max pixels sampled (default 10 000). */
  maxSamples?: number;
  /** ΔE76 below which clusters are merged (default 8). */
  mergeDistance?: number;
  /** Max k-means iterations (default 24). */
  iterations?: number;
  /** PRNG seed so results are stable for the same image (default 1). */
  seed?: number;
}

export interface PaletteCluster {
  hex: string;
  lab: Vec3;
  /** Share of sampled pixels, 0–1. */
  weight: number;
}

function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Lab of an 8-bit sRGB pixel. */
export function rgb8ToLab(r: number, g: number, b: number): Vec3 {
  return xyzD50ToLab(linSrgbToXyzD50([SRGB8_TO_LINEAR[r], SRGB8_TO_LINEAR[g], SRGB8_TO_LINEAR[b]]));
}

/** Sample RGBA pixel data into a flat Lab array (alpha < 128 skipped). */
export function samplePixelsLab(data: Uint8ClampedArray, maxSamples = 10000): Float64Array {
  const total = Math.floor(data.length / 4);
  const step = Math.max(1, Math.floor(total / maxSamples));
  const out: number[] = [];
  // Cache conversions: photos repeat colours a lot.
  const cache = new Map<number, Vec3>();
  for (let i = 0; i < total; i += step) {
    const o = i * 4;
    if (data[o + 3] < 128) continue;
    const key = (data[o] << 16) | (data[o + 1] << 8) | data[o + 2];
    let lab = cache.get(key);
    if (!lab) {
      lab = rgb8ToLab(data[o], data[o + 1], data[o + 2]);
      cache.set(key, lab);
    }
    out.push(lab[0], lab[1], lab[2]);
  }
  return Float64Array.from(out);
}

/** k-means++ clustering on a flat Lab array. Returns clusters sorted by size (largest first). */
export function kmeansLab(points: Float64Array, k: number, iterations = 24, seed = 1): { lab: Vec3; count: number }[] {
  const n = points.length / 3;
  if (n === 0 || k <= 0) return [];
  k = Math.min(k, n);
  const rand = mulberry32(seed);
  const cent = new Float64Array(k * 3);
  const d2 = new Float64Array(n).fill(Infinity);

  const dist2 = (i: number, c: number) => {
    const a = points[i * 3] - cent[c * 3];
    const b = points[i * 3 + 1] - cent[c * 3 + 1];
    const d = points[i * 3 + 2] - cent[c * 3 + 2];
    return a * a + b * b + d * d;
  };

  // k-means++ seeding
  const first = Math.floor(rand() * n);
  cent.set(points.subarray(first * 3, first * 3 + 3), 0);
  for (let c = 1; c < k; c++) {
    let sum = 0;
    for (let i = 0; i < n; i++) {
      const d = dist2(i, c - 1);
      if (d < d2[i]) d2[i] = d;
      sum += d2[i];
    }
    if (sum === 0) {
      k = c; // fewer distinct colours than k
      break;
    }
    let r = rand() * sum;
    let pick = n - 1;
    for (let i = 0; i < n; i++) {
      r -= d2[i];
      if (r <= 0) {
        pick = i;
        break;
      }
    }
    cent.set(points.subarray(pick * 3, pick * 3 + 3), c * 3);
  }

  const assign = new Int32Array(n);
  const sums = new Float64Array(k * 3);
  const counts = new Int32Array(k);
  for (let it = 0; it < iterations; it++) {
    let changed = 0;
    sums.fill(0);
    counts.fill(0);
    for (let i = 0; i < n; i++) {
      let best = 0;
      let bd = Infinity;
      for (let c = 0; c < k; c++) {
        const d = dist2(i, c);
        if (d < bd) {
          bd = d;
          best = c;
        }
      }
      if (assign[i] !== best) {
        changed++;
        assign[i] = best;
      }
      counts[best]++;
      sums[best * 3] += points[i * 3];
      sums[best * 3 + 1] += points[i * 3 + 1];
      sums[best * 3 + 2] += points[i * 3 + 2];
    }
    for (let c = 0; c < k; c++) {
      if (counts[c]) for (let j = 0; j < 3; j++) cent[c * 3 + j] = sums[c * 3 + j] / counts[c];
    }
    if (it > 0 && changed === 0) break;
  }

  const out: { lab: Vec3; count: number }[] = [];
  for (let c = 0; c < k; c++) {
    if (counts[c]) out.push({ lab: [cent[c * 3], cent[c * 3 + 1], cent[c * 3 + 2]], count: counts[c] });
  }
  return out.sort((a, b) => b.count - a.count);
}

/** Merge clusters closer than `dist` (ΔE76) into the larger one, weighted. Input sorted by count desc. */
export function mergeClusters(clusters: { lab: Vec3; count: number }[], dist = 8): { lab: Vec3; count: number }[] {
  const out: { lab: Vec3; count: number }[] = [];
  for (const c of clusters) {
    const target = out.find((o) => deltaE76(o.lab, c.lab) < dist);
    if (target) {
      const t = target.count + c.count;
      target.lab = target.lab.map((v, i) => (v * target.count + c.lab[i] * c.count) / t) as Vec3;
      target.count = t;
    } else {
      out.push({ lab: [...c.lab] as Vec3, count: c.count });
    }
  }
  return out.sort((a, b) => b.count - a.count);
}

/** Dominant colours of RGBA pixel data, most prominent first. */
export function paletteFromPixels(data: Uint8ClampedArray, count = 6, opts: PaletteOptions = {}): PaletteCluster[] {
  const pts = samplePixelsLab(data, opts.maxSamples ?? 10000);
  const n = pts.length / 3;
  if (!n || count <= 0) return [];
  // Over-cluster a little so merging near-duplicates still leaves `count` colours.
  const clusters = mergeClusters(kmeansLab(pts, count + 3, opts.iterations ?? 24, opts.seed ?? 1), opts.mergeDistance ?? 8);
  return clusters.slice(0, count).map((c) => ({ hex: srgbToHex(labToSrgb(c.lab)), lab: c.lab, weight: c.count / n }));
}

/**
 * Average colour (in linear light) of the (2r+1)² square around (x, y) in RGBA data,
 * clamped to the image bounds. Transparent pixels are ignored. Returns '#rrggbb'.
 */
export function averageColor(data: Uint8ClampedArray, width: number, height: number, x: number, y: number, radius = 0): string {
  const cx = Math.min(width - 1, Math.max(0, Math.round(x)));
  const cy = Math.min(height - 1, Math.max(0, Math.round(y)));
  const r = Math.max(0, Math.floor(radius));
  const x0 = Math.max(0, cx - r);
  const x1 = Math.min(width - 1, cx + r);
  const y0 = Math.max(0, cy - r);
  const y1 = Math.min(height - 1, cy + r);
  let sr = 0, sg = 0, sb = 0, sw = 0;
  for (let yy = y0; yy <= y1; yy++) {
    let o = (yy * width + x0) * 4;
    for (let xx = x0; xx <= x1; xx++, o += 4) {
      const a = data[o + 3] / 255;
      if (a === 0) continue;
      sr += SRGB8_TO_LINEAR[data[o]] * a;
      sg += SRGB8_TO_LINEAR[data[o + 1]] * a;
      sb += SRGB8_TO_LINEAR[data[o + 2]] * a;
      sw += a;
    }
  }
  if (!sw) return '#000000';
  return srgbToHex([linearToSrgb(sr / sw), linearToSrgb(sg / sw), linearToSrgb(sb / sw)]);
}
