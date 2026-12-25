/* 议席。席数照真实的比例缩：最多摆 limit 个小纸人，每个代表 per 席，说明里要写出来。 */
import { type Solid, box, ngon, prism, sector, skin } from "../engine/geom";
import { type Mat, type V2, type V3, D2R, RY, S, T, mul } from "../engine/math";
import { type Node } from "../engine/scene";
import { COAT, PT } from "./paint";
import { type Kit, Part } from "./kit";
import { mini } from "./people";

/** 一组席位。n 是真实席数；coat 是这一组的衣服颜色（只用来分组，不对应任何政党的颜色） */
export interface Bloc { n: number; coat?: string; id?: string }
export interface Seat { node: Node; m: Mat; bloc: number; /** 从左数起的次序，0…1 */ rank: number; i: number; up: number }
export interface SeatOpt { seats: number | Bloc[]; limit?: number; s?: number; lift?: string; open?: number; floor?: string; to?: Node }

export class Chamber extends Part {
  list: Seat[] = [];
  /** 每个小纸人代表几席（除不尽时是个约数） */
  per = 1;
  /** 真实席数 */
  total = 0;
  /** 第 i 个（按 rank 排）抬起来几成、拿什么：skin 0 空手，1 签名，2、3 投票 */
  set(i: number, up: number, skin = 0) { const s = this.list[i]; if (!s) return; if (s.up !== up) { s.up = up; s.node.m = mul(T(0, up * 0.26, 0), s.m); } s.node.skin = skin; }
  /** 亮起前 u 成（按真实席数算），edge 是正在站起来的那几个的宽度 */
  fill(u: number, skin = 2, edge = 0.03, rest = 0) { const n = this.list.length; this.list.forEach((s, i) => { const v = Math.max(0, Math.min(1, (u * (1 + edge) - i / n) / edge)); this.set(i, v, v > 0.4 ? skin : rest); }); }
}
const spread = (o: SeatOpt) => { const B: Bloc[] = typeof o.seats === "number" ? [{ n: o.seats }] : o.seats, total = B.reduce((s, b) => s + b.n, 0), lim = o.limit ?? 130, per = total <= lim ? 1 : total / lim, n = Math.max(1, Math.round(total / per)); let acc = 0; const ends = B.map((b) => ((acc += b.n), acc / total)); return { B, total, per, n, of: (u: number) => Math.max(0, ends.findIndex((e) => u < e + 1e-9)) }; };
type Spot3 = { p: V3; a: number; r: number };
const fillSeats = (c: Chamber, o: SeatOpt, spots: Spot3[]) => {
  const q = spread(o); c.per = q.per; c.total = q.total; const s = o.s ?? auto(spots), L = spots.slice().sort((a, b) => a.r - b.r), cache = new Map<string, Solid>();
  L.forEach((v, i) => { const b = q.of((i + 0.5) / L.length), coat = q.B[b].coat || COAT[(q.B.length > 1 ? b : i) % COAT.length], h = (i * 7) % 6, key = coat + h; let M = cache.get(key); if (!M) cache.set(key, (M = mini(coat, h))); const m = mul(T(...v.p), RY(v.a), S(s)), n = c.joint("seat" + i, { how: "pop", to: o.to || c.on.seats, base: v.p }); n.m = m; n.put(M); c.list.push({ node: n, m, bloc: b, rank: (i + 0.5) / L.length, i, up: 0 }); });
};
/* 纸人多大：看最近的邻座离多远，别叠在一起 */
const auto = (L: Spot3[]) => { let d = 9; for (let i = 0; i < Math.min(L.length, 40); i++) L.forEach((q, j) => { if (j !== i) { const p = L[i].p, x = Math.abs(p[0] - q.p[0]), z = Math.abs(p[2] - q.p[2]); if (z < 0.2 && x > 0.05) d = Math.min(d, x); } }); return Math.max(0.42, Math.min(0.95, d * 1.75)); };
const start = (k: Kit, name: string, o: SeatOpt) => { const c = new Chamber(k, name); c.on.seats = o.to || (o.lift ? c.lift(o.lift, o.open ?? 1.2) : c.node); return c; };

/** 半圆阶梯席。r0 最里圈半径，gap 圈距，tilt 每圈高多少，arc 张开多少度（360 就是一整圈） */
export const hemicycle = (k: Kit, o: SeatOpt & { r0?: number; r1?: number; rows?: number; tilt?: number; arc?: number; mat?: string; dais?: boolean }): Chamber => {
  const c = start(k, "hemicycle", o), n = spread(o).n, rows = o.rows ?? Math.max(1, Math.min(7, Math.round(Math.sqrt(n / 5)))), r0 = o.r0 ?? 1.3, r1 = o.r1 ?? r0 + (rows - 1) * 0.5, tilt = o.tilt ?? 0.16, arc = o.arc ?? 184, mat = o.mat || "card", R = Array.from({ length: rows }, (_, i) => (rows < 2 ? r0 : r0 + ((r1 - r0) * i) / (rows - 1))), sum = R.reduce((a, b) => a + b, 0), cnt = R.map((r) => Math.round((n * r) / sum)); cnt[rows - 1] += n - cnt.reduce((a, b) => a + b, 0);
  const gap = rows < 2 ? 0.5 : (r1 - r0) / (rows - 1), back = 180, full = arc >= 359, spots: Spot3[] = [];
  /* 一圈一级台阶，从外往里低下来；开口朝前 */
  if (tilt > 0) R.forEach((r, i) => { const a0 = back - arc / 2 - 3, a1 = back + arc / 2 + 3, M = full ? prism(ngon(0, 0, r + gap / 2, 36), 0, 0.05 + tilt * i, mat, { cap: "white" }) : null; if (M) { c.put(skin(M, PT.bare), { to: c.on.seats }); return; } const N = 14; for (let j = 0; j < N; j++) { const q = prism(sector(r + gap / 2, a0 + ((a1 - a0) * j) / N, a0 + ((a1 - a0) * (j + 1)) / N, 1, r - gap / 2), 0, 0.05 + tilt * (i + 1), mat, { cap: o.floor || "white" }); q.line = false; skin(q, PT.bare); c.on.seats.put(q); } });
  R.forEach((r, i) => { for (let j = 0; j < cnt[i]; j++) { const u = (j + 0.5) / cnt[i], a = (full ? -63 + u * 360 : back + arc / 2 - u * arc) * D2R; spots.push({ p: [Math.sin(a) * r, tilt > 0 ? 0.06 + tilt * (full ? i : i + 1) : 0.02, Math.cos(a) * r], a: full ? 0.47 : (((a + Math.PI * 2) % (Math.PI * 2)) - Math.PI) * 0.35, r: u + i * 1e-4 }); } });
  fillSeats(c, o, spots); if (o.dais !== false) c.put([skin(prism(ngon(0, full ? 0 : 0.2, 0.62, 20), 0, 0.24, "card", { cap: "white" }), PT.bare), skin(prism(ngon(0, full ? 0 : 0.2, 0.36, 20), 0.24, 0.62, "slate", { cap: "white" }), PT.bare)], { to: c.on.seats, name: "dais" });
  c.label = [0, tilt * rows + 1, -r1]; c.line = [0, tilt * rows + 1.4, 0]; return c;
};
/** 对面席：两边长凳面对面，中间一张长案。第一组坐左边，其余坐右边 */
export const facing = (k: Kit, o: SeatOpt & { w?: number; rows?: number; gap?: number; mat?: string }): Chamber => {
  const c = start(k, "facing", o), q = spread(o), rows = o.rows ?? 4, w = o.w ?? 5, gap = o.gap ?? 1.5, st = 0.52, spots: Spot3[] = [], left = q.B.length > 1 ? Math.max(1, Math.round((q.B[0].n / q.total) * q.n)) : Math.ceil(q.n / 2);
  for (const sd of [-1, 1]) { const m = sd < 0 ? left : q.n - left, per = Math.ceil(m / rows); let k2 = 0; for (let i = 0; i < rows; i++) { const z = sd * (gap / 2 + 0.3 + i * st), y = 0.1 + i * 0.2; c.put(skin(box(-w / 2, w / 2, 0, y, sd > 0 ? z - 0.26 : z - 0.26, z + 0.26, o.mat || "sage", { cap: "card" }), PT.bare, PT.wood), { to: c.on.seats }); for (let j = 0; j < per && k2 < m; j++, k2++) spots.push({ p: [-w / 2 + ((j + 0.5) * w) / per, y + 0.01, z], a: (sd < 0 ? 0 : 180) * D2R + (sd < 0 ? 0.35 : 0.65), r: (sd < 0 ? 0 : 10) + i + j * 1e-3 }); } }
  fillSeats(c, o, spots); c.put([skin(box(-w * 0.2, w * 0.2, 0, 0.55, -0.3, 0.3, "rust", { cap: "sand" }), PT.wood), skin(box(-w / 2 - 0.75, -w / 2 - 0.2, 0, 1.3, -0.35, 0.35, "rust", { cap: "sand" }), PT.wood)], { to: c.on.seats, name: "table" }); c.label = [0, 0.2 * rows + 1, gap / 2 + rows * st]; c.line = [0, 0.2 * rows + 1.2, 0]; return c;
};
/** 方阵席：一排排都朝前 */
export const grid = (k: Kit, o: SeatOpt & { w?: number; d?: number; tilt?: number; mat?: string }): Chamber => {
  const c = start(k, "grid", o), n = spread(o).n, w = o.w ?? 6, d = o.d ?? 4, col = Math.max(1, Math.round(Math.sqrt((n * w) / d))), rows = Math.ceil(n / col), tilt = o.tilt ?? 0.1, spots: Spot3[] = [], sz = d / rows;
  for (let i = 0; i < rows; i++) { const z = d / 2 - sz * (i + 0.5), y = 0.06 + tilt * i, m = Math.min(col, n - i * col); c.on.seats.put(skin(box(-w / 2, w / 2, 0, y, z - sz / 2, z + sz / 2, o.mat || "card", { cap: o.floor || "white" }), PT.bare)); for (let j = 0; j < m; j++) spots.push({ p: [((j + 0.5) / m - 0.5) * w * 0.96, y, z], a: 0, r: (j + 0.5) / m + i * 1e-4 }); }
  fillSeats(c, o, spots); c.label = [0, tilt * rows + 1, -d / 2]; c.line = [0, tilt * rows + 1.2, 0]; return c;
};
/** 圆桌：n 个人围着坐，席位相等 */
export const roundTable = (k: Kit, o: SeatOpt & { r?: number; mat?: string }): Chamber => {
  const c = start(k, "round", { ...o, s: o.s ?? 1.2 }), n = spread(o).n, r = o.r ?? 1.1; c.put([skin(prism(ngon(0, 0, 0.28, 10), 0, 0.55, "slate"), PT.bare), skin(prism(ngon(0, 0, r, 28), 0.55, 0.7, o.mat || "sand", { cap: "cream" }), PT.bare)], { to: c.on.seats, name: "table" });
  fillSeats(c, { ...o, s: o.s ?? 1.2 }, Array.from({ length: n }, (_, i) => { const a = (i / n) * Math.PI * 2 + Math.PI / n; return { p: [Math.sin(a) * (r + 0.5), 0.02, Math.cos(a) * (r + 0.5)] as V3, a: 0.47, r: i }; })); c.label = [0, 1.4, 0]; c.line = [0, 1.7, 0]; return c;
};
/** 长台：n 个人并排坐在台后（法官、委员会） */
export const bench = (k: Kit, o: SeatOpt & { w?: number; mat?: string; curve?: number }): Chamber => {
  const s = o.s ?? 1.1, c = start(k, "bench", o), n = spread(o).n, w = o.w ?? Math.max(1.6, n * 0.72 * s * 0.8), cv = o.curve ?? 0; c.put([skin(box(-w / 2 - 0.2, w / 2 + 0.2, 0, 0.22, -1, 0.5, "card", { cap: "white" }), PT.bare, PT.wood), skin(box(-w / 2, w / 2, 0.22, 0.85, 0, 0.36, o.mat || "rust", { cap: "sand" }), PT.wood)], { to: c.on.seats, name: "table" });
  fillSeats(c, { ...o, s }, Array.from({ length: n }, (_, i) => { const u = (i + 0.5) / n - 0.5; return { p: [u * w * 0.94, 0.5, -0.4 + cv * u * u] as V3, a: 0, r: i }; })); c.label = [0, 1.7, 0]; c.line = [0, 2, 0]; return c;
};
/** 一排座次的位置，给自己摆席位的国家用 */
export const arcSpots = (n: number, r: number, a0: number, a1: number): V2[] => Array.from({ length: n }, (_, i) => { const a = (a0 + ((a1 - a0) * (i + 0.5)) / n) * D2R; return [Math.sin(a) * r, Math.cos(a) * r]; });
