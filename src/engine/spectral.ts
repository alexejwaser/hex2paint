/**
 * Colour science primitives for the hex2paint mixing engine.
 *
 * Self-contained: sRGB <-> linear RGB <-> XYZ <-> CIELAB, CIEDE2000, sRGB -> spectral
 * reflectance upsampling and Kubelka-Munk helpers.
 *
 * The 7 basis reflectance spectra (W, C, M, Y, R, G, B) and the D65-weighted CIE 1931 2°
 * colour-matching functions (380–750 nm, 10 nm, 38 samples) are taken from spectral.js
 * by Ronald van Wijnen, MIT License, https://github.com/rvanwijnen/spectral.js
 * (Copyright (c) 2025 Ronald van Wijnen). Values rounded to 9 significant digits.
 */

export const SIZE = 38;

/** Basis reflectance spectra (spectral.js, MIT). Each is a plausible smooth reflectance for a pure sRGB primary/secondary/white. */
const BASIS_RAW = {
  W: [1.00116073, 1.00116065, 1.00116032, 1.00115867, 1.0011526, 1.00113253, 1.00108501, 1.00099688, 1.00086525, 1.00069629, 1.00050496, 1.00030808, 1.00011967, 0.999952766, 0.999821837, 0.99973861, 0.999709552, 0.99973193, 0.999799436, 0.99990033, 1.00002041, 1.00014479, 1.00025998, 1.0003558, 1.00042754, 1.00047623, 1.00050721, 1.00052519, 1.0005351, 1.00054022, 1.00054273, 1.0005439, 1.00054448, 1.00054477, 1.0005449, 1.00054496, 1.00054499, 1.000545],
  C: [0.970585001, 0.970592498, 0.970625349, 0.970786806, 0.971368673, 0.973163231, 0.976740223, 0.981587605, 0.986280266, 0.989949148, 0.992492702, 0.99414568, 0.995183975, 0.99575675, 0.995912818, 0.995606158, 0.994597601, 0.992215715, 0.986236453, 0.967943337, 0.891285004, 0.536202478, 0.154108119, 0.0574575093, 0.0315349873, 0.022263392, 0.0182022841, 0.016299056, 0.0153656239, 0.0149111569, 0.014695434, 0.0145964147, 0.0145470157, 0.0145228772, 0.0145120341, 0.0145066941, 0.0145044507, 0.0145038009],
  M: [0.990673557, 0.990671525, 0.990662582, 0.990618108, 0.990451481, 0.989871081, 0.988286609, 0.984290693, 0.973934906, 0.941817838, 0.817390326, 0.432472805, 0.138453978, 0.0537347217, 0.0292174997, 0.0213136518, 0.020134953, 0.0241323096, 0.0372236145, 0.0760506553, 0.205375472, 0.541268903, 0.815841685, 0.912817704, 0.94633983, 0.959927696, 0.966260595, 0.96932597, 0.970854537, 0.971605067, 0.97196277, 0.972127272, 0.972209418, 0.972249578, 0.972267622, 0.972276509, 0.972280243, 0.972281325],
  Y: [0.0210523372, 0.0210564628, 0.0210746179, 0.0211649058, 0.0215027957, 0.0226738799, 0.025823565, 0.0334879386, 0.0519069664, 0.100749015, 0.2391299, 0.534804312, 0.797807579, 0.911449894, 0.953797963, 0.971241615, 0.979303124, 0.98338012, 0.985461247, 0.986435047, 0.986738251, 0.986617882, 0.986277777, 0.985860592, 0.985474928, 0.985176935, 0.984971574, 0.984846303, 0.984775352, 0.984738067, 0.984719648, 0.984711023, 0.984706683, 0.984704554, 0.984703596, 0.984703124, 0.984702926, 0.984702868],
  R: [0.0315605738, 0.0315520718, 0.0315148216, 0.0313318045, 0.0306729858, 0.0286480477, 0.0246450407, 0.0192960754, 0.0142066612, 0.0102942609, 0.00761914605, 0.00589804108, 0.00482332478, 0.00422987484, 0.00405991713, 0.00435336956, 0.0053434426, 0.0076917201, 0.0135969796, 0.0316975443, 0.107861196, 0.463812603, 0.847055405, 0.943185409, 0.968862151, 0.978030667, 0.982043644, 0.983923624, 0.984845484, 0.985294276, 0.985507295, 0.985605072, 0.98565385, 0.985677685, 0.985688392, 0.985693665, 0.98569588, 0.985696521],
  G: [0.00955607476, 0.00955815801, 0.00956732454, 0.00961291263, 0.00978370904, 0.0103786227, 0.0120026452, 0.0160977721, 0.0267061902, 0.059555544, 0.186039827, 0.57057982, 0.861467768, 0.94587909, 0.970465486, 0.97841363, 0.979589031, 0.975533537, 0.962288755, 0.923121575, 0.793434019, 0.459270136, 0.185574104, 0.088177496, 0.0543630229, 0.0406288447, 0.0342215204, 0.0311185791, 0.0295708898, 0.0288108739, 0.0284486271, 0.0282820302, 0.0281988376, 0.0281581655, 0.028139891, 0.0281308902, 0.0281271087, 0.0281260134],
  B: [0.979404753, 0.979400707, 0.979382903, 0.979294365, 0.978963015, 0.977814467, 0.974724321, 0.967198482, 0.949079658, 0.900850129, 0.763150445, 0.465922172, 0.20126328, 0.0877524413, 0.0457176793, 0.0284706051, 0.0205271768, 0.0165302792, 0.0145135107, 0.0136003509, 0.0133604259, 0.0135488943, 0.0139594356, 0.0144434256, 0.0148854441, 0.0152254297, 0.0154592848, 0.0156018026, 0.0156824871, 0.0157248764, 0.0157458109, 0.0157556123, 0.0157605444, 0.0157629638, 0.0157640526, 0.0157645892, 0.0157648148, 0.0157648801],
} as const;

/** CIE 1931 2° CMFs pre-multiplied by D65 and normalised so a perfect white gives Y = 1 (spectral.js, MIT). */
const CMF_RAW = [
  [0.000064691999, 0.0002194099, 0.00112057435, 0.00376661341, 0.0118805536, 0.0232864424, 0.0345594182, 0.0372237901, 0.0324183761, 0.0212332056, 0.0104909908, 0.00329583758, 0.000507035163, 0.000948674206, 0.0062737181, 0.0168646242, 0.028689649, 0.0426748125, 0.0562547481, 0.0694703973, 0.0830531517, 0.0861260963, 0.0904661377, 0.0850038651, 0.0709066691, 0.0506288916, 0.0354739619, 0.0214682103, 0.0125164568, 0.00680458164, 0.00346456579, 0.00149760975, 0.000769700481, 0.000407368058, 0.000169010403, 0.000095224515, 0.0000490309873, 0.0000199961492],
  [0.00000184428944, 0.00000620532359, 0.0000310096047, 0.000104748385, 0.00035364053, 0.000951471406, 0.00228226317, 0.00420732904, 0.00668879837, 0.00988839602, 0.0152494514, 0.0214183109, 0.0334229302, 0.0513100135, 0.0704020839, 0.0878387073, 0.0942490536, 0.0979566703, 0.0941521857, 0.0867810237, 0.0788565339, 0.0635267026, 0.0537414168, 0.0426460644, 0.0316173493, 0.0208852059, 0.0138601101, 0.0081026402, 0.00463010226, 0.00249138001, 0.00125930337, 0.000541646522, 0.000277952892, 0.000147108067, 0.0000610327473, 0.000034387323, 0.000017705986, 0.00000722097491],
  [0.000305017148, 0.00103680667, 0.00531313633, 0.0179543926, 0.0570775815, 0.113651619, 0.173358726, 0.196206576, 0.186082371, 0.139950475, 0.0891745294, 0.0478962114, 0.0281456254, 0.0161376623, 0.00775910192, 0.00429614837, 0.00200550921, 0.00086147111, 0.000369038718, 0.000191428729, 0.000149555586, 0.0000923109285, 0.0000681349182, 0.0000288263656, 0.0000157671821, 0.0000039406041, 0.00000158401259, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],] as const;

const f64 = (a: readonly number[]) => Float64Array.from(a);
export const BASIS = {
  W: f64(BASIS_RAW.W), C: f64(BASIS_RAW.C), M: f64(BASIS_RAW.M), Y: f64(BASIS_RAW.Y),
  R: f64(BASIS_RAW.R), G: f64(BASIS_RAW.G), B: f64(BASIS_RAW.B),
};
export const CMF_X = f64(CMF_RAW[0]);
export const CMF_Y = f64(CMF_RAW[1]);
export const CMF_Z = f64(CMF_RAW[2]);

export type Vec3 = [number, number, number];

// ---------------------------------------------------------------- sRGB

export function parseHex(hex: string): Vec3 {
  let h = hex.trim().replace(/^#/, '');
  if (h.length === 3 || h.length === 4) h = h.slice(0, 3).replace(/./g, (m) => m + m);
  if (h.length === 8) h = h.slice(0, 6);
  if (!/^[0-9a-fA-F]{6}$/.test(h)) throw new Error(`Invalid hex colour: ${hex}`);
  return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
}

export function toHex(rgb255: Vec3): string {
  return '#' + rgb255.map((v) => Math.round(Math.min(255, Math.max(0, v))).toString(16).padStart(2, '0')).join('');
}

export const uncompand = (x: number) => (x > 0.04045 ? ((x + 0.055) / 1.055) ** 2.4 : x / 12.92);
export const compand = (x: number) => (x > 0.0031308 ? 1.055 * x ** (1 / 2.4) - 0.055 : x * 12.92);

export function hexToLinear(hex: string): Vec3 {
  const [r, g, b] = parseHex(hex);
  return [uncompand(r / 255), uncompand(g / 255), uncompand(b / 255)];
}

export function linearToHex(l: Vec3): string {
  return toHex([compand(clamp01(l[0])) * 255, compand(clamp01(l[1])) * 255, compand(clamp01(l[2])) * 255]);
}

export const clamp01 = (x: number) => (x < 0 ? 0 : x > 1 ? 1 : x);

// ---------------------------------------------------------------- XYZ / Lab (D65)

export function linearToXyz([r, g, b]: Vec3): Vec3 {
  return [
    0.41239079926595934 * r + 0.357584339383878 * g + 0.1804807884018343 * b,
    0.21263900587151027 * r + 0.715168678767756 * g + 0.07219231536073371 * b,
    0.01933081871559182 * r + 0.11919477979462598 * g + 0.9505321522496607 * b,
  ];
}

export function xyzToLinear([x, y, z]: Vec3): Vec3 {
  return [
    3.2409699419045226 * x - 1.537383177570094 * y - 0.4986107602930034 * z,
    -0.9692436362808796 * x + 1.8759675015077202 * y + 0.04155505740717559 * z,
    0.05563007969699366 * x - 0.20397695888897652 * y + 1.0569715142428786 * z,
  ];
}

// D65 reference white consistent with the sRGB matrix above (row sums).
const XN = 0.9504559270516716;
const YN = 1.0;
const ZN = 1.0890577507598784;
const EPS = 216 / 24389;
const KAPPA = 24389 / 27;
const fLab = (t: number) => (t > EPS ? Math.cbrt(t) : (KAPPA * t + 16) / 116);

export function xyzToLab([x, y, z]: Vec3): Vec3 {
  const fx = fLab(x / XN), fy = fLab(y / YN), fz = fLab(z / ZN);
  return [116 * fy - 16, 500 * (fx - fy), 200 * (fy - fz)];
}

export function labToXyz([L, a, b]: Vec3): Vec3 {
  const fy = (L + 16) / 116, fx = fy + a / 500, fz = fy - b / 200;
  const inv = (f: number) => (f ** 3 > EPS ? f ** 3 : (116 * f - 16) / KAPPA);
  return [XN * inv(fx), YN * (L > KAPPA * EPS ? fy ** 3 : L / KAPPA), ZN * inv(fz)];
}

export const linearToLab = (l: Vec3) => xyzToLab(linearToXyz(l));
export const hexToLab = (hex: string) => linearToLab(hexToLinear(hex));

// ---------------------------------------------------------------- CIEDE2000

const DEG = Math.PI / 180;
const POW25_7 = 25 ** 7;

/** CIEDE2000 (kL = kC = kH = 1). Sharma, Wu & Dalal (2005). */
export function ciede2000(l1: Vec3, l2: Vec3): number {
  const [L1, a1, b1] = l1, [L2, a2, b2] = l2;
  const C1 = Math.hypot(a1, b1), C2 = Math.hypot(a2, b2);
  const Cb7 = ((C1 + C2) / 2) ** 7;
  const G = 0.5 * (1 - Math.sqrt(Cb7 / (Cb7 + POW25_7)));
  const a1p = (1 + G) * a1, a2p = (1 + G) * a2;
  const C1p = Math.hypot(a1p, b1), C2p = Math.hypot(a2p, b2);
  const hp = (b: number, a: number) => {
    if (b === 0 && a === 0) return 0;
    const h = Math.atan2(b, a) / DEG;
    return h < 0 ? h + 360 : h;
  };
  const h1p = hp(b1, a1p), h2p = hp(b2, a2p);
  const dLp = L2 - L1, dCp = C2p - C1p;
  let dhp = 0;
  if (C1p * C2p !== 0) {
    dhp = h2p - h1p;
    if (dhp > 180) dhp -= 360;
    else if (dhp < -180) dhp += 360;
  }
  const dHp = 2 * Math.sqrt(C1p * C2p) * Math.sin((dhp / 2) * DEG);
  const Lbp = (L1 + L2) / 2, Cbp = (C1p + C2p) / 2;
  let hbp = h1p + h2p;
  if (C1p * C2p !== 0) {
    if (Math.abs(h1p - h2p) <= 180) hbp /= 2;
    else hbp = h1p + h2p < 360 ? (hbp + 360) / 2 : (hbp - 360) / 2;
  }
  const T = 1 - 0.17 * Math.cos((hbp - 30) * DEG) + 0.24 * Math.cos(2 * hbp * DEG)
    + 0.32 * Math.cos((3 * hbp + 6) * DEG) - 0.2 * Math.cos((4 * hbp - 63) * DEG);
  const dTheta = 30 * Math.exp(-(((hbp - 275) / 25) ** 2));
  const Cbp7 = Cbp ** 7;
  const Rc = 2 * Math.sqrt(Cbp7 / (Cbp7 + POW25_7));
  const Sl = 1 + (0.015 * (Lbp - 50) ** 2) / Math.sqrt(20 + (Lbp - 50) ** 2);
  const Sc = 1 + 0.045 * Cbp, Sh = 1 + 0.015 * Cbp * T;
  const Rt = -Math.sin(2 * dTheta * DEG) * Rc;
  const tl = dLp / Sl, tc = dCp / Sc, th = dHp / Sh;
  return Math.sqrt(tl * tl + tc * tc + th * th + Rt * tc * th);
}

// ---------------------------------------------------------------- spectra

/** Lowest/highest reflectance used for K/S (avoids division by zero and K/S = 0 for perfect white). */
export const R_MIN = 1e-4;
export const R_MAX = 0.9999;

/**
 * Upsample linear sRGB to a smooth 38-sample reflectance curve (spectral.js approach):
 * decompose into white + secondaries (C, M, Y) + primaries (R, G, B), each with a fixed basis
 * spectrum. Round-trips exactly (up to clipping) back to the same sRGB.
 */
export function linearToReflectance([r0, g0, b0]: Vec3): Float64Array {
  const w = Math.min(r0, g0, b0);
  const r = r0 - w, g = g0 - w, b = b0 - w;
  const c = Math.min(g, b), m = Math.min(r, b), y = Math.min(r, g);
  const rr = Math.max(0, Math.min(r - b, r - g));
  const gg = Math.max(0, Math.min(g - b, g - r));
  const bb = Math.max(0, Math.min(b - g, b - r));
  const out = new Float64Array(SIZE);
  const { W, C, M, Y, R, G, B } = BASIS;
  for (let i = 0; i < SIZE; i++) {
    out[i] = w * W[i] + c * C[i] + m * M[i] + y * Y[i] + rr * R[i] + gg * G[i] + bb * B[i];
  }
  return out;
}

export function reflectanceToXyz(R: ArrayLike<number>): Vec3 {
  let x = 0, y = 0, z = 0;
  for (let i = 0; i < SIZE; i++) {
    const v = R[i];
    x += CMF_X[i] * v; y += CMF_Y[i] * v; z += CMF_Z[i] * v;
  }
  return [x, y, z];
}

/** Kubelka-Munk: reflectance of an opaque layer -> K/S. */
export function ksFromR(R: number): number {
  const r = R < R_MIN ? R_MIN : R > R_MAX ? R_MAX : R;
  return ((1 - r) * (1 - r)) / (2 * r);
}

/** Kubelka-Munk inverse: K/S -> reflectance of an opaque (infinitely thick) layer. */
export function rFromKs(ks: number): number {
  return 1 + ks - Math.sqrt(ks * ks + 2 * ks);
}
