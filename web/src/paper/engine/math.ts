/* 向量、仿射矩阵、缓动。矩阵是 12 个数：前 9 个是 3×3（按行），后 3 个是平移。 */

export type V2 = [number, number];
export type V3 = [number, number, number];
export type Mat = number[];
export type Rng = () => number;

export const TAU = Math.PI * 2, D2R = Math.PI / 180;

export const clamp = (v: number, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
/** v 在 a…b 里走了几成，夹在 0…1 */
export const inv = (a: number, b: number, v: number) => (a === b ? (v >= b ? 1 : 0) : clamp((v - a) / (b - a)));
export const smooth = (t: number) => { t = clamp(t); return t * t * (3 - 2 * t); };
export const easeIn = (t: number) => { t = clamp(t); return t * t * t; };
export const easeOut = (t: number) => 1 - Math.pow(1 - clamp(t), 3);
export const easeInOut = (t: number) => { t = clamp(t); return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; };
/** 冲过头一点再回来，k 越大冲得越多 */
export const easeBack = (t: number, k = 1.7) => { t = clamp(t); const u = t - 1; return 1 + (k + 1) * u * u * u + k * u * u; };
export const damp = (a: number, b: number, k: number, dt: number) => lerp(a, b, 1 - Math.exp(-k * dt));

export interface Spring { x: number; v: number }
export const spring = (s: Spring, to: number, k: number, c: number, dt: number) => {
  const n = Math.max(1, Math.ceil(dt / 0.008)), h = dt / n;
  for (let i = 0; i < n; i++) { s.v += (-k * (s.x - to) - c * s.v) * h; s.x += s.v * h; }
  if (Math.abs(s.x - to) < 1e-4 && Math.abs(s.v) < 1e-3) { s.x = to; s.v = 0; }
};
export const still = (s: Spring, to: number) => s.x === to && s.v === 0;

/** 固定种子的随机数，同一个种子每次画出来一样 */
export const rng = (seed: number): Rng => { let a = (seed >>> 0) || 1; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
export const hash = (s: string) => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0; };

/* ── 向量 ── */
export const add = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const mulS = (a: V3, k: number): V3 => [a[0] * k, a[1] * k, a[2] * k];
export const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const len = (a: V3) => Math.hypot(a[0], a[1], a[2]);
export const norm = (a: V3): V3 => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
export const lerp3 = (a: V3, b: V3, t: number): V3 => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
export const mid = (p: V3[]): V3 => { const s: V3 = [0, 0, 0]; for (const q of p) for (let i = 0; i < 3; i++) s[i] += q[i] / p.length; return s; };

/* ── 矩阵 ── */
export const I = (): Mat => [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0];
export const ap = (m: Mat, p: V3): V3 => [m[0] * p[0] + m[1] * p[1] + m[2] * p[2] + m[9], m[3] * p[0] + m[4] * p[1] + m[5] * p[2] + m[10], m[6] * p[0] + m[7] * p[1] + m[8] * p[2] + m[11]];
/** 只转方向，不加平移 */
export const apN = (m: Mat, p: V3): V3 => [m[0] * p[0] + m[1] * p[1] + m[2] * p[2], m[3] * p[0] + m[4] * p[1] + m[5] * p[2], m[6] * p[0] + m[7] * p[1] + m[8] * p[2]];
export const mul2 = (a: Mat, b: Mat, o: Mat = new Array<number>(12)): Mat => {
  const a0 = a[0], a1 = a[1], a2 = a[2], a3 = a[3], a4 = a[4], a5 = a[5], a6 = a[6], a7 = a[7], a8 = a[8], a9 = a[9], a10 = a[10], a11 = a[11];
  const b0 = b[0], b1 = b[1], b2 = b[2], b3 = b[3], b4 = b[4], b5 = b[5], b6 = b[6], b7 = b[7], b8 = b[8], b9 = b[9], b10 = b[10], b11 = b[11];
  o[0] = a0 * b0 + a1 * b3 + a2 * b6; o[1] = a0 * b1 + a1 * b4 + a2 * b7; o[2] = a0 * b2 + a1 * b5 + a2 * b8;
  o[3] = a3 * b0 + a4 * b3 + a5 * b6; o[4] = a3 * b1 + a4 * b4 + a5 * b7; o[5] = a3 * b2 + a4 * b5 + a5 * b8;
  o[6] = a6 * b0 + a7 * b3 + a8 * b6; o[7] = a6 * b1 + a7 * b4 + a8 * b7; o[8] = a6 * b2 + a7 * b5 + a8 * b8;
  o[9] = a0 * b9 + a1 * b10 + a2 * b11 + a9; o[10] = a3 * b9 + a4 * b10 + a5 * b11 + a10; o[11] = a6 * b9 + a7 * b10 + a8 * b11 + a11;
  return o;
};
/** 从左到右相乘：最右边的最先作用在点上 */
export const mul = (...m: Mat[]): Mat => m.reduceRight((b, a) => mul2(a, b));
/** 平移 */
export const T = (x: number, y: number, z: number): Mat => [1, 0, 0, 0, 1, 0, 0, 0, 1, x, y, z];
/** 绕过 p 点、方向为 k 的轴转 a（弧度） */
export const R = (k: V3, a: number, p: V3 = [0, 0, 0]): Mat => {
  const c = Math.cos(a), s = Math.sin(a), t = 1 - c, [x, y, z] = k;
  const m = [t * x * x + c, t * x * y - s * z, t * x * z + s * y, t * x * y + s * z, t * y * y + c, t * y * z - s * x, t * x * z - s * y, t * y * z + s * x, t * z * z + c, 0, 0, 0];
  const q = ap(m, p); m[9] = p[0] - q[0]; m[10] = p[1] - q[1]; m[11] = p[2] - q[2]; return m;
};
export const RX = (a: number, p?: V3) => R([1, 0, 0], a, p);
export const RY = (a: number, p?: V3) => R([0, 1, 0], a, p);
export const RZ = (a: number, p?: V3) => R([0, 0, 1], a, p);
/** 横向（x、z）放大 sx，竖向放大 sy，p 点不动 */
export const S = (sx: number, sy = sx, p: V3 = [0, 0, 0]): Mat => [sx, 0, 0, 0, sy, 0, 0, 0, sx, p[0] * (1 - sx), p[1] * (1 - sy), p[2] * (1 - sx)];
export const S3 = (x: number, y: number, z: number, p: V3 = [0, 0, 0]): Mat => [x, 0, 0, 0, y, 0, 0, 0, z, p[0] * (1 - x), p[1] * (1 - y), p[2] * (1 - z)];

/* ── 颜色 ── */
export const hex = (c: string): V3 => { const h = c.slice(1); return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)]; };
export const toHex = (c: V3) => "#" + c.map((v) => Math.round(clamp(v, 0, 255)).toString(16).padStart(2, "0")).join("");
export const mix = (a: string, b: string, t: number) => toHex(lerp3(hex(a), hex(b), t));
export const rgba = (c: string, a: number) => { const h = hex(c); return `rgba(${h[0]},${h[1]},${h[2]},${a})`; };
export const mulC = (c: string, k: readonly number[]) => toHex(hex(c).map((v, i) => v * k[i]) as V3);
/** 逆矩阵 */
export const invM = (m: Mat): Mat => {
  const [a, b, c, d, e, f, g, h, i] = m, A = e * i - f * h, B = f * g - d * i, C = d * h - e * g, k = 1 / (a * A + b * B + c * C || 1e-9);
  const r = [A * k, (c * h - b * i) * k, (b * f - c * e) * k, B * k, (a * i - c * g) * k, (c * d - a * f) * k, C * k, (b * g - a * h) * k, (a * e - b * d) * k, 0, 0, 0], q = apN(r, [m[9], m[10], m[11]]); r[9] = -q[0]; r[10] = -q[1]; r[11] = -q[2]; return r;
};
