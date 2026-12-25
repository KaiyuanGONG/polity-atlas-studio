/* 中国。一眼要看出的一点：总理的人选由主席提名，由大会决定，再由主席按大会的决定任命。
   正中是八角的会场，四面敞开，代表坐成一圈又一圈。拉杆一路往下：写着“总理人选”的牌子从主席的亭子滑进会场，落进票箱；
   圈外的珠子沿着轨道数过去，数到谁谁举票，过了对面那根红签（半数）才把它顶起来。红签连着屋顶的插销，插销一抽，八瓣屋顶才打得开。 */
import {
  type Kit, type Mat, type Paint, type Solid, type V2, type V3, COAT, D2R, FACE, HEAD, INK, Node, PT, R4, RX, RY, RZ, S, T, aim, at, ball, box, card, circ, clamp, crowd, draw, easeBack, easeIn, easeInOut, easeOut, figure, fit, frame, hemicycle,
  ink, inv, lawBook, lerp, lerp3, lever, line, moved, mul, nameplate, ngon, paint, palette, prism, rng, rod, seen, skin as skinAll, strut, thin, turntable,
} from "../kit";
import { type Built, type PaperData, type PaperModel, type Show } from "../play/types";

const { ln, pl, rf, dot, ring, speck, washV, brush, spline } = paint;
type Face = Solid["f"][number];
/** 和 kit 的 skin 一样；素面的顶盖多半压在屋顶底下，印得粗一半，省显存。top 是顶面的印刷精度，0 就照常 */
const skin = (M: Solid, side: Paint, cap: Paint = side, o?: Record<string, unknown>, io?: { den?: number }, top = cap === PT.bare ? 0.5 : 0): Solid => { const f = M.f.at(-1)!; if (top && !f.ink) ink(f, cap, o, { den: top }); return skinAll(M, side, cap, o, io); };

/* ───────── 尺寸 ─────────
   三层八角台：外径 R1 R2 R3，台面高 Y1 Y2 Y3。会场在最上一层，檐底 YE，鼓座顶 YD，八瓣屋顶铰在 RP 那一圈上。
   八角形转了 DT 度，好让正前方那一间没有柱子挡着票箱。
   席位从 A0 度数起，绕一整圈；过半正好在对面 A0+180。 */
const R1 = 8.9, R2 = 5.55, R3 = 4.75, Y1 = 1.2, Y2 = 2.3, Y3 = 3.4, YE = 8.75, YD = 10.6, RP = 3.35, RC = 4.12, A0 = -63, RB = 3.86, PASS = 0.545;
const DT = -9, Q8 = -Math.PI / 8 + DT * D2R, C8 = Math.cos(Math.PI / 8), S8 = Math.sin(Math.PI / 8), oct = (r: number): V2[] => ngon(0, 0, r, 8, Q8), rc = (a: number, b: number): V2[] => [[-a, b], [a, b], [a, -b], [-a, -b]];
const DARK = "#3A2A1F", bare = (M: Solid) => skin(M, PT.bare), polar = (deg: number, r: number, y: number): V3 => [Math.sin(deg * D2R) * r, y, Math.cos(deg * D2R) * r];
const HOUSES = [14, 25.5, 37, 90, 101, 112, -60, -72, -84, -96], BOX: V3 = [0, Y3, 0], HANG = Y3 + 1.98;
/* 主席的亭子、桅杆、吊臂头；国务院的楼、台、杆 */
const PRC = at(126, 7.45), YP = 4.5, MAST = seen(8.7, -2.6), HM = 12.1, JB = seen(5.3, 2.3), JIB: V3 = [JB[0], 13.4, JB[1]], PF = at(-21.5, 7.1), HP = 2.3, POLE = at(-7.5, 6.75), YB = 9.45;

/* ───────── 纸片拼的壳：每块给出角点和朝外的大致方向 ───────── */
type Bit = [V3[], string, V3, Paint?, Record<string, unknown>?];
const nrm = (p: V3[]): V3 => { let x = 0, y = 0, z = 0; p.forEach((a, i) => { const b = p[(i + 1) % p.length]; x += (a[1] - b[1]) * (a[2] + b[2]); y += (a[2] - b[2]) * (a[0] + b[0]); z += (a[0] - b[0]) * (a[1] + b[1]); }); const l = Math.hypot(x, y, z) || 1; return [x / l, y / l, z / l]; };
const sheet = (L: Bit[]): Solid => { const v: V3[] = [], f: Face[] = [], seenAt = new Map<string, number>(), id = (p: V3) => { const k = p.map((q) => Math.round(q * 500)).join(); let i = seenAt.get(k); if (i === undefined) { i = v.push(p) - 1; seenAt.set(k, i); } return i; }; for (const [q, m, o, p, a] of L) { let P = q, n = nrm(P); if (n[0] * o[0] + n[1] * o[1] + n[2] * o[2] < 0) { P = [...P].reverse(); n = nrm(P); } const g: Face = { i: P.map(id), p: P, n, m }; f.push(ink(g, p || PT.bare, a, !p && o[1] < 0 ? { den: 0.3 } : undefined)); } return { v, f }; };
/** 细杆沿折线走，拐角各削一刀。比 pipe 省得多，屋脊用它 */
const cane = (P: V3[], r: number, m: string, b = 0.22, n = 5): Solid => {
  const Q: V3[] = P.flatMap((p, i) => { if (!i || i === P.length - 1) return [p]; return [P[i - 1], P[i + 1]].map((q) => { const l = Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]) || 1; return lerp3(p, q, Math.min(0.45, b / l)); }); }), v: V3[] = [], f: Face[] = [];
  Q.forEach((p, i) => { const a = Q[Math.max(0, i - 1)], c = Q[Math.min(Q.length - 1, i + 1)], dx = c[0] - a[0], dz = c[2] - a[2], dy = c[1] - a[1], h = Math.hypot(dx, dz) || 1e-6, l = Math.hypot(h, dy), sx = dz / h, sz = -dx / h, ux = (-dx * dy) / (h * l), uy = h / l, uz = (-dz * dy) / (h * l); for (let k = 0; k < n; k++) { const t = (k / n) * Math.PI * 2 + 0.3, e = Math.cos(t) * r, g = Math.sin(t) * r; v.push([p[0] + sx * e + ux * g, p[1] + uy * g, p[2] + sz * e + uz * g]); } });
  for (let i = 0; i < Q.length - 1; i++) for (let k = 0; k < n; k++) { const j = (k + 1) % n, ids = [i * n + k, i * n + j, (i + 1) * n + j, (i + 1) * n + k], c = lerp3(Q[i], Q[i + 1], 0.5); let q = ids.map((e) => v[e]), N = nrm(q); const o = q.reduce((a, e) => a + (e[0] - c[0]) * N[0] + (e[1] - c[1]) * N[1] + (e[2] - c[2]) * N[2], 0); if (o < 0) { ids.reverse(); q = ids.map((e) => v[e]); N = nrm(q); } f.push({ i: ids, p: q, n: N, m }); }
  return { v, f, line: false };
};
const l2 = (a: V2, b: V2, t: number): V2 => [lerp(a[0], b[0], t), lerp(a[1], b[1], t)], up3 = (a: V2, y: number): V3 => [a[0], y, a[1]];

/* 筒瓦：一道一道的瓦垄，檐口一排圆瓦头 */
const waP: Paint = (x, w, h, P, r, o) => {
  speck(x, r, w, h, 0.4); washV(x, w, h, "#241C18", 0.16, 0); const g = (o.g as number) || 0.27, n = Math.max(1, Math.round(w / g)), s = w / n, m = Math.max(1, Math.round(h / 0.3));
  for (let i = 0; i <= n; i++) { const X = i * s; rf(x, "#1E1A1C", 0.13, X - s * 0.5, 0, s * 0.3, h); ln(x, [X - s * 0.2, 0], [X - s * 0.2, h], 0.02, 0.42); ln(x, [X + s * 0.12, 0], [X + s * 0.12, h], 0.022, 0.32, "#FFFDF0"); }
  for (let j = 1; j < m; j++) for (let i = 0; i < n; i++) if (r() < 0.8) ln(x, [i * s + s * 0.12, (h * j) / m], [i * s + s * 0.8, (h * j) / m + 0.02], 0.014, 0.34);
  if (o.e) { rf(x, "#F6EBD0", 0.5, 0, h - 0.13, w, 0.13); for (let i = 0; i <= n; i++) dot(x, i * s - s * 0.04, h - 0.065, 0.055, DARK, 0.75); } pl(x, P, 0.045, 0.6);
};
/** 翘角屋面。L 是从檐口往上的几圈 [外形, 高]；第一圈的角折起两个三角，翘出去 */
const eaves = (L: [V2[], number][], m: string, o: { up?: number; out?: number; cut?: number; ridge?: string; r?: number; g?: number; soffit?: string } = {}): Solid[] => {
  const n = L[0][0].length, P = L[0][0], y0 = L[0][1], up = o.up ?? 0.4, out = o.out ?? 0.36, cut = o.cut ?? 0.24, F: Bit[] = [], R: Solid[] = [], tip = (i: number): V3 => { const p = P[i % n], l = Math.hypot(...p) || 1; return [p[0] * (1 + out / l), y0 + up, p[1] * (1 + out / l)]; }, rib = (i: number) => lerp3(up3(P[i % n], y0), up3(L[1][0][i % n], L[1][1]), 0.5);
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n, p = P[i], q = P[j], h: V3 = [p[0] + q[0], 1.2, p[1] + q[1]], a = up3(L[1][0][i], L[1][1]), b = up3(L[1][0][j], L[1][1]), e = up3(l2(p, q, cut), y0), f = up3(l2(p, q, 1 - cut), y0), one = Math.hypot(a[0] - b[0], a[2] - b[2]) < 0.05;
    F.push([one ? [e, f, rib(j), a, rib(i)] : [e, f, rib(j), b, a, rib(i)], m, h, waP, { e: 1, g: o.g }], [[tip(i), e, rib(i)], m, h, waP, { e: 0, g: 0.2 }], [[f, tip(j), rib(j)], m, h, waP, { e: 0, g: 0.2 }]);
    for (let k = 1; k < L.length - 1; k++) { const A = up3(L[k][0][i], L[k][1]), B = up3(L[k][0][j], L[k][1]), C = up3(L[k + 1][0][j], L[k + 1][1]), D = up3(L[k + 1][0][i], L[k + 1][1]); F.push([Math.hypot(C[0] - D[0], C[2] - D[2]) < 0.05 ? [A, B, C] : [A, B, C, D], m, h, waP, { e: 0, g: o.g }]); }
    const T0 = tip(i); R.push(cane([...L.slice(1).reverse().map(([Q, y]): V3 => [Q[i][0], y + 0.03, Q[i][1]]), [rib(i)[0], rib(i)[1] + 0.03, rib(i)[2]], [T0[0], T0[1] + 0.05, T0[2]]], o.r ?? 0.065, o.ridge || "ridge"));
  }
  if (o.soffit) F.push([P.map((p) => up3(p, y0 - 0.012)), o.soffit, [0, -1, 0]]); return [sheet(F), ...R];
};

/* ───────── 窗和墙 ───────── */
/** 隔扇：n 扇，上半是透光的窗格，下半是裙板 */
const lattice = (f: Face, n: number, o: { a?: number; b?: number; t?: number; k?: number; c?: number } = {}) => {
  const q = frame(f), a = o.a ?? 0.1, b = o.b ?? 0.36, t = o.t ?? 0.12, w = (q.w - 2 * a) / n, H = q.h - b - t, c = o.c ?? 0; if (H < 0.1) return f;
  for (let i = 0; i < n; i++) (f.lit ||= []).push({ P: R4(a + i * w + w * 0.1, t, w * 0.8, H), k: o.k ?? [1, 0.82, 0.94][i % 3] });
  return draw(f, `lat${[n, a, b, t, c]}`, (x) => { for (let i = 0; i < n; i++) { const X = a + i * w, x0 = X + w * 0.1, W = w * 0.8, m = Math.max(2, Math.round(H / (W / 3))); for (let j = 1; j < 3; j++) ln(x, [x0 + (W * j) / 3, t], [x0 + (W * j) / 3, t + H], 0.022, 0.8, DARK); for (let j = 1; j < m; j++) ln(x, [x0, t + (H * j) / m], [x0 + W, t + (H * j) / m], 0.022, 0.8, DARK); if (c) { const M = [x0 + W / 2, t + H / 2], r = Math.min(W, H) * 0.34; pl(x, [[M[0] - r, M[1]], [M[0], M[1] - r], [M[0] + r, M[1]], [M[0], M[1] + r]], 0.026, 0.85, DARK); } pl(x, R4(x0, t, W, H), 0.045, 0.9, DARK); pl(x, R4(X + 0.015, t * 0.5, w - 0.03, q.h - t * 0.5 - 0.04), 0.03, 0.75, DARK); if (b > 0.26) pl(x, R4(x0 + 0.02, q.h - b + 0.09, W - 0.04, b - 0.2), 0.02, 0.5, DARK); } });
};
/** 一排圆窗 */
const moons = (f: Face, n: number, r: number, o: { y?: number; k?: number } = {}) => { const q = frame(f), Y = q.h - (o.y ?? q.h / 2), w = q.w / n; for (let i = 0; i < n; i++) (f.lit ||= []).push({ P: circ(w * (i + 0.5), Y, r, 20), k: o.k ?? 0.9 }); return draw(f, `moon${[n, r, Y]}`, (x) => { for (let i = 0; i < n; i++) { const X = w * (i + 0.5); ring(x, X, Y, r + 0.05, 0.07, "#F6EBD0", 0.75); ring(x, X, Y, r, 0.04, DARK, 0.9); for (const [a, b] of [[1, 0], [0, 1]]) for (const d of [-0.36, 0.36]) { const e = Math.sqrt(1 - d * d) * r; ln(x, [X + (a ? -e : d * r), Y + (b ? -e : d * r)], [X + (a ? e : d * r), Y + (b ? e : d * r)], 0.022, 0.8, DARK); } if (i) ln(x, [w * i, 0], [w * i, q.h], 0.05, 0.5, DARK); } }); };
/** 夯土和石脚的墙 */
const wallP: Paint = (x, w, h, P, r) => { speck(x, r, w, h, 1.2); washV(x, w, h, "#5A3E22", 0.02, 0.2); const n = Math.max(1, Math.round(h / 0.26)); for (let j = 1; j < n; j++) ln(x, [0, (h * j) / n], [w, (h * j) / n], 0.016, 0.26, DARK); for (let j = 0; j < n; j++) for (let a = (j % 2) * 0.32; a < w; a += 0.64) if (r() < 0.8) ln(x, [a, (h * j) / n], [a, (h * (j + 1)) / n], 0.014, 0.24, DARK); pl(x, P, 0.05, 0.55); };
/** 台面：方砖斜铺，沿边一道深色的压条 */
const paveP: Paint = (x, w, h, P, r) => { speck(x, r, w, h, 0.5); const s = 0.72; for (let a = -h; a < w; a += s) { ln(x, [a, 0], [a + h, h], 0.016, 0.24, DARK); ln(x, [a, h], [a + h, 0], 0.016, 0.24, DARK); } const Q = paint.inset(P, 0.22); pl(x, Q, 0.05, 0.5, DARK); pl(x, paint.inset(P, 0.34), 0.02, 0.45, DARK); };
/** 会场地面：一圈一圈，和席位对得上 */
const floorP: Paint = (x, w, h, P, r) => { speck(x, r, w, h, 0.5); const c = w / 2; for (const q of [1.25, 1.78, 2.28, 2.78, 3.28, 3.72]) ring(x, c, h / 2, q, 0.024, DARK, 0.42); for (let i = 0; i < 48; i++) { const a = (i / 48) * Math.PI * 2; ln(x, [c + Math.sin(a) * 1.25, h / 2 + Math.cos(a) * 1.25], [c + Math.sin(a) * 3.72, h / 2 + Math.cos(a) * 3.72], 0.012, 0.22, DARK); } pl(x, paint.inset(P, 0.2), 0.04, 0.5, DARK); };
/** 椽头 */
const rafterP: Paint = (x, w, h, P, r) => { speck(x, r, w, h, 0.4); const n = Math.max(2, Math.round(w / 0.2)); for (let i = 0; i < n; i++) dot(x, (w * (i + 0.5)) / n, h / 2, Math.min(0.055, h * 0.36), DARK, 0.7); pl(x, P, 0.03, 0.5); };
/** 山石：顺着坡的皴，脚下发赭 */
const rockP: Paint = (x, w, h, P, r, o) => { speck(x, r, w, h, 0.6); washV(x, w, h, (o.c as string) || "#A9774A", 0, 0.62); const n = Math.round(5 + w * 3); for (let i = 0; i < n; i++) { const a = r() * w, b = r() * h * 0.75, l = 0.25 + r() * Math.min(1.3, h * 0.35), d = (w / 2 - a) * -0.1 * r(); brush(x, spline([[a, b], [a + d + (r() - 0.5) * 0.1, b + l * 0.5], [a + d * 2, b + l]], 4), 0.035, { a: 0.42, c: "#22302C" }); } pl(x, P, 0.04, 0.5); };

/* ───────── 台面 ───────── */
const ground = (k: Kit) => turntable(k, {
  m: "grass", rim: "earth", band: "#4F6F66", marks: [{ c: "#5F8FA6", shape: "arch" }, { c: "#F0DDBC", shape: "dot" }, { c: "#6E9A78", shape: "arch" }, { c: "#94704C", shape: "dot" }], ticks: false,
  draw: (x, r) => {
    for (let i = 0; i < 900; i++) { const a = r() * 6.283, q = 8.4 + r() * 2.4, X = Math.sin(a) * q, Y = Math.cos(a) * q; ln(x, [X, Y], [X + 0.04, Y - 0.12], 0.018, 0.4, "#3F5A3E"); }
    ring(x, 0, 0, 9.5, 0.62, "#7FA9AE", 0.95); ring(x, 0, 0, 9.19, 0.05, "#F4ECD8", 0.8); ring(x, 0, 0, 9.81, 0.05, "#F4ECD8", 0.8); for (let i = 0; i < 260; i++) { const a = r() * 6.283, q = 9.27 + r() * 0.46, d = 0.02 + r() * 0.035; x.beginPath(); x.arc(0, 0, q, a, a + d); x.strokeStyle = r() < 0.6 ? "rgba(255,255,255,.55)" : "rgba(30,60,75,.4)"; x.lineWidth = 0.024; x.stroke(); }
    ring(x, 0, 0, 10.74, 0.05, INK, 0.6); ring(x, 0, 0, 10.92, 0.14, "#94704C", 0.7);
  },
});

/* ───────── 会场 ───────── */
const petalIn: Paint = (x, w, h, P, r) => { speck(x, r, w, h, 0.4); for (let i = 1; i < 7; i++) ln(x, [(w * i) / 7, h], [w / 2, -h * 0.4], 0.018, 0.4, "#9A6B3C"); for (const v of [0.3, 0.62, 0.9]) ln(x, [0, h * v], [w, h * v], 0.02, 0.35, "#9A6B3C"); pl(x, P, 0.05, 0.5); };
/** 一瓣屋顶。铰链在原点那条横线上，合着的时候往里（-z）往上收 */
const petal = (): Solid[] => {
  const z = (r: number) => C8 * (r - RP), hw = (r: number) => S8 * r, q = (s: number, r: number, y: number): V3 => [s * hw(r), y, z(r)], a = 1.75, ya = 0.98, b = 0.13, yb = 2.62, cut = 0.5, H: V3 = [0, 1, 0.5], rb = (s: number) => lerp3(q(s, RP, 0), q(s, a, ya), 0.45), tip = (s: number): V3 => q(s, RP + 0.3, 0.34);
  const e = (s: number): V3 => [s * hw(RP) * cut, 0, 0], lo = (p: V3, d: number): V3 => [p[0] * 0.985, p[1] - d, p[2] - d * 0.55];
  return [sheet([[[e(-1), e(1), rb(1), q(1, a, ya), q(-1, a, ya), rb(-1)], "tile", H, waP, { e: 1 }], [[tip(-1), e(-1), rb(-1)], "tile", H, waP, { e: 0, g: 0.2 }], [[e(1), tip(1), rb(1)], "tile", H, waP, { e: 0, g: 0.2 }], [[q(-1, a, ya), q(1, a, ya), q(1, b, yb), q(-1, b, yb)], "tile", H, waP, { e: 0 }],
    [[lo([-hw(RP) * 0.9, 0.03, 0], 0.03), lo([hw(RP) * 0.9, 0.03, 0], 0.03), lo(q(1, a, ya), 0.05), lo(q(-1, a, ya), 0.05)], "silk", [0, -1, -0.5], petalIn], [[lo(q(-1, a, ya), 0.05), lo(q(1, a, ya), 0.05), lo(q(1, b, yb), 0.05), lo(q(-1, b, yb), 0.05)], "silk", [0, -1, -0.5], petalIn]]),
  ...[1, -1].map((s) => cane([q(s, b, yb + 0.02), q(s, a, ya + 0.03), rb(s), tip(s)], 0.05, "ridge"))];
};
/** 斗拱：一层比一层宽的小木块 */
const brackets = (deg: number, r: number, y: number): Solid[] => [[0.16, 0.2], [0.34, 0.3], [0.5, 0.42]].map(([w, d], i) => thin(moved(box(-w, w, y + i * 0.15, y + i * 0.15 + 0.12, -d * 0.6, d, i % 2 ? "azure" : "wood"), mul(RY(deg * D2R), T(0, 0, r)))));
/** 扁的圆环：上面和外沿 */
const hoop = (r0: number, r1: number, y0: number, y1: number, m: string, n = 56, side = m): Solid => { const L: Bit[] = []; for (let i = 0; i < n; i++) { const a = (i / n) * 360, b = ((i + 1) / n) * 360, o = polar((a + b) / 2, 1, 0); L.push([[polar(a, r0, y1), polar(b, r0, y1), polar(b, r1, y1), polar(a, r1, y1)], m, [0, 1, 0]], [[polar(a, r1, y0), polar(b, r1, y0), polar(b, r1, y1), polar(a, r1, y1)], side, o], [[polar(a, r0, y0), polar(b, r0, y0), polar(b, r0, y1), polar(a, r0, y1)], side, [-o[0], 0, -o[2]]]); } const M = sheet(L); M.f.forEach((f) => { f.ink = undefined; }); return thin(M); };

const assembly = (k: Kit, d: PaperData) => {
  /* 最下一层台：别的楼都站在它上面 */
  const g = k.part("terrace"), A = prism(oct(R1), 0, Y1, "earth", { cap: "silk" }); A.f.slice(1, 9).forEach((f) => { moons(f, 7, 0.2, { y: 0.5, k: 0.8 }); }); g.fold(skin(A, wallP, paveP, undefined, undefined, 0.75), { at: 0.02 }); g.put(eaves([[oct(R1 + 0.42), Y1 - 0.24], [oct(R1 - 0.02), Y1 + 0.03]], "tile", { up: 0.16, out: 0.12, cut: 0.06, r: 0.055 }), { how: "grow", at: 0.3 });
  k.place(g); k.tie("terrace", g.node, "assembly", "senate", "council", "pm", "funnel");
  const p = k.part("hall"), base = p.lift("base", 0.9), B = prism(oct(R2), Y1, Y2, "earth", { cap: "silk" }); B.f.slice(1, 9).forEach((f) => moons(f, 4, 0.22, { y: 0.44 })); p.fold(skin(B, wallP, paveP, undefined, undefined, 0.5), { to: base, at: 0.12 }); p.put(eaves([[oct(R2 + 0.4), Y2 - 0.24], [oct(R2 - 0.02), Y2 + 0.03]], "tile", { up: 0.16, out: 0.12, cut: 0.08, r: 0.05 }), { to: base, how: "grow", at: 0.4 });
  const hall = p.lift("hall", 2, base), D = prism(oct(R3), Y2, Y3, "wood", { cap: "shell" }); D.f.slice(1, 9).forEach((f) => lattice(f, 7, { b: 0.3, t: 0.2, a: 0.14 })); p.fold(skin(D, PT.bare, floorP, undefined, undefined, 0.8), { to: hall, at: 0.22 });
  p.put([thin(bare(prism(oct(R3 + 0.12), Y3 - 0.13, Y3 + 0.012, "shell", { cap: "shell" })))].map((M) => { M.f.length = 9; return M; }), { to: hall, at: 0.44 });
  /* 栏杆：立柱之间两道横木 */
  const rail: Solid[] = [], V = oct(4.5); for (let i = 0; i < 8; i++) { const a = V[i], b = V[(i + 1) % 8]; for (const h of [0.2, 0.42]) rail.push(rod(up3(a, Y3 + h), up3(b, Y3 + h), 0.055, "wood", 4)); for (let j = 0; j < 5; j++) rail.push(rod(up3(l2(a, b, j / 5), Y3), up3(l2(a, b, j / 5), Y3 + (j ? 0.42 : 0.56)), j ? 0.045 : 0.11, "wood", 4)); } p.put(rail, { to: hall, at: 0.6 });
  const post: Solid[] = [], W = oct(RC); for (let i = 0; i < 8; i++) { const [a, b] = W[i]; post.push(skin(prism(ngon(a, b, 0.15, 10), Y3 + 0.14, YE - 0.3, "wood"), PT.bare), thin(bare(prism(ngon(a, b, 0.25, 8), Y3 + 0.01, Y3 + 0.16, "shell")))); } p.put(post, { to: hall, at: 0.5, base: [0, Y3, 0] });

  /* 席位：一整圈。每个小纸人代表几席见 C.per；数据里只有名额上限，所以不印数字 */
  const C = hemicycle(k, { seats: d.figures.seatsMax || 3000, limit: 120, rows: 5, r0: 1.5, r1: 3.5, arc: 360, tilt: 0, s: 0.62, dais: false }); C.node.m = T(0, Y3, 0); hall.add(C.node); C.rises.forEach((r, i) => { r.at = 0.6 + (i / 122) * 0.2; });
  /* 票箱：八角的，顶上一道口；两边立着架子，挂牌子的滑轮在横梁上 */
  const urn = prism(ngon(0, 0, 0.8, 8, Q8), Y3 + 0.02, Y3 + 0.84, "azure", { cap: "shell" }); urn.f.slice(1, 9).forEach((f) => moons(f, 1, 0.17, { k: 1, y: 0.4 })); const slotP: Paint = (x, w, h, P) => { x.save(); x.translate(w / 2, h / 2); x.rotate(-FACE * D2R); rf(x, "#1A1618", 1, -0.69, -0.075, 1.38, 0.15); x.restore(); pl(x, P, 0.05, 0.6); }; p.put(skin(urn, PT.bare, slotP), { to: hall, at: 0.66 });
  const gate = p.joint("gate", { to: hall, how: "pop", at: 0.7, base: BOX }); gate.m = mul(T(0, Y3, 0), RY(FACE * D2R)); gate.put(...[-1, 1].map((s) => rod([s * 1.02, 0, -0.1], [s * 1.02, 2.46, -0.1], 0.12, "wood", 8)), bare(box(-1.25, 1.25, 2.38, 2.53, -0.2, 0, "wood")), thin(rod([0, 2.34, -0.24], [0, 2.34, -0.14], 0.3, "ochre", 12)));
  /* 数票的珠子和轨道；两头两根红签，地上一条红线把圈分成两半 */
  const rim = p.joint("track", { to: hall, how: "grow", at: 0.74, base: BOX }); rim.put(hoop(RB - 0.07, RB + 0.07, Y3 + 0.5, Y3 + 0.58, "azure", 64, "azure"), ...Array.from({ length: 24 }, (_, i) => rod(polar(i * 15 + 7, RB, Y3), polar(i * 15 + 7, RB, Y3 + 0.5), 0.045, "wood", 4)));
  const half: Solid[] = [0.84, 3.7].flatMap((_, i) => { const s = i ? 1 : -1; return [thin(moved(box(-0.03, 0.03, Y3 + 0.014, Y3 + 0.03, 0.86, RB - 0.1, "ball"), RY((A0 + (s > 0 ? 180 : 0)) * D2R)))]; }); rim.put(...half, rod(polar(A0, RB, Y3), polar(A0, RB, Y3 + 1.35), 0.11, "ball", 8), ball(polar(A0, RB, Y3 + 1.4), 0.13, "ball", 10, 6));
  const pin = rim.sub("pin", rod(polar(A0 + 180, RB, Y3 + 0.5), polar(A0 + 180, RB, YE - 0.2), 0.085, "ball", 8), ball(polar(A0 + 180, RB, Y3 + 1.4), 0.15, "ball", 12, 8), thin(moved(prism([[-0.24, 0.1], [0.24, 0.1], [0.24, -0.1], [-0.24, -0.1]], 0, 0.14, "ochre"), mul(T(...polar(A0 + 180, RB, Y3 + 0.66)), RY((A0 + 180) * D2R)))));
  const bead = rim.sub("bead", ball([0, 0, 0], 0.2, "ochre", 16, 10), thin(hoopRing(0.21, "wood")));

  /* 檐、鼓座 */
  const top = p.lift("eave", 2.3, hall), lint: Solid[] = []; for (let i = 0; i < 8; i++) { const w = S8 * RC, M = box(-w, w, YE - 0.62, YE - 0.36, C8 * RC - 0.07, C8 * RC + 0.07, "wood"), c = card([[-w + 0.12, YE - 0.62], [w - 0.12, YE - 0.62], [w - 0.12, YE - 0.98], [w * 0.62, YE - 0.8], [-w * 0.62, YE - 0.8], [-w + 0.12, YE - 0.98]], "wood", [PT.band, { n: 3 }], undefined, 0.04); const m = RY((i * 45 + DT) * D2R); lint.push(moved(bare(M), m), moved(c, mul(m, T(0, 0, C8 * RC + 0.02))), ...brackets(i * 45 + DT + 22.5, RC, YE - 0.5), ...brackets(i * 45 + DT - 9, C8 * RC, YE - 0.5), ...brackets(i * 45 + DT + 9, C8 * RC, YE - 0.5)); }
  p.put(lint, { to: top, at: 0.62 }); p.put(skin(prism(oct(R3 + 0.12), YE - 0.13, YE, "silk"), rafterP, PT.bare), { to: top, at: 0.64 }); p.put(eaves([[oct(5.12), YE], [oct(4.05), YE + 0.5], [oct(2.92), YE + 1.35]], "tile", { up: 0.5, out: 0.42, cut: 0.26, r: 0.08, soffit: "wood" }), { to: top, how: "grow", at: 0.66, base: [0, YE, 0] });
  const dr = prism(oct(2.9), YE + 1.3, YD - 0.04, "wood", { cap: "silk" }); dr.f.slice(1, 9).forEach((f) => lattice(f, 5, { b: 0.1, t: 0.14, a: 0.1, k: 1 })); p.put(skin(dr, PT.bare, petalIn), { to: top, at: 0.7 }); p.put(hoop8(2.75, RP + 0.02, YD - 0.05, YD + 0.03), { to: top, at: 0.72 });
  /* 插销：红杆从檐口顺着屋脊通到鼓座，头上一个钩卡住屋瓣 */
  const bolt = p.joint("bolt", { to: top, how: "pop", at: 0.76, base: [0, YE, 0] }), ba = A0 + 180; bolt.put(rod(polar(ba, 4.3, YE + 0.62), polar(ba, 3.12, YE + 1.52), 0.085, "ball", 8), rod(polar(ba, 3.12, YE + 1.52), polar(ba, 3.5, YD + 0.24), 0.085, "ball", 8), ball(polar(ba, 3.5, YD + 0.26), 0.12, "ball", 10, 6), ball(polar(ba, 4.3, YE + 0.64), 0.12, "ball", 10, 6));
  /* 八瓣 */
  const crown = p.lift("petal", 1.7, top), leaf = Array.from({ length: 8 }, (_, i) => { const n = p.joint("leaf" + i, { to: crown, how: "grow", at: 0.72 + i * 0.012, base: [0, YD, 0] }); n.put(...petal()); return n; });
  /* 剪刀架：顶着宝顶和“决定”那张折纸 */
  const jack = p.joint("jack", { to: top, how: "grow", at: 0.8, base: [0, YD, 0] }); jack.m = mul(T(0, YD, 0), RY(FACE * D2R)); const bars = Array.from({ length: 8 }, (_, i) => jack.sub("bar", thin(box(-0.5, 0.5, -0.04, 0.04, -0.03, 0.03, i % 2 ? "wood" : "ochre")))), head = jack.sub("head", rod([0, 0, 0], [0, 1.92, 0], 0.09, "wood", 6), prism(ngon(0, 0, 0.3, 8), 1.84, 1.96, "ridge"), prism(ngon(0, 0, 0.13, 8), 1.96, 2.16, "ridge", { top: ngon(0, 0, 0.24, 8) }), prism(ngon(0, 0, 0.24, 8), 2.16, 2.58, "azure", { top: ngon(0, 0, 0.03, 8) }));
  const word = k.t("决定", "Decision"), fold = Array.from({ length: 6 }, (_, i) => head.sub("strip", card(R4(0, 0, 0.56, 1.36), "core", [stripP, { t: word, i, n: 6 }, { den: 1.5 }], [PT.bare], 0.02)));
  p.top = top; p.label = [-4.1, YE + 0.5, 2.6]; p.line = [0, 11.2, 2.2]; k.place(p, { org: "assembly" });
  const glow = { node: hall, p: [0, 5.4, 0.8] as V3, r: 5.4, a: 0.15 }, burst = { node: top, p: [0, YD + 1, 0] as V3, r: 5.2, a: 0 }; k.glows.push(glow, burst);
  const L = 1.0, set = (h: number) => { const c = h / 4, w = Math.sqrt(Math.max(0.01, L * L - c * c)), a = Math.atan2(c, w); bars.forEach((b, i) => { b.m = mul(T(0, c * ((i >> 1) + 0.5), i % 2 ? 0.035 : -0.035), RZ(i % 2 ? a : -a)); }); head.m = T(0, h, 0); };
  const strips = (u: number) => { const a = lerp(1.5, 0.2, u), w = Math.cos(a) * 0.56; fold.forEach((n, i) => { n.hidden = u <= 0.001; n.lit = 0.08; n.m = mul(T((i - 3) * w, 0.04, (i % 2 ? Math.sin(a) * 0.56 : 0) + 0.08), RY(i % 2 ? a : -a)); }); };
  return { p, base, hall, top, crown, C, pin, bead, bolt, leaf, set, strips, glow, burst, lift: () => base.m[10] + hall.m[10], roof: () => base.m[10] + hall.m[10] + top.m[10] };
};
/* 珠子腰上的一圈 */
const hoopRing = (r: number, m: string) => { const M = hoop(r - 0.02, r + 0.03, -0.03, 0.03, m, 16); return M; };
const hoop8 = (r0: number, r1: number, y0: number, y1: number): Solid => { const a = oct(r0), b = oct(r1), L: Bit[] = []; for (let i = 0; i < 8; i++) { const j = (i + 1) % 8, o: V3 = [b[i][0] + b[j][0], 0, b[i][1] + b[j][1]]; L.push([[up3(a[i], y1), up3(a[j], y1), up3(b[j], y1), up3(b[i], y1)], "shell", [0, 1, 0]], [[up3(b[i], y0), up3(b[j], y0), up3(b[j], y1), up3(b[i], y1)], "shell", o], [[up3(a[i], y0), up3(a[j], y0), up3(b[j], y0), up3(b[i], y0)], "wood", [0, -1, 0]]); } return sheet(L); };
/* 一张纸折成几条，每条印这个词的一段 */
const stripP: Paint = (x, w, h, P, r, o) => { const n = o.n as number, i = o.i as number, W = w * n, t = o.t as string; speck(x, r, w, h, 0.5); rf(x, "#5F8FA6", 0.9, 0, 0, w, 0.12); rf(x, "#5F8FA6", 0.9, 0, h - 0.12, w, 0.12); const z = fit(x, t, 1.02, W * 0.8, HEAD); x.save(); x.beginPath(); x.rect(0, 0, w, h); x.clip(); for (const q of [0, 0.022, 0.044]) line(x, t, W / 2 - i * w + q, h / 2 + z * 0.36, z, { align: "center", c: INK, ls: /^[ -~]+$/.test(t) ? 0 : 0.1 }); x.restore(); pl(x, P, 0.02, 0.35); };

/* ───────── 四座楼 ───────── */
/** 墙身：四面隔扇。y0 是底 */
const room = (a: number, b: number, y0: number, h: number, m: string, na: number, nb: number, o: Parameters<typeof lattice>[2] = {}): Solid => { const M = prism(rc(a, b), y0, y0 + h, m, { cap: "silk" }); for (let i = 1; i <= 4; i++) lattice(M.f[i], i % 2 ? na : nb, o); return skin(M, PT.bare); };
const knob = (y: number, m = "ridge", s = 1): Solid[] => [prism(ngon(0, 0, 0.09 * s, 8), y - 0.1, y + 0.1 * s, m, { top: ngon(0, 0, 0.17 * s, 8) }), prism(ngon(0, 0, 0.17 * s, 8), y + 0.1 * s, y + 0.46 * s, m, { top: ngon(0, 0, 0.02, 8) })];
const legs = (P: V2[], y0: number, y1: number, r = 0.075, m = "wood"): Solid[] => P.flatMap(([a, b]) => [prism(ngon(a, b, r, 8), y0, y1, m), thin(prism(ngon(a, b, r * 1.7, 6), y0, y0 + 0.08, "shell"))]);

/** 主席的亭子：立在一块折出来的石头上，六角，青瓦 */
const president = (k: Kit) => {
  const p = k.part("president"), r7 = (r: number, a: number, x = 0, z = 0): V2[] => ngon(x, z, r, 7, a); const rock = [skin(prism(r7(2.25, 0.2), 0, 1.9, "malachite", { top: r7(2.02, 0.32, 0.05) }), rockP, PT.bare), skin(prism(r7(2.02, 0.32, 0.05), 1.9, 3.3, "malachite", { top: r7(1.84, 0.2) }), rockP, PT.bare, { c: "#C09A5E" }), skin(prism(r7(1.84, 0.2), 3.3, YP, "malachite", { top: r7(1.95, 0.3) }), rockP, PT.bare, { c: "#5F8FA6" })];
  p.fold(rock[0], { at: 0.3 }); p.put(rock.slice(1), { at: 0.42 }); p.put(skin(prism(ngon(0, 0, 1.62, 6, -3 * D2R), YP, YP + 0.16, "shell", { cap: "silk" }), PT.bare, paveP), { at: 0.5 }); const F = YP + 0.16, h6 = -3 * D2R, H = ngon(0, 0, 1.3, 6, h6);
  p.put(legs(H, F, F + 2.2), { at: 0.56 }); p.put([0, 1, 3, 4, 5].flatMap((i) => { const a = H[i], b = H[(i + 1) % 6]; return i === 0 || i === 5 ? [] : [0.18, 0.4].map((h) => rod(up3(a, F + h), up3(b, F + h), 0.045, "wood", 4)); }), { at: 0.6 });
  const up = p.lift("side", 1.5), y = F + 2.2; p.put(skin(prism(ngon(0, 0, 1.52, 6, h6), y - 0.2, y, "wood"), rafterP, PT.bare), { to: up, at: 0.66 }); p.put([...eaves([[ngon(0, 0, 1.95, 6, h6), y], [ngon(0, 0, 1.1, 6, h6), y + 0.5], [ngon(0, 0, 0.1, 6, h6), y + 1.62]], "azure", { up: 0.36, out: 0.3, cut: 0.28, r: 0.055, soffit: "wood" }), ...knob(y + 1.66)], { to: up, how: "grow", at: 0.7, base: [0, y, 0] });
  /* 人站在前沿，右边一只绕着红线的轴 */
  const turn = FACE - 4, f = (x: number, z: number): V2 => { const q = seen(x, z); return q; }, m = f(0, 0.95), man = p.joint("man", { how: "drop", at: 0.84 }); man.put(prism(ngon(m[0], m[1], 0.36, 14), F, F + 0.04, "shell")); const fig = man.sub("fig", figure(COAT[7], 3)); fig.m = mul(T(m[0], F + 0.05, m[1]), RY(turn * D2R), S(0.74));
  const w = f(1.08, 0.3), reel = p.joint("reel", { how: "pop", at: 0.8, base: [w[0], F, w[1]] }); reel.m = mul(T(w[0], F + 0.5, w[1]), RY((FACE - 30) * D2R)); reel.put(...[-0.36, 0.36].flatMap((x) => [rod([x, -0.5, -0.26], [x, 0.06, 0], 0.06, "wood", 6), rod([x, -0.5, 0.26], [x, 0.06, 0], 0.06, "wood", 6)])); const spool = reel.sub("spool", rod([-0.27, 0, 0], [0.27, 0, 0], 0.5, "ball", 16), ...[-0.3, 0.3].map((x) => rod([x - 0.03, 0, 0], [x + 0.03, 0, 0], 0.8, "ochre", 16)), rod([-0.5, 0, 0], [0.5, 0, 0], 0.07, "wood", 6), rod([0.5, 0, 0], [0.5, 0.24, 0], 0.06, "wood", 6));
  p.top = up; p.label = [0, y + 1.3, 0]; p.line = [0, y + 2, 0]; k.place(p, { org: "president", at: PRC, turn: 0 }); k.glows.push({ node: p.node, p: [0, F + 1.1, 0.6], r: 2.3, a: 0.24 });
  /* 桅杆：上面斜着一根吊臂，臂头伸到会场右前方 */
  const q = k.part("mast"), M: V3 = [MAST[0], 0, MAST[1]], pv: V3 = [MAST[0], HM, MAST[1]], back = lerp3(pv, JIB, -0.3); q.put([rod(M, [M[0], HM + 0.4, M[2]], 0.19, "wood", 8), ...[3.2, 6.4, 9.2].map((h) => thin(prism(ngon(M[0], M[2], 0.17, 8), h, h + 0.16, "ochre"))), rod(lerp3(M, pv, 0.8), lerp3(pv, JIB, 0.45), 0.09, "wood", 6)], { at: 0.66 }); q.put([rod(back, JIB, 0.15, "wood", 8), ball(back, 0.26, "azure", 12, 8), ball(JIB, 0.13, "ochre", 10, 6), ball(pv, 0.16, "ochre", 10, 6)], { how: "grow", at: 0.8, base: pv }); k.place(q); k.belong("president", q.node);
  const loc = (x: number, h: number, z: number): V3 => { const o = f(x, z); return [PRC[0] + o[0], h, PRC[1] + o[1]]; };
  return { up, spool, reelAt: loc(1.08, F + 0.68, 0.3), hand: loc(-1.55, F + 1.35, 1.35), F, node: p.node, fig };
};

/** 国务院：两层楼，旁边一座八角台，名牌从台里升上来 */
const cabinet = (k: Kit) => {
  const p = k.part("cabinet"), s = 1.22, up = p.lift("side", 1.5), B = prism(rc(1.28, 1.45), 0, 0.3, "earth", { cap: "silk" }); p.fold(skin(B, wallP, paveP), { at: 0.26 }); p.fold(room(1.02, 1.16, 0.3, 1.3, "wood", 5, 6, { b: 0.42, t: 0.12, c: 1 }), { at: 0.34 }); p.put(legs(rc(1.18, 1.32), 0.3, 1.62, 0.06), { at: 0.5 });
  p.put(eaves([[rc(1.62, 1.76), 1.6], [rc(1.24, 1.38), 1.8], [rc(0.86, 1.0), 2.2]], "tile", { up: 0.34, out: 0.22, cut: 0.2, r: 0.05, soffit: "wood" }), { how: "grow", at: 0.56, base: [0, 1.6, 0] }); p.fold(room(0.84, 0.98, 2.1, 0.95, "wood", 4, 5, { b: 0.22, t: 0.1 }), { to: up, at: 0.44 });
  p.put([...eaves([[rc(1.36, 1.5), 3.02], [rc(0.86, 1.12), 3.42], [rc(0.05, 0.86), 4.1]], "tile", { up: 0.36, out: 0.24, cut: 0.22, r: 0.055, soffit: "wood" }), rod([0, 4.16, -0.94], [0, 4.16, 0.94], 0.17, "ridge", 6), ...[-1, 1].map((z) => prism(R4(-0.07, z * 0.92 - 0.12, 0.14, 0.24), 4.1, 4.44, "ridge", { top: R4(-0.05, z * 1.04 - 0.05, 0.1, 0.1) }))], { to: up, how: "grow", at: 0.62, base: [0, 3, 0] });
  p.top = up; p.label = [0, 3.9, 0]; p.line = [0, 4.5, 0]; k.place(p, { org: "pm", at: at(-53, 6.95), y: Y1, turn: 45 + DT, scale: s }); k.glows.push({ node: p.node, p: [0.6, 1.4, 1.2], r: 2.6, a: 0.24 });
  const q = k.part("stage"), D = prism(ngon(0, 0, 1.36, 8, Q8), 0, HP, "earth", { cap: "shell" }), lid: Paint = (x, w, h, P, r) => { speck(x, r, w, h); for (const v of [1.12, 1.02]) ring(x, w / 2, h / 2, v, 0.03, DARK, 0.5); x.save(); x.translate(w / 2, h / 2); x.rotate(-FACE * D2R); rf(x, "#1A1618", 1, -0.92, -0.1, 1.84, 0.2); x.restore(); pl(x, P, 0.05, 0.6); }; D.f.slice(1, 9).forEach((f) => moons(f, 1, 0.33, { y: 1.15, k: 0.85 })); q.fold(skin(D, wallP, lid), { at: 0.4 }); q.put(thin(hoop8(1.16, 1.44, HP - 0.16, HP + 0.012)), { at: 0.5 });
  const lamp = seen(-0.86, -0.72); q.put([rod([lamp[0], HP, lamp[1]], [lamp[0], HP + 0.7, lamp[1]], 0.07, "wood", 6), prism(ngon(lamp[0], lamp[1], 0.16, 6), HP + 0.66, HP + 1.04, "glow", { top: ngon(lamp[0], lamp[1], 0.22, 6) }), prism(ngon(lamp[0], lamp[1], 0.3, 6), HP + 1.04, HP + 1.28, "azure", { top: ngon(lamp[0], lamp[1], 0.03, 6) })], { how: "grow", at: 0.72 });
  k.place(q, { at: PF, y: Y1 }); k.belong("pm", q.node); const glow = { node: q.node, p: [lamp[0], HP + 0.85, lamp[1]] as V3, r: 1.3, a: 0.3 }, hot = { node: q.node, p: [0, HP + 1, 0.3] as V3, r: 3.4, a: 0 }; k.glows.push(glow, hot);
  const card0 = q.joint("plate"); card0.put(nameplate(k.t("总理", "Premier"), COAT[2], 1));
  const pole = k.part("pole"); pole.put([rod([POLE[0], Y1, POLE[1]], [POLE[0], YB + 0.5, POLE[1]], 0.15, "wood", 8), rod([POLE[0], YB + 0.2, POLE[1]], lerp3([POLE[0], YB + 0.2, POLE[1]], [PF[0], YB + 0.2, PF[1]], 1.12), 0.12, "wood", 8), rod([POLE[0], YB - 0.9, POLE[1]], lerp3([POLE[0], YB + 0.2, POLE[1]], [PF[0], YB + 0.2, PF[1]], 0.55), 0.08, "wood", 6), thin(prism(ngon(POLE[0], POLE[1], 0.3, 10), Y1, Y1 + 0.12, "ochre"))], { at: 0.68 }); const pul = pole.joint("pulley", { how: "grow", at: 0.8, base: [PF[0], YB, PF[1]] }); pul.m = mul(T(PF[0], YB, PF[1]), RY(FACE * D2R)); const disc = pul.sub("disc", card(circ(0, 0, 0.26, 20), "ochre", [(x, w, h, P) => { ring(x, w / 2, h / 2, 0.17, 0.03, DARK, 0.7); for (const a of [0, 1, 2]) ln(x, [w / 2 - Math.cos(a * 1.05) * 0.17, h / 2 - Math.sin(a * 1.05) * 0.17], [w / 2 + Math.cos(a * 1.05) * 0.17, h / 2 + Math.sin(a * 1.05) * 0.17], 0.03, 0.6, DARK); pl(x, P, 0.04, 0.6); }], undefined, 0.1)); k.place(pole); k.belong("pm", pole.node);
  return { plate: card0, disc, glow, hot, up };
};
/** 常委会：一座方亭，和会场一样是青瓦 */
const standing = (k: Kit) => { const p = k.part("standing"), up = p.lift("side", 1.2); p.fold(skin(prism(rc(1.32, 1.32), 0, 0.28, "earth", { cap: "silk" }), wallP, paveP), { at: 0.3 }); p.fold(room(0.94, 0.94, 0.28, 1.3, "wood", 5, 5, { b: 0.4, c: 1 }), { at: 0.4 }); p.put(legs(rc(1.12, 1.12), 0.28, 1.62, 0.06), { at: 0.52 }); p.put([...eaves([[rc(1.52, 1.52), 1.6], [rc(0.92, 0.92), 1.98], [rc(0.06, 0.06), 2.98]], "azure", { up: 0.36, out: 0.26, cut: 0.24, r: 0.055, soffit: "wood" }), ...knob(3.02, "ridge", 0.9)], { to: up, how: "grow", at: 0.6, base: [0, 1.6, 0] }); p.top = up; p.label = [0, 2.6, 0]; p.line = [0, 3.3, 0]; k.place(p, { org: "senate", at: at(42, 6.95), y: Y1, turn: 45 + DT }); k.glows.push({ node: p.node, p: [0, 1, 1], r: 2, a: 0.24 }); };
/** 法院：两层石阶上的方屋，四面柱廊，重檐。不画天平 */
const court = (k: Kit) => { const p = k.part("court"), up = p.lift("side", 1.5); p.fold(skin(prism(rc(1.66, 1.34), 0, 0.34, "shell", { cap: "shell" }), PT.stone, PT.bare, { s: 0.2 }), { at: 0.3 }); p.fold(skin(prism(rc(1.46, 1.16), 0.34, 0.68, "shell", { cap: "silk" }), PT.stone, paveP, { s: 0.2 }), { at: 0.36 }); p.put([0, 1, 2, 3].map((i) => bare(box(-0.55, 0.55, 0.002, 0.67 - i * 0.165, 1.12, 1.27 + i * 0.1, "shell"))), { at: 0.5 });
  p.fold(room(1.0, 0.76, 0.68, 1.55, "wood", 5, 3, { b: 0.62, t: 0.14 }), { at: 0.44 }); p.put(legs([[-1.28, 1], [-0.52, 1], [0.52, 1], [1.28, 1], [1.28, 0], [-1.28, 0], [-1.28, -1], [1.28, -1]], 0.68, 2.02, 0.085), { at: 0.52 });
  p.put(eaves([[rc(1.68, 1.4), 2], [rc(1.32, 1.04), 2.18], [rc(0.96, 0.7), 2.52]], "tile", { up: 0.32, out: 0.24, cut: 0.2, r: 0.05, soffit: "wood" }), { to: up, how: "grow", at: 0.6, base: [0, 2, 0] }); p.put(room(0.94, 0.68, 2.42, 0.38, "wood", 6, 4, { b: 0.08, t: 0.06 }), { to: up, at: 0.62 }); p.put([...eaves([[rc(1.34, 1.08), 2.8], [rc(0.98, 0.64), 3.14], [rc(0.72, 0.05), 3.74]], "tile", { up: 0.32, out: 0.22, cut: 0.22, r: 0.05, soffit: "wood" }), rod([-0.8, 3.8, 0], [0.8, 3.8, 0], 0.16, "ridge", 6)], { to: up, how: "grow", at: 0.66, base: [0, 2.8, 0] });
  p.top = up; p.label = [1.35, 2.15, 0.95]; p.line = [0, 4, 0]; k.place(p, { org: "council", at: at(88, 6.9), y: Y1, turn: 90 + DT, scale: 1.04 }); k.glows.push({ node: p.node, p: [0, 1.5, 1.1], r: 2.2, a: 0.22 }); };
/** 廊桥：长 1，按两头的位置拉到刚好够长，楼层抬起来它跟着斜 */
const span = (a: V3, b: V3): Mat => { const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], l = Math.hypot(dx, dz) || 1; return [dz / l, 0, dx, 0, 1, dy, -dx / l, 0, dz, ...a]; };
const deck = (k: Kit, org: string) => { const p = k.part("deck"), n = p.joint("deck", { how: "grow", at: 0.72 }), L: Solid[] = [skin(box(-0.42, 0.42, -0.1, 0.02, 0, 1, "silk"), PT.bare, PT.wood)]; for (const s of [-1, 1]) { for (const h of [0.24, 0.48]) L.push(thin(box(s * 0.38 - 0.03, s * 0.38 + 0.03, h - 0.03, h + 0.03, 0, 1, "wood"))); for (const z of [0.03, 0.5, 0.97]) L.push(thin(box(s * 0.38 - 0.04, s * 0.38 + 0.04, 0, 0.56, z - 0.03, z + 0.03, "wood"))); } n.put(...L); k.place(p); k.belong(org, p.node); return n; };

/* ───────── 逐级选举：三架水车，一架比一架高 ───────── */
const WHEELS: [number, number, number][] = [[9.95, 1.12, 0.98], [7.75, 2.42, 0.98], [5.9, 3.52, 0.86]];
const mill = (k: Kit) => {
  const p = k.part("mill"), W = WHEELS.map(([z, y, r], i) => {
    const f = i ? Y1 : 0; p.put([-0.42, 0.42].flatMap((x) => [rod([x, f, z - 0.5], [x, y + 0.08, z], 0.09, "wood", 6), rod([x, f, z + 0.5], [x, y + 0.08, z], 0.09, "wood", 6)]), { at: 0.6 + i * 0.05 }); const n = p.joint("w" + i, { how: "grow", at: 0.64 + i * 0.05, base: [0, y, z] }); n.m = T(0, y, z); const wh = n.sub("wheel"), rim = (x: number): Solid => { const L: Bit[] = []; for (let j = 0; j < 24; j++) { const a = (j / 24) * Math.PI * 2, b = ((j + 1) / 24) * Math.PI * 2, q = (t: number, R: number): V3 => [x, Math.sin(t) * R, Math.cos(t) * R]; L.push([[q(a, r), q(b, r), q(b, r - 0.13), q(a, r - 0.13)], "wood", [x, 0, 0]]); } const M = sheet(L); M.f.forEach((f2) => { f2.ink = undefined; }); return thin(M); };
    wh.put(rim(0.28), rim(-0.28), rod([-0.5, 0, 0], [0.5, 0, 0], 0.15, "ochre", 8)); for (let j = 0; j < 8; j++) { const a = (j / 8) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a); for (const x of [-0.28, 0.28]) wh.put(rod([x, 0, 0], [x, s * (r - 0.05), c * (r - 0.05)], 0.05, "wood", 4)); wh.put(thin(moved(box(-0.3, 0.3, -0.018, 0.018, r - 0.24, r + 0.06, "silk"), RX(-a)))); } return { wh, r };
  });
  p.label = [0, WHEELS[1][1] + 1.1, WHEELS[1][0]]; p.line = [0, WHEELS[1][1] + 1.4, WHEELS[1][0]]; k.place(p, { org: "funnel" });
  /* 票走的路：每架水车都从外侧往上带，翻过顶落到下一架 */
  const Q: V2[] = [[10.95, 0.35]]; WHEELS.forEach(([z, y, r]) => { for (let a = -50; a <= 118; a += 12) Q.push([z + Math.cos(a * D2R) * (r + 0.14), y + Math.sin(a * D2R) * (r + 0.14)]); }); Q.push([4.9, 4.25], [4.3, 4.05], [3.9, 3.62]); const L = [0]; for (let i = 1; i < Q.length; i++) L[i] = L[i - 1] + Math.hypot(Q[i][0] - Q[i - 1][0], Q[i][1] - Q[i - 1][1]); const all = L[L.length - 1];
  const N = 13, slips = Array.from({ length: N }, (_, i) => { const n = p.joint("slip" + i); n.put(card(R4(-0.2, 0, 0.4, 0.54), "core", [tickP, { v: i % 3 }], [tickP, { v: (i + 1) % 3 }], 0.02)); return n; });
  return (t: number, s: Show, base: number) => { W.forEach((w, i) => { w.wh.m = RX(-(t * all) / w.r + i); void i; }); slips.forEach((n, i) => { const u = (((i + 0.5) / N + t) % 1) * all; let j = 1; while (j < Q.length - 1 && L[j] < u) j++; const f = inv(L[j - 1], L[j], u), z = lerp(Q[j - 1][0], Q[j][0], f), y = lerp(Q[j - 1][1], Q[j][1], f), hi = inv(0.9, 1, u / all); n.hidden = base > 0.05 && hi > 0; n.m = mul(T(0.03 * ((i % 3) - 1), y, z), RY((FACE + ((i * 37) % 40) - 20) * D2R), RZ((((i * 53) % 50) - 25) * D2R), S(1 - inv(0.97, 1, u / all) * 0.7), T(0, -0.27, 0)); }); void s; };
};
const tickP: Paint = (x, w, h, P, r, o) => { speck(x, r, w, h); rf(x, ["#5F8FA6", "#BA8E5F", "#82A987"][o.v as number], 0.85, 0, 0, w, 0.07); for (const v of [0.34, 0.54, 0.74]) { ln(x, [w * 0.4, h * v], [w * 0.84, h * v], 0.026, 0.55); pl(x, R4(w * 0.14, h * v - 0.035, 0.07, 0.07), 0.016, 0.7); } pl(x, P, 0.024, 0.6); };

/* ───────── 沿边上：选民、地方人大、空白的旗、宪法 ───────── */
const local = (k: Kit) => { const p = k.part("local"), L = HOUSES.map((a, i) => { const [x, z] = at(a, 10.1), n = p.joint("h" + i, { how: "pop", at: 0.5 + i * 0.025 }), b = 0.72 + (i % 3) * 0.06, h = 0.72 + ((i * 5) % 3) * 0.12, B = prism(rc(0.62, 0.46), 0.12, 0.12 + h, i % 3 === 1 ? "silk" : "shell"); lattice(B.f[1], 4, { a: 0.2, b: 0.26, t: 0.12 }); for (const j of [2, 4]) moons(B.f[j], 1, 0.13, { k: 0.7 }); lattice(B.f[3], 2, { a: 0.3, b: 0.34, t: 0.2 });
    n.put(thin(bare(prism(rc(0.74, 0.58), 0, 0.12, "earth"))), skin(B, PT.bare), ...eaves([[rc(b + 0.12, 0.72), 0.12 + h], [rc(0.6, 0.36), 0.36 + h], [rc(0.5, 0.03), 0.62 + h]], i % 2 ? "azure" : "tile", { up: 0.17, out: 0.1, cut: 0.2, r: 0.034, g: 0.18 }), rod([-0.52, 0.65 + h, 0], [0.52, 0.65 + h, 0], 0.09, "ridge", 6)); const m = mul(T(x, 0, z), RY((a > 60 ? a - 30 : a < -40 ? a + 40 : a) * D2R)); n.m = m; if (i === 1) { p.label = [x, 1.2, z]; p.line = [x, 1.9, z]; } return { n, m }; }); k.place(p, { org: "local" }); k.glows.push({ node: p.node, p: polar(25, 10.2, 0.7), r: 2.2, a: 0.16 }); return L; };
const flags = (k: Kit) => { const p = k.part("flags"), wv: Paint = (x, w, h, P, r) => { speck(x, r, w, h); for (let i = 1; i < 6; i++) rf(x, i % 2 ? "#FFFFFF" : INK, 0.06, (w * i) / 6, 0, w / 6, h); pl(x, paint.inset(P, 0.07), 0.02, 0.45); pl(x, P, 0.03, 0.6); }, L = [48.5, 52, 55.5, 59, 62.5].map((a, i) => { const [x, z] = at(a, 10.35 - (i % 2) * 0.55), h = 1.7 + (i % 2) * 0.35, n = p.joint("f" + i, { how: "grow", base: [x, 0, z] }); n.m = mul(T(x, 0, z), RY(FACE * D2R)); n.put(prism(ngon(0, 0, 0.2, 10), 0, 0.08, "earth"), rod([0, 0, 0], [0, h + 0.12, 0], 0.06, "wood", 6), ball([0, h + 0.15, 0], 0.06, "ochre", 6, 4)); const c = n.sub("cloth", card([[0, 0], [0.86, 0.05], [0.8, 0.29], [0.86, 0.56], [0, 0.6]], ["shell", "azure", "silk", "malachite", "shell"][i], [wv], undefined, 0.03)); c.m = T(0.03, h - 0.62, 0); return { c, h }; }); const [x, z] = at(55, 10); p.label = [x, 1.9, z]; p.line = [x, 2.2, z]; k.place(p, { org: "parties" }); return L; };

/* ───────── 后面：石青石绿的山、云、松 ───────── */
const puff: V2[] = spline([[-1.5, 0], [-1.55, 0.3], [-1.2, 0.5], [-1.1, 0.42], [-1.02, 0.78], [-0.55, 0.98], [-0.18, 0.74], [0.02, 1.02], [0.5, 1.08], [0.82, 0.72], [1.02, 0.62], [1.38, 0.56], [1.52, 0.26], [1.45, 0]], 3);
const cloudP: Paint = (x, w, h, P, r) => { speck(x, r, w, h, 0.5); washV(x, w, h, "#5F8FA6", 0, 0.34); const s = (X: number, Y: number, R: number, d: number) => { const Q: V2[] = []; for (let i = 0; i <= 26; i++) { const a = (i / 26) * 7.4 * d + (d > 0 ? Math.PI : 0), q = R * (1 - (i / 26) * 0.82); Q.push([X + Math.cos(a) * q, Y + Math.sin(a) * q]); } pl(x, Q, 0.034, 0.75, "#3F6C86", false); }; for (const [X, Y, R, d] of [[0.22, 0.72, 0.17, 1], [0.68, 0.45, 0.24, -1], [0.44, 0.52, 0.19, 1], [0.86, 0.7, 0.16, -1]] as number[][]) s(w * X, h * Y, R, d); pl(x, paint.inset(P, 0.06), 0.022, 0.5, "#3F6C86"); pl(x, P, 0.045, 0.65); };
const pine = (h: number, s: number): Solid[] => { const pad = (w: number, t: number): V2[] => spline([[-w, 0], [-w * 0.86, t * 0.6], [-w * 0.5, t * 0.72], [-w * 0.32, t], [w * 0.1, t * 0.92], [w * 0.36, t * 0.74], [w * 0.74, t * 0.66], [w, t * 0.1], [w * 0.4, -t * 0.12], [-w * 0.4, -t * 0.1]], 2, true), L: Solid[] = [cane([[0, 0, 0], [0.12 * s, h * 0.4, 0], [-0.1 * s, h * 0.72, 0], [0.05 * s, h, 0]], 0.055 * s, "wood", 0.2), rod([0.08 * s, h * 0.42, 0], [0.62 * s, h * 0.6, 0.05], 0.06 * s, "wood", 5), rod([-0.03 * s, h * 0.6, 0], [-0.6 * s, h * 0.76, -0.04], 0.05 * s, "wood", 5)]; ([[0.62, 0.6, 0.52, 0.06], [-0.58, 0.77, 0.46, -0.05], [0.06, 0.98, 0.56, 0.02], [-0.02, 0.56, 0.3, 0.1]] as number[][]).forEach(([x, y, w, z]) => L.push(moved(card(pad(w * s, 0.34 * s), "malachite", [needleP], undefined, 0.03), T(x * s, y * h, z)))); return L; };
const needleP: Paint = (x, w, h, P, r) => { speck(x, r, w, h); for (let i = 0; i < 26; i++) { const a = r() * w, b = r() * h; for (let j = -2; j <= 2; j++) ln(x, [a, b], [a + j * 0.04, b - 0.1], 0.013, 0.5, "#22382C"); } pl(x, P, 0.035, 0.6); };
const backdrop = (k: Kit) => {
  const P: [number, number, number, number, string, number, string][] = [[-3.9, -7.5, 10.8, 2.7, "azure", 0.3, "#A9774A"], [3.2, -8.3, 9.9, 2.35, "malachite", 0.9, "#A9774A"], [-6.5, -5.5, 6.6, 1.75, "malachite", 0.1, "#C09A5E"], [-8.4, -3.6, 4.5, 1.25, "azure", 0.5, "#C09A5E"], [5.6, -7.6, 6.4, 1.35, "azure", 0.7, "#C09A5E"], [-0.6, -9.2, 7.2, 1.5, "malachite", 0.4, "#A9774A"], [9.2, -3.9, 4.2, 1.1, "malachite", 0.2, "#A9774A"], [10, 1.1, 2.2, 0.72, "malachite", 0.6, "#C09A5E"], [-9.8, -0.6, 2.5, 0.85, "malachite", 0.2, "#A9774A"]];
  P.forEach(([x, z, h, r, m, a, c], i) => {
    const p = k.part("peak"), dx = (i % 2 ? 0.2 : -0.22) * r, big = h > 6, Q = (big ? [[0, 0, 1], [0.3, 0.5, 0.74], [0.66, 0.62, 0.42], [1, 1.1, 0]] : [[0, 0, 1], [0.46, 0.6, 0.62], [1, 1.2, 0]]) as number[][], M = Q.slice(1).map((q, j) => skin(prism(ngon(dx * Q[j][1], 0, r * Q[j][2], 7, a + j * 0.16), h * Q[j][0], h * q[0], m, { top: ngon(dx * q[1], 0, Math.max(0.05, r * q[2]), 7, a + (j + 1) * 0.16) }), rockP, PT.bare, { c: j ? "#CFE0DA" : c }, { den: 0.5 }));
    if (big) { const e = i % 2 ? 1 : -1; M.push(skin(prism(ngon(e * r * 0.72, r * 0.34, r * 0.56, 6, a), 0, h * 0.56, m === "azure" ? "malachite" : "azure", { top: ngon(e * r * 0.66, r * 0.28, 0.05, 6, a + 0.3) }), rockP, PT.bare, { c }, { den: 0.5 })); }
    if (i < 2) { p.fold(M[0]); p.fold(M[1]); p.put(M.slice(2), { how: "grow" }); } else p.put(M, { how: "grow" }); k.place(p, { at: seen(x, z), rise: 0.04 + i * 0.03 });
  });
  const C = ([[-1.9, -7.6, 11.1, 1.05], [-6.4, -4.7, 6.3, 0.95], [-9.3, -1.9, 3.1, 0.72], [7.3, -5.4, 7.6, 0.8], [9.9, -1.1, 3, 0.66], [-9.6, 2.8, 0.55, 0.62]] as number[][]).map(([x, z, y, s]) => { const p = k.part("cloud"); if (y > 1) p.put(rod([0, 0, -0.08], [0, y + 0.2, -0.08], 0.075, "wood", 6), { how: "grow" }); const j = p.joint("puff", { how: "grow", base: [0, y, 0] }); j.m = mul(T(0, y, 0), S(s)); j.put(card(puff, "shell", [cloudP], undefined, 0.07)); k.place(p, { at: seen(x, z), turn: FACE - 4 }); return { j, m: j.m }; });
  ([[-4.7, -4.6, 6.2, 1.5, 0], [4.75, 4.35, 1.5, 1.05, Y1], [-0.6, 7.0, 1.6, 1.1, Y1], [8.6, 3.0, 1.35, 0.95, 0], [-8, -2.1, 4.4, 1.2, 0], [4.9, -5.3, 5.6, 1.4, 0]] as number[][]).forEach(([x, z, h, s, y]) => { const p = k.part("pine"); p.put(pine(h, s), { how: "grow" }); k.place(p, { at: seen(x, z), y, turn: FACE + ((x * 13) % 16) }); });
  return C;
};
/* 通过的那一下，从屋顶里飞出来的选票 */
const flurry = (k: Kit) => { const r = rng(17), root = k.table.sub("flurry"), L = Array.from({ length: 40 }, (_, i) => ({ n: root.sub("bit", card(R4(-0.13, -0.18, 0.26, 0.36), ["core", "shell", "silk"][i % 3], [PT.bare], undefined, 0.012)), a: r() * 6.283, v: 1.6 + r() * 5, y: 6 + r() * 7, w: r() * 9, k: 3 + r() * 5 })); L.forEach((q) => q.n.pieces.forEach((p) => thin(p.M))); root.hidden = true;
  return (t: number, y0: number) => { root.hidden = t <= 0 || t > 3.6; if (root.hidden) return; for (const q of L) { const g = 1 - Math.exp(-1.5 * t), d = (q.v * g) / 1.5 + Math.sin(t * 2 + q.w) * 0.3 * t, y = y0 + ((q.y + 3.6) * g) / 1.5 - 3.6 * t; q.n.hidden = y < 0.1; q.n.m = mul(T(Math.sin(q.a) * d, y, Math.cos(q.a) * d), RY(q.w + t * q.k), RX(q.w * 2 + t * q.k * 1.3), S(1 - inv(2.6, 3.5, t) * 0.98)); } }; };
/** 一只纸鹤，头朝 +x，翅膀能扇 */
const crane = (to: Node) => { const n = to.sub("crane"), p: Paint = (x, w, h, P, r) => { speck(x, r, w, h); pl(x, P, 0.03, 0.6); }, c = (P: V2[], z = 0) => { return moved(card(P, "core", [p], undefined, 0.02), T(0, 0, z)); }; n.put(c([[-0.42, 0.1], [0.42, 0.1], [0, -0.28]]), c([[0.18, 0], [0.4, 0.1], [0.98, 0.86], [0.78, 0.74]]), c([[0.78, 0.74], [0.98, 0.86], [1.22, 0.6]]), c([[-0.18, 0], [-0.4, 0.1], [-1.12, 0.72]])); const wing = [1, -1].map((s) => { const w = n.sub("wing"); w.put(card([[-0.44, 0], [0.44, 0], [-0.1, 1.42]], "core", [p], undefined, 0.02)); return { w, s }; }); n.hidden = true; return { n, flap: (a: number) => wing.forEach(({ w, s }) => { w.m = mul(T(0, 0.08, 0), RX(s * (Math.PI / 2 - a))); }) }; };

const scene = (k: Kit, d: PaperData): Built => {
  ground(k); const A = assembly(k, d), P = president(k), G = cabinet(k); standing(k); court(k); const bridge1 = deck(k, "president"), bridge2 = deck(k, "pm"), spin = mill(k);
  const spots = [[-37, 10.25], [-31.5, 10.5], [-27, 10.05], [-21.5, 10.5], [-16, 10.1], [-10.5, 10.55], [7.5, 10.45]].map(([a, r]) => at(a, r)), V = crowd(k, spots, { s: 0.6, turn: FACE - 6 }); V.label = [spots[2][0], 1.45, spots[2][1]]; V.line = [spots[2][0], 1.7, spots[2][1]]; k.place(V, { org: "voters" });
  const H = local(k), F = flags(k), law = k.place(lawBook(k, { text: k.t("宪法", "Constitution"), m: "azure" }), { org: "revision", at: at(-47.5, 10.05), turn: -14, label: [0, 1.3, 0] }), clouds = backdrop(k), bits = flurry(k);
  /* 牌子和它走的缆绳 */
  const cable = k.table.sub("cable", strut(0.045, "steel")), tagN = k.table.sub("tag"), tagB = tagN.sub("board", tagCard(k.t("总理人选", "Choice of Premier")), thin(rod([0, 0, -0.02], [0, 0.34, -0.02], 0.045, "ball", 6))), wheelT = tagN.sub("truck", thin(rod([0, 0.36, -0.09], [0, 0.36, 0.07], 0.24, "ochre", 12))); k.tie("tag", cable, "president", "assembly", "lever"); k.belong("tag", tagN);
  /* 决定：纸鹤，落下以后是一张文书 */
  const bird = crane(k.table), paper = k.table.sub("paper", noteCard(k.t("决定", "Decision"))); paper.hidden = true; k.tie("letter", bird.n, "assembly", "president", "pm"); k.belong("letter", paper);
  /* 一根红线：线轴、吊臂头、滑轮、名牌 */
  const red = [0, 1, 2, 3, 4].map(() => { const n = k.table.sub("thread", thin(rod([0, 0, 0], [0, 0, 1], 0.07, "ball", 6))); k.belong("line", n); return n; }), hook = k.table.sub("hook", ball([0, 0, 0], 0.17, "ochre", 12, 8), thin(rod([0, -0.12, 0], [0, -0.42, 0], 0.07, "ball", 6))); k.tie("line", hook, "president", "pm");
  const L = k.place(lever(k, { base: "earth", side: "wood", bar: "shell" }), { at: at(71, 9.7), turn: 71, rise: 0.8 });
  /* 拉杆带着的两只齿轮：一只贴着最下一层台，一只在台面上 */
  const gears = k.part("gears"), cog = (r: number, n: number, m: string): Solid => card(Array.from({ length: n * 4 }, (_, i): V2 => { const a = ((i + 0.5) / (n * 4)) * Math.PI * 2, q = i % 4 < 2 ? r : r * 0.86; return [Math.cos(a) * q, Math.sin(a) * q]; }), m, [cogP], undefined, 0.14), g1 = gears.joint("g1", { how: "grow", at: 0.7 }), g2 = gears.joint("g2", { how: "grow", at: 0.74 }), ga = at(71, 8.95), gb = at(71, 7.6); g1.put(cog(0.95, 14, "ochre")); g2.put(cog(0.72, 11, "azure")); gears.put(rod([ga[0], 0, ga[1]], [ga[0], 1.3, ga[1]], 0.14, "wood", 6), { at: 0.66 }); k.place(gears); k.belong("lever", gears.node); const link = k.table.sub("link", strut(0.16, "azure")); k.belong("lever", link);

  const order = A.C.list, st = { v: -1, w: -1, ch: "", t: 0, mill: 0, hit: false, on: false, go: -1 }, HB = 0.75, C0: V3 = [0, HANG, 0], away = polar(126, 5.75, YP + 1.35), YAW = FACE * D2R, near = seen(-0.05, 0.16), mast0: V3 = [MAST[0] + near[0], P.F + 0.35, MAST[1] + near[1]], mast1: V3 = [MAST[0] + near[0], HM + 0.12, MAST[1] + near[1]];
  const update = (s: Show) => {
    const sg = s.p("sign"), wt = s.p("wait"), vt = s.p("vote"), fl = s.p("fall"), le = s.p("letter"), th = s.p("thread"), hy = A.lift(), ry = A.roof(), base = A.base.m[10];
    /* 牌子：沿缆绳滑到票箱正上方，再落进去 */
    const c1: V3 = [C0[0], C0[1] + hy, C0[2]], u = easeInOut(sg), drop = easeIn(inv(0.12, 0.9, wt)), at0 = lerp3(away, c1, lerp(0.02, 1, u)); cable.m = aim(away, [c1[0], c1[1] + 0.36, c1[2]]); tagN.m = mul(T(at0[0], at0[1], at0[2]), RY(YAW)); tagN.hidden = s.latched && fl > 0; const sway = sg > 0 && sg < 1 && !s.reduced ? Math.sin(sg * 22) * 0.16 * (1 - sg) : 0; tagB.m = mul(T(0, -drop * 1.85, 0), RZ(sway)); tagB.lit = 0; tagB.hidden = drop >= 0.995; wheelT.hidden = false;
    /* 数票：珠子绕着圈走，走到谁谁举票。过了半数那根红签，签子被顶起来，连着抽开插销 */
    const cnt = easeInOut(vt) * PASS, ang = A0 + cnt * 360, past = inv(0.488, 0.512, cnt); A.bead.m = mul(T(...polar(ang, RB, Y3 + 0.54)), RY(ang * D2R), RX(cnt * 40)); A.bead.hidden = wt < 0.9; A.pin.m = T(0, past * 0.32, 0);
    if (vt !== st.v || wt !== st.w) { st.v = vt; st.w = wt; const n = order.length; order.forEach((_, i) => { const v = clamp((cnt * 1.02 - i / n) / 0.022); A.C.set(i, v, v > 0.4 ? 2 : 0); }); } A.glow.a = 0.15 + 0.16 * vt;
    if (past >= 1 && !st.on && !s.latched) { st.on = true; s.kick(0.35); } if (past < 0.5) st.on = false;
    const pull = Math.max(past * 0.35, easeOut(inv(0, 0.16, fl))); A.bolt.m = mul(T(...polar(A0 + 180, 0.42 * pull, 0.14 * pull)));
    /* 屋顶：插销抽开，八瓣依次打开；决定送走以后再合上 */
    const shut = easeInOut(inv(0.5, 0.95, le)); A.leaf.forEach((n, i) => { const o = s.latched ? easeBack(inv(0.1 + (i % 4) * 0.035, 0.62 + (i % 4) * 0.035, fl), 1.2) * (1 - shut) : 0; n.m = mul(RY((i * 45 + DT) * D2R), T(0, YD + 0.04, C8 * RP), RX(o * 1.68)); });
    const lift = s.latched ? easeBack(inv(0.3, 0.8, fl), 1.1) * (1 - easeInOut(inv(0.3, 0.6, le))) : 0; A.set(lerp(HB, 1.4, lift)); A.strips(s.latched ? easeInOut(inv(0.5, 0.92, fl)) * (1 - easeIn(inv(0, 0.16, le))) : 0); A.burst.a = 0.4 * (s.latched ? inv(0.12, 0.6, fl) * (1 - shut) : 0); if (s.latched && fl > 0.55 && !st.hit) { st.hit = true; s.kick(0.8); } if (!s.latched) st.hit = false;
    bits(s.latched && !s.reduced ? s.T - 0.75 : 0, YD + 0.4 + ry);
    /* 纸鹤：从屋顶飞到主席手边，摊开成一张纸 */
    const fly = inv(0.14, 0.9, le), e = easeInOut(fly), from: V3 = [0, YD + 2.6 + ry, 0.2], to: V3 = P.hand; bird.n.hidden = !(s.latched && le > 0.12 && le < 0.93); if (!bird.n.hidden) { const w = lerp3(from, to, e); w[1] += Math.sin(e * Math.PI) * 1.5; const q = seen(0, Math.sin(e * Math.PI) * 2.2); w[0] += q[0]; w[2] += q[1]; const dir = lerp(0.35, -0.5, e) + FACE * D2R - 0.25; bird.n.m = mul(T(...w), RY(dir), RZ(lerp(0.3, -0.35, e)), S(1.5 * easeOut(inv(0.12, 0.22, le)) * (1 - inv(0.88, 0.93, le) * 0.6))); bird.flap(0.35 + Math.sin(fly * 30) * 0.55); }
    paper.hidden = !(s.latched && le > 0.9); paper.m = mul(T(to[0], to[1] - 0.55, to[2]), RY(YAW), S(lerp(0.3, 1.4, easeBack(inv(0.9, 1, le)))));
    /* 红线：线轴放线，线头从吊臂荡到滑轮，拉紧以后把名牌从台里提上来 */
    const B: V3 = [PF[0], YB, PF[1]], go = easeInOut(inv(0.04, 0.46, th)), rise = easeBack(inv(0.52, 0.86, th), 1.1), rest: V3 = [JIB[0], JIB[1] - 1.5, JIB[2]], tip = lerp3(rest, B, go); tip[1] += Math.sin(go * Math.PI) * 0.9;
    const top0 = Y1 + HP - 2.23 + 2.25 * rise, eye: V3 = [PF[0], top0 + 2.44 * 0.9 + 0.02, PF[1]], show = s.enter >= 1 && ry < 0.4; [0, 3, 4].forEach((i) => { red[i].hidden = s.enter < 1; }); red[0].m = aim(P.reelAt, mast0); red[3].m = aim(mast0, mast1); red[4].m = aim(mast1, JIB); red[1].m = aim(JIB, tip); red[1].hidden = !show; hook.hidden = !show; hook.m = T(...tip); red[2].hidden = !(show && th > 0.46); red[2].m = aim([B[0], B[1] - 0.2, B[2]], lerp3(B, eye, easeOut(inv(0.46, 0.54, th))));
    G.plate.m = mul(T(0, top0 - Y1, 0), RY(YAW), S(0.9)); G.plate.hidden = th < 0.5; G.plate.lit = 0.06 * inv(0.5, 0.8, th); const turnS = go * 9 - rise * 5; P.spool.m = RX(turnS); G.disc.m = RZ(rise * 5); G.glow.a = 0.3 + 0.2 * inv(0.8, 1, th); G.hot.a = 0.24 * inv(0.8, 1, th); if (th > 0.84 && st.go !== 1) { st.go = 1; s.kick(0.5); } if (th < 0.5) st.go = 0;
    /* 廊桥跟着楼层斜 */
    bridge1.m = span(polar(126, 4.3, Y3 + hy), polar(126, 5.75, YP + 0.1)); bridge2.m = span(polar(-52, 4.35, Y3 + hy), polar(-52, 5.95, Y1 + 2.45));
    /* 齿轮和连杆 */
    const r = lerp(-7, 95, s.lever) * D2R, q0 = at(71, 9.7), m: Mat = mul(T(q0[0], 0.95, q0[1]), RY(71 * D2R)), a0: V3 = [m[1] * Math.cos(r) * 1.7 + m[2] * Math.sin(r) * 1.7 + m[9] + m[0] * -0.42, Math.cos(r) * 1.7 + m[10], m[7] * Math.cos(r) * 1.7 + m[8] * Math.sin(r) * 1.7 + m[11] + m[6] * -0.42], w1 = r * 1.6; g1.m = mul(T(ga[0], 1.3, ga[1]), RY((71 - 90) * D2R), T(0, 0, 0.45), RZ(w1)); g2.m = mul(T(gb[0], 2.02, gb[1]), RY((71 - 90) * D2R), T(0, 0, 0.45), RZ(-w1 * 1.3)); const cr: V3 = (() => { const M = g1.m, x = 0.6, y = 0.25; return [M[0] * x + M[1] * y + M[2] * 0.1 + M[9], M[3] * x + M[4] * y + M[5] * 0.1 + M[10], M[6] * x + M[7] * y + M[8] * 0.1 + M[11]]; })(); link.hidden = s.enter < 1; link.m = aim(a0, cr);
    /* 点进某一章时动一小会儿 */
    if (st.ch !== (s.chapter || "")) { st.ch = s.chapter || ""; st.t = 0; } const on = !!st.ch && !s.reduced && st.t < 7; if (on) { st.t += s.dt; s.awake(); } const fade = on ? Math.min(1, st.t * 2, (7 - st.t) * 1.5) : 0;
    if (st.ch === "elec" && on) st.mill += s.dt * 0.085 * fade; spin(st.mill % 1, s, base); H.forEach((h, i) => { const v = st.ch === "local" ? Math.max(0, Math.sin(st.t * 3.4 - i * 0.6)) ** 3 * 0.34 * fade : 0; h.n.m = v ? mul(T(0, v, 0), h.m) : h.m; }); law.on.pen.m = st.ch === "party" && fade ? T(0.32 + Math.sin(st.t * 4) * 0.22 * fade, 0, -0.1) : T(0.32, 0, -0.1); F.forEach((f, i) => { f.c.m = mul(T(0.03, f.h - 0.62, 0), RY(st.ch === "party" ? Math.sin(st.t * 3 + i) * 0.5 * fade : 0)); }); clouds.forEach((c, i) => { c.j.m = st.ch === "exec" && fade ? mul(T(Math.sin(st.t * 0.9 + i) * 0.25 * fade, 0, 0), c.m) : c.m; });
  };
  return { lever: L, update };
};
/* 挂牌：中文两字一行，英文两行 */
/** 写着人选的牌子。夜里纸面自己透一点光，字才看得清 */
const tagCard = (t: string): Solid => { const M = card([[-0.66, -1.0], [0.66, -1.0], [0.66, -0.14], [0.52, 0], [-0.52, 0], [-0.66, -0.14]], "core", [PT.plain], [PT.plain], 0.04), f = M.f[0], q = frame(f); f.lit = [{ P: [[0, 0.14], [0.14, 0], [q.w - 0.14, 0], [q.w, 0.14], [q.w, q.h], [0, q.h]], k: 0.92 }]; ink(f, tagP, { t }, { den: 1.8 }); return M; };
/** 送到主席手边的那张纸，也自己透一点光 */
const noteCard = (t: string): Solid => { const M = card(R4(-0.56, 0, 1.12, 0.74), "core", [PT.plain], [PT.plain], 0.04), f = M.f[0], q = frame(f); f.lit = [{ P: R4(0, 0, q.w, q.h), k: 0.92 }]; ink(f, noteP, { t }, { den: 1.8 }); return M; };
const noteP: Paint = (x, w, h, P, r, o) => { const t = o.t as string, z = fit(x, t, 0.4, w * 0.8, HEAD); speck(x, r, w, h, 0.5); rf(x, "#5F8FA6", 0.95, 0, 0, w, 0.1); for (const e of [-0.01, 0.01]) line(x, t, w / 2 + e, h * 0.55 + z * 0.36, z, { align: "center", c: INK }); pl(x, P, 0.035, 0.7); };
const tagP: Paint = (x, w, h, P, r, o) => { const t = o.t as string, L = /^[ -~]+$/.test(t) ? [t.slice(0, t.lastIndexOf(" ")), t.slice(t.lastIndexOf(" ") + 1)] : [t.slice(0, 2), t.slice(2)], z = Math.min(...L.map((q) => fit(x, q, 0.42, w * 0.84, HEAD))); speck(x, r, w, h, 0.5); rf(x, "#5F8FA6", 0.95, 0, h - 0.1, w, 0.1); L.forEach((q, i) => { for (const e of [-0.012, 0.012]) line(x, q, w / 2 + e, h * 0.48 + z * 0.36 + (i - 0.5) * z * 1.14, z, { align: "center", c: INK }); }); pl(x, paint.inset(P, 0.05), 0.02, 0.5); pl(x, P, 0.035, 0.7); };
const cogP: Paint = (x, w, h, P, r) => { const c = w / 2, d = h / 2; speck(x, r, w, h); ring(x, c, d, c * 0.7, 0.035, DARK, 0.6); ring(x, c, d, c * 0.24, 0.04, DARK, 0.7); for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; ln(x, [c + Math.cos(a) * c * 0.24, d + Math.sin(a) * c * 0.24], [c + Math.cos(a) * c * 0.7, d + Math.sin(a) * c * 0.7], 0.06, 0.6, DARK); } pl(x, P, 0.03, 0.55); };

const step = (id: string, a: number, b: number, focus: string[]) => ({ id, at: [a, b] as [number, number], focus });
export const model: PaperModel = {
  id: "CN", scene,
  palette: palette({
    shell: ["#F4ECD8", "#EADFC6", "#CBBD9F", "#A2947A", "#FFFAEC"], silk: ["#E2CDA0", "#D6BD8C", "#B59D70", "#8D7853", "#F8EDD2"], azure: ["#8DB3BD", "#5F8FA6", "#3F6C86", "#2C4C63", "#E3EAE2"], malachite: ["#A9C4A0", "#82A987", "#5B8468", "#40604F", "#E8EFD9"], earth: ["#CDA678", "#BA8E5F", "#94704C", "#6D523A", "#F0DDBC"],
    tile: ["#9B9686", "#837E6F", "#635E53", "#48443D", "#E9E0C8"], ridge: ["#D8CFB8", "#C6BCA3", "#A0977F", "#7A725F", "#F6EFDC"], wood: ["#B08A60", "#966D49", "#73513A", "#543A2A", "#E6CDA6"], grass: ["#C3CDA4", "#B4C097", "#93A07B", "#717D60", "#EEF0D8"],
  }, { day: "#D9C79C" }),
  lever: { ready: ["assembly", "president"], runs: { main: {
    steps: [step("sign", 0.06, 0.32, ["president", "assembly"]), step("wait", 0.32, 0.46, ["assembly"]), step("vote", 0.46, 1, ["assembly"])], gates: [],
    after: [{ id: "fall", from: 0.15, to: 1.9, focus: ["assembly"] }, { id: "letter", from: 1.9, to: 3.7, focus: ["assembly", "president"] }, { id: "thread", from: 3.7, to: 6.3, focus: ["president", "pm"] }],
  } } },
  chapters: { exec: { turn: 8, lift: { side: 0.4 } }, parl: { lift: { hall: 0.3, eave: 0.7 } }, elec: { turn: 28 }, jud: { turn: -60, lift: { side: 0.5 } }, local: { turn: 34 }, party: { turn: 10 } },
  page: { tint: ["#8DB3BD", "#CDA678", "#A9C4A0"] },
};
