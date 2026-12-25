/* 花纹画法：直线笔、排线、晕染、纸斑，和印在各种面上的图样。
   坐标是纸的单位，原点在左上，y 向下；同一个种子每次画出来一样。 */
import { type Ctx, type Paint, R4, arcP, circ } from "../engine/geom";
import { type Rng, type V2, TAU, clamp, hash, lerp, mix, rgba } from "../engine/math";

export const INK = "#2A3040", WHITE = "#FAF7EF";

/* ── 笔 ── */
export const ln = (x: Ctx, a: V2, b: V2, w = 0.03, al = 0.6, c = INK) => { x.beginPath(); x.moveTo(a[0], a[1]); x.lineTo(b[0], b[1]); x.strokeStyle = rgba(c, al); x.lineWidth = w; x.lineCap = "butt"; x.stroke(); };
export const pl = (x: Ctx, P: V2[], w = 0.03, al = 0.6, c = INK, close = true) => { x.beginPath(); P.forEach((p, i) => (i ? x.lineTo(p[0], p[1]) : x.moveTo(p[0], p[1]))); if (close) x.closePath(); x.strokeStyle = rgba(c, al); x.lineWidth = w; x.lineJoin = "miter"; x.stroke(); };
export const dot = (x: Ctx, X: number, Y: number, R: number, c: string, al = 1) => { x.beginPath(); x.arc(X, Y, R, 0, TAU); const g = x.globalAlpha; x.globalAlpha = g * al; x.fillStyle = c; x.fill(); x.globalAlpha = g; };
export const ring = (x: Ctx, X: number, Y: number, R: number, w: number, c = INK, al = 1) => { x.beginPath(); x.arc(X, Y, R, 0, TAU); x.strokeStyle = rgba(c, al); x.lineWidth = w; x.stroke(); };
export const fillP = (x: Ctx, P: V2[], c: string, a = 1) => { x.beginPath(); P.forEach((p, i) => (i ? x.lineTo(p[0], p[1]) : x.moveTo(p[0], p[1]))); x.closePath(); x.fillStyle = c; const g = x.globalAlpha; x.globalAlpha = g * a; x.fill(); x.globalAlpha = g; };
export const rf = (x: Ctx, c: string, a: number, X: number, Y: number, W: number, H: number) => { const g = x.globalAlpha; x.globalAlpha = g * a; x.fillStyle = c; x.fillRect(X, Y, W, H); x.globalAlpha = g; };
/** 毛笔似的一笔：两头细，中间粗，边上有一点抖 */
export const brush = (x: Ctx, P: V2[], w: number, o: { a?: number; c?: string; t0?: number; t1?: number; s?: number } = {}) => {
  const n = P.length; if (n < 2) return; const a: V2[] = [], b: V2[] = [], t0 = o.t0 ?? 0.7, t1 = o.t1 ?? 0.35, sd = o.s ?? 1.7;
  for (let i = 0; i < n; i++) { const p = P[Math.max(0, i - 1)], q = P[Math.min(n - 1, i + 1)], l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1, u = i / (n - 1), k = (u < 0.3 ? lerp(t0, 1, u / 0.3) : u > 0.6 ? lerp(1, t1, (u - 0.6) / 0.4) : 1) * (0.88 + 0.16 * Math.sin(i * 1.9 + sd * 7)), h = (w / 2) * k, nx = -(q[1] - p[1]) / l, ny = (q[0] - p[0]) / l; a.push([P[i][0] + nx * h, P[i][1] + ny * h]); b.push([P[i][0] - nx * h, P[i][1] - ny * h]); }
  fillP(x, [...a, ...b.reverse()], o.c || INK, o.a ?? 0.85);
};
/** 手画的一段直线 */
export const stroke = (x: Ctx, r: Rng, a: V2, b: V2, w: number, o: { a?: number; c?: string; j?: number; t0?: number; t1?: number } = {}) => { const L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(3, Math.min(9, Math.ceil(L / 0.5) + 1)), j = o.j ?? 0.018, P: V2[] = []; for (let i = 0; i < n; i++) { const u = i / (n - 1), e = i && i < n - 1 ? 1 : 0.4; P.push([lerp(a[0], b[0], u) + (r() - 0.5) * j * e, lerp(a[1], b[1], u) + (r() - 0.5) * j * e]); } brush(x, P, w, { ...o, s: r() * 9 }); };
/** 把几个点连成圆滑的曲线 */
export const spline = (Q: V2[], n = 6, close = false): V2[] => { const o: V2[] = [], L = Q.length, g = (i: number) => (close ? Q[(i + L) % L] : Q[clamp(i, 0, L - 1)]); for (let i = 0; i < (close ? L : L - 1); i++) { const a = g(i - 1), b = g(i), c = g(i + 1), d = g(i + 2); for (let k = 0; k < n; k++) { const t = k / n, t2 = t * t, t3 = t2 * t; o.push([0, 1].map((e) => 0.5 * (2 * b[e] + (c[e] - a[e]) * t + (2 * a[e] - 5 * b[e] + 4 * c[e] - d[e]) * t2 + (3 * b[e] - a[e] - 3 * c[e] + d[e]) * t3)) as V2); } } if (!close) o.push(Q[L - 1]); return o; };
export const inset = (P: V2[], d: number): V2[] => { const c = P.reduce((s, p) => [s[0] + p[0] / P.length, s[1] + p[1] / P.length], [0, 0]); return P.map((p) => { const l = Math.hypot(p[0] - c[0], p[1] - c[1]) || 1, k = Math.max(0.3, 1 - (d * 1.35) / l); return [lerp(c[0], p[0], k), lerp(c[1], p[1], k)]; }); };

/* ── 面上的处理 ── */
/** 从上到下的晕染 */
export const washV = (x: Ctx, w: number, h: number, c: string, a0: number, a1: number) => { const g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, rgba(c, a0)); g.addColorStop(1, rgba(c, a1)); x.fillStyle = g; x.fillRect(0, 0, w, h); };
/** 斜排线：练习本上最常见的那种暗面。d 是方向 */
export const hatch = (x: Ctx, w: number, h: number, gap = 0.16, al = 0.2, d = 1) => { x.beginPath(); for (let a = -h; a < w; a += gap) { x.moveTo(a, d > 0 ? h : 0); x.lineTo(a + h, d > 0 ? 0 : h); } x.strokeStyle = rgba(INK, al); x.lineWidth = 0.02; x.stroke(); };
/** 离折痕一点点的细框，两端出头：直线笔画的 */
export const rule = (x: Ctx, P: V2[], d = 0.09, w = 0.026, al = 0.55) => { const Q = inset(P, d); for (let i = 0; i < Q.length; i++) { const p = Q[i], q = Q[(i + 1) % Q.length], l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1, e = Math.min(0.06, l * 0.1), ux = ((q[0] - p[0]) / l) * e, uy = ((q[1] - p[1]) / l) * e; if (l > 0.12) ln(x, [p[0] - ux, p[1] - uy], [q[0] + ux, q[1] + uy], w, al); } };
/** 手画的内框线 */
export const edge = (x: Ctx, r: Rng, P: V2[], w = 0.05, a = 0.8, d = 0.055) => { const Q = inset(P, d); for (let i = 0; i < Q.length; i++) { const p = Q[i], q = Q[(i + 1) % Q.length]; if (Math.hypot(p[0] - q[0], p[1] - q[1]) >= 0.08) stroke(x, r, p, q, w, { a, t0: 0.9, t1: 0.55 }); } };
/** 纸斑 */
export const speck = (x: Ctx, r: Rng, w: number, h: number, k = 1) => { const n = Math.min(60, Math.round(w * h * 4 * k)); for (let i = 0; i < n; i++) dot(x, r() * w, r() * h, 0.008 + r() * 0.012, r() < 0.5 ? "#3A4254" : "#FFFFFF", 0.35); };
/** 旧：水渍、晕染 */
export const age = (x: Ctx, r: Rng, w: number, h: number, k = 1) => { const n = Math.min(7, 1 + Math.round((w * h) / 5)); for (let i = 0; i < n; i++) { const X = r() * w, Y = r() * h, R = 0.25 + r() * Math.min(1.6, Math.max(w, h) * 0.35), g = x.createRadialGradient(X, Y, 0, X, Y, R), c = r() < 0.6 ? "110,76,36" : "255,246,220"; g.addColorStop(0, `rgba(${c},${0.13 * k})`); g.addColorStop(0.75, `rgba(${c},${0.1 * k})`); g.addColorStop(1, `rgba(${c},0)`); x.fillStyle = g; x.fillRect(X - R, Y - R, R * 2, R * 2); } };

/* ── 图样。每个都能直接印在一块纸上：ink(面, 图样, 参数) ── */
const num = (o: Record<string, unknown>, k: string, d: number) => (typeof o[k] === "number" ? (o[k] as number) : d);
export const PT = {
  /** 素面，一圈细框 */
  plain: ((x, w, h, P, r) => { speck(x, r, w, h); rule(x, P); }) as Paint,
  /** 素面，没有框 */
  bare: ((x, w, h, _P, r) => { speck(x, r, w, h); }) as Paint,
  /** 清水板墙：分缝和小孔 */
  wall: ((x, w, h, P, r) => { speck(x, r, w, h, 1.4); washV(x, w, h, "#4C5670", 0, 0.12); const nx = Math.max(1, Math.round(w / 1.25)), ny = Math.max(1, Math.round(h / 0.95)); for (let i = 1; i < nx; i++) ln(x, [(w * i) / nx, 0], [(w * i) / nx, h], 0.022, 0.4); for (let j = 1; j < ny; j++) ln(x, [0, (h * j) / ny], [w, (h * j) / ny], 0.022, 0.4); for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) for (const [a, b] of [[0.16, 0.2], [0.84, 0.2], [0.16, 0.8], [0.84, 0.8]]) dot(x, ((i + a) * w) / nx, ((j + b) * h) / ny, 0.028, INK, 0.32); rule(x, P, 0.05, 0.03, 0.6); }) as Paint,
  /** 石墙：错缝的石块。s 是一皮的高 */
  stone: ((x, w, h, P, r, o) => { speck(x, r, w, h, 1.2); washV(x, w, h, "#5A4E44", 0, 0.12); const s = num(o, "s", 0.42), n = Math.max(1, Math.round(h / s)), st = h / n; for (let j = 0; j < n; j++) { const y = j * st; if (j) ln(x, [0, y], [w, y], 0.022, 0.42); for (let a = (j % 2 ? 0.45 : 0.9) * s * 2; a < w; a += s * 2) { ln(x, [a, y], [a, y + st], 0.02, 0.38); if (r() < 0.16) rf(x, INK, 0.07, a, y, s * 2, st); } } rule(x, P, 0.05, 0.03, 0.6); }) as Paint,
  /** 砖墙 */
  brick: ((x, w, h, P, r) => { speck(x, r, w, h); const s = 0.2, n = Math.max(1, Math.round(h / s)), st = h / n; for (let j = 0; j < n; j++) { if (j) ln(x, [0, j * st], [w, j * st], 0.016, 0.34); for (let a = j % 2 ? 0.2 : 0; a < w; a += 0.42) { if (r() < 0.8) ln(x, [a, j * st], [a, (j + 1) * st], 0.014, 0.3); if (r() < 0.12) rf(x, INK, 0.09, a, j * st, 0.42, st); } } rule(x, P, 0.05, 0.026, 0.55); }) as Paint,
  /** 木板：竖缝和木纹 */
  wood: ((x, w, h, P, r) => { speck(x, r, w, h, 0.6); const n = Math.max(1, Math.round(w / 0.42)); for (let i = 0; i < n; i++) { const a = (w * i) / n; if (i) ln(x, [a, 0], [a, h], 0.026, 0.5); for (let k = 0; k < 2; k++) { const q = a + (0.2 + r() * 0.6) * (w / n), y = r() * h * 0.5; ln(x, [q, y], [q, y + h * (0.2 + r() * 0.3)], 0.012, 0.28); } } rule(x, P, 0.04, 0.026, 0.5); }) as Paint,
  /** 方格地面 */
  floor: ((x, w, h, P, r) => { speck(x, r, w, h); const n = Math.max(1, Math.round(w / 0.8)), m = Math.max(1, Math.round(h / 0.8)); for (let i = 1; i < n; i++) ln(x, [(w * i) / n, 0], [(w * i) / n, h], 0.018, 0.26); for (let i = 1; i < m; i++) ln(x, [0, (h * i) / m], [w, (h * i) / m], 0.018, 0.26); rule(x, P, 0.1, 0.03, 0.55); }) as Paint,
  /** 折板：顺着坡的细线，靠一侧密 */
  fold: ((x, w, h, P, r, o) => { speck(x, r, w, h, 0.6); const v = w < h, n = 7; for (let i = 1; i < n; i++) { const u = Math.pow(i / n, 1.5) * (v ? w : h); if (v) { const a = o.d ? w - u : u; ln(x, [a, 0], [a, h], 0.018, 0.3); } else ln(x, [0, u], [w, u], 0.018, 0.3); } rule(x, P, 0.05, 0.024, 0.5); }) as Paint,
  /** 瓦：一排排错开的小弧。s 是一皮的高 */
  tile: ((x, w, h, P, r, o) => { speck(x, r, w, h, 0.5); const s = num(o, "s", 0.3), n = Math.max(1, Math.round(h / s)), st = h / n, q = s * 1.05; for (let j = 0; j < n; j++) { ln(x, [0, j * st], [w, j * st], 0.018, 0.34); x.beginPath(); for (let a = j % 2 ? -q / 2 : 0; a < w; a += q) { x.moveTo(a, j * st); x.quadraticCurveTo(a + q / 2, (j + 1) * st + st * 0.35, a + q, j * st); } x.strokeStyle = rgba(INK, 0.32); x.lineWidth = 0.018; x.stroke(); for (let a = 0; a < w; a += q) if (r() < 0.12) rf(x, INK, 0.08, a, j * st, q, st); } rule(x, P, 0.04, 0.024, 0.5); }) as Paint,
  /** 金属屋面：直立锁边 */
  seam: ((x, w, h, P, r) => { speck(x, r, w, h, 0.5); washV(x, w, h, "#1C2333", 0.02, 0.12); const n = Math.max(2, Math.round(w / 0.42)); for (let i = 1; i < n; i++) { ln(x, [(w * i) / n, 0], [(w * i) / n, h], 0.03, 0.42); ln(x, [(w * i) / n + 0.03, 0], [(w * i) / n + 0.03, h], 0.014, 0.5, "#FFFFFF"); } rule(x, P, 0.05, 0.026, 0.5); }) as Paint,
  hatch: ((x, w, h, P, r, o) => { speck(x, r, w, h); hatch(x, w, h, num(o, "g", 0.17), num(o, "a", 0.22), num(o, "d", 1)); rule(x, P, 0.05, 0.03, 0.6); }) as Paint,
  band: ((x, w, h, P, r, o) => { speck(x, r, w, h); const n = num(o, "n", 4); for (let i = 1; i < n; i++) ln(x, [0, (h * i) / n], [w, (h * i) / n], 0.03, 0.4); rule(x, P, 0.04, 0.026, 0.5); }) as Paint,
  /** 台阶：横线，踏步的影子 */
  steps: ((x, w, h, _P, r, o) => { speck(x, r, w, h); const n = num(o, "n", 5); for (let i = 0; i < n; i++) { rf(x, INK, 0.12, 0, (h * i) / n, w, h / n / 3); ln(x, [0, (h * i) / n], [w, (h * i) / n], 0.026, 0.55); } }) as Paint,
  /** 水：短短的横波纹 */
  water: ((x, w, h, _P, r) => { const n = Math.min(260, Math.round(w * h * 3)); for (let i = 0; i < n; i++) { const a = r() * w, b = r() * h, l = 0.2 + r() * 0.5; x.beginPath(); x.moveTo(a, b); x.quadraticCurveTo(a + l * 0.25, b - 0.05, a + l * 0.5, b); x.quadraticCurveTo(a + l * 0.75, b + 0.05, a + l, b); x.strokeStyle = rgba(r() < 0.5 ? "#FFFFFF" : INK, 0.32); x.lineWidth = 0.022; x.stroke(); } }) as Paint,
  /** 草地或铺地：散点短划 */
  lawn: ((x, w, h, _P, r) => { speck(x, r, w, h, 2); const n = Math.min(200, Math.round(w * h * 3)); for (let i = 0; i < n; i++) { const a = r() * w, b = r() * h; ln(x, [a, b], [a + 0.03, b - 0.08], 0.016, 0.35); } }) as Paint,
  /** 还没核实：虚线刀口，不印别的 */
  blank: ((x, _w, _h, P, r) => { speck(x, r, _w, _h, 0.5); x.setLineDash([0.16, 0.11]); pl(x, inset(P, 0.12), 0.034, 0.6); x.setLineDash([]); }) as Paint,
  /** 票箱的顶：一道口 */
  slot: ((x, w, h, P, r) => { speck(x, r, w, h); rf(x, "#20283A", 0.95, w * 0.16, h / 2 - 0.05, w * 0.68, 0.1); rule(x, P, 0.06, 0.026, 0.5); }) as Paint,
  /** 一叠纸的边 */
  sheets: ((x, w, h, P, r) => { speck(x, r, w, h, 0.4); const n = Math.max(3, Math.round(h / 0.055)); for (let i = 1; i < n; i++) ln(x, [0, (h * i) / n], [w, (h * i) / n + (r() - 0.5) * 0.01], 0.01, 0.35); rule(x, P, 0.02, 0.02, 0.4); }) as Paint,
};

/** 纸人的几种头发和衣服颜色 */
export const HAIR = ["#4B4148", "#6B5A52", "#8D8A8C", "#3A4152", "#7A6358", "#A59A90"], COAT = ["#A599B9", "#CD9383", "#8399AB", "#96A89A", "#ADACAA", "#A87F9A", "#C9AA6E", "#7C8AA0"];
/** 头：一半亮一半暗的圆，头发是切下来的一块弧。没有五官 */
export const head = (x: Ctx, X: number, Y: number, R: number, k: number, back = false) => {
  x.save(); x.beginPath(); x.arc(X, Y, R, 0, TAU); x.clip(); rf(x, "#EFE2D2", 1, X - R, Y - R, R * 2, R * 2); rf(x, "#B9A79C", 0.55, X, Y - R, R, R * 2); x.fillStyle = HAIR[k % 6];
  if (back) x.fillRect(X - R, Y - R, R * 2, R * 1.62); else { const a = [-0.5, 0.42, -0.2, 0.15, -0.36, 0.3][k % 6]; x.translate(X, Y); x.rotate(a); x.fillRect(-R * 1.5, -R * 1.5, R * 3, R * [1.02, 0.94, 1.1, 0.98, 1.06, 0.9][k % 6]); if (k % 3 === 0) x.fillRect(R * 0.62, -R, R, R * 1.7); }
  x.restore();
  ring(x, X, Y, R * 0.97, R * 0.07, INK, 0.6);
};
export const shadeOf = (c: string, k = 0.38) => mix(c, "#1C2333", k), lightOf = (c: string, k = 0.28) => mix(c, "#FFFFFF", k);
export { R4, arcP, circ, hash };
