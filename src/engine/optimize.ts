/**
 * Inverse solver: target colour -> paint recipe.
 *
 * 1. Enumerate paint subsets of size 1..maxPaints (pruned for large palettes).
 * 2. Coarse search: evaluate each subset on a log-ratio grid of effective concentrations.
 * 3. Refine the most promising subsets with Nelder-Mead in log-ratio space (softmax
 *    parameterisation keeps the weights on the simplex), objective = CIEDE2000.
 * 4. Keep every component >= MIN_WEIGHT (0.2 % by volume, a "touch"): steep penalty during the
 *    search, and recipes that still fall below it are dropped (the smaller subset competes).
 * 5. Round to practical parts, recompute ΔE from the rounded recipe, rank with a parsimony
 *    penalty per extra paint and pick diverse alternatives.
 */
import type { MatchQuality, MixComponent, MixOptions, MixResult, Paint } from '../types';
import { ciede2000, hexToLab, linearToHex, linearToLab, parseHex, toHex, type Vec3 } from './spectral';
import { concToWeights, mixConcentrations, mixWeightsLinear, opticalFor, type Optical } from './mix';

/** ΔE penalty per extra paint used when ranking (painters prefer simple mixes). */
export const PARSIMONY = 0.7;
/** Components below this volume fraction are considered negligible. */
export const MIN_WEIGHT = 0.002;
/** Preferred upper bound for the total number of parts in a readable recipe. */
const MAX_TOTAL_PARTS = 20;
/** Hard upper bound for total parts (only used when a simpler ratio would cost too much accuracy). */
const HARD_MAX_TOTAL_PARTS = 120;
/** Max subsets evaluated per subset size before the palette is pruned. */
const COMBO_BUDGET: Record<number, number> = { 3: 560, 4: 330, 5: 200 };

const Z_MAX = 10;

/** Components below this volume fraction count as "a touch" and must earn their place. */
export const PRACTICAL_WEIGHT = 0.01;
/** ΔE a sub-1 % component must gain to be worth it. */
export const TINY_PENALTY = 1.5;
/** Upper bound for the combined practicality penalty in the ranking. */
export const MAX_PRACTICALITY = 2;

/**
 * Ranking score (lower is better): ΔE + parsimony per extra paint + practicality penalties —
 * 1.5 per component under 1 % by volume, a gentle penalty above 10 total parts and a steeper
 * one above 30, so recipes stay mixable on a real palette.
 */
export function scoreOf(r: MixResult): number {
  const total = r.components.reduce((a, c) => a + c.parts, 0);
  const tiny = r.components.length > 1 ? r.components.filter((c) => c.weight < PRACTICAL_WEIGHT).length : 0;
  const practicality =
    TINY_PENALTY * tiny
    + Math.min(1, 0.03 * Math.max(0, total - 10))
    + Math.min(2.5, 0.06 * Math.max(0, total - 30));
  // Capped, so a fiddly but much more accurate recipe still beats an easy one that misses
  // (painters do put "a touch" of phthalo into a pile of white).
  return r.deltaE + PARSIMONY * (r.components.length - 1) + Math.min(MAX_PRACTICALITY, practicality);
}

export function quality(dE: number): MatchQuality {
  return dE < 2 ? 'exact' : dE < 5 ? 'close' : dE < 10 ? 'approximate' : 'far';
}

interface Candidate {
  idx: number[]; // indices into the paint list
  z: number[]; // log concentrations (z[0] fixed at 0)
  dE: number;
}

/** Cheap CIEDE2000 stand-in: chroma-compressed Lab distance (CIE94-like weighting). */
function approxDE(a: Vec3, b: Vec3): number {
  const dL = a[0] - b[0];
  const c1 = Math.hypot(a[1], a[2]), c2 = Math.hypot(b[1], b[2]);
  const dC = c1 - c2;
  const da = a[1] - b[1], db = a[2] - b[2];
  const dH2 = Math.max(0, da * da + db * db - dC * dC);
  const sc = 1 + 0.045 * c1, sh = 1 + 0.015 * c1;
  return Math.sqrt(dL * dL + (dC / sc) ** 2 + dH2 / (sh * sh));
}

function zToConc(z: ArrayLike<number>, out: Float64Array): Float64Array {
  for (let i = 0; i < out.length; i++) out[i] = Math.exp(z[i]);
  return out;
}

function* combinations(k: number, pool: number[]): Generator<number[]> {
  const c = Array.from({ length: k }, (_, i) => i);
  if (k > pool.length) return;
  while (true) {
    yield c.map((i) => pool[i]);
    let i = k - 1;
    while (i >= 0 && c[i] === pool.length - k + i) i--;
    if (i < 0) return;
    c[i]++;
    for (let j = i + 1; j < k; j++) c[j] = c[j - 1] + 1;
  }
}

const binom = (n: number, k: number) => {
  let r = 1;
  for (let i = 1; i <= k; i++) r = (r * (n - k + i)) / i;
  return r;
};

/** Grid of log-concentration offsets used for the coarse search, per subset size. */
const GRID: Record<number, number[]> = {
  2: [-8, -7, -6, -5, -4, -3.2, -2.4, -1.6, -0.8, 0, 0.8, 1.6, 2.4, 3.2, 4, 5, 6, 7, 8],
  3: [-7, -5, -3.2, -1.6, 0, 1.6, 3.2, 5, 7],
  4: [-5.5, -2.75, 0, 2.75, 5.5],
  5: [-3, -1, 1, 3],
};

function nelderMead(f: (x: number[]) => number, x0: number[], step: number, maxIter: number): { x: number[]; fx: number } {
  const n = x0.length;
  const pts: number[][] = [x0.slice()];
  for (let i = 0; i < n; i++) {
    const p = x0.slice();
    p[i] += step;
    pts.push(p);
  }
  let vals = pts.map(f);
  for (let it = 0; it < maxIter; it++) {
    const order = vals.map((_, i) => i).sort((a, b) => vals[a] - vals[b]);
    const P = order.map((i) => pts[i]);
    vals = order.map((i) => vals[i]);
    pts.splice(0, pts.length, ...P);
    if (vals[n] - vals[0] < 1e-4 && it > 5) break;
    const cen = new Array(n).fill(0);
    for (let i = 0; i < n; i++) for (let d = 0; d < n; d++) cen[d] += pts[i][d] / n;
    const lerp = (t: number) => cen.map((c, d) => c + t * (pts[n][d] - c));
    const xr = lerp(-1), fr = f(xr);
    if (fr < vals[0]) {
      const xe = lerp(-2), fe = f(xe);
      if (fe < fr) { pts[n] = xe; vals[n] = fe; } else { pts[n] = xr; vals[n] = fr; }
    } else if (fr < vals[n - 1]) {
      pts[n] = xr; vals[n] = fr;
    } else {
      const xc = fr < vals[n] ? lerp(-0.5) : lerp(0.5);
      const fc = f(xc);
      if (fc < Math.min(fr, vals[n])) { pts[n] = xc; vals[n] = fc; } else {
        for (let i = 1; i <= n; i++) {
          pts[i] = pts[i].map((v, d) => pts[0][d] + 0.5 * (v - pts[0][d]));
          vals[i] = f(pts[i]);
        }
      }
    }
  }
  let best = 0;
  for (let i = 1; i <= n; i++) if (vals[i] < vals[best]) best = i;
  return { x: pts[best], fx: vals[best] };
}

/** Turn volume weights into readable parts, choosing the simplest ratio that stays accurate. */
export function toParts(
  weights: number[],
  step: number,
  evalDE: (parts: number[]) => number,
): { parts: number[]; dE: number } {
  if (weights.length === 1) return { parts: [1], dE: evalDE([1]) };
  const wMin = Math.min(...weights);
  // Parts >= 1 snap to `step`; smaller "touch" amounts may use half a step (e.g. 1/4 part).
  const fine = step / 2;
  const seen = new Set<string>();
  const cands: { parts: number[]; total: number; dE: number }[] = [];
  const consider = (parts: number[]) => {
    if (parts.some((p) => p <= 0)) return;
    // Reduce the ratio (in units of `fine`) by its gcd, then express it in the largest unit
    // (1, step, fine) that keeps the total readable: ¼ : ¼ -> 1 : 1, 6 : ½ -> 12 : 1.
    const ints = parts.map((p) => Math.round(p / fine));
    const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : a);
    const g = ints.reduce(gcd);
    const r = ints.map((v) => v / g);
    const rSum = r.reduce((a, b) => a + b, 0);
    const unit = [1, step, fine].find((u) => rSum * u <= MAX_TOTAL_PARTS) ?? fine;
    parts = unit === fine && g > 1 ? parts : r.map((v) => v * unit);
    const key = parts.join(':');
    if (seen.has(key)) return;
    seen.add(key);
    const total = parts.reduce((a, b) => a + b, 0);
    cands.push({ parts, total, dE: evalDE(parts) });
  };

  // Graded precision: nobody measures 117.5 parts — big amounts snap to whole parts or fives.
  const snap = (v: number) => {
    if (v < 1) return Math.max(fine, Math.round(v / fine) * fine);
    if (v < 10) return Math.max(step, Math.round(v / step) * step);
    if (v < 200) return Math.round(v);
    return Math.round(v / 5) * 5;
  };
  for (let s = fine; s <= 12 + 1e-9; s += fine) {
    const f = s / wMin;
    const parts = weights.map((w) => snap(w * f));
    const total = parts.reduce((a, b) => a + b, 0);
    if (total > HARD_MAX_TOTAL_PARTS && cands.length > 0) break;
    consider(parts);
  }
  const minDE = Math.min(...cands.map((c) => c.dE));
  const byTotal = (a: { total: number; dE: number }, b: { total: number; dE: number }) => a.total - b.total || a.dE - b.dE;
  // Prefer a short recipe (<= MAX_TOTAL_PARTS) if it costs at most ~1 ΔE; otherwise the
  // simplest recipe that is within 0.3 ΔE of the most accurate rounding.
  const simple = cands.filter((c) => c.total <= MAX_TOTAL_PARTS && c.dE <= minDE + 1.0).sort(byTotal);
  const accurate = cands.filter((c) => c.dE <= minDE + 0.3).sort(byTotal);
  const simpleOk = simple.filter((c) => c.dE <= minDE + 0.3);
  const pick = simpleOk[0] ?? simple.slice().sort((a, b) => a.dE - b.dE)[0] ?? accurate[0];
  return { parts: pick.parts, dE: pick.dE };
}

export function findMixturesImpl(targetHex: string, paints: Paint[], options: MixOptions = {}): MixResult[] {
  const maxPaints = Math.max(1, Math.min(5, Math.floor(options.maxPaints ?? 3)));
  const alternatives = Math.max(1, Math.floor(options.alternatives ?? 3));
  const partStep = options.partStep && options.partStep > 0 ? options.partStep : 0.5;
  const target = hexToLab(targetHex);
  const tHex = toHex(parseHex(targetHex));

  // de-duplicate paints by id
  const list: Paint[] = [];
  const ids = new Set<string>();
  for (const p of paints) if (!ids.has(p.id)) { ids.add(p.id); list.push(p); }
  if (list.length === 0) return [];
  const n = list.length;
  const opt = list.map(opticalFor);
  const opticalsOf = (idx: number[]): Optical[] => idx.map((i) => opt[i]);

  const conc = new Float64Array(maxPaints);
  // fast=true: weighted Euclidean Lab distance (cheap pre-filter for the coarse grid)
  const evalZ = (o: Optical[], z: ArrayLike<number>, fast = false, practical = false): number => {
    const k = o.length;
    const c = conc.subarray(0, k);
    zToConc(z, c);
    const lab = linearToLab(mixConcentrations(o, c));
    let d = fast ? approxDE(target, lab) : ciede2000(target, lab);
    if (k > 1) {
      // keep every component above MIN_WEIGHT (volume): steep soft penalty
      let sw = 0;
      for (let j = 0; j < k; j++) sw += c[j] / o[j].strength;
      for (let j = 0; j < k; j++) {
        const w = c[j] / o[j].strength / sw;
        if (w < MIN_WEIGHT) d += 2000 * (MIN_WEIGHT - w);
        // practicality: amounts under ~1 % are hard to measure; only worth it for a real gain
        if (practical && w < PRACTICAL_WEIGHT) d += (TINY_PENALTY / PRACTICAL_WEIGHT) * (PRACTICAL_WEIGHT - w);
      }
    }
    return d;
  };

  const all: Candidate[] = [];

  // singles
  const singleDE = list.map((_, i) => evalZ(opticalsOf([i]), [0]));
  for (let i = 0; i < n; i++) all.push({ idx: [i], z: [0], dE: singleDE[i] });

  // coarse search for subsets of size k
  const coarse = (idx: number[]): Candidate => {
    const k = idx.length;
    const g = GRID[k];
    const z = new Array(k).fill(0);
    const o = opticalsOf(idx);
    let best = Infinity, bestZ = z.slice();
    const rec = (d: number) => {
      if (d === k) {
        const v = evalZ(o, z, true);
        if (v < best) { best = v; bestZ = z.slice(); }
        return;
      }
      for (const gv of g) { z[d] = gv; rec(d + 1); }
    };
    rec(1);
    return { idx, z: bestZ, dE: best };
  };

  const pool = Array.from({ length: n }, (_, i) => i);
  const bySize: Candidate[][] = [];
  const pairBest = new Array(n).fill(Infinity);
  for (let k = 2; k <= Math.min(maxPaints, n); k++) {
    let p = pool;
    const budget = COMBO_BUDGET[k] ?? Infinity;
    if (binom(n, k) > budget) {
      // prune: rank paints by how useful they were in pairs; keep lightest & darkest
      let m = k;
      while (m < n && binom(m + 1, k) <= budget) m++;
      const L = list.map((_, i) => hexToLab(list[i].hex)[0]);
      const lightest = pool.reduce((a, b) => (L[b] > L[a] ? b : a));
      const darkest = pool.reduce((a, b) => (L[b] < L[a] ? b : a));
      const ranked = pool.slice().sort((a, b) => Math.min(pairBest[a], singleDE[a]) - Math.min(pairBest[b], singleDE[b]));
      const keep = new Set<number>([lightest, darkest]);
      for (const i of ranked) { if (keep.size >= m) break; keep.add(i); }
      p = [...keep].sort((a, b) => a - b);
    }
    const res: Candidate[] = [];
    for (const idx of combinations(k, p)) {
      const c = coarse(idx);
      res.push(c);
      if (k === 2) for (const i of idx) pairBest[i] = Math.min(pairBest[i], c.dE);
    }
    res.sort((a, b) => a.dE - b.dE);
    bySize[k] = res;
  }

  // refine the most promising subsets of each size
  const REFINE: Record<number, number> = { 2: 24, 3: 30, 4: 20, 5: 12 };
  for (let k = 2; k < bySize.length; k++) {
    const res = bySize[k];
    if (!res) continue;
    for (let r = 0; r < Math.min(REFINE[k], res.length); r++) {
      const c = res[r];
      const o = opticalsOf(c.idx);
      const toZ = (x: number[]) => [0, ...x.map((v) => Math.max(-Z_MAX, Math.min(Z_MAX, v)))];
      const { x, fx } = nelderMead((x) => evalZ(o, toZ(x)), c.z.slice(1), 0.6, 60 * (k - 1));
      const z = toZ(x);
      all.push({ idx: c.idx, z, dE: fx });
      // If the accurate optimum needs a sub-1 % "touch", also offer the most accurate practical
      // version of the same subset; the ranking (scoreOf) decides which one is worth showing.
      const w = concToWeights(o, zToConc(z, new Float64Array(k)));
      if (w.some((v) => v < PRACTICAL_WEIGHT)) {
        const pr = nelderMead((x) => evalZ(o, toZ(x), false, true), x, 0.4, 40 * (k - 1));
        const zp = toZ(pr.x);
        all.push({ idx: c.idx, z: zp, dE: evalZ(o, zp) });
      }
    }
  }

  // build results
  type Built = { result: MixResult; score: number; set: Set<string> };
  const candidates = all
    .map((c) => {
      const o = opticalsOf(c.idx);
      const w = concToWeights(o, zToConc(c.z, new Float64Array(c.idx.length)));
      return { c, w };
    })
    // a component the optimiser pushed below the minimum is negligible: the smaller subset competes
    .filter(({ w }) => w.every((v) => v >= MIN_WEIGHT * 0.75))
    .sort((a, b) => a.c.dE + PARSIMONY * (a.c.idx.length - 1) - (b.c.dE + PARSIMONY * (b.c.idx.length - 1)));

  const built: Built[] = [];
  const doneKeys = new Set<string>();
  for (const { c, w } of candidates) {
    const key = c.idx.slice().sort((a, b) => a - b).join(',');
    const tiny = w.some((v) => v < PRACTICAL_WEIGHT);
    const vkey = `${key}|${tiny}`;
    if (doneKeys.has(vkey)) continue;
    doneKeys.add(vkey);
    const res = buildResult(tHex, target, c.idx.map((i) => list[i]), opticalsOf(c.idx), w, partStep);
    built.push({ result: res, score: scoreOf(res), set: new Set(res.components.map((m) => m.paint.id)) });
    if (built.length >= alternatives * 6) break;
  }
  built.sort((a, b) => a.score - b.score);

  // pick diverse alternatives
  const chosen: Built[] = [];
  for (const b of built) {
    if (chosen.length >= alternatives) break;
    const redundant = chosen.some((ch) => {
      const superset = [...ch.set].every((id) => b.set.has(id));
      return superset && b.result.deltaE > ch.result.deltaE - 1.0;
    });
    if (!redundant) chosen.push(b);
  }
  for (const b of built) {
    if (chosen.length >= alternatives) break;
    if (!chosen.includes(b)) chosen.push(b);
  }
  return chosen.sort((a, b) => a.score - b.score).map((b) => b.result);
}

function buildResult(targetHex: string, target: Vec3, paints: Paint[], opt: Optical[], weights: number[], step: number): MixResult {
  const evalParts = (parts: number[]) => ciede2000(target, linearToLab(mixWeightsLinear(opt, parts)));
  const { parts, dE } = toParts(weights, step, evalParts);
  const total = parts.reduce((a, b) => a + b, 0);
  const components: MixComponent[] = paints
    .map((paint, j) => ({ paint, weight: parts[j] / total, parts: parts[j] }))
    .sort((a, b) => b.weight - a.weight);
  return {
    targetHex,
    components,
    resultHex: linearToHex(mixWeightsLinear(opt, parts)),
    deltaE: dE,
    quality: quality(dE),
  };
}
