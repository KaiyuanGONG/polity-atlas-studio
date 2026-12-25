/* 纸的几何：一块纸是一个平面多边形，几块纸沿棱粘起来是一个立体。
   立体能沿棱剪开摊平（net），摊平的样子就是刀版图。 */
import { type V2, type V3, type Mat, type Rng, TAU, D2R, ap, add, sub, mulS, dot, cross, norm, mid, lerp, mul2, R as rot, I as id } from "./math";

export type Ctx = CanvasRenderingContext2D;
/** 花纹：原点在这块纸的左上角，y 向下，单位是纸的单位。P 是这块纸的外形 */
export type Paint = (x: Ctx, w: number, h: number, P: V2[], r: Rng, o: Record<string, unknown>) => void;
/** 画在花纹上面的零碎（窗格、字）。key 相同就当成同一种画面，共用一张 */
export interface Extra { key: string; draw: (x: Ctx, r: Rng, w: number, h: number) => void }
/** 夜里会亮的一块。k 是亮度 0…1 */
export interface Lit { P: V2[]; k: number }
export interface Ink { paint: Paint; o: Record<string, unknown>; w: number; h: number; P: V2[]; den: number; extra: Extra[]; lit: Lit[]; key: string; grain: number }
export interface Frame { o: V3; r: V3; up: V3; w: number; h: number }
export interface Face {
  i: number[]; p: V3[]; n: V3; m: string;
  fr?: Frame; ink?: Ink; extra?: Extra[]; lit?: Lit[];
  /** 换着用的几张花纹（大小必须一样），由节点的 skin 选 */
  skins?: Ink[];
  /** 摊开时翻过来也看得到印花 */
  two?: boolean;
}
export interface Hinge { i: number; par: number; a: V3; k: V3; phi: number; e: [number, number] }
export interface Solid {
  v: V3[]; f: Face[];
  net?: Hinge[]; tabs?: { f: number; p: V3[] }[];
  /** 折痕的白边。false 不画 */
  line?: boolean;
  /** 半透明的纸（玻璃、描图纸），0…1 */
  alpha?: number;
  /** 不投影子 */
  noCast?: boolean;
  /** 圆球：给出球心，按真的圆来上明暗，看不出棱 */
  round?: V3;
  /** 铺在最底下的大面，最后画，省得被盖住的地方白画 */
  ground?: boolean;
}

export const newell = (p: V3[]): V3 => { let x = 0, y = 0, z = 0; for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length]; x += (a[1] - b[1]) * (a[2] + b[2]); y += (a[2] - b[2]) * (a[0] + b[0]); z += (a[0] - b[0]) * (a[1] + b[1]); } return norm([x, y, z]); };

type FaceDef = [number[], string];
/** v 顶点，fs [[顶点序号], 纸色]。法线自动翻到朝外，只适用于凸体；keep 时照给的顺序 */
export const mesh = (v: V3[], fs: FaceDef[], keep = false): Solid => {
  const c = mid(v);
  return { v, f: fs.map(([i, m]) => { let p = i.map((k) => v[k]), n = newell(p); if (!keep && dot(n, sub(mid(p), c)) < 0) { i = [...i].reverse(); p = i.map((k) => v[k]); n = newell(p); } return { i, p, n, m }; }) };
};
/** 立柱：底面 pts=[x,z]，可收成 top。面的次序：0 底，1…n 侧面，n+1 顶 */
export const prism = (pts: V2[], y0: number, y1: number, m: string, o: { top?: V2[]; cap?: string; bot?: string; sides?: (string | undefined)[] } = {}): Solid => {
  const n = pts.length, t = o.top || pts, v: V3[] = [...pts.map((p): V3 => [p[0], y0, p[1]]), ...t.map((p): V3 => [p[0], y1, p[1]])];
  const fs: FaceDef[] = [[pts.map((_, i) => i), o.bot || m]];
  for (let i = 0; i < n; i++) { const j = (i + 1) % n; fs.push([[i, j, n + j, n + i], (o.sides && o.sides[i]) || m]); }
  fs.push([pts.map((_, i) => n + i), o.cap || m]);
  return mesh(v, fs);
};
/** 侧面次序：前（+z）、右（+x）、后、左 */
export const rect = (x0: number, x1: number, z0: number, z1: number): V2[] => [[x0, z1], [x1, z1], [x1, z0], [x0, z0]];
export const box = (x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, m: string, o?: Parameters<typeof prism>[4]) => prism(rect(x0, x1, z0, z1), y0, y1, m, o);
export const ngon = (cx: number, cz: number, r: number, n: number, a0 = 0): V2[] => Array.from({ length: n }, (_, i) => { const a = a0 + (i / n) * TAU; return [cx + Math.sin(a) * r, cz + Math.cos(a) * r]; });
/** 扇形或半圆的底面，a0…a1 是度数，0 朝前 */
export const sector = (r: number, a0: number, a1: number, n: number, r0 = 0): V2[] => { const o: V2[] = []; for (let i = 0; i <= n; i++) { const a = lerp(a0, a1, i / n) * D2R; o.push([Math.sin(a) * r, Math.cos(a) * r]); } if (r0 > 0) for (let i = n; i >= 0; i--) { const a = lerp(a0, a1, i / n) * D2R; o.push([Math.sin(a) * r0, Math.cos(a) * r0]); } return o; };
/** 人字屋顶或三角楣。axis 是屋脊的方向 */
export const gable = (x0: number, x1: number, y0: number, h: number, z0: number, z1: number, m: string, axis: "x" | "z" = "z", end = m): Solid => {
  const xm = (x0 + x1) / 2, zm = (z0 + z1) / 2;
  const v: V3[] = axis === "z" ? [[x0, y0, z1], [x1, y0, z1], [xm, y0 + h, z1], [x0, y0, z0], [x1, y0, z0], [xm, y0 + h, z0]] : [[x1, y0, z1], [x1, y0, z0], [x1, y0 + h, zm], [x0, y0, z1], [x0, y0, z0], [x0, y0 + h, zm]];
  return mesh(v, [[[0, 1, 4, 3], m], [[0, 1, 2], end], [[1, 4, 5, 2], m], [[4, 3, 5], end], [[3, 0, 2, 5], m]]);
};
/** 四坡屋顶：in 是屋脊两头收进来多少 */
export const hip = (x0: number, x1: number, y0: number, h: number, z0: number, z1: number, m: string, k = 0.5): Solid => { const w = x1 - x0, d = z1 - z0, s = (Math.min(w, d) / 2) * k; return prism(rect(x0, x1, z0, z1), y0, y0 + h, m, { top: rect(x0 + s, x1 - s, z0 + s, z1 - s) }); };
/** 单坡 */
export const shed = (x0: number, x1: number, y0: number, h: number, z0: number, z1: number, m: string, end = m): Solid => mesh([[x0, y0, z1], [x1, y0, z1], [x1, y0, z0], [x0, y0, z0], [x0, y0 + h, z0], [x1, y0 + h, z0]], [[[0, 1, 2, 3], end], [[0, 1, 5, 4], m], [[2, 3, 4, 5], end], [[1, 2, 5], end], [[3, 0, 4], end]]);

export const R4 = (x: number, y: number, w: number, h: number): V2[] => [[x, y], [x + w, y], [x + w, y + h], [x, y + h]];
export const circ = (x: number, y: number, r: number, n = 16): V2[] => Array.from({ length: n }, (_, i) => [x + Math.cos((i / n) * TAU) * r, y + Math.sin((i / n) * TAU) * r]);
export const arcP = (cx: number, cy: number, rx: number, ry: number, a0: number, a1: number, n = 10): V2[] => Array.from({ length: n + 1 }, (_, i) => { const a = lerp(a0, a1, i / n) * D2R; return [cx + Math.cos(a) * rx, cy + Math.sin(a) * ry]; });
export const archP = (x: number, y: number, w: number, h: number): V2[] => [[x, y], [x + w, y], ...arcP(x + w / 2, y + h - w / 2, w / 2, w / 2, 0, 180, 8)];

/** 一块纸自己的平面坐标：u 向右，v 向上（从外面看） */
export const frame = (f: Face): Frame => {
  if (f.fr) return f.fr;
  const up0: V3 = Math.abs(f.n[1]) > 0.97 ? [0, 0, -1] : [0, 1, 0], up = norm(sub(up0, mulS(f.n, dot(up0, f.n)))), r = cross(up, f.n), o = f.p[0];
  let a = 1e9, b = -1e9, c = 1e9, d = -1e9;
  for (const p of f.p) { const q = sub(p, o), x = dot(q, r), y = dot(q, up); a = Math.min(a, x); b = Math.max(b, x); c = Math.min(c, y); d = Math.max(d, y); }
  return (f.fr = { o: add(o, add(mulS(r, a), mulS(up, c))), r, up, w: b - a, h: d - c });
};

const pid = new WeakMap<object, number>(); let pn = 0;
const idOf = (f: object) => { let v = pid.get(f); if (v === undefined) { v = ++pn; pid.set(f, v); } return v; };
const outline = (f: Face): V2[] => { const q = frame(f); return f.p.map((p) => { const d = sub(p, q.o); return [dot(d, q.r), q.h - dot(d, q.up)]; }); };
/** den 是清晰度倍数：有小字的给大一点，大块底面给小一点。grain 是纸纹轻重 */
export interface InkOpt { den?: number; grain?: number }
export const makeInk = (f: Face, paint: Paint, o: Record<string, unknown> = {}, io: InkOpt = {}): Ink => {
  const q = frame(f), P = outline(f), extra = f.extra || [], lit = f.lit || [];
  return { paint, o, w: q.w, h: q.h, P, den: io.den ?? 1, grain: io.grain ?? 0.75, extra, lit, key: [idOf(paint), JSON.stringify(o), io.den ?? 1, io.grain ?? 0.75, P.map((p) => p.map((v) => Math.round(v * 40)).join()).join(";"), extra.map((e) => e.key).join("+"), JSON.stringify(lit)].join("|") };
};
/** 给一块纸印上花纹。先加窗、字（extra、lit），最后印 */
export const ink = (f: Face, paint: Paint, o?: Record<string, unknown>, io?: InkOpt): Face => { f.ink = makeInk(f, paint, o, io); return f; };
/** 还没印的侧面一律印 side，顶面印 cap */
export const skin = (M: Solid, side: Paint, cap: Paint = side, o?: Record<string, unknown>, io?: InkOpt): Solid => { M.f.forEach((f, i) => { if (!f.ink && i) ink(f, i === M.f.length - 1 ? cap : side, o, io); }); return M; };

/** 挪动、转动一个立体，花纹跟着走 */
export const moved = (M: Solid, m: Mat): Solid => ({ ...M, v: M.v.map((p) => ap(m, p)), f: M.f.map((f) => { const p = f.p.map((q) => ap(m, q)), g: Face = { ...f, p, n: newell(p) }; if (f.fr) { const o = ap(m, f.fr.o), r = sub(ap(m, add(f.fr.o, f.fr.r)), o), up = sub(ap(m, add(f.fr.o, f.fr.up)), o); g.fr = { ...f.fr, o, r, up }; } return g; }), net: undefined, tabs: undefined });

/** 刀版图：沿棱剪开。每块纸记住粘在谁身上、铰链在哪、展平要转多少 */
export const net = (M: Solid, via = 1): Solid => {
  if (M.net) return M;
  const f = M.f, n = f.length;
  const edge = (a: Face, b: Face): [number, number] | null => { for (let i = 0; i < a.i.length; i++) { const p = a.i[i], q = a.i[(i + 1) % a.i.length]; for (let j = 0; j < b.i.length; j++) if (b.i[j] === q && b.i[(j + 1) % b.i.length] === p) return [p, q]; } return null; };
  const par: number[] = f.map(() => -2); par[0] = -1; const order = [0];
  for (let i = 1; i < n; i++) if (edge(f[0], f[i])) { par[i] = 0; order.push(i); }
  let left = f.map((_, i) => i).filter((i) => par[i] === -2);
  while (left.length) {
    let ok = false;
    for (const i of left) { const c = [via, ...order].find((k) => k > 0 && k < n && par[k] !== -2 && edge(f[k], f[i])); if (c !== undefined) { par[i] = c; order.push(i); ok = true; } }
    left = left.filter((i) => par[i] === -2); if (!ok) break;
  }
  M.net = order.map((i): Hinge => {
    if (par[i] < 0) return { i, par: -1, a: [0, 0, 0], k: [0, 1, 0], phi: 0, e: [0, 0] };
    const e = edge(f[par[i]], f[i])!, A = M.v[e[0]], k = norm(sub(M.v[e[1]], A)), n0 = f[i].n, n1 = f[par[i]].n;
    return { i, par: par[i], a: A, k, phi: Math.atan2(dot(cross(n0, n1), k), dot(n0, n1)), e };
  });
  const key = (a: number, b: number) => (a < b ? a * 4096 + b : b * 4096 + a), done = new Set(M.net.filter((q) => q.par >= 0).map((q) => key(q.e[0], q.e[1])));
  M.tabs = [];
  f.forEach((g, i) => { if (i) g.i.forEach((a, k) => {
    const b = g.i[(k + 1) % g.i.length]; if (done.has(key(a, b))) return; done.add(key(a, b));
    const A = M.v[a], B = M.v[b], d = sub(B, A), L = Math.hypot(...d); if (L < 0.7) return;
    const out = mulS(norm(cross(d, g.n)), Math.min(0.45, L * 0.3)), s = mulS(norm(d), Math.min(0.35, L * 0.22));
    M.tabs!.push({ f: i, p: [A, B, add(sub(B, s), out), add(add(A, s), out)] });
  }); });
  return M;
};

/** 立着的纸片（人、牌子、票）：P 是外形 [x,y]，有正反两面和一点厚度。z 是厚度 */
export const card = (P: V2[], m: string, front: [Paint, Record<string, unknown>?, InkOpt?], back?: [Paint, Record<string, unknown>?, InkOpt?] | null, z = 0.07): Solid => {
  if (newell(P.map(([a, b]): V3 => [a, b, 0]))[2] < 0) P = [...P].reverse();
  const n = P.length, v: V3[] = [...P.map(([a, b]): V3 => [a, b, 0]), ...P.map(([a, b]): V3 => [a, b, -z])], q = P.map((_, i) => i);
  const M = mesh(v, [[q, m], [q.map((i) => n + i).reverse(), m]], true);
  ink(M.f[0], ...front); if (back !== null) ink(M.f[1], ...(back || front));
  if (z > 0) for (let i = 0; i < n; i++) { const j = (i + 1) % n, ids = [j, i, n + i, n + j], p = ids.map((k) => v[k]); M.f.push({ i: ids, p, n: newell(p), m: "core" }); }
  return M;
};
/** 一根杆子 */
export const rod = (a: V3, b: V3, w: number, m: string, n = 6): Solid => {
  const d = norm(sub(b, a)), u = norm(cross(d, Math.abs(d[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0])), v = cross(d, u), r = w / 2;
  const c = (p: V3): V3[] => Array.from({ length: n }, (_, i) => { const t = (i / n) * TAU; return add(p, add(mulS(u, Math.cos(t) * r), mulS(v, Math.sin(t) * r))); });
  const V = [...c(a), ...c(b)], fs: FaceDef[] = [[Array.from({ length: n }, (_, i) => i), m], [Array.from({ length: n }, (_, i) => n + i), m]];
  for (let i = 0; i < n; i++) { const j = (i + 1) % n; fs.push([[i, j, n + j, n + i], m]); }
  const M = mesh(V, fs); M.line = false; return M;
};
/** 沿折线走的管子，拐角磨圆 */
export const pipe = (P: V3[], r: number, m: string, o: { bend?: number; n?: number; alpha?: number } = {}): Solid => {
  const b = o.bend ?? 0.7, n = o.n ?? 8, Q: V3[] = [];
  P.forEach((p, i) => { if (!i || i === P.length - 1) { Q.push(p); return; } const a = add(p, mulS(norm(sub(P[i - 1], p)), b)), c = add(p, mulS(norm(sub(P[i + 1], p)), b)); for (let k = 0; k <= 6; k++) { const t = k / 6, u = 1 - t; Q.push([0, 1, 2].map((e) => u * u * a[e] + 2 * u * t * p[e] + t * t * c[e]) as V3); } });
  const v: V3[] = [], f: Face[] = []; let u: V3 = [0, 0, 0];
  Q.forEach((p, i) => { const d = norm(sub(Q[Math.min(Q.length - 1, i + 1)], Q[Math.max(0, i - 1)])); if (!i) u = norm(cross(d, Math.abs(d[1]) > 0.9 ? [0, 0, 1] : [0, 1, 0])); u = norm(sub(u, mulS(d, dot(u, d)))); const w = cross(d, u); for (let k = 0; k < n; k++) { const t = (k / n) * TAU; v.push(add(p, add(mulS(u, Math.cos(t) * r), mulS(w, Math.sin(t) * r)))); } });
  for (let i = 0; i < Q.length - 1; i++) for (let k = 0; k < n; k++) { const j = (k + 1) % n, ids = [i * n + k, i * n + j, (i + 1) * n + j, (i + 1) * n + k], p = ids.map((q) => v[q]); let N = newell(p); if (dot(N, sub(mid(p), Q[i])) < 0) { ids.reverse(); p.reverse(); N = newell(p); } f.push({ i: ids, p, n: N, m }); }
  return { v, f, line: false, alpha: o.alpha };
};
/** 球：经纬面，每面一个明暗 */
/** facet 留着棱，像折出来的纸球 */
export const ball = (c: V3, r: number, m: string, nu = 18, nv = 10, facet = false): Solid => {
  const v: V3[] = [], fs: FaceDef[] = [];
  for (let j = 0; j <= nv; j++) { const b = (j / nv) * Math.PI; for (let i = 0; i < nu; i++) { const a = (i / nu) * TAU; v.push([c[0] + Math.sin(b) * Math.sin(a) * r, c[1] + Math.cos(b) * r, c[2] + Math.sin(b) * Math.cos(a) * r]); } }
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const k = (i + 1) % nu, q = [j * nu + i, j * nu + k, (j + 1) * nu + k, (j + 1) * nu + i]; fs.push([j === 0 ? [q[0], q[2], q[3]] : j === nv - 1 ? [q[0], q[1], q[2]] : q, m]); }
  const M = mesh(v, fs); M.line = false; if (!facet) M.round = c; return M;
};

/** 剪耳朵法：把平面多边形切成三角形（人和名牌的外形不是凸的） */
export const triangulate = (p: V3[], n: V3): number[] => {
  const N = p.length; if (N === 3) return [0, 1, 2]; if (N === 4) return [0, 1, 2, 0, 2, 3];
  const a = Math.abs(n[0]) > Math.abs(n[1]) && Math.abs(n[0]) > Math.abs(n[2]) ? 0 : Math.abs(n[1]) > Math.abs(n[2]) ? 1 : 2, U = (a + 1) % 3, W = (a + 2) % 3, sg = n[a] > 0 ? 1 : -1;
  const q = p.map((v): V2 => [v[U], v[W] * sg]), area = (i: number, j: number, k: number) => (q[j][0] - q[i][0]) * (q[k][1] - q[i][1]) - (q[j][1] - q[i][1]) * (q[k][0] - q[i][0]);
  const L = Array.from({ length: N }, (_, i) => i), out: number[] = []; let g = 0;
  while (L.length > 3 && g++ < 4000) {
    let cut = -1;
    for (let i = 0; i < L.length; i++) {
      const A = L[(i + L.length - 1) % L.length], B = L[i], C = L[(i + 1) % L.length]; if (area(A, B, C) <= 1e-9) continue;
      if (L.some((k) => k !== A && k !== B && k !== C && area(A, B, k) > -1e-9 && area(B, C, k) > -1e-9 && area(C, A, k) > -1e-9)) continue;
      cut = i; out.push(A, B, C); break;
    }
    if (cut < 0) cut = 0, out.push(L[L.length - 1], L[0], L[1]);
    L.splice(cut, 1);
  }
  out.push(L[0], L[1], L[2]); return out;
};
/** 摊平以后占多大：[x0, x1, z0, z1]，相对底面 */
export const netBox = (M: Solid): [number, number, number, number] => { const ms = flatMats(M), b: [number, number, number, number] = [1e9, -1e9, 1e9, -1e9]; const put = (p: V3) => { b[0] = Math.min(b[0], p[0]); b[1] = Math.max(b[1], p[0]); b[2] = Math.min(b[2], p[2]); b[3] = Math.max(b[3], p[2]); }; M.f.forEach((f, i) => f.p.forEach((p) => put(ap(ms[i], p)))); M.tabs?.forEach((t) => t.p.forEach((p) => put(ap(ms[t.f], p)))); return b; };
/** 每块纸摊平到底面所在平面的矩阵。u 是摊开几成 */
export const flatMats = (M: Solid, u = 1): Mat[] => { net(M); const ms: Mat[] = []; for (const h of M.net!) ms[h.i] = h.par < 0 ? id() : mul2(ms[h.par], rot(h.k, h.phi * u, h.a)); M.f.forEach((_, i) => (ms[i] ||= id())); return ms; };
