/* 建筑。每个函数返回一个零件：原点在地面中心，正面朝 +z。
   纸色参数写纸色名（engine/tone.ts 的 PAPERS，或这一国自己加的）。 */
import { type Face, type Paint, type Solid, archP, box, frame, gable, hip, ink, moved, ngon, prism, shed, skin, R4 } from "../engine/geom";
import { type V2, D2R, RY, T, mul, rng } from "../engine/math";
import { INK, PT, dot, fillP, ln, pl, rf, ring, rule, speck } from "./paint";
import { type Kit, type Part, at } from "./kit";
import { fit, line } from "./type";

/* ───────── 窗和字 ───────── */
const extra = (f: Face, key: string, draw: (x: CanvasRenderingContext2D, r: () => number, w: number, h: number) => void) => { (f.extra ||= []).push({ key, draw }); return f; };
/** 玻璃幕墙：一整块亮窗，分成 nx×ny 格。a 左右留边，b 下面留边，t 上面留边。夜里透光 */
export const curtain = (f: Face, nx: number, ny: number, o: { a?: number; b?: number; t?: number; plain?: boolean; k?: number } = {}) => {
  const q = frame(f), a = o.a ?? 0.16, b = o.b ?? 0.16, t = o.t ?? 0.16, X = a, Y = t, W = q.w - 2 * a, H = q.h - b - t; if (W <= 0.05 || H <= 0.05) return f;
  (f.lit ||= []).push({ P: R4(X, Y, W, H), k: o.k ?? 1 });
  return extra(f, `cw${[nx, ny, a, b, t, o.plain ? 1 : 0]}`, (x, r) => {
    const w = W / nx, h = H / ny; for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) if (r() < 0.42) rf(x, r() < 0.55 ? "#26344E" : "#FFFFFF", 0.1 + r() * 0.14, X + i * w, Y + j * h, w, h);
    if (!o.plain) fillP(x, [[X, Y + H], [X + W * 0.3, Y], [X + W * 0.46, Y], [X + W * 0.16, Y + H]], "#FFFFFF", 0.13);
    for (let i = 1; i < nx; i++) ln(x, [X + i * w, Y], [X + i * w, Y + H], 0.05, 0.85, "#3A4456"); for (let j = 1; j < ny; j++) ln(x, [X, Y + j * h], [X + W, Y + j * h], 0.035, 0.8, "#3A4456"); pl(x, R4(X, Y, W, H), 0.07, 0.9, "#3A4456");
  });
};
/** 一排排单独的窗。arch 是圆头窗；rows 层；skip 里的（第几列）空着 */
export const windows = (f: Face, n: number, o: { rows?: number; w?: number; h?: number; y?: number; gap?: number; arch?: boolean; skip?: number[]; pad?: number; k?: number } = {}) => {
  const q = frame(f), rows = o.rows ?? 1, pad = o.pad ?? Math.min(0.35, q.w * 0.12), st = (q.w - pad * 2) / n, w = Math.min(o.w ?? 0.5, st * 0.78), y0 = o.y ?? 0.35, all = q.h - y0 - 0.25, fh = all / rows, h = Math.min(o.h ?? 1, fh * 0.78), L: V2[][] = [];
  for (let j = 0; j < rows; j++) for (let i = 0; i < n; i++) { if (o.skip?.includes(i)) continue; const X = pad + st * (i + 0.5) - w / 2, Y = q.h - (y0 + fh * j + (fh - h) / 2) - h; L.push((o.arch ? archP(0, 0, w, h) : R4(0, 0, w, h)).map(([a, b]): V2 => [X + a, Y + h - b])); }
  const lit = (f.lit ||= []); L.forEach((P, i) => lit.push({ P, k: o.k ?? [1, 0.75, 1, 0.55, 0.9][(i * 7) % 5] }));
  return extra(f, `win${JSON.stringify([n, o])}`, (x) => L.forEach((P) => { const b = P.reduce((s, p) => [Math.min(s[0], p[0]), Math.min(s[1], p[1]), Math.max(s[2], p[0]), Math.max(s[3], p[1])], [9e9, 9e9, -9e9, -9e9]); pl(x, P, 0.09, 0.28, "#FFFFFF"); pl(x, P, 0.05, 0.85, "#3A4456"); ln(x, [(b[0] + b[2]) / 2, b[1]], [(b[0] + b[2]) / 2, b[3]], 0.03, 0.75, "#3A4456"); ln(x, [b[0], b[1] + (b[3] - b[1]) * 0.42], [b[2], b[1] + (b[3] - b[1]) * 0.42], 0.03, 0.75, "#3A4456"); ln(x, [b[0] - 0.05, b[3] + 0.04], [b[2] + 0.05, b[3] + 0.04], 0.06, 0.6); }));
};
/** 门：开在这面墙正中 */
export const door = (f: Face, w = 0.6, h = 1.1, o: { arch?: boolean; x?: number; c?: string } = {}) => { const q = frame(f), X = (o.x ?? q.w / 2) - w / 2; return extra(f, `door${JSON.stringify([w, h, o])}`, (x) => { const P = (o.arch ? archP(0, 0, w, h) : R4(0, 0, w, h)).map(([a, b]): V2 => [X + a, q.h - b]); fillP(x, P, o.c || "#3D4859"); pl(x, P, 0.08, 0.35, "#FFFFFF"); pl(x, P, 0.045, 0.85); ln(x, [X + w / 2, q.h], [X + w / 2, q.h - h * 0.86], 0.026, 0.7, "#DEDCD5"); dot(x, X + w * 0.42, q.h - h * 0.42, 0.026, "#E8DFCB"); dot(x, X + w * 0.58, q.h - h * 0.42, 0.026, "#E8DFCB"); }); };
/** 墙上的横线脚。y 从下往上量 */
export const strip = (f: Face, y: number, h = 0.12, c = INK, a = 0.16) => { const q = frame(f); return extra(f, `strip${[y, h, c, a]}`, (x) => { rf(x, c, a, 0, q.h - y - h, q.w, h); ln(x, [0, q.h - y], [q.w, q.h - y], 0.026, 0.5); ln(x, [0, q.h - y - h], [q.w, q.h - y - h], 0.026, 0.5); }); };
/** 直接在面上画点别的。key 要能区分画的内容；坐标原点在左上，y 向下 */
export const draw = extra;

/** 房身：side 印墙，cap 印顶，win 给四面（1 前 2 右 3 后 4 左）开窗 */
const body = (M: Solid, side: Paint, cap: Paint, win?: (f: Face, i: number) => void) => { if (win) for (let i = 1; i <= 4; i++) win(M.f[i], i); return skin(M, side, cap); };
export type RoofKind = "flat" | "gable" | "hip" | "pyramid" | "fold" | "shed" | "none";
/** 屋顶：放在 y0 上。返回几块立体，第一块是主要的 */
export const roof = (kind: RoofKind, w: number, d: number, y0: number, o: { h?: number; m?: string; trim?: string; over?: number; axis?: "x" | "z"; tile?: Paint } = {}): Solid[] => {
  const v = o.over ?? 0.22, x0 = -w / 2 - v, x1 = w / 2 + v, z0 = -d / 2 - v, z1 = d / 2 + v, m = o.m || "slate", tm = o.trim || "card", h = o.h ?? Math.min(w, d) * 0.3, tl = o.tile || PT.tile; if (kind === "none") return [];
  const eave = skin(box(x0, x1, y0, y0 + 0.14, z0, z1, tm), PT.bare), y = y0 + 0.14;
  if (kind === "flat") return [skin(box(x0, x1, y0, y0 + 0.2, z0, z1, tm, { cap: m }), PT.bare, PT.seam)];
  if (kind === "gable") { const ax = o.axis || (w >= d ? "x" : "z"), M = gable(x0, x1, y, h, z0, z1, m, ax, tm); M.f.forEach((f, i) => { if (i === 2 || i === 4) ink(f, tl); else if (i) ink(f, PT.plain); }); return [M, eave]; }
  if (kind === "shed") { const M = shed(x0, x1, y, h, z0, z1, m, tm); M.f.forEach((f, i) => { if (i) ink(f, i === 1 ? PT.seam : PT.plain); }); return [M, eave]; }
  if (kind === "fold") return [zigzag(x0, x1, y, o.h ?? 0.62, z0, z1, m, Math.max(3, Math.round(w)), tm), eave];
  const k = kind === "pyramid" ? 0.96 : 0.62, M = hip(x0, x1, y, h, z0, z1, m, k); return [skin(M, tl, PT.bare), eave];
};
/** 折板屋顶：一张纸来回折 */
export const zigzag = (x0: number, x1: number, y0: number, h: number, z0: number, z1: number, m: string, n = 9, m2 = "white"): Solid => {
  const v: [number, number, number][] = [], f: Face[] = [], a = x0 + 0.22, b = x1 - 0.22, s = (b - a) / n / 2, L: V2[] = [[x0 - 0.02, y0], [a, y0]]; for (let i = 1; i <= 2 * n; i++) L.push([a + i * s, i % 2 ? y0 + h : y0]); L.push([x1 + 0.02, y0]);
  L.forEach((q) => v.push([q[0], q[1], z1], [q[0], q[1], z0]));
  for (let k = 0; k < L.length - 1; k++) { const i = [2 * k, 2 * k + 2, 2 * k + 3, 2 * k + 1], p = i.map((j) => v[j]), u = [p[1][0] - p[0][0], p[1][1] - p[0][1]], l = Math.hypot(u[0], u[1]), g: Face = { i, p, n: [-u[1] / l, u[0] / l, 0], m: k === 0 || k === L.length - 2 ? "card" : k % 2 ? m2 : m, two: true }; ink(g, PT.fold, { d: k % 2 }); f.push(g); }
  return { v, f };
};
/** 折板两头的三角山花，夜里透光 */
export const zigEnds = (x0: number, x1: number, y0: number, h: number, z: number[], n = 9, m = "white"): Solid[] => { const a = x0 + 0.22, s = (x1 - x0 - 0.44) / n / 2; return z.flatMap((zz) => Array.from({ length: n }, (_, i): Solid => { const A = a + 2 * i * s, P: [number, number, number][] = [[A, y0, zz], [A + 2 * s, y0, zz], [A + s, y0 + h, zz]], p = zz > 0 ? P : [...P].reverse(), f: Face = { i: [0, 1, 2], p, n: [0, 0, zz > 0 ? 1 : -1], m }; const q = frame(f), o: V2[] = [[0, q.h], [q.w, q.h], [q.w / 2, 0]], c: V2 = [q.w / 2, (q.h * 2) / 3]; f.lit = [{ P: o.map((v): V2 => [c[0] + (v[0] - c[0]) * 0.62, c[1] + (v[1] - c[1]) * 0.62]), k: 1 }]; ink(f, PT.plain); return { v: p, f: [f] }; })); };

/* ───────── 楼 ───────── */
export interface BoxOpt { w?: number; d?: number; h?: number; wall?: string; roof?: string; trim?: string; kind?: RoofKind; roofH?: number; /** 墙的花纹 */ skin?: Paint; /** 几层 */ floors?: number; /** 正面几扇窗 */ bays?: number; arch?: boolean; door?: boolean; /** 拆开时屋顶抬多高 */ open?: number; lift?: string; blank?: boolean }

/** 坡屋顶楼 */
export const house = (k: Kit, o: BoxOpt = {}): Part => {
  const w = o.w ?? 3, d = o.d ?? 2.4, h = o.h ?? 2, p = k.part("house"), fl = o.floors ?? Math.max(1, Math.round(h / 1.2)), n = o.bays ?? Math.max(2, Math.round(w / 0.8)), up = p.lift(o.lift || "roof", o.open ?? 1.6);
  const M = box(-w / 2, w / 2, 0, h, -d / 2, d / 2, o.wall || "white");
  if (o.blank) body(M, PT.blank, PT.blank); else body(M, o.skin || PT.wall, PT.floor, (f, i) => { windows(f, i % 2 ? n : Math.max(1, Math.round(d / 0.8)), { rows: fl, arch: o.arch, y: i === 1 && o.door !== false && fl === 1 ? 0.4 : 0.3 }); if (i === 1 && o.door !== false) door(f, 0.5, Math.min(1, h * 0.55), { arch: o.arch }); strip(f, 0, 0.12); if (fl > 1) for (let j = 1; j < fl; j++) strip(f, (h * j) / fl - 0.02, 0.08); });
  p.fold(M); roof(o.kind || "gable", w, d, h, { h: o.roofH, m: o.roof || "slate", trim: o.trim, tile: o.blank ? PT.blank : undefined }).forEach((R, i) => (i ? p.put(R, { to: up }) : p.fold(R, { to: up })));
  p.label = [0, h + (o.roofH ?? Math.min(w, d) * 0.3), 0]; p.line = [0, h + (o.roofH ?? Math.min(w, d) * 0.3) + 0.4, 0]; p.top = up; return p;
};
/** 多层办公楼：平顶，格子窗，带竖板 */
export const office = (k: Kit, o: BoxOpt & { fins?: boolean } = {}): Part => {
  const w = o.w ?? 2, d = o.d ?? 1.6, h = o.h ?? 4, p = k.part("office"), fl = o.floors ?? Math.round(h / 0.62), n = o.bays ?? Math.max(2, Math.round(w / 0.5)), up = p.lift(o.lift || "roof", o.open ?? 1.2), M = box(-w / 2, w / 2, 0, h, -d / 2, d / 2, o.wall || "white");
  if (o.blank) body(M, PT.blank, PT.blank); else body(M, o.skin || PT.bare, PT.floor, (f, i) => curtain(f, i % 2 ? n : Math.max(2, Math.round(d / 0.5)), fl, { a: 0.18, b: 0.3, t: 0.22 }));
  p.fold(M); p.fold(skin(box(-w / 2 - 0.1, w / 2 + 0.1, h, h + 0.22, -d / 2 - 0.1, d / 2 + 0.1, o.roof || "slate"), PT.bare, PT.floor), { to: up }); p.put(skin(box(-w * 0.22, w * 0.18, h + 0.22, h + 0.6, -d * 0.25, d * 0.15, o.trim || "card"), PT.band), { to: up });
  if (o.fins !== false && !o.blank) p.put(Array.from({ length: n + 1 }, (_, i) => { const x = -w / 2 + 0.18 + ((w - 0.36) * i) / n; return box(x - 0.03, x + 0.03, 0.28, h - 0.16, d / 2, d / 2 + 0.14, o.trim || "card"); }));
  p.label = [0, h + 0.4, 0]; p.line = [0, h + 0.8, 0]; p.top = up; return p;
};
/** 塔楼。top：platform 挑出来的平台、pyramid 尖顶、flat 平顶、lantern 亭子顶 */
export const tower = (k: Kit, o: BoxOpt & { top?: "platform" | "pyramid" | "flat" | "lantern" } = {}): Part => {
  const w = o.w ?? 1.7, d = o.d ?? w, h = o.h ?? 5, p = k.part("tower"), up = p.lift(o.lift || "roof", o.open ?? 1.4), M = box(-w / 2, w / 2, 0, h, -d / 2, d / 2, o.wall || "white"), top = o.top || "platform", fl = o.floors ?? Math.round(h / 0.75); let y = h;
  if (o.blank) body(M, PT.blank, PT.blank); else body(M, o.skin || PT.wall, PT.floor, (f, i) => (o.arch ? windows(f, 1, { rows: fl, w: 0.42, arch: true }) : curtain(f, i % 2 ? 1 : 3, fl, { a: i % 2 ? w * 0.34 : 0.3, b: 0.3, t: 0.3 })));
  p.fold(M);
  if (top === "platform") { p.fold(skin(box(-w / 2 - 0.75, w / 2 + 0.75, h, h + 0.28, -d / 2 - 0.4, d / 2 + 0.5, o.trim || "card", { cap: o.wall || "white" }), PT.bare, PT.floor), { to: up }); y = h + 0.28; }
  else if (top === "flat") { p.fold(skin(box(-w / 2 - 0.12, w / 2 + 0.12, h, h + 0.25, -d / 2 - 0.12, d / 2 + 0.12, o.roof || "slate"), PT.bare, PT.floor), { to: up }); y = h + 0.25; }
  else if (top === "pyramid") { const R = roof("pyramid", w, d, h, { h: o.roofH ?? w * 1.1, m: o.roof || "slate", trim: o.trim }); p.fold(R[0], { to: up }); p.put(R[1], { to: up }); y = h + (o.roofH ?? w * 1.1) + 0.14; }
  else { p.put(posts(w * 0.42, d * 0.42, h, h + 1, o.trim || "card"), { to: up }); const R = roof("pyramid", w, d, h + 1, { h: o.roofH ?? w * 0.6, m: o.roof || "slate", trim: o.trim }); p.fold(R[0], { to: up }); p.put([R[1], skin(box(-w / 2 - 0.1, w / 2 + 0.1, h, h + 0.12, -d / 2 - 0.1, d / 2 + 0.1, o.trim || "card"), PT.bare)], { to: up }); y = h + 1 + (o.roofH ?? w * 0.6); }
  p.on.floor ||= up; p.label = [0, y, 0]; p.line = [0, y + 0.4, 0]; p.top = up; return p;
};
const posts = (x: number, z: number, y0: number, y1: number, m: string, r = 0.075) => [[-x, -z], [x, -z], [x, z], [-x, z]].map(([a, b]) => prism(ngon(a, b, r, 6), y0, y1, m));
/** 小亭：四柱或六柱，尖顶 */
export const pavilion = (k: Kit, o: BoxOpt & { sides?: number } = {}): Part => {
  const w = o.w ?? 2, h = o.h ?? 1.7, n = o.sides ?? 4, p = k.part("pavilion"), up = p.lift(o.lift || "roof", o.open ?? 1.2), r = w / 2, a0 = Math.PI / n, base = ngon(0, 0, r * 1.25, n, a0);
  p.fold(skin(prism(base, 0, 0.24, o.trim || "card", { cap: o.wall || "white" }), PT.bare, PT.floor)); p.put(ngon(0, 0, r, n, a0).map(([a, b]) => prism(ngon(a, b, 0.09, 6), 0.24, h, o.wall || "white")));
  const R = prism(ngon(0, 0, r * 1.45, n, a0), h, h + (o.roofH ?? w * 0.42), o.roof || "slate", { top: ngon(0, 0, r * 0.08, n, a0) }); p.fold(skin(R, PT.tile, PT.bare), { to: up }); p.put(prism(ngon(0, 0, 0.1, 6), h + (o.roofH ?? w * 0.42) - 0.1, h + (o.roofH ?? w * 0.42) + 0.3, o.trim || "card"), { to: up });
  p.label = [0, h + 0.6, 0]; p.line = [0, h + 1.2, 0]; p.top = up; return p;
};
/** 台基：一层层往里收。round 是圆的；stairs 正面加踏步 */
export const plinth = (k: Kit, o: { w?: number; d?: number; h?: number; tiers?: number; round?: boolean; stairs?: number; m?: string; cap?: string } = {}): Part => {
  const w = o.w ?? 6, d = o.d ?? 5, n = o.tiers ?? 2, h = o.h ?? 0.35, p = k.part("plinth"), m = o.m || "card";
  for (let i = 0; i < n; i++) { const v = i * 0.45, M = o.round ? prism(ngon(0, 0, w / 2 - v, 32), i * h, (i + 1) * h, m, { cap: o.cap || "white" }) : box(-w / 2 + v, w / 2 - v, i * h, (i + 1) * h, -d / 2 + v, d / 2 - v, m, { cap: o.cap || "white" }); skin(M, PT.stone, o.round ? PT.bare : PT.floor, { s: 0.3 }); if (o.round) p.put(M); else p.fold(M); }
  if (o.stairs) { const M = steps(o.stairs, n * h, d / 2 + 0.05 + n * h * 1.2, d / 2 - (n - 1) * 0.45, m); p.put(M); } p.label = [0, n * h, d / 2]; p.line = [0, n * h + 0.3, 0]; return p;
};
/** 一段踏步：宽 w，升到 h，从 z1（外）到 z0（里）。一整块，两侧只有一条折线 */
export const steps = (w: number, h: number, z1: number, z0: number, m = "card", n = Math.max(2, Math.round(h / 0.14))): Solid[] => {
  const P: V2[] = [[z0, 0], [z1, 0]]; for (let i = 0; i < n; i++) { const z = z1 - ((z1 - z0) * i) / n, y = (h * (i + 1)) / n; P.push([z, y], [i === n - 1 ? z0 : z1 - ((z1 - z0) * (i + 1)) / n, y]); }
  /* prism 只会往上立，所以先当成平面图立起来，再放倒 */
  return [skin(moved(prism(P, -w / 2, w / 2, m), [0, 1, 0, 0, 0, 1, 1, 0, 0, 0, 0, 0]), PT.bare)];
};
/** 柱廊：一排柱子，上面压一条檐，可以加三角楣 */
export const colonnade = (k: Kit, o: { w?: number; d?: number; h?: number; n?: number; r?: number; m?: string; top?: string; pediment?: boolean; base?: number; round?: boolean } = {}): Part => {
  if (o.round) return rotunda(k, o);
  const w = o.w ?? 5, d = o.d ?? 1, h = o.h ?? 2.6, n = o.n ?? Math.round(w / 0.85), r = o.r ?? 0.17, m = o.m || "white", p = k.part("colonnade"), b = o.base ?? 0.2, up = p.lift("roof", 1.2);
  if (b) p.fold(skin(box(-w / 2, w / 2, 0, b, -d / 2, d / 2, "card"), PT.bare, PT.floor)); p.put(columns(-w / 2 + r * 1.8, w / 2 - r * 1.8, 0, n, b, h, r, m)); p.fold(skin(box(-w / 2, w / 2, h, h + 0.42, -d / 2, d / 2, o.top || m), PT.band, PT.floor, { n: 3 }), { to: up });
  let y = h + 0.42; if (o.pediment) { const G = gable(-w / 2 - 0.12, w / 2 + 0.12, y, w * 0.17, -d / 2 - 0.12, d / 2 + 0.12, o.top || m, "z", m); G.f.forEach((f, i) => i && ink(f, i === 1 || i === 3 ? pedi : PT.tile)); p.fold(G, { to: up }); y += w * 0.17; }
  p.label = [0, y, d / 2]; p.line = [0, y + 0.3, 0]; p.top = up; return p;
};
/* 柱子围成一圈，上面一块圆盖 */
const rotunda = (k: Kit, o: { w?: number; h?: number; n?: number; r?: number; m?: string; top?: string; base?: number }): Part => {
  const R = (o.w ?? 4) / 2, h = o.h ?? 2.6, n = o.n ?? 10, r = o.r ?? 0.16, m = o.m || "white", b = o.base ?? 0.2, p = k.part("colonnade"), up = p.lift("roof", 1.2); if (b) p.put(skin(prism(ngon(0, 0, R + 0.1, 36), 0, b, "card", { cap: "white" }), PT.bare, PT.floor));
  p.put(Array.from({ length: n }, (_, i) => { const a = ((i + 0.5) / n) * Math.PI * 2; return columns(0, 0, 0, 1, b, h, r, m).map((c) => moved(c, mul(RY(a), T(0, 0, R - r * 1.8)))); }).flat()); p.put(skin(prism(ngon(0, 0, R + 0.05, 36), h, h + 0.42, o.top || m), PT.band, PT.floor, { n: 3 }), { to: up });
  p.label = [0, h + 0.4, R]; p.line = [0, h + 0.7, 0]; p.top = up; return p;
};
/** 一排柱子（带柱础和柱头），给别的零件用 */
export const columns = (x0: number, x1: number, z: number, n: number, y0: number, y1: number, r = 0.16, m = "white"): Solid[] => Array.from({ length: n }, (_, i) => { const x = n < 2 ? (x0 + x1) / 2 : x0 + ((x1 - x0) * i) / (n - 1); return [skin(prism(ngon(x, z, r, 10), y0 + 0.1, y1 - 0.12, m, { top: ngon(x, z, r * 0.86, 10) }), flute), box(x - r * 1.35, x + r * 1.35, y0, y0 + 0.1, z - r * 1.35, z + r * 1.35, "card"), box(x - r * 1.3, x + r * 1.3, y1 - 0.12, y1, z - r * 1.3, z + r * 1.3, "card")]; }).flat();
const flute: Paint = (x, w, h) => { ln(x, [w * 0.5, 0], [w * 0.5, h], 0.02, 0.3); };
const pedi: Paint = (x, w, h, P, r) => { speck(x, r, w, h); rule(x, P, 0.16, 0.035, 0.6); ring(x, w / 2, h * 0.66, Math.min(0.24, h * 0.2), 0.035, INK, 0.6); };

/** 长厅：议事厅、礼堂。glass 是玻璃墙，里面能放议席；屋顶能抬起来 */
export const hall = (k: Kit, o: BoxOpt & { glass?: boolean; base?: number; cols?: number } = {}): Part => {
  const w = o.w ?? 7, d = o.d ?? 6, h = o.h ?? 3.2, b = o.base ?? 0.5, p = k.part("hall"), up = p.lift(o.lift || "roof", o.open ?? 3), kind = o.kind || "gable", rh = o.roofH ?? (kind === "flat" ? 0.2 : Math.min(w, d) * 0.28), wall = o.wall || "white";
  const B = box(-w / 2 - 0.3, w / 2 + 0.3, 0, b, -d / 2 - 0.3, d / 2 + 0.3, "card", { cap: "white" }); p.fold(o.blank ? skin(B, PT.blank) : skin(B, PT.stone, PT.floor, { s: 0.25 })); p.joint("floor").m = T(0, b, 0);
  if (o.glass) {
    const nx = o.cols ?? Math.max(3, Math.round(w / 1.7)), nz = Math.max(2, Math.round(d / 1.9)), X = Array.from({ length: nx + 1 }, (_, i) => -w / 2 + (w * i) / nx), Z = Array.from({ length: nz + 1 }, (_, i) => -d / 2 + (d * i) / nz), C: V2[] = [...X.flatMap((x): V2[] => [[x, -d / 2], [x, d / 2]]), ...Z.slice(1, -1).flatMap((z): V2[] => [[-w / 2, z], [w / 2, z]])];
    p.put(C.map(([a, c]) => prism(ngon(a, c, 0.085, 6), b, b + h, o.trim || "steel")), { name: "cols" }); p.put(glazing(-w / 2, w / 2, b, b + h, -d / 2, d / 2, nx, nz), { name: "glass" });
  } else { const M = box(-w / 2, w / 2, b, b + h, -d / 2, d / 2, wall); if (o.blank) body(M, PT.blank, PT.blank); else body(M, o.skin || PT.stone, PT.floor, (f, i) => { windows(f, i % 2 ? o.bays ?? Math.round(w / 1.05) : Math.round(d / 1.05), { rows: o.floors ?? 1, w: 0.52, h: h * 0.62, arch: o.arch ?? true, y: 0.4 }); if (i === 1 && o.door !== false) door(f, 0.85, h * 0.55, { arch: true }); strip(f, h - 0.3, 0.14); }); p.fold(M); }
  const R = roof(kind, w, d, b + h, { h: rh, m: o.roof || "slate", trim: o.trim && !o.glass ? o.trim : "white", over: 0.35, tile: o.blank ? PT.blank : undefined }); R.forEach((q, i) => (i ? p.put(q, { to: up }) : p.fold(q, { to: up }))); if (kind === "fold") p.put(zigEnds(-w / 2 - 0.35, w / 2 + 0.35, b + h + 0.14, 0.62, [d / 2 + 0.35, -d / 2 - 0.35], Math.max(3, Math.round(w))), { to: up });
  p.label = [-w / 2 + 0.3, b + h, d / 2]; p.line = [0, b + h + rh + 0.4, 0]; p.top = up; return p;
};
/** 四面玻璃，按柱距分块 */
export const glazing = (x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, nx: number, nz: number): Solid => {
  const M = box(x0, x1, y0, y1, z0, z1, "glass"); M.f = M.f.slice(1, 5); M.f.forEach((f, i) => { const n = i % 2 ? nz : nx; f.two = true; ink(f, pane, { n, s: i }, { grain: 0 }); }); M.alpha = 0.2; M.line = false; M.noCast = true; return M;
};
const pane: Paint = (x, w, h, _P, r, o) => { const n = o.n as number, c = w / n; for (let i = 0; i < n; i++) { if (r() < 0.7) fillP(x, [[c * (i + 0.1), h], [c * (i + 0.55), 0], [c * (i + 0.78), 0], [c * (i + 0.33), h]], "#FFFFFF", 0.16); ln(x, [c * (i + 0.5), 0], [c * (i + 0.5), h], 0.035, 0.75, "#5E656E"); } for (const v of [0.06, 0.94]) ln(x, [0, h * v], [w, h * v], 0.045, 0.8, "#5E656E"); };

/** 穹顶厅：方座或圆座，鼓座，穹顶。porch 前面加门廊 */
export const dome = (k: Kit, o: BoxOpt & { r?: number; round?: boolean; drum?: number; porch?: boolean; glass?: boolean } = {}): Part => {
  const w = o.w ?? 5, d = o.d ?? w, h = o.h ?? 2.2, R0 = o.r ?? Math.min(w, d) * 0.36, dh = o.drum ?? 0.7, p = k.part("dome"), up = p.lift(o.lift || "roof", o.open ?? 2.6), wall = o.wall || "white", rm = o.roof || "slate", tm = o.trim || "card", N = 20;
  if (o.round) { const M = prism(ngon(0, 0, w / 2, 24), 0, h, wall, { cap: tm }); if (!o.blank) M.f.slice(1, 25).forEach((f, i) => { if (i % 2) windows(f, 1, { w: 0.36, h: h * 0.5, arch: true, pad: 0.05 }); }); p.put(skin(M, o.blank ? PT.blank : PT.stone, PT.bare)); }
  else { const M = box(-w / 2, w / 2, 0, h, -d / 2, d / 2, wall); if (o.blank) body(M, PT.blank, PT.blank); else body(M, o.skin || PT.stone, PT.floor, (f, i) => { windows(f, o.bays ?? Math.round((i % 2 ? w : d) / 1), { w: 0.5, h: h * 0.5, arch: o.arch ?? true, skip: i === 1 ? [Math.floor(Math.round(w) / 2)] : [] }); strip(f, h - 0.26, 0.14); if (i === 1) door(f, 0.7, h * 0.55, { arch: true }); }); p.fold(M); }
  p.fold(skin(o.round ? prism(ngon(0, 0, w / 2 + 0.15, 24), h, h + 0.18, tm) : box(-w / 2 - 0.15, w / 2 + 0.15, h, h + 0.18, -d / 2 - 0.15, d / 2 + 0.15, tm), PT.bare, PT.floor), { to: up }); let y = h + 0.18;
  const D = prism(ngon(0, 0, R0, N), y, y + dh, wall); if (!o.blank) D.f.slice(1, N + 1).forEach((f, i) => { if (i % 2) windows(f, 1, { w: 0.24, h: dh * 0.6, arch: true, pad: 0.03, y: 0.1 }); }); p.put(skin(D, o.blank ? PT.blank : PT.bare), { to: up }); y += dh;
  p.put(prism(ngon(0, 0, R0 + 0.1, N), y, y + 0.1, tm), { to: up }); y += 0.1; const L: Solid[] = [], S = 5, H = R0 * 0.92; for (let i = 0; i < S; i++) { const a = (i / S) * 88 * D2R, b = ((i + 1) / S) * 88 * D2R; L.push(skin(prism(ngon(0, 0, R0 * Math.cos(a), N), y + H * Math.sin(a), y + H * Math.sin(b), rm, { top: ngon(0, 0, R0 * Math.cos(b), N) }), o.blank ? PT.blank : PT.band, PT.bare, { n: 2 })); } p.put(L, { to: up, name: "dome" }); y += H;
  p.put([prism(ngon(0, 0, 0.26, 8), y - 0.05, y + 0.45, tm), prism(ngon(0, 0, 0.32, 8), y + 0.45, y + 0.85, rm, { top: ngon(0, 0, 0.03, 8) })], { to: up }); y += 0.85;
  if (o.porch) { const c = colonnade(k, { w: Math.min(w * 0.62, 3.6), d: 1, h: h * 0.82, pediment: true, m: wall, top: tm }); p.node.add(c.node); c.node.m = T(0, 0, d / 2 + 0.55); p.rises.push(...c.rises); }
  p.label = [0, y - 0.4, 0]; p.line = [0, y + 0.2, 0]; p.top = up; return p;
};
/** 院落：四面房围一个院子 */
export const court = (k: Kit, o: BoxOpt & { gate?: boolean } = {}): Part => {
  const w = o.w ?? 6, d = o.d ?? 5, h = o.h ?? 1.5, t = 1.3, p = k.part("court"), up = p.lift(o.lift || "roof", o.open ?? 1.4), wall = o.wall || "white", wing = (a: number, b: number, x: number, z: number, turn: number, gate = false) => { const m = mul(T(x, 0, z), RY(turn * D2R)), M = box(-a / 2, a / 2, 0, h, -b / 2, b / 2, wall); body(M, o.blank ? PT.blank : o.skin || PT.wall, PT.floor, o.blank ? undefined : (f, i) => { if (i % 2) { windows(f, Math.max(1, Math.round(a / 0.9)), { w: 0.42, h: h * 0.42 }); if (i === 1 && gate) door(f, 0.8, h * 0.72, { arch: true }); } }); p.fold(moved(M, m)); const R = roof(o.kind || "hip", a, b, h, { h: o.roofH ?? 0.6, m: o.roof || "slate", trim: o.trim, over: 0.18, axis: "x" }); p.fold(moved(R[0], m), { to: up }); p.put(moved(R[1], m), { to: up }); };
  p.put(skin(box(-w / 2 + t, w / 2 - t, 0, 0.08, -d / 2 + t, d / 2 - t, "card"), PT.bare, PT.floor)); wing(w, t, 0, -d / 2 + t / 2, 180); wing(d - t * 2, t, -w / 2 + t / 2, 0, -90); wing(d - t * 2, t, w / 2 - t / 2, 0, 90); wing(w, t, 0, d / 2 - t / 2, 0, o.gate !== false);
  p.label = [0, h + 0.6, d / 2 - t / 2]; p.line = [0, h + 1, 0]; p.top = up; return p;
};
/** 法院：高台阶加门廊，屋身方正。不画天平 */
export const lawcourt = (k: Kit, o: BoxOpt = {}): Part => {
  const w = o.w ?? 3.6, d = o.d ?? 2.6, h = o.h ?? 2.3, b = 0.6, p = k.part("lawcourt"), up = p.lift(o.lift || "roof", o.open ?? 1.5), wall = o.wall || "white", bl = o.blank;
  p.fold(skin(box(-w / 2 - 0.3, w / 2 + 0.3, 0, b, -d / 2 - 0.2, d / 2 + 0.75, "card", { cap: "white" }), bl ? PT.blank : PT.stone, PT.floor, { s: 0.3 })); p.put(steps(w * 0.72, b, d / 2 + 1.75, d / 2 + 0.75, "white"));
  const M = box(-w / 2, w / 2, b, b + h, -d / 2, d / 2, wall); body(M, bl ? PT.blank : o.skin || PT.stone, PT.floor, bl ? undefined : (f, i) => { if (i === 1) door(f, 0.7, h * 0.66); else windows(f, Math.round((i % 2 ? w : d) / 0.9), { w: 0.4, h: h * 0.55 }); }); p.fold(M);
  p.put(columns(-w / 2 + 0.28, w / 2 - 0.28, d / 2 + 0.5, 4, b, b + h, 0.16, wall)); p.fold(skin(box(-w / 2 - 0.12, w / 2 + 0.12, b + h, b + h + 0.34, -d / 2 - 0.12, d / 2 + 0.8, o.trim || "card"), PT.band, PT.floor, { n: 3 }), { to: up });
  const G = gable(-w / 2 - 0.2, w / 2 + 0.2, b + h + 0.34, w * 0.2, -d / 2 - 0.2, d / 2 + 0.9, o.roof || "slate", "z", wall); G.f.forEach((f, i) => i && ink(f, bl ? PT.blank : i === 1 || i === 3 ? pedi : PT.tile)); p.fold(G, { to: up });
  p.label = [0, b + h + 0.34 + w * 0.2, d / 2 + 0.6]; p.line = [0, b + h + w * 0.2 + 0.8, 0]; p.top = up; return p;
};
/** 地方小屋群：沿转盘边上一圈。list 是度数，r 是离中心多远；不给就自己在原地排成 n 座 */
export const hamlet = (k: Kit, o: { n?: number; list?: number[]; r?: number; walls?: string[]; roofs?: string[]; seed?: number; size?: number; blank?: boolean } = {}): Part => {
  const p = k.part("hamlet"), r = rng(o.seed ?? 12), s = o.size ?? 1, W = o.walls || ["white", "card", "white", "white"], Q = o.roofs || ["slate", "clay", "blue", "mauve"], list = o.list || Array.from({ length: o.n ?? 6 }, (_, i) => i), up = p.lift("roof", 0.8); p.on.first = p.node;
  list.forEach((a, i) => {
    const w = (0.46 + r() * 0.1) * s, h = (0.75 + r() * 0.75) * s, d = 0.44 * s, [X, Z] = o.list ? at(a, o.r ?? 10) : [((i % 3) - 1) * 1.5 * s, (Math.floor(i / 3) - 0.5) * 1.6 * s], m = mul(T(X, 0, Z), RY(o.list ? a * D2R : 0)), kd = i % 3, B = box(-w, w, 0, h, -d, d, W[i % W.length]), q = Q[i % Q.length];
    if (!o.blank) for (let j = 1; j <= 4; j++) curtain(B.f[j], j % 2 ? 3 : 2, j % 2 ? 2 : 1, { a: 0.14 * s, b: h * (j % 2 ? 0.4 : 0.5), t: 0.14 * s, plain: true }); skin(B, o.blank ? PT.blank : PT.bare);
    const H = kd === 0 ? gable(-w - 0.06, w + 0.06, h, 0.44 * s, -d - 0.06, d + 0.06, q, "x", W[i % W.length]) : kd === 1 ? shed(-w - 0.06, w + 0.06, h, 0.5 * s, -d - 0.06, d + 0.06, q, W[i % W.length]) : box(-w - 0.07, w + 0.07, h, h + 0.14, -d - 0.07, d + 0.07, q); H.f.forEach((f, j) => j && ink(f, o.blank ? PT.blank : kd < 2 ? PT.fold : PT.bare));
    p.fold(moved(B, m), { name: "h" + i }); p.fold(moved(H, m), { to: up }); if (!i) { p.label = [X, h + 0.3, Z]; p.line = [X, h + 0.9, Z]; }
  }); return p;
};
const blankP: Paint = (x, w, h, P, r, o) => { PT.blank(x, w, h, P, r, o); const t = o.t as string, L = t.length > 8 && t.includes(" ") ? [t.slice(0, t.lastIndexOf(" ", t.length * 0.7)), t.slice(t.lastIndexOf(" ", t.length * 0.7) + 1)] : [t], z = Math.min(...L.map((s) => fit(x, s, 0.36, w * 0.78))); L.forEach((s, i) => line(x, s, w / 2, h / 2 + z * (0.35 + (i - (L.length - 1) / 2) * 1.25), z, { align: "center", c: "#3D4859" })); };
/** 空白纸板：资料还没核实的机构，虚线刀口，只写一行字 */
export const blankBoard = (k: Kit, o: { w?: number; h?: number; text?: string } = {}): Part => { const w = o.w ?? 2, h = o.h ?? 1.5, p = k.part("blank"), M = box(-w / 2, w / 2, 0, h, -0.09, 0.09, "white"); skin(M, PT.blank); if (o.text) ink(M.f[1], blankP, { t: o.text }, { den: 1.3 }); p.fold(M); p.put([box(-w / 2 + 0.1, -w / 2 + 0.3, 0, 0.3, -0.5, 0.5, "card"), box(w / 2 - 0.3, w / 2 - 0.1, 0, 0.3, -0.5, 0.5, "card")]); p.label = [0, h, 0]; p.line = [0, h + 0.4, 0]; return p; };
