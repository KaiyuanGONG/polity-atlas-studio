/* 场景：转盘、水面、石阶、桥、树、灯柱，和一些立在后面的几何纸片。 */
import { type Paint, type Solid, arcP, ball, card, ink, ngon, prism, rod, skin } from "../engine/geom";
import { type V2, D2R, RY, T, mul, rng } from "../engine/math";
import { INK, PT, dot, fillP, ln, ring, speck, rf } from "./paint";
import { type Kit, PAGE_Y, type Part, TR, at } from "./kit";
import { steps } from "./buildings";

export interface TurnOpt {
  /** 台面的纸色和花纹；draw 在底纹上加这一国自己的图样，原点在圆心，y 朝前，单位是纸的单位 */
  m?: string; draw?: (x: CanvasRenderingContext2D, r: () => number) => void; ticks?: boolean;
  /** 侧面一圈的纸色和小图样（四个一组轮着印） */
  rim?: string; marks?: { c: string; shape: "bar" | "dot" | "tri" | "arch" }[]; band?: string;
}
/** 圆形转盘。每国都要有，机构都摆在它上面 */
export const turntable = (k: Kit, o: TurnOpt = {}) => {
  const N = 72, n = k.table.sub("disc"), M = prism(ngon(0, 0, TR, N), PAGE_Y + 0.02, 0, o.rim || "card", { cap: o.m || "card" }), marks = o.marks || [{ c: "#8399AB", shape: "bar" }, { c: "#525F73", shape: "dot" }, { c: "#A599B9", shape: "tri" }, { c: "#CD8A73", shape: "dot" }]; M.line = false;
  const topP: Paint = (x, w, h, _P, r) => { const c = w / 2; speck(x, r, w, h, 0.5); x.save(); x.translate(c, c); o.draw?.(x, r); x.restore(); if (o.ticks === false) return; for (const [R, v, a] of [[10.93, 0.12, 0.1], [10.72, 0.05, 0.75], [10.3, 0.022, 0.6], [9.3, 0.02, 0.3], [7.2, 0.018, 0.2]]) ring(x, c, c, R, v, INK, a); for (let i = 0; i < 144; i++) { const a = (i / 144) * Math.PI * 2, q = i % 12 === 0 ? 0.42 : i % 3 === 0 ? 0.26 : 0.14, s = Math.sin(a), e = Math.cos(a); ln(x, [c + s * 10.72, c + e * 10.72], [c + s * (10.72 - q), c + e * (10.72 - q)], i % 12 === 0 ? 0.045 : 0.024, 0.6); } ring(x, c, c, TR - 0.03, 0.09, "#FFFDF6", 0.9); };
  const rimP: Paint = (x, w, h, _P, r, q) => { speck(x, r, w, h, 0.5); rf(x, o.band || "#525F73", 0.9, 0, 0.28, w, 0.11); const e = marks[(q.k as number) % marks.length], c = w / 2; if (e.shape === "bar") rf(x, e.c, 1, w * 0.1, 0.6, w * 0.8, 0.6); else if (e.shape === "dot") dot(x, c, 0.92, 0.3, e.c); else if (e.shape === "tri") fillP(x, [[c, 0.6], [w * 0.9, 1.24], [w * 0.1, 1.24]], e.c); else fillP(x, [[w * 0.18, 1.3], ...arcP(c, 0.92, w * 0.32, 0.32, 180, 360, 10), [w * 0.82, 1.3]], e.c); rf(x, "#FFFDF6", 0.85, 0, 0, w, 0.05); };
  M.f.forEach((f, i) => { if (i === N + 1) ink(f, topP, {}, { den: 0.8 }); else if (i) ink(f, rimP, { k: (i - 1) % marks.length }); }); n.put(M); return n;
};
/** 一片水面或草地，贴在台面上。P 是外形 [x,z] */
export const patch = (k: Kit, P: V2[], o: { m?: string; paint?: Paint; h?: number } = {}): Part => { const p = k.part("patch"), h = o.h ?? 0.04, M = prism(P, 0, h, o.m || "blue"); p.put(skin(M, PT.bare, o.paint || PT.water), { how: "grow" }); const c = P.reduce((s, q): V2 => [s[0] + q[0] / P.length, s[1] + q[1] / P.length], [0, 0] as V2); p.label = [c[0], h, c[1]]; p.line = p.label; return p; };
/** 石阶 */
export const stairs = (k: Kit, o: { w?: number; h?: number; d?: number; m?: string } = {}): Part => { const p = k.part("stairs"), h = o.h ?? 0.8, d = o.d ?? 1.6; p.put(steps(o.w ?? 2, h, d / 2, -d / 2, o.m || "white")); p.label = [0, h, 0]; p.line = [0, h + 0.4, 0]; return p; };
/** 拱桥 */
export const bridge = (k: Kit, o: { len?: number; w?: number; h?: number; m?: string } = {}): Part => {
  const p = k.part("bridge"), L = (o.len ?? 4) / 2, w = (o.w ?? 1) / 2, h = o.h ?? 0.9, n = 10, A: V2[] = Array.from({ length: n + 1 }, (_, i) => [-L + (2 * L * i) / n, Math.sin((i / n) * Math.PI) * h + 0.12]), P: V2[] = [[-L, 0], [-L * 0.55, 0], ...arcP(0, 0, L * 0.55, h * 0.72, 180, 0, 12), [L * 0.55, 0], [L, 0], ...A.slice().reverse()];
  const side = (z: number) => { const M = card(P, o.m || "card", [PT.stone, { s: 0.3 }], undefined, 0.1), m = T(0, 0, z); void m; const q = p.k.part("s").node; q.m = T(0, 0, z); q.put(M); return q; }; const wrap = p.joint("body", { how: "pop" }); wrap.add(side(w)); wrap.add(side(-w + 0.1));
  for (let i = 0; i < n; i++) { const a = A[i], b = A[i + 1], M: Solid = prism([[a[0], w - 0.1], [b[0], w - 0.1], [b[0], -w + 0.1], [a[0], -w + 0.1]], 0, 0.05, "white"); M.v = M.v.map(([x, y, z]) => [x, y + (x === a[0] ? a[1] : b[1]) - 0.1, z]); M.f.forEach((f) => { f.p = f.i.map((j) => M.v[j]); }); wrap.put(M); } p.label = [0, h, 0]; p.line = [0, h + 0.5, 0]; return p;
};
/** 树。cone 剪口纸锥、round 圆球、leaf 一片叶子形的纸 */
export const tree = (k: Kit, o: { kind?: "cone" | "round" | "leaf"; h?: number; r?: number; m?: string } = {}): Part => {
  const p = k.part("tree"), h = o.h ?? 1.6, r = o.r ?? h * 0.29, m = o.m || "sage", L: Solid[] = [prism(ngon(0, 0, 0.06, 5), 0, h * 0.4, "rust")];
  if (o.kind === "round") L.push(ball([0, h - r, 0], r * 1.15, m, 12, 8, true)); else if (o.kind === "leaf") for (const a of [0, 60, 120]) { const M = card(arcP(0, h * 0.62, r, h * 0.38, -90, 269, 18), m, [PT.hatch, { g: 0.16 }], undefined, 0.03), q = mul(RY(a * D2R)); void q; const n = p.joint("leaf" + a, { how: "grow" }); n.m = RY(a * D2R); n.put(M); }
  else for (let i = 0; i < 4; i++) { const y0 = 0.25 + (h * i) / 4.4, q = r * (1 - i * 0.21); L.push(skin(prism(ngon(0, 0, q, 12, i), y0, y0 + h / 2.6, m, { top: ngon(0, 0, q * 0.34, 12, i) }), PT.bare)); }
  p.put(L, { how: "grow" }); p.label = [0, h, 0]; p.line = [0, h + 0.3, 0]; return p;
};
/** 沿一圈种树：[度数, 离中心多远, 粗, 高] */
export const trees = (k: Kit, list: [number, number, number, number][], o: { kind?: "cone" | "round" | "leaf"; m?: string } = {}) => list.map(([d, R, r, h]) => k.place(tree(k, { ...o, r, h }), { at: at(d, R), turn: d }));
/** 灯柱。夜里会亮：play 层会在 glow 点上加一团光 */
export const lamp = (k: Kit, o: { h?: number; m?: string } = {}): Part => { const p = k.part("lamp"), h = o.h ?? 1.9; p.put([prism(ngon(0, 0, 0.2, 8), 0, 0.12, "slate"), rod([0, 0, 0], [0, h - 0.25, 0], 0.08, o.m || "slate"), prism(ngon(0, 0, 0.13, 6), h - 0.28, h + 0.05, "glow", { top: ngon(0, 0, 0.18, 6) }), prism(ngon(0, 0, 0.24, 6), h + 0.05, h + 0.24, o.m || "slate", { top: ngon(0, 0, 0.03, 6) })], { how: "grow" }); k.glows.push({ node: p.node, p: [0, h - 0.1, 0], r: 1.1, a: 0.4 }); p.label = [0, h + 0.2, 0]; p.line = p.label; return p; };
/** 立在后面的几何纸片，一根杆子撑着。P 是外形，y 是杆高 */
export const poster = (k: Kit, P: V2[], o: { y?: number; m?: string; paint?: Paint; opt?: Record<string, unknown> } = {}): Part => { const p = k.part("poster"), y = o.y ?? 5; p.put(rod([0, 0, -0.06], [0, y, -0.06], 0.13, "blue"), { how: "grow" }); const n = p.joint("card", { how: "grow" }); n.sub("c", card(P, o.m || "white", [o.paint || PT.plain, o.opt])).m = T(0, y, 0); p.label = [0, y, 0]; p.line = p.label; return p; };
/** 折屏：来回折的一排长条，一片比一片高 */
export const screen = (k: Kit, o: { w?: number; n?: number; h0?: number; h1?: number; m?: string; m2?: string } = {}): Part => { const p = k.part("screen"), n = o.n ?? 11, w = o.w ?? 6.6, h0 = o.h0 ?? 5.4, h1 = o.h1 ?? 10, j = p.joint("fold", { how: "grow" }); for (let i = 0; i < n; i++) { const X = (q: number) => -w / 2 + (w * q) / n, z = i % 2 ? 0.34 : -0.34, H = (q: number) => h0 + ((h1 - h0) * q) / n, a = Math.atan2(2 * z, w / n), L = Math.hypot(w / n, 2 * z), c = j.sub("s" + i, card([[0, 0], [L, 0], [L, H(i + 1)], [0, H(i)]], i % 2 ? o.m2 || "steel" : o.m || "white", [PT.band, { n: 6 }], undefined, 0.04)); c.m = mul(T(X(i), 0, z), RY(a)); } p.label = [0, h1, 0]; p.line = p.label; return p; };
/** 散在台面上的小石头、纸屑，填空用 */
export const pebbles = (k: Kit, list: V2[], o: { m?: string; seed?: number } = {}): Part => { const p = k.part("pebbles"), r = rng(o.seed ?? 5); p.put(list.map(([x, z]) => prism(ngon(x, z, 0.12 + r() * 0.16, 6, r() * 6), 0, 0.08 + r() * 0.12, o.m || "card")), { how: "grow" }); return p; };
