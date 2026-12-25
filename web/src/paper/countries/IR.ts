/* 伊朗。一眼要看出的一点：同一只投票箱引出两条轨。
   右边靛蓝的一条，先穿过宪法监护委员会的门，再到总统楼；左边灰紫的一条，经专家会议到最高领袖。最后任职令从领袖厅滑来，两条线在总统楼前碰头。
   拉杆旁边的摇臂和它平行，带着地上的方轴，方轴带平放的齿轮，齿轮扣着轨道里的链板，链板驮着名牌走。
   链板上有两只带缺口的推块：头一只顶在门洞的横杆上，后一只顶在“过半”线那头的爪子上。横杆抬起、线收走，链板才走得动。
   所有位置都按全景的“右、前”来写（F 是转正了的一层）。 */
import {
  type Kit, type Node, type Paint, type Solid, type V2, type V3, D2R, FACE, INK, MINI, PT, R4, RX, RY, RZ, S, S3, T, at, ball, ballot, box, card, circ, clamp, columns, crowd, easeIn, easeInOut, easeOut, figure, gable, ink, inv, lamp, lawcourt, lerp, lerp3, lever, moved, mul, nameplate, ngon,
  paint, palette, pavilion, prism, rod, sector, skin, steps, strip, strut, thin, tree, turntable, windows, aim, words,
} from "../kit";
import { type Built, type PaperData, type PaperModel, type Show } from "../play/types";

const { ln, pl, rf, fillP, speck, rule, dot, ring, spline } = paint;
const bare = (M: Solid) => skin(M, PT.bare);
/** 平时盖在里面的大面印得粗一点，省显存 */
const coarse = (M: Solid, den: number, ...ix: number[]) => { (ix.length ? ix : [M.f.length - 1]).forEach((i) => { const f = M.f[i]; if (f.ink) ink(f, f.ink.paint, f.ink.o, { den }); }); return M; };
const face = (deg: number) => RY(deg * D2R);

/* ───────── 尺寸和位置 ───────── */
/** 议会、门楼、总统楼、专家会议、领袖厅 */
const AS: V2 = [-0.4, 0.6], G: V2 = [3.3, 5.0], GT = -40, PR: V2 = [8.45, -1.3], PT0 = -8, EX: V2 = [-7.05, 3.85], LD: V2 = [0, -7.95], BX: V2 = [-1.35, 9];
/** 门楼自己的坐标换成全景的 */
const gp = (x: number, z: number): V2 => [G[0] + x * Math.cos(GT * D2R) + z * Math.sin(GT * D2R), G[1] - x * Math.sin(GT * D2R) + z * Math.cos(GT * D2R)];
/** 门洞高、门楼楼面；链板面的高；名牌缩多少 */
const DH = 1.46, GY = 1.62, CH = 0.17, PS = 0.42;
/** 总统楼前的四个位置，和计票条后面那根线的高 */
const RW: V2 = [5.95, 2.45], RD: V2 = [Math.cos(8 * D2R), Math.sin(8 * D2R)], GAP = 1.02, HL = 2.46, slot = (j: number, back = 0): V2 => [RW[0] + RD[0] * GAP * j + RD[1] * back, RW[1] + RD[1] * GAP * j - RD[0] * back];
/** 五块名牌里哪一块没确认；四个位置首轮和决选的票柱多高（示意）；哪个位置当选 */
const OUT = 3, WIN = 2, R1 = [1.6, 1.15, 1.76, 1.32], R2 = [1.35, 0, 1.84, 0], SLOT_Y = 1.84;
const LV: V2 = [Math.sin((71 - FACE) * D2R) * 9.7, Math.cos((71 - FACE) * D2R) * 9.7], LD_: V2 = [Math.sin((71 - FACE) * D2R), Math.cos((71 - FACE) * D2R)], ARM = 1.5;
/** 摇臂的轴：在拉杆左前方，和拉杆平行 */
const CR: V2 = [LV[0] - LD_[1] * 2.1, LV[1] + LD_[0] * 2.1];

/* ───────── 轨道 ───────── */
class Track {
  P: V2[]; L = [0];
  constructor(Q: V2[], n = 4) { this.P = spline(Q, n); for (let i = 1; i < this.P.length; i++) this.L[i] = this.L[i - 1] + Math.hypot(this.P[i][0] - this.P[i - 1][0], this.P[i][1] - this.P[i - 1][1]); }
  get len() { return this.L[this.L.length - 1]; }
  /** 走了 s 远：在哪，朝哪（a 是把 +x 转到前进方向的角） */
  at(s: number): { x: number; z: number; a: number } { const L = this.L, P = this.P; let i = 1; while (i < P.length - 1 && L[i] < s) i++; const u = inv(L[i - 1], L[i], s), a = P[i - 1], b = P[i]; return { x: lerp(a[0], b[0], u), z: lerp(a[1], b[1], u), a: Math.atan2(a[1] - b[1], b[0] - a[0]) }; }
  near(q: V2) { let b = 0, d = 1e9; for (let i = 0; i <= 400; i++) { const s = (this.len * i) / 400, p = this.at(s), e = Math.hypot(p.x - q[0], p.z - q[1]); if (e < d) { d = e; b = s; } } return b; }
  /** 沿轨铺一条：离中线 off，半宽 w。一段一块 */
  bed(w: number, y0: number, y1: number, m: string, off = 0): Solid[] {
    const P = this.P, N = P.map((_, i): V2 => { const a = P[Math.max(0, i - 1)], b = P[Math.min(P.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]); return [-(b[1] - a[1]) / l, (b[0] - a[0]) / l]; }), q = (i: number, d: number): V2 => [P[i][0] + N[i][0] * d, P[i][1] + N[i][1] * d];
    return P.slice(1).map((_, i) => thin(prism([q(i, off + w), q(i + 1, off + w), q(i + 1, off - w), q(i, off - w)], y0, y1, m)));
  }
}
const RIGHT = new Track([[-0.7, 8.95], gp(0, 4.6), gp(0, 3.1), gp(0, 1.6), gp(0, 0), gp(0, -1.05), [4.65, 3.2], [5.35, 2.55]]);
const LEFT1 = new Track([[-1.95, 8.8], [-3.1, 7.9], [-4.2, 6.8], [-5.2, 5.75], [-6.1, 5.1]]), LEFT2 = new Track([[-5.6, 2.75], [-4.95, 1.6], [-4.85, -0.2], [-4.85, -1.9], [-4.4, -3.8], [-3.4, -5.3], [-2.3, -6.1], [-1.2, -6.4]]);
const DECREE = new Track([[1.2, -6.4], [2.4, -6.1], [3.8, -5.3], [4.95, -3.9], [5.5, -2.2], [5.6, -0.6], [5.85, 0.75]]);
/* 链板：每块隔 PI 远。SG 是横杆那里，SE 是链板的尽头。X1 到门口走多远，X2 过门走多远，X3 投票时走多远 */
const PI = 0.42, SG = RIGHT.near(gp(0, 0.86)), SE = RIGHT.len, X1 = 1.3, X2 = 7.2, X3 = 0.55, q0 = (i: number) => SG - 0.88 - 0.66 * i, BLOCK = q0(4) - 0.9;
const RG = (10 * PI) / (2 * Math.PI), GC = gp(0.33 + RG, 2.95), GS = RIGHT.near(gp(0, 2.95));
const travel = (v: number) => -X1 + X1 * inv(0.015, 0.16, v) + X2 * inv(0.175, 0.32, v) + X3 * inv(0.33, 0.5, v) + 1.2 * inv(0.51, 0.66, v);

/* ───────── 台面：人字铺的砖 ───────── */
const ground = (k: Kit) => turntable(k, {
  m: "table", rim: "base", band: "#A9714B", marks: [{ c: "#A9714B", shape: "tri" }, { c: "#35557A", shape: "bar" }, { c: "#D8B25E", shape: "tri" }, { c: "#7D7391", shape: "bar" }],
  draw: (x, r) => {
    x.save(); x.beginPath(); x.arc(0, 0, 10.25, 0, 7); x.clip(); x.rotate(-FACE * D2R); const w = 0.52, n = 21; x.strokeStyle = "rgba(96,78,52,.34)"; x.lineWidth = 0.022;
    for (let i = -n; i < n; i++) for (let j = -n; j < n; j++) { const c = (((i - j) % 4) + 4) % 4; if (c !== 0 && c !== 2) continue; const b = c ? [i, j - 1, 1, 2] : [i, j, 2, 1]; if (Math.hypot(i, j) * w > 11.5) continue; if (r() < 0.3) { x.fillStyle = r() < 0.5 ? "rgba(169,113,75,.13)" : "rgba(207,195,172,.42)"; x.fillRect(b[0] * w, b[1] * w, b[2] * w, b[3] * w); } x.strokeRect(b[0] * w, b[1] * w, b[2] * w, b[3] * w); }
    x.restore(); x.beginPath(); x.arc(0, 0, 10.62, 0, 7); x.arc(0, 0, 10.25, 7, 0, true); x.fillStyle = "rgba(169,113,75,.5)"; x.fill("evenodd");
  }, ticks: false,
});

/* ───────── 小纸人：两张花纹，平时和亮起来 ───────── */
const seatP: Paint = (x, w, h, P, _r, o) => {
  const c = w / 2, Y = (v: number) => h - v, on = o.on as number, coat = on ? "#F3D793" : (o.c as string); fillP(x, P, coat); fillP(x, [[c, Y(0.5)], [c + 0.21, Y(0.48)], [c + 0.28, h], [c, h]], paint.shadeOf(coat, on ? 0.16 : 0.36), 0.7);
  dot(x, c, Y(0.66), 0.17, on ? "#FBEFD6" : "#DCCDBB"); x.save(); x.beginPath(); x.arc(c, Y(0.66), 0.17, 0, 7); x.clip(); rf(x, "#5B4C47", 1, c - 0.2, Y(0.86), 0.4, 0.15); rf(x, "#1E1A1E", on ? 0.1 : 0.22, c, Y(0.9), 0.2, 0.5); x.restore(); if (!o.b) { ln(x, [c - 0.08, Y(0.5)], [c, Y(0.36)], 0.024, 0.5); ln(x, [c + 0.08, Y(0.5)], [c, Y(0.36)], 0.024, 0.5); } pl(x, P, 0.03, 0.6);
};
const SEAT = new Map<string, Solid>();
const seatM = (c: string): Solid => { let M = SEAT.get(c); if (M) return M; const io = { den: 1.3, grain: 0.4 }; M = card(MINI, "white", [seatP, { c, on: 0 }, io], [seatP, { c, on: 0, b: 1 }, io], 0.05); M.f.length = 2; [0, 1].forEach((b) => { const f = M!.f[b], base = f.ink!; ink(f, seatP, { c, on: 1, b }, io); f.skins = [f.ink!]; f.ink = base; }); M.line = false; SEAT.set(c, M); return M; };
interface Sitter { n: Node; m: number[]; on: number }
/** 摆一排坐着的人。P 是 [右, 高, 前] */
const sit = (p: { joint: (n: string, o: { how: "pop"; to?: Node; base: V3; at?: number }) => Node }, name: string, to: Node | undefined, P: V3[], s: number, coats: string[], turn = 0): Sitter[] => P.map((v, i) => { const n = p.joint(name + i, { how: "pop", to, base: v, at: 0.62 + (i / P.length) * 0.16 }), m = mul(T(...v), face(turn), S(s)); n.m = m; n.put(seatM(coats[i % coats.length])); return { n, m, on: -1 }; });
/** 让一个人亮起几成：站起来一点，换成亮的那张花纹 */
const light = (q: Sitter, u: number) => { u = clamp(u); if (q.on === u) return; q.on = u; q.n.m = u ? mul(T(0, u * 0.12, 0), q.m) : q.m; q.n.skin = u > 0.4 ? 1 : 0; };

/* ───────── 伊斯兰议会：揭了顶的半圆阶梯席 ───────── */
const TI = [1.5, 2.24, 2.98, 3.7], RW0 = 3.92, deskP: Paint = (x, w, h, _P, r) => { speck(x, r, w, h); const n = Math.max(1, Math.round(w / 0.36)); for (let i = 0; i <= n; i++) ln(x, [(w * i) / n, 0.09], [(w * i) / n, h], 0.022, 0.4); rf(x, "#5E3E2B", 0.5, 0, 0, w, 0.08); rf(x, "#FFFFFF", 0.25, 0, 0.08, w, 0.03); };
const planP: Paint = (x, w, h, P, r) => { speck(x, r, w, h, 0.6); const c: V2 = [w / 2, h - 2.05]; for (const q of [0.95, 1.42]) ring(x, c[0], c[1], q, 0.05, "#A9714B", 0.7); for (let i = 0; i <= 12; i++) { const a = (i / 12) * Math.PI; ln(x, [c[0] + Math.cos(a) * 0.95, c[1] + Math.sin(a) * 0.95], [c[0] + Math.cos(a) * 3.6, c[1] + Math.sin(a) * 3.6], 0.026, 0.34); } rule(x, P, 0.12, 0.035, 0.55); };
const brickP: Paint = (x, w, h, P, r) => { PT.brick(x, w, h, P, r, {}); rf(x, "#5E3E2B", 0.28, 0, h - 0.24, w, 0.24); rf(x, "#F1E8D6", 0.7, 0, 0.1, w, 0.09); };
const assembly = (k: Kit, F: Node, seats: number) => {
  const p = k.part("assembly"), back: V2[] = sector(RW0, 90, 270, 24), N = 12, seg = (i: number) => [90 + (180 * i) / N, 90 + (180 * (i + 1)) / N] as const;
  p.fold(coarse(skin(prism([...back, [-2.75, 2.05], [2.75, 2.05]], 0, 0.32, "terra", { cap: "table" }), PT.stone, planP, { s: 0.32 }), 0.7), { at: 0.08 });
  p.put([...steps(2.7, 0.32, 2.62, 2.05, "base"), ...[-1.62, 1.62].map((x) => bare(box(x - 0.13, x + 0.13, 0, 0.62, 2.0, 2.62, "terra")))], { at: 0.3 });
  const up = p.lift("hall", 1.5), wall: Solid[] = [];
  /* 拆开以后看得见的一圈短柱 */
  p.put(Array.from({ length: 11 }, (_, i) => { const a = lerp(98, 262, i / 10) * D2R; return bare(box(Math.sin(a) * 3 - 0.13, Math.sin(a) * 3 + 0.13, 0.32, 0.6, Math.cos(a) * 3 - 0.13, Math.cos(a) * 3 + 0.13, "base")); }), { at: 0.32 });
  TI.slice(0, 3).forEach((r0, j) => { const y = 0.33 + 0.36 * (j + 1), L: Solid[] = []; for (let i = 0; i < N; i++) { const [a, b] = seg(i), M = prism(sector(TI[j + 1] + 0.01, a, b, 1, r0), 0.33, y, "terraL", { cap: "table" }); ink(M.f[3], deskP); [2, 4].forEach((q) => ink(M.f[q], PT.hatch)); ink(M.f[5], PT.bare, {}, { den: 0.6 }); L.push(thin(M)); } p.put(L, { to: up, at: 0.36 + j * 0.05, base: [0, 0.3, 0] }); });
  for (let i = 0; i < N; i++) { const [a, b] = seg(i), M = prism(sector(RW0, a, b, 1, TI[3]), 0.33, 1.72, "terra", { cap: "terraL" }); windows(M.f[1], 1, { w: 0.4, h: 0.74, y: 0.3, pad: 0.06 }); ink(M.f[1], brickP); ink(M.f[3], PT.band, { n: 3 }); [2, 4].forEach((q) => ink(M.f[q], PT.bare)); wall.push(thin(M), thin(prism(sector(RW0 + 0.07, a, b, 1, TI[3] - 0.07), 1.72, 1.82, "base"))); }
  p.put(wall, { to: up, at: 0.48, base: [0, 0.3, 0] });
  /* 两头的墩子，把席位收住 */
  for (const s of [-1, 1]) { const M = box(s * 3.1 - 0.99, s * 3.1 + 0.99, 0.33, 0.62, 0.0, 0.16, "terra"); p.put(bare(M), { to: up, at: 0.5 }); p.put([skin(box(s * 3.8 - 0.24, s * 3.8 + 0.24, 0.02, 2.02, -0.2, 0.28, "terra"), PT.brick), bare(box(s * 3.8 - 0.3, s * 3.8 + 0.3, 2.02, 2.14, -0.26, 0.34, "base"))], { to: up, at: 0.52 }); }
  /* 中央的小台 */
  p.put([bare(prism(ngon(0, 0.5, 0.72, 24), 0.32, 0.5, "terra", { cap: "terraL" })), skin(box(-0.3, 0.3, 0.5, 1.0, 0.86, 1.06, "terra", { cap: "table" }), PT.plain)], { at: 0.56 });
  const n = Math.max(3, Math.round(seats / 10)), R = [0, 1, 2].map((j) => (TI[j] + TI[j + 1]) / 2 - 0.02), sum = R.reduce((a, b) => a + b, 0), cnt = R.map((r) => Math.round((n * r) / sum)); cnt[2] += n - cnt.reduce((a, b) => a + b, 0);
  const P: V3[] = R.flatMap((r, j) => Array.from({ length: cnt[j] }, (_, i): V3 => { const a = lerp(258, 102, (i + 0.5) / cnt[j]) * D2R; return [Math.sin(a) * r, 0.34 + 0.36 * (j + 1), Math.cos(a) * r]; }));
  const S0 = sit(p, "seat", up, P, 1.02, ["#B98E72", "#8C97A8", "#C9B28C", "#A08A9C", "#9A8574"]);
  p.top = up; p.label = [-2.9, 1.9, -2.4]; p.line = [0, 1.5, 0.6]; k.place(p, { org: "assembly", to: F, at: AS }); k.glows.push({ node: p.node, p: [0, 1.1, 0], r: 4.2, a: 0.13 }); return S0;
};

/* ───────── 宪法监护委员会：门楼。底下一条过道，楼上左右各六席 ───────── */
const wingP: Paint = (x, w, h, P, r) => { PT.stone(x, w, h, P, r, { s: 0.28 }); rf(x, "#1C2E44", 0.3, 0, h - 0.2, w, 0.2); };
const council = (k: Kit, F: Node) => {
  const p = k.part("council"), W = 2.2, q = 0.6, D = 0.66;
  for (const s of [-1, 1]) { const a = s < 0 ? -W : q, b = s < 0 ? -q : W, M = box(a, b, 0.1, DH, -D, D, "indigoL"); windows(M.f[1], 2, { w: 0.42, h: 0.62, y: 0.2, pad: 0.12 }); windows(M.f[3], 2, { w: 0.42, h: 0.62, y: 0.2, pad: 0.12 }); windows(M.f[s < 0 ? 4 : 2], 2, { w: 0.36, h: 0.62, y: 0.2, pad: 0.12 }); p.fold(skin(M, wingP, PT.bare), { at: 0.2 }); p.put(bare(box(a - (s < 0 ? 0.1 : 0), b + (s < 0 ? 0 : 0.1), 0, 0.1, -D - 0.1, D + 0.1, "base")), { at: 0.2 }); }
  const S1 = box(-W - 0.12, W + 0.12, DH, GY, -D - 0.12, D + 0.12, "indigo", { cap: "table" }); p.fold(skin(S1, PT.band, PT.floor, { n: 2 }), { at: 0.4 });
  p.put([bare(box(-W - 0.04, W + 0.04, GY, GY + 0.34, -D - 0.06, -D + 0.04, "indigoL")), ...[-1, 1].flatMap((s) => [bare(box(s * (W + 0.0) - 0.05, s * W + 0.05, GY, GY + 0.34, -D, D, "indigoL")), bare(box(Math.min(s * 0.36, s * W), Math.max(s * 0.36, s * W), GY, GY + 0.1, D - 0.02, D + 0.08, "indigoL")), skin(box(Math.min(s * 0.36, s * (W - 0.06)), Math.max(s * 0.36, s * (W - 0.06)), GY, GY + 0.25, -0.5, -0.1, "indigo", { cap: "table" }), PT.plain), skin(box(Math.min(s * 0.36, s * (W - 0.06)), Math.max(s * 0.36, s * (W - 0.06)), GY, GY + 0.09, -0.1, 0.36, "indigo", { cap: "table" }), PT.plain)])], { at: 0.5 });
  /* 门洞两边的滑槽，和门额上的绞盘 */
  p.put([-1, 1].flatMap((s) => [bare(box(s * 0.78 - 0.07, s * 0.78 + 0.07, 0.1, 2.2, D + 0.12, D + 0.24, "indigo"))]), { at: 0.5 }); p.put([bare(box(-0.92, 0.92, 2.2, 2.34, D - 0.06, D + 0.3, "indigo")), bare(box(-0.07, 0.07, GY, 2.2, D - 0.02, D + 0.1, "indigo"))], { at: 0.54 });
  const seat = [-1, 1].map((s) => sit(p, s < 0 ? "a" : "b", undefined, Array.from({ length: 6 }, (_, i): V3 => [s * (0.5 + 0.305 * i), GY + (i % 2 ? 0.26 : 0.1), i % 2 ? -0.3 : 0.16]), 0.8, [s < 0 ? "#9C90B4" : "#C08F6C"], -GT * 0.8));
  p.label = [1.5, GY + 0.5, 0]; p.line = [0, GY + 0.7, 0]; k.place(p, { org: "council", to: F, at: G, turn: GT }); k.glows.push({ node: p.node, p: [1.4, 0.7, 0.9], r: 1.5, a: 0.2 }, { node: p.node, p: [-1.4, 0.7, 0.9], r: 1.5, a: 0.2 });
  /* 横杆：中间垂下一截，插进推块的缺口 */
  const g = k.part("bar"), bar = g.joint("bar", { how: "drop", at: 0.82 }), z = 0.86; bar.put(bare(box(-0.9, 0.9, 0.46, 0.62, z - 0.06, z + 0.06, "wheat")), bare(box(-0.085, 0.085, 0.2, 0.46, z - 0.05, z + 0.05, "wheat")), ...[-0.78, 0.78].map((x) => bare(box(x - 0.13, x + 0.13, 0.4, 0.68, z + 0.0, z + 0.1, "wheat"))));
  const cords = [-0.5, 0.5].map((x) => { const n = g.joint("cord" + x, { how: "grow", at: 0.84 }); n.put(rod([0, 0, 0], [0, 1, 0], 0.045, "terra", 5)); return { n, x }; }), drum = g.joint("drum", { how: "grow", at: 0.84, base: [0, 2.27, z] }); drum.put(moved(bare(prism(ngon(0, 0, 0.13, 8), -0.72, 0.72, "wheat")), RZ(Math.PI / 2)));
  k.place(g, { to: F, at: G, turn: GT }); k.tie("bar", g.node, "council", "lever");
  return { seat, bar: g.node, set(u: number, wob: number) { bar.m = mul(T(0, u * 1.12, 0), RZ(wob)); cords.forEach(({ n, x }) => (n.m = mul(T(x, 0.62 + u * 1.12, z), S3(1, Math.max(0.05, 1.6 - u * 1.12), 1)))); drum.m = mul(T(0, 2.27, z), RX(-u * 6)); } };
};

/* ───────── 总统：三层办公楼，门廊，二楼一只空的名牌槽 ───────── */
const nicheP: Paint = (x, w, h, P, r) => { rf(x, "#16202E", 0.94, 0, 0, w, h); speck(x, r, w, h); pl(x, R4(0.09, 0.07, w - 0.18, h - 0.12), 0.03, 0.8, "#D8B25E"); pl(x, P, 0.05, 0.8); };
const PW = 1.42, PZ = 1.0, P0 = 0.3, PB = 0.95;
const president = (k: Kit, F: Node) => {
  const p = k.part("president"), fl = 1.32; p.fold(coarse(skin(box(-PW - 0.22, PW + 0.22, 0, P0, -PZ - 0.2, PZ + PB + 0.12, "base", { cap: "table" }), PT.stone, PT.floor, { s: 0.3 }), 0.6), { at: 0.1 }); p.put(steps(1.5, P0, PZ + PB + 0.7, PZ + PB + 0.12, "base"), { at: 0.3 });
  const M = box(-PW, PW, P0, P0 + fl, -PZ, PZ, "indigoL"); windows(M.f[1], 5, { w: 0.34, h: 0.72, y: 0.26, skip: [2], pad: 0.1 }); [2, 4].forEach((i) => windows(M.f[i], 3, { w: 0.38, h: 0.72, y: 0.26, pad: 0.12 })); windows(M.f[3], 4, { w: 0.38, h: 0.72, y: 0.26, pad: 0.12 }); p.fold(coarse(skin(M, wingP, PT.bare), 0.3), { at: 0.2 });
  p.put([bare(box(-0.3, 0.3, P0, P0 + 0.95, PZ, PZ + 0.03, "ink"))], { at: 0.3 });
  const up = p.lift("roof", 1.4), Y = P0 + fl, H2 = fl * 2 + 0.1, U = box(-PW, PW, Y + 0.12, Y + H2, -PZ, PZ, "indigoL"); windows(U.f[1], 5, { rows: 2, w: 0.34, h: 0.74, y: 0.18, skip: [2], pad: 0.1 }); [2, 4].forEach((i) => { windows(U.f[i], 3, { rows: 2, w: 0.38, h: 0.74, y: 0.18, pad: 0.12 }); strip(U.f[i], 1.24, 0.1); }); windows(U.f[3], 4, { rows: 2, w: 0.38, h: 0.74, y: 0.18, pad: 0.12 }); strip(U.f[1], 1.24, 0.1); p.fold(coarse(skin(U, wingP, PT.bare), 0.3), { to: up, at: 0.3 });
  p.put([skin(box(-PW - 0.09, PW + 0.09, Y, Y + 0.12, -PZ - 0.09, PZ + 0.09, "indigo"), PT.bare, PT.floor)], { at: 0.4 });
  p.fold(coarse(skin(box(-PW - 0.16, PW + 0.16, Y + H2, Y + H2 + 0.24, -PZ - 0.16, PZ + 0.16, "indigo", { cap: "indigoL" }), PT.band, PT.seam, { n: 3 }), 0.7), { to: up, at: 0.46 }); p.put([skin(box(-0.75, 0.55, Y + H2 + 0.24, Y + H2 + 0.6, -0.6, 0.1, "base"), PT.band, PT.seam), rod([0.95, Y + H2 + 0.24, -0.5], [0.95, Y + H2 + 0.95, -0.5], 0.05, "slate")], { to: up, at: 0.6 });
  /* 门廊：四根柱子，一块平顶。平顶的面正好接住名牌 */
  p.put(columns(-0.88, 0.88, PZ + PB - 0.12, 4, P0, SLOT_Y - 0.2, 0.09, "table"), { at: 0.42 }); p.put(skin(box(-1.08, 1.08, SLOT_Y - 0.2, SLOT_Y - 0.02, PZ, PZ + PB + 0.06, "indigo", { cap: "table" }), PT.band, PT.floor, { n: 2 }), { at: 0.5 });
  /* 名牌槽：一只框，左右两条滑槽 */
  const nx = 0.46, y0 = SLOT_Y - 0.02, y1 = SLOT_Y + 1.18, z = PZ; p.put([bare(box(-nx - 0.12, -nx, y0, y1, z, z + 0.24, "table")), bare(box(nx, nx + 0.12, y0, y1, z, z + 0.24, "table")), bare(box(-nx - 0.18, nx + 0.18, y1, y1 + 0.12, z, z + 0.28, "table"))], { at: 0.56 }); const ni = box(-nx, nx, y0, y1, z, z + 0.02, "ink"); ink(ni.f[1], nicheP); p.put(bare(ni), { at: 0.5 });
  p.top = up; p.label = [-0.6, Y + H2 + 0.3, 0.8]; p.line = [0, Y + H2 + 0.6, 0]; k.place(p, { org: "president", to: F, at: PR, turn: PT0 }); k.glows.push({ node: p.node, p: [0, 1.2, 1.4], r: 2.6, a: 0.2 }); return p;
};
/** 总统楼自己的坐标换成全景的 */
const pp = (x: number, y: number, z: number): V3 => { const c = Math.cos(PT0 * D2R), s = Math.sin(PT0 * D2R); return [PR[0] + x * c + z * s, y, PR[1] - x * s + z * c]; };

/* ───────── 部长会议：二层坡屋顶楼，楼上敞着，一张长台 ───────── */
const cabinet = (k: Kit, F: Node) => {
  const p = k.part("cabinet"), w = 1.4, d = 0.95, y1 = 1.42, y2 = 3.0; p.put(bare(box(-w - 0.15, w + 0.15, 0, 0.2, -d - 0.15, d + 0.15, "base")), { at: 0.2 }); const M = box(-w, w, 0.2, y1, -d, d, "indigoL"); windows(M.f[1], 4, { w: 0.34, h: 0.62, y: 0.24 }); [2, 4].forEach((i) => windows(M.f[i], 3, { w: 0.34, h: 0.62, y: 0.24 })); windows(M.f[3], 4, { w: 0.34, h: 0.62, y: 0.24 }); p.fold(coarse(skin(M, wingP, PT.bare), 0.3), { at: 0.24 });
  p.put([skin(box(-w - 0.1, w + 0.1, y1, y1 + 0.12, -d - 0.1, d + 0.1, "indigo", { cap: "table" }), PT.bare, PT.floor)], { at: 0.4 }); const B = box(-w, w, y1 + 0.12, y2, -d, -d + 0.1, "indigoL"); windows(B.f[1], 4, { w: 0.4, h: 0.9, y: 0.3 }); windows(B.f[3], 4, { w: 0.4, h: 0.9, y: 0.3 }); p.put([skin(B, PT.plain), ...[-w + 0.07, -0.48, 0.48, w - 0.07].map((x) => bare(box(x - 0.06, x + 0.06, y1 + 0.12, y2, d - 0.14, d - 0.02, "table"))), ...[-w + 0.05, w - 0.05].map((x) => bare(box(x - 0.05, x + 0.05, y1 + 0.12, y1 + 0.6, -d + 0.1, d - 0.14, "indigoL")))], { at: 0.46 });
  p.put([skin(box(-1.0, 1.0, y1 + 0.48, y1 + 0.6, 0.12, 0.5, "terra", { cap: "terraL" }), PT.bare), ...[-0.8, 0.8].map((x) => bare(box(x - 0.06, x + 0.06, y1 + 0.12, y1 + 0.48, 0.2, 0.42, "terra")))], { at: 0.54 }); const S0 = sit(p, "min", undefined, Array.from({ length: 6 }, (_, i): V3 => [lerp(-0.92, 0.92, i / 5), y1 + 0.28, -0.12]), 0.72, ["#8C97A8", "#C9B28C", "#A08A9C"]);
  const up = p.lift("roof", 1.4), R = gable(-w - 0.24, w + 0.24, y2 + 0.12, 0.78, -d - 0.24, d + 0.24, "indigo", "x", "indigoL"); R.f.forEach((f, i) => i && ink(f, i === 2 || i === 4 ? PT.seam : PT.plain)); p.fold(R, { to: up, at: 0.5 }); p.put(bare(box(-w - 0.24, w + 0.24, y2, y2 + 0.12, -d - 0.24, d + 0.24, "table")), { to: up, at: 0.5 });
  p.top = up; p.label = [0.2, y2 + 0.7, 0.4]; p.line = [0, y2 + 1.1, 0]; k.place(p, { org: "cabinet", to: F, at: [6.75, -5.35], turn: PT0 }); k.glows.push({ node: p.node, p: [0, 2.1, 1], r: 2, a: 0.2 });
  /* 短廊，接到总统楼背后 */
  const c = k.part("link"), L = box(-0.42, 0.42, 0.1, 1.15, -0.95, 0.95, "indigoL"); [2, 4].forEach((i) => windows(L.f[i], 3, { w: 0.36, h: 0.6, y: 0.2, pad: 0.1 })); c.put([skin(L, wingP, PT.bare), bare(box(-0.52, 0.52, 1.15, 1.27, -0.95, 0.95, "indigo"))], { at: 0.5 }); k.place(c, { to: F, at: [7.75, -3.3], turn: PT0 }); k.belong("cabinet", c.node); return S0;
};

/* ───────── 专家会议：平顶圆厅，一圈坐席 ───────── */
const slabP: Paint = (x, w, h, P, r) => { speck(x, r, w, h); for (const q of [0.3, 0.62, 0.9]) ring(x, w / 2, h / 2, (w / 2) * q, 0.03, INK, 0.45); for (let i = 0; i < 16; i++) { const a = (i / 16) * Math.PI * 2; ln(x, [w / 2 + Math.cos(a) * w * 0.31, h / 2 + Math.sin(a) * h * 0.31], [w / 2 + Math.cos(a) * w * 0.45, h / 2 + Math.sin(a) * h * 0.45], 0.024, 0.4); } pl(x, P, 0.05, 0.5); };
const experts = (k: Kit, F: Node, total: number) => {
  const p = k.part("experts"), R = 1.88, H = 2.92, N = 28; p.put([bare(prism(ngon(0, 0, R, N), 0, 0.14, "base")), skin(prism(ngon(0, 0, R - 0.14, N), 0.14, 0.28, "base", { cap: "table" }), PT.bare, slabP)], { at: 0.2 }); p.put(steps(1.1, 0.28, R + 0.3, R - 0.2, "base"), { at: 0.3 });
  /* 后半圈是墙，前半圈是柱子 */
  const wall: Solid[] = []; for (let i = 0; i < 9; i++) { const a = 94 + (172 * i) / 9, M = prism(sector(R - 0.2, a, a + 172 / 9, 1, R - 0.34), 0.28, H, "violetL"); windows(M.f[1], 1, { w: 0.26, h: 1.5, y: 0.5, pad: 0.05 }); windows(M.f[3], 1, { w: 0.26, h: 1.5, y: 0.5, pad: 0.05 }); M.f.forEach((f, j) => j && ink(f, PT.bare)); wall.push(thin(M)); } p.put(wall, { at: 0.4 });
  p.put([-84, -52, -20, 20, 52, 84].flatMap((a) => columns(0, 0, 0, 1, 0.28, H, 0.085, "table").map((c) => moved(c, T(Math.sin(a * D2R) * (R - 0.27), 0, Math.cos(a * D2R) * (R - 0.27))))), { at: 0.46 });
  p.put([bare(prism(ngon(0, 0, 0.12, 10), 0.28, 0.62, "violet")), skin(prism(ngon(0, 0, 0.52, 24), 0.62, 0.72, "violet", { cap: "violetL" }), PT.bare, slabP)], { at: 0.5 });
  const n = Math.max(3, Math.round(total / 8)), S0 = sit(p, "ex", undefined, Array.from({ length: n }, (_, i): V3 => { const a = ((i + 0.5) / n) * Math.PI * 2; return [Math.sin(a) * 1.08, 0.29, Math.cos(a) * 1.0]; }), 0.94, ["#9C90B4", "#C9B28C", "#8C97A8"]);
  const up = p.lift("roof", 1.4); p.put([skin(prism(ngon(0, 0, R + 0.04, N), H, H + 0.2, "violet", { cap: "violetL" }), PT.bare, slabP), bare(prism(ngon(0, 0, 0.92, N), H + 0.2, H + 0.32, "violet", { cap: "violetL" }))], { to: up, at: 0.56 });
  p.top = up; p.label = [-0.9, H + 0.2, 0.9]; p.line = [0, H + 0.5, 0]; k.place(p, { org: "experts", to: F, at: EX, turn: 18 }); k.glows.push({ node: p.node, p: [0, 1.4, 0.4], r: 2.4, a: 0.24 }); return S0;
};

/* ───────── 最高领袖：单层柱廊厅，下面多垫一级台基 ───────── */
const leader = (k: Kit, F: Node) => {
  const p = k.part("leader"), w = 1.95, y = 0.6; p.put([skin(box(-w - 0.5, w + 0.5, 0, 0.3, -1.1, 1.35, "base"), PT.stone, PT.floor, { s: 0.3 }), skin(box(-w - 0.2, w + 0.2, 0.3, y, -0.95, 1.05, "base", { cap: "table" }), PT.stone, PT.floor, { s: 0.3 }), ...steps(2.0, y, 1.95, 1.0, "base")], { at: 0.2 });
  const M = box(-w, w, y, y + 1.75, -0.85, 0.15, "violetL"); windows(M.f[1], 5, { w: 0.4, h: 1.0, y: 0.3, skip: [2] }); [2, 4].forEach((i) => windows(M.f[i], 1, { w: 0.4, h: 1.0, y: 0.3 })); windows(M.f[3], 5, { w: 0.4, h: 1.0, y: 0.3 }); p.fold(skin(M, wingP, PT.bare), { at: 0.26 }); p.put(bare(box(-0.36, 0.36, y, y + 1.3, 0.15, 0.18, "ink")), { at: 0.3 });
  p.put(columns(-w + 0.12, w - 0.12, 0.82, 6, y, y + 1.75, 0.1, "table"), { at: 0.4 }); const up = p.lift("roof", 1.2); p.fold(skin(box(-w - 0.16, w + 0.16, y + 1.75, y + 2.02, -1.0, 1.02, "violet", { cap: "violetL" }), PT.band, PT.seam, { n: 3 }), { to: up, at: 0.46 }); p.put(bare(box(-w - 0.02, w + 0.02, y + 2.02, y + 2.1, -0.86, 0.88, "base", { cap: "violetL" })), { to: up, at: 0.5 });
  p.top = up; p.label = [-0.9, y + 2.05, 0.8]; p.line = [0, y + 2.3, 0.4]; k.place(p, { org: "leader", to: F, at: LD }); k.glows.push({ node: p.node, p: [0, 1.5, 1], r: 2.6, a: 0.17 });
};

/* ───────── 司法、国家利益委员会、地方、修宪 ───────── */
const judiciary = (k: Kit, F: Node) => {
  const p = lawcourt(k, { w: 2.5, d: 1.8, h: 1.75, wall: "terraL", trim: "base", roof: "terra", open: 1.4 }); const S0 = sit(p, "chief", undefined, [[0.0, 0.62, 1.42]], 0.9, ["#C9B28C"], -20); k.place(p, { org: "judiciary", to: F, at: [-7.95, -4.1], turn: 22, label: [-0.4, 2.9, 1.3] }); k.glows.push({ node: p.node, p: [0, 1.4, 1.6], r: 2, a: 0.18 }); return S0;
};
const expediency = (k: Kit, F: Node) => { const p = pavilion(k, { w: 1.02, h: 1.1, roofH: 0.42, wall: "table", trim: "base", roof: "sand", open: 0.8 }); p.put([bare(prism(ngon(0, 0, 0.26, 16), 0.24, 0.52, "terra", { cap: "table" }))]); const S0 = sit(p, "m", undefined, [[-0.26, 0.25, -0.05], [0.26, 0.25, -0.05]], 0.6, ["#9C90B4", "#C08F6C"]); k.place(p, { org: "expediency", to: F, at: [4.2, 1.1], turn: 10, label: [0, 1.5, 0] }); k.glows.push({ node: p.node, p: [0, 0.7, 0.3], r: 1, a: 0.16 }); return S0; };
/** 村、区、市、县、省：五座小屋，一座比一座大 */
const local = (k: Kit, F: Node) => { const p = k.part("local"), up = p.lift("roof", 0.7), H: { n: Node; x: number; z: number }[] = []; [-21.5, -26, -31, -36.8, -43.6].forEach((a, i) => { const [x, z] = at(a, 9.95), w = 0.27 + 0.055 * i, h = 0.42 + 0.22 * i, d = 0.26 + 0.035 * i, m = mul(T(x, 0, z), face(a * 0.5 + 6)), B = box(-w, w, 0, h, -d, d, i % 2 ? "terraL" : "table"); windows(B.f[1], i > 1 ? 3 : 2, { rows: i > 2 ? 2 : 1, w: 0.15, h: 0.24, y: 0.14, pad: 0.05 }); windows(B.f[2], 1, { rows: i > 2 ? 2 : 1, w: 0.15, h: 0.24, y: 0.14, pad: 0.05 }); p.fold(moved(bare(B), m), { at: 0.3 + i * 0.04 }); const R = i % 2 ? gable(-w - 0.06, w + 0.06, h, 0.24 + 0.03 * i, -d - 0.06, d + 0.06, "terra", "x", "terraL") : box(-w - 0.06, w + 0.06, h, h + 0.12, -d - 0.06, d + 0.06, "terra"); const n = p.joint("r" + i, { how: "pop", to: up, at: 0.5 + i * 0.04, base: [x, h, z] }); n.put(moved(bare(R), m)); H.push({ n, x, z }); if (i === 3) { p.label = [x, h + 0.3, z]; p.line = [x, h + 0.8, z]; } }); k.place(p, { org: "local", to: F }); return H; };
const linesP: Paint = (x, w, h, P, r) => { speck(x, r, w, h); for (let i = 0; i < Math.floor((h - 0.3) / 0.13); i++) ln(x, [w * 0.16, 0.2 + i * 0.13], [w * (0.6 + r() * 0.24), 0.2 + i * 0.13], 0.024, 0.45); rule(x, P, 0.05, 0.022, 0.5); };
const revision = (k: Kit, F: Node) => {
  const p = k.part("revision"); p.put([skin(box(-0.85, 0.85, 0.62, 0.74, -0.45, 0.45, "terra", { cap: "terraL" }), PT.bare, PT.wood), ...[-0.7, 0.7].map((x) => bare(box(x - 0.09, x + 0.09, 0, 0.62, -0.36, 0.36, "terra")))]);
  const sh = p.joint("sheet", { how: "grow", base: [-0.2, 0.76, 0] }); sh.put(moved(card(R4(-0.5, -0.36, 1.0, 0.72), "table", [linesP, {}, { den: 1.3 }], [PT.bare], 0.02), RX(-Math.PI / 2))); const roll = p.joint("roll", { how: "grow" }); roll.put(rod([0, 0, -0.44], [0, 0, 0.44], 0.17, "violet", 8)); p.put(rod([-0.72, 0.84, -0.44], [-0.72, 0.84, 0.44], 0.17, "violet", 8));
  const B = box(0.98, 1.5, 0, 0.6, 0.0, 0.46, "base"); ink(B.f[5], PT.slot); p.put(bare(B)); const slip = p.joint("slip"); slip.put(ballot({ s: 0.3 })); p.label = [-0.2, 0.9, 0]; p.line = [0, 1.2, 0]; k.place(p, { org: "revision", to: F, at: [-9.35, 0.35], turn: 24 });
  return { set(t: number, on: number) { const u = 1 - 0.42 * on * (0.5 - 0.5 * Math.cos(t * 2)); sh.m = mul(T(-0.72, 0.765, 0), S3(u, 1, 1), T(0.52, 0, 0)); roll.m = T(-0.72 + 1.06 * u, 0.84, 0); const f = (t * 0.7) % 1; slip.hidden = on < 0.2; slip.m = T(1.24, lerp(1.5, 0.3, easeIn(f)), 0.23); } };
};

/* ───────── 选民：投票箱和一排人 ───────── */
const boxP: Paint = (x, w, h, P, r) => { speck(x, r, w, h); rf(x, "#FAF7EF", 1, w / 2 - 0.3, h / 2 - 0.36, 0.6, 0.72); pl(x, R4(w / 2 - 0.3, h / 2 - 0.36, 0.6, 0.72), 0.03, 0.7); for (let i = 0; i < 3; i++) ln(x, [w / 2 - 0.17, h / 2 - 0.16 + i * 0.18], [w / 2 + 0.17, h / 2 - 0.16 + i * 0.18], 0.034, 0.6); rule(x, P, 0.06, 0.03, 0.6); };
const voters = (k: Kit, F: Node) => {
  const p = k.part("voters"), M = box(-0.78, 0.78, 0.3, 1.78, -0.56, 0.56, "table"); ink(M.f[1], boxP); ink(M.f[5], PT.slot); p.put([bare(prism(ngon(0, 0, 1.16, 24), 0, 0.15, "base")), bare(prism(ngon(0, 0, 0.98, 24), 0.15, 0.3, "base", { cap: "table" }))], { at: 0.3 }); p.fold(bare(M), { at: 0.2 });
  /* 箱子两边各开一道口：右边靛蓝，左边灰紫 */
  p.put([bare(box(0.4, 0.92, 0.3, 1.0, -0.36, 0.64, "railR")), bare(box(-0.92, -0.4, 0.3, 1.0, -0.36, 0.64, "railL")), bare(box(-0.84, 0.84, 1.78, 1.87, -0.62, -0.14, "wheat")), bare(box(-0.84, 0.84, 1.78, 1.87, 0.14, 0.62, "wheat"))], { at: 0.4 }); p.label = [-0.5, 1.87, 0]; p.line = [0, 2.1, 0]; k.place(p, { org: "voters", to: F, at: BX }); k.glows.push({ node: p.node, p: [0, 1, 0.6], r: 1.8, a: 0.2 });
  const c = crowd(k, [-17.4, -14, -3.6, -0.2, 3.2, 6.6, 10, 13.4, 16.8].map((a) => at(a, 10.42)), { s: 0.5, turn: 0, seed: 2, coats: ["#8C97A8", "#B98E72", "#C9B28C", "#A08A9C"] }); k.place(c, { to: F }); k.belong("voters", c.node); return p;
};

/* ───────── 日历：一沓硬纸，一格一格往后翻 ───────── */
const pageP: Paint = (x, w, h, P, r, o) => { fillP(x, P, "#FCF7EA"); speck(x, r, w, h); rf(x, "#A9714B", 1, 0, 0, w, h * 0.2); for (const u of [0.22, 0.78]) dot(x, w * u, h * 0.1, 0.055, "#3A342C"); words(x, o.t as string, w / 2, h * 0.6, (o.z as number) ?? 0.62, w * 0.86); pl(x, P, 0.035, 0.7); };
const calendar = (k: Kit, F: Node, days: number, friday: string) => {
  const p = k.part("calendar"), y = 1.5, N = days + 1, w = 1.12, h = 0.98; p.put([bare(box(-0.72, 0.72, 0, 0.12, -0.42, 0.42, "base")), ...[-0.62, 0.62].flatMap((x) => [bare(box(x - 0.05, x + 0.05, 0.12, y + 0.06, -0.05, 0.05, "terra"))]), rod([-0.72, y, 0], [0.72, y, 0], 0.09, "terra", 8)]);
  const pg = Array.from({ length: N }, (_, i) => { const n = p.joint("p" + i, { how: "grow", base: [0, y, 0] }); n.put(card(R4(-w / 2, -h, w, h), "table", [pageP, i < days ? { t: String(i + 1) } : { t: friday, z: 0.42 }, { den: 1.3 }], [PT.plain, {}, { den: 0.6 }], 0.02)); return n; }); p.label = [0, 1.7, 0]; p.line = [0, 2, 0]; k.place(p, { to: F, at: [0.05, 5.55], turn: -8 }); k.tie("calendar", p.node, "council", "voters", "lever");
  /** u 翻过去几张 */
  return (u: number) => pg.forEach((n, i) => { const e = easeInOut(clamp(u - i)); n.m = mul(T(0, y, 0), RX(-e * 2.88), T(0, 0, 0.075 - i * 0.012)); });
};

/* ───────── 右轨：链板、推块、齿轮、方轴、摇臂 ───────── */
const gearP = (r: number, n: number): V2[] => Array.from({ length: n * 4 }, (_, i) => { const a = ((i - 0.5) / (n * 4)) * Math.PI * 2, q = i % 4 < 2 ? r + 0.075 : r - 0.09; return [Math.cos(a) * q, Math.sin(a) * q]; });
const gearInk: Paint = (x, w, h, P, r) => { const c = w / 2; speck(x, r, w, h); ring(x, c, h / 2, c * 0.7, 0.03, INK, 0.55); for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2; dot(x, c + Math.cos(a) * c * 0.48, h / 2 + Math.sin(a) * c * 0.48, c * 0.13, "#3A342C", 0.7); } dot(x, c, h / 2, c * 0.18, "#35557A"); pl(x, P, 0.03, 0.6); };
const works = (k: Kit, F: Node) => {
  const p = k.part("works"); p.put([...RIGHT.bed(0.36, 0, 0.09, "railR"), ...RIGHT.bed(0.07, 0, 0.21, "railRL", 0.43), ...RIGHT.bed(0.07, 0, 0.21, "railRL", -0.43).filter((_, i, L) => { const s = (i / L.length) * SE; return Math.abs(s - GS) > 0.62; })], { how: "grow", at: 0.44, base: [G[0], 0, G[1]] });
  const n = Math.ceil(SE / PI) + 1, slat = bare(box(-0.13, 0.13, 0, 0.07, -0.33, 0.33, "wheat")), slats = Array.from({ length: n }, (_, i) => { const q = p.joint("s" + i); q.put(slat); return q; });
  /* 推块：前后两只角，中间一道缺口 */
  const block = (name: string) => { const q = p.joint(name); q.put(bare(box(-0.34, 0.34, 0, 0.1, -0.31, 0.31, "wheat")), bare(box(0.1, 0.34, 0.1, 0.36, -0.27, 0.27, "wheat")), bare(box(-0.34, -0.1, 0.1, 0.36, -0.27, 0.27, "wheat"))); return q; }, A = block("head"), B = block("push");
  const g = p.joint("gear", { how: "grow", at: 0.6, base: [GC[0], 0, GC[1]] }); g.put(moved(card(gearP(RG, 10), "wheat", [gearInk], undefined, 0.08), mul(RX(-Math.PI / 2), RZ((180 + GT) * D2R))), prism(ngon(0, 0, 0.13, 10), 0, 0.2, "indigo")); p.put(bare(prism(ngon(GC[0], GC[1], 0.3, 12), 0, 0.1, "indigo")), { at: 0.56 });
  /* 方轴从摇臂的箱子伸到齿轮边上 */
  const a0: V3 = [CR[0] - 0.35, 0.36, CR[1] - 0.1], a1: V3 = [GC[0] + 0.42, 0.36, GC[1] + 0.2], shaft = p.joint("shaft", { how: "grow", at: 0.6, base: a0 }), L = Math.hypot(a1[0] - a0[0], a1[2] - a0[2]); shaft.put(bare(box(-0.07, 0.07, -0.07, 0.07, 0, L, "terra")), moved(bare(prism(ngon(0, 0, 0.12, 8), 0, 0.22, "wheat", { top: ngon(0, 0, 0.27, 8) })), mul(T(0, 0, L + 0.05), RX(-Math.PI / 2))), moved(bare(prism(ngon(0, 0, 0.17, 6), 0, 0.16, "indigo")), mul(T(0, 0, L * 0.5), RX(-Math.PI / 2))));
  p.put([bare(box(lerp(a0[0], a1[0], 0.68) - 0.09, lerp(a0[0], a1[0], 0.68) + 0.09, 0, 0.3, lerp(a0[2], a1[2], 0.68) - 0.13, lerp(a0[2], a1[2], 0.68) + 0.13, "indigo"))], { at: 0.6 });
  const cr = p.joint("box", { how: "pop", at: 0.56, base: [CR[0], 0, CR[1]] }), turn = mul(T(CR[0], 0, CR[1]), face(71 - FACE)); cr.m = turn; const bx = box(-0.3, 0.3, 0, 1.2, -0.42, 0.42, "indigoL", { cap: "indigo" }); cr.put(skin(bx, PT.plain), bare(box(-0.4, 0.4, 0, 0.1, -0.52, 0.52, "base")), rod([-0.44, 0.95, 0], [0.5, 0.95, 0], 0.2, "wheat", 10));
  const arm = p.joint("rock", { how: "grow", at: 0.62, base: [CR[0], 0.95, CR[1]] }); arm.put(bare(box(0.34, 0.46, -0.16, ARM + 0.14, -0.1, 0.1, "wheat")));
  const link = p.node.sub("link", strut(0.12, "indigo")), pegs = [0, 1].map(() => p.node.sub("peg", ball([0, 0, 0], 0.13, "wheat", 10, 6)));
  k.place(p, { to: F }); k.tie("works", p.node, "voters", "council", "president", "lever"); k.glows.push({ node: p.node, p: [2.6, 0.4, 7.1], r: 2, a: 0.12 });
  const X0 = GS - PI * (Math.floor(GS / PI) + 0.5), put = (q: Node, s: number, y: number) => { q.hidden = s < 0.12 || s > SE - 0.02; if (!q.hidden) { const t = RIGHT.at(s); q.m = mul(T(t.x, y, t.z), RY(t.a)); } };
  return { node: p.node, set(X: number, v: number, on: boolean) {
    slats.forEach((q, i) => put(q, ((((i * PI + X) % (n * PI)) + n * PI) % (n * PI)), 0.09)); put(A, SG + X, 0.1); put(B, BLOCK + X, 0.1); g.m = mul(T(GC[0], 0.2, GC[1]), RY(-(X - X0) / RG)); shaft.m = mul(aim(a0, a1, 1), RZ(X / 0.34));
    const a = lerp(-7, 95, v) * D2R; arm.m = mul(turn, T(0, 0.95, 0), RX(a)); link.hidden = !on; pegs.forEach((q) => (q.hidden = !on)); if (on) { const h = Math.sin(a) * ARM, y = 0.95 + Math.cos(a) * ARM, P: V3 = [LV[0] + LD_[0] * h - LD_[1] * 0.42, y, LV[1] + LD_[1] * h + LD_[0] * 0.42], Q: V3 = [CR[0] + LD_[0] * h + LD_[1] * 0.4, y, CR[1] + LD_[1] * h - LD_[0] * 0.4]; link.m = aim(Q, P); pegs[0].m = T(...P); pegs[1].m = T(...Q); }
  } };
};

/* ───────── 左轨和任职令的弧轨 ───────── */
const rails = (k: Kit, F: Node) => {
  const p = k.part("left"), one = (t: Track) => { p.put([...t.bed(0.36, 0, 0.09, "railL"), ...t.bed(0.07, 0, 0.25, "railLL", 0.43), ...t.bed(0.07, 0, 0.25, "railLL", -0.43), ...Array.from({ length: Math.floor((t.len - 0.2) / PI) }, (_, i) => { const q = t.at(0.25 + i * PI); return moved(bare(box(-0.1, 0.1, 0.09, 0.14, -0.33, 0.33, "railLL")), mul(T(q.x, 0, q.z), RY(q.a))); })], { how: "grow", at: 0.46, base: [t.P[0][0], 0, t.P[0][1]] }); const lit = t.bed(0.35, 0.09, 0.205, "railOn"); return Array.from({ length: Math.ceil(lit.length / 2) }, (_, i) => { const n = p.joint("l" + i); n.put(...lit.slice(i * 2, i * 2 + 2)); n.hidden = true; return n; }); };
  const L = [...one(LEFT1), ...one(LEFT2)]; k.place(p, { to: F }); k.tie("left", p.node, "voters", "experts", "leader");
  const d = k.part("decree"); d.put([...DECREE.bed(0.26, 0, 0.08, "railL"), ...DECREE.bed(0.045, 0, 0.17, "railLL", 0.3), ...DECREE.bed(0.045, 0, 0.17, "railLL", -0.3)], { how: "grow", at: 0.48, base: [DECREE.P[0][0], 0, DECREE.P[0][1]] });
  k.place(d, { to: F }); k.tie("decree", d.node, "leader", "president", "lever"); return { L, node: d.node };
};

/* ───────── 计票台：四根票柱从台面升出来，一条“过半”线横在前面 ───────── */
const gaugeP: Paint = (x, w, h, P, r) => { speck(x, r, w, h); for (let i = 1; i < h / 0.16; i++) ln(x, [0, i * 0.16], [w * (i % 5 ? 0.34 : 0.62), i * 0.16], i % 5 ? 0.022 : 0.036, 0.6); pl(x, P, 0.04, 0.6); };
const halfP: Paint = (x, w, h, P, r, o) => { fillP(x, P, "#FBF1D6"); speck(x, r, w, h); words(x, o.t as string, w / 2, h * 0.5, 0.36, w * 0.84); pl(x, P, 0.035, 0.75); };
const noteP: Paint = (x, w, h, P, r, o) => { fillP(x, P, "#F7F0E0"); speck(x, r, w, h); words(x, o.t as string, w / 2, h * 0.5, 0.3, w * 0.9, { f: undefined }); rule(x, P, 0.05, 0.022, 0.5); };
const tallies = (k: Kit, F: Node) => {
  const p = k.part("tally"), rowM = mul(T(RW[0], 0, RW[1]), face(PT0)), L = GAP * 3; const base = p.joint("base", { how: "grow", at: 0.5 }); base.m = rowM; base.put(skin(box(-0.52, L + 0.5, 0, CH, -0.74, 0.36, "indigoL", { cap: "table" }), PT.bare, PT.floor)); const holes = [0, 1, 2, 3].map((j) => bare(box(GAP * j - 0.25, GAP * j + 0.25, CH, CH + 0.03, -0.62, -0.3, "indigo"))); base.put(...holes);
  const col = [0, 1, 2, 3].map((j) => { const n = p.joint("c" + j), M = box(-0.2, 0.2, -2.05, 0, -0.1, 0.1, "wheat"); ink(M.f[1], gaugeP); n.put(bare(M), bare(box(-0.24, 0.24, -0.09, 0, -0.14, 0.14, "terra"))); return n; });
  /* 线从右边的卷筒里拉出来，钩在左边的柱子上；钩着的时候，左边的爪子扣进轨道 */
  const xl = -0.72, xr = L + 0.62, zl = -0.24, posts = p.joint("posts", { how: "grow", at: 0.58 }); posts.m = rowM; posts.put(...[xl, xr].flatMap((x) => [bare(box(x - 0.07, x + 0.07, 0, HL + 0.16, zl - 0.07, zl + 0.07, "indigo")), bare(box(x - 0.16, x + 0.16, 0, 0.12, zl - 0.16, zl + 0.16, "indigo"))]));
  const reel = p.joint("reel", { how: "grow", at: 0.6 }); reel.put(bare(prism(ngon(0, 0, 0.21, 12), -0.13, 0.13, "wheat")), bare(box(-0.05, 0.05, 0.13, 0.18, -0.19, 0.19, "terra")));
  const line = p.joint("line"), belt = line.sub("belt", bare(box(-1, 0, -0.055, 0.055, 0, 0.04, "lamp"))), hook = line.sub("hook", bare(box(-0.07, 0.09, -0.13, 0.13, -0.05, 0.12, "wheat"))), sign = line.sub("sign", card(R4(-0.55, 0.1, 1.1, 0.46), "white", [halfP, { t: k.t("过半", "Majority") }, { den: 1.7 }], [PT.plain], 0.04));
  const paw = p.joint("paw", { how: "grow", at: 0.62 }); paw.put(bare(box(-0.05, 0.05, -0.62, 0.06, -0.05, 0.05, "wheat")), bare(box(-0.07, 0.07, -0.7, -0.62, -0.18, 0.18, "wheat")), ball([0, 0, 0], 0.09, "terra", 8, 6)); const rod_ = p.joint("rod", { how: "grow", at: 0.62 }); rod_.put(rod([0, 0, 0], [0, 1, 0], 0.05, "wheat", 6));
  k.place(p, { to: F }); k.tie("tally", p.node, "voters", "president", "lever"); k.glows.push({ node: base, p: [L / 2, 1.2, 0.3], r: 2.6, a: 0.12 });
  const stop = RIGHT.at(SE - 0.12);
  return { row: rowM, line, node: p.node,
    /** h 四根票柱多高；out 线拉出来几成；down 爪子扣下去几成 */
    set(h: number[], out: number, down: number, shake: number) { col.forEach((n, j) => { n.hidden = h[j] < 0.01; n.m = mul(rowM, T(GAP * j, CH + h[j], -0.46)); }); const len = Math.max(0.001, (xr - xl) * out); line.m = mul(rowM, T(xr, HL, zl + 0.08)); line.hidden = out < 0.01; belt.m = S3(len, 1, 1); hook.m = T(-len, 0, 0); sign.m = mul(T(-len + 0.32, 0, 0.03), S(clamp(out * 4 - 0.4, 0.02, 1))); reel.m = mul(rowM, T(xr, HL, zl), RY(out * 9)); const y = 0.94 + (1 - down) * 0.5; paw.m = mul(T(stop.x, y, stop.z), RY(stop.a), RZ(shake)); rod_.m = mul(T(stop.x, y, stop.z), S3(1, HL + 0.05 - y, 1)); } };
};

/* ───────── 拼起来 ───────── */
const cn: Record<string, number> = { 一: 1, 二: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9, 十: 10 };
const scene = (k: Kit, d: PaperData): Built => {
  SEAT.clear(); ground(k); const F = k.table.sub("view"); F.m = face(FACE);
  const days = cn[(d.script.check?.s.zh.match(/([一二三四五六七八九十])日内/) || [])[1]] || 5, exSeats = Number((d.practice.map((q) => q.t.zh).join().match(/(\d+) 个席位/) || [])[1]) || 88;
  const LS = rails(k, F), A = assembly(k, F, d.nodes.assembly.seats || d.figures.seats || 290), C = council(k, F); president(k, F); const M = cabinet(k, F), E = experts(k, F, exSeats); leader(k, F); const J = judiciary(k, F), X = expediency(k, F), HU = local(k, F), RV = revision(k, F); voters(k, F);
  const W = works(k, F), TL = tallies(k, F), cal = calendar(k, F, days, k.t("周五", "Fri"));
  /* 说明牌：块数是示意 */
  const nt = k.part("note"); nt.put([card(R4(-1.25, 0.12, 2.5, 0.84), "white", [noteP, { t: k.t("块数是示意，不是实际人数", "Plates are illustrative, not actual numbers") }, { den: 1.7 }], [PT.plain, {}, { den: 0.5 }], 0.05), ...[-0.9, 0.9].map((x) => bare(box(x - 0.06, x + 0.06, 0, 0.2, -0.2, 0.12, "terra")))], { how: "grow" }); k.place(nt, { to: F, at: [-2.45, 5.1], turn: -8 }); k.tie("note", nt.node, "council", "voters", "lever");
  /* 五块名牌，外形一样；底座上的缺口数是编号 */
  const pl5 = k.part("plates"), foot: Paint = (x, w, h, _P, r, o) => { speck(x, r, w, h); const n = o.n as number; for (let i = 0; i < n; i++) rf(x, "#3A342C", 0.85, w / 2 + (i - (n - 1) / 2) * 0.1 - 0.03, h * 0.3, 0.06, h * 0.7); };
  const plates = Array.from({ length: 5 }, (_, i) => { const n = pl5.joint("p" + i, { how: "pop", at: 0.78 + i * 0.02 }), b = box(-0.34, 0.34, 0, 0.13, -0.13, 0.15, "terra"); ink(b.f[1], foot, { n: i + 1 }, { den: 1.4 }); n.put(bare(b)); n.sub("card", nameplate("", "#7F8DA1", 1)).m = mul(T(0, 0.1, 0.04), S(PS)); const seal = n.sub("seal", card(circ(0, 0, 0.17, 18), "wheat", [((x, w, h, Q, r) => { speck(x, r, w, h); pl(x, [[w * 0.27, h * 0.52], [w * 0.44, h * 0.7], [w * 0.75, h * 0.32]], 0.05, 0.95, "#3A342C", false); pl(x, Q, 0.03, 0.8); }) as Paint, {}, { den: 1.6 }], [PT.bare], 0.02)); seal.m = T(0.2, 0.36, 0.09); return { n, seal }; });
  const tray = pl5.joint("tray", { how: "pop", at: 0.7 }), tq = RIGHT.at(q0(OUT)); tray.m = T(tq.x, 0, tq.z - 0.98); tray.put(bare(box(-0.5, 0.5, 0, 0.07, -0.55, 0.52, "base")), bare(box(-0.5, -0.42, 0.07, 0.2, -0.55, 0.52, "base")), bare(box(0.42, 0.5, 0.07, 0.2, -0.55, 0.52, "base")), bare(box(-0.42, 0.42, 0.07, 0.2, -0.55, -0.47, "base")));
  k.place(pl5, { to: F }); k.tie("plates", pl5.node, "council", "president", "voters", "lever"); const mine = F.sub("mine"); k.belong("president", mine);
  /* 印章吊在门额的摇臂上 */
  const st = k.part("stamp"), head = st.joint("head", { how: "drop", at: 0.84 }); head.put(bare(box(-0.24, 0.24, 0, 0.13, -0.17, 0.17, "indigo")), prism(ngon(0, 0, 0.07, 8), 0.13, 0.4, "wheat"), ball([0, 0.46, 0], 0.11, "wheat", 10, 6)); const jib = st.node.sub("jib", strut(0.07, "indigo")), JB: V3 = [gp(0, 0.86)[0], 2.4, gp(0, 0.86)[1]]; k.place(st, { to: F }); k.tie("stamp", st.node, "council", "lever");
  /* 选票 */
  const slips = Array.from({ length: 16 }, () => { const n = F.sub("slip", ballot({ s: 0.36, mark: true })); n.hidden = true; k.belong("voters", n); return n; });
  /* 任职令：平放在小车上滑过来，落印，再挂上门廊 */
  const DE = LS.node, DEND = DECREE.at(DECREE.len), sled = DE.sub("sled", bare(box(-0.34, 0.34, 0.08, 0.16, -0.24, 0.24, "wheat"))), decP: Paint = (x, w, h, Q, r, o) => { fillP(x, Q, "#FCF7EA"); speck(x, r, w, h); rf(x, "#7D7391", 1, 0, 0, w, h * 0.12); words(x, o.t as string, w / 2, h * 0.3, 0.2, w * 0.86); for (let i = 0; i < 3; i++) ln(x, [w * 0.16, h * (0.47 + i * 0.1)], [w * 0.84, h * (0.47 + i * 0.1)], 0.022, 0.45); if (o.s) { dot(x, w * 0.66, h * 0.8, 0.12, "#7D7391"); ring(x, w * 0.66, h * 0.8, 0.075, 0.02, "#FFFFFF", 0.8); } else ring(x, w * 0.66, h * 0.8, 0.12, 0.018, INK, 0.45); pl(x, Q, 0.03, 0.6); };
  const DW = 0.72, DHH = 0.86, dt = { t: k.t("任职令", "Decree") }, dM = card(R4(-DW / 2, -DHH, DW, DHH), "white", [decP, { ...dt, s: 0 }, { den: 1.8 }], [PT.plain, {}, { den: 0.6 }], 0.02), df = dM.f[0], dbase = df.ink!; ink(df, decP, { ...dt, s: 1 }, { den: 1.8 }); df.skins = [df.ink!]; df.ink = dbase; const paper = F.sub("paper", dM, rod([-DW / 2 - 0.07, 0, 0], [DW / 2 + 0.07, 0, 0], 0.08, "violet", 8), rod([-DW / 2 - 0.07, -DHH, 0], [DW / 2 + 0.07, -DHH, 0], 0.09, "violet", 8)); k.tie("paper", paper, "leader", "president", "lever");
  const sg = k.part("sign"); sg.put([bare(box(-0.62, -0.5, 0, 1.62, -0.06, 0.06, "violet")), bare(box(-0.62, 0.14, 1.5, 1.62, -0.06, 0.06, "violet")), bare(box(-0.72, -0.4, 0, 0.09, -0.16, 0.16, "violet"))], { how: "grow", at: 0.62 }); const press = sg.joint("press", { how: "drop", at: 0.8 }); press.put(bare(box(-0.16, 0.16, 0, 0.1, -0.16, 0.16, "violet")), rod([0, 0.1, 0], [0, 1.05, 0], 0.08, "wheat", 8), ball([0, 1.08, 0], 0.11, "wheat", 10, 6)); k.place(sg, { to: F, at: [DEND.x, DEND.z] }); k.tie("sign", sg.node, "leader", "president", "lever");
  /* 就职：小桥和走过去的人 */
  const BA = pp(-PW - 0.18, 0.98, 0.25), BB: V3 = [AS[0] + 2.95, 0.34, AS[1] + 0.72], bl = Math.hypot(BB[0] - BA[0], BB[1] - BA[1], BB[2] - BA[2]), bridge = k.part("bridge"); bridge.put([bare(box(BA[0] - 0.05, BA[0] + 0.5, 0.86, 0.97, BA[2] - 0.42, BA[2] + 0.42, "indigo")), bare(box(BA[0] + 0.02, BA[0] + 0.16, 0, 0.86, BA[2] - 0.34, BA[2] - 0.2, "indigo")), bare(box(BA[0] + 0.02, BA[0] + 0.16, 0, 0.86, BA[2] + 0.2, BA[2] + 0.34, "indigo"))], { how: "grow" });
  const half = [0, 1].map((i) => { const n = bridge.joint("leaf" + i, { how: "grow" }), D = bare(box(-0.3, 0.3, -0.07, 0, 0, bl / 2 - 0.01, "wheat")); ink(D.f[5], PT.steps, { n: 7 }); n.put(D, ...[-0.3, 0.3].map((x) => bare(box(x - 0.03, x + 0.03, 0, 0.15, 0, bl / 2 - 0.01, "terra")))); return n; }); bridge.put(bare(box(BB[0] - 0.12, BB[0] + 0.1, 0, 0.3, BB[2] - 0.4, BB[2] + 0.4, "terra")), { how: "grow" }); k.place(bridge, { to: F }); k.tie("bridge", bridge.node, "president", "assembly", "lever");
  const man = mine.sub("man", figure("#7F8DA1", 1)); man.hidden = true;
  /* 树和灯：不用绿色 */
  const tr = (a: number, r: number, w: number, h: number, m: string, kind: "cone" | "round" = "cone") => k.place(tree(k, { kind, r: w, h, m }), { to: F, at: at(a, r), turn: a }); for (const [a, r, w, h] of [[118, 10.3, 0.36, 1.35], [126, 10.2, 0.42, 1.7], [207, 10.2, 0.4, 1.6], [216, 10.35, 0.36, 1.3], [-83, 10.45, 0.34, 1.2], [-101, 10.4, 0.36, 1.4], [97, 10.45, 0.32, 1.1], [83, 10.5, 0.32, 1.15]] as const) tr(a, r, w, h, "straw"); for (const [a, r, w, h] of [[-52, 10.4, 0.42, 1.2], [112, 10.35, 0.4, 1.15], [223, 10.1, 0.44, 1.3]] as const) tr(a, r, w, h, "wheat", "round");
  for (const [a, r] of [[-66, 6.6], [139, 7.2]] as const) k.place(lamp(k, { h: 1.7, m: "slate" }), { to: F, at: at(a, r) });
  peaks(k, F);
  const L = k.place(lever(k, { base: "slate", side: "wheat", bar: "table" }), { at: at(71, 9.7), turn: 71, rise: 0.8 });

  const m = { top: 0, ch: "", t: 0, hit: [false, false, false], w: 0 }, still = new Array<number>(4).fill(0), pose = (s: number): V3 => { if (s <= SE) { const t = RIGHT.at(Math.max(0.35, s)); return [t.x, CH, t.z]; } const b = slot(0), e = RIGHT.at(SE); const a0 = Math.hypot(b[0] - e.x, b[1] - e.z); return s - SE < a0 ? [lerp(e.x, b[0], (s - SE) / a0), CH, lerp(e.z, b[1], (s - SE) / a0)] : ((): V3 => { const q = slot((s - SE - a0) / GAP); return [q[0], CH, q[1]]; })(); }, D0 = Math.hypot(slot(0)[0] - RIGHT.at(SE).x, slot(0)[1] - RIGHT.at(SE).z);
  const order = [0, 1, 2, 3, 4].filter((i) => i !== OUT);
  const update = (s: Show) => {
    const g = s.gate(0), h = s.gate(1), on = s.enter >= 1; if (s.pull < 0.012 && g === 0) m.top = 0; m.top = s.latched ? 1 : Math.max(m.top, s.pull); const V = m.top, ph = (a: number, b: number) => inv(a, b, V);
    const jig = s.jam >= 0 && s.jamT < 0.6 && !s.reduced ? Math.sin(s.jamT * 58) * Math.exp(-6 * s.jamT) : 0; W.set(travel(s.latched ? 1 : s.pull) + jig * 0.035, clamp(s.lever, 0, 1.02) + jig * 0.006, on);
    /* 门：十二席亮起，日历翻五格，印章一块一块落，横杆抬起 */
    const rev = inv(0.06, 0.8, g), n5 = 5, open = easeInOut(inv(0.84, 1, g)), step = rev * n5; C.set(open, jig * 0.03); if (g > 0 && g < 1) s.awake();
    const lamp12 = s.latched || V >= 0.88 ? 1 : g > 0 && V < 0.34 ? Math.min(inv(0, 0.14, g) * 13, 99) : 0; C.seat.forEach((q, a) => q.forEach((e, i) => light(e, lamp12 === 1 ? 1 : lamp12 - (a ? i + 6 : 5 - i)))); J.forEach((q) => light(q, V >= 0.88 ? 1 : 0));
    const runoff = ph(0.52, 0.68), fri = runoff > 0 ? inv(0, 0.16, runoff) : 0; cal(Math.min(rev * days * 0.999, days - 1 + 0) + fri);
    /* 名牌 */
    const X1_ = travel(V), at0 = (i: number): V3 => pose(q0(i) + Math.min(0, X1_)); let sh: V3 = [JB[0] - 0.1, 1.85, JB[2] + 0.35];
    order.concat(OUT).forEach((i) => {
      const j = 3 - order.indexOf(i), q = plates[i], done5 = step > i + 0.5; q.seal.hidden = !(done5 && i !== OUT); q.n.hidden = false; if (i === OUT) { const e = easeIn(inv(0.72, 0.9, g)), v = at0(i); q.n.m = mul(T(v[0], lerp(v[1], 0.12, e), v[2] - 0.42 * e), RX(-1.5 * e)); return; }
      const x = q0(i) + X1_, endS = SE + D0 + GAP * j, s1 = x <= SE ? x : lerp(SE, endS, inv(0, X2 - (SE - q0(i)), X1_ - (SE - q0(i)))), v = pose(Math.max(0.35, s1));
      /* 首轮后倒两块，决选后再倒一块；当选的随票柱升起，再推进槽里 */
      const lose = j === WIN ? 0 : j === 0 ? inv(0.84, 1, runoff) : inv(0.3, 0.62, h), up = j === WIN ? easeInOut(inv(0.8, 1, runoff)) : 0, inn = j === WIN ? easeInOut(inv(0.84, 1, ph(0.7, 0.84))) : 0, fall = lose >= 1 ? 1 : easeIn(lose), e: V3 = [v[0], lerp(CH, SLOT_Y, up), v[2]], to = pp(0, SLOT_Y, PZ + 0.13), w: V3 = lerp3(e, to, inn); if (s.jam === 1) w[1] += Math.abs(jig) * 0.02; q.n.m = mul(T(...w), face(PT0 * clamp((s1 - SE) / 0.6 + 0)), RX(-1.52 * fall));
    });
    /* 印章 */
    if (g > 0 && g < 0.84) { const i = Math.min(4, Math.floor(step)), f = step - i, a = at0(i), b = at0(Math.min(4, i + 1)), ay = a[1] + 0.1 + 2.44 * PS + 0.02, z = i === OUT ? 0.6 : 0, down = f < 0.5 ? inv(0.2, 0.5, f) : 1 - inv(0.5, 0.72, f), mv = easeInOut(inv(0.72, 1, f)); const from: V3 = [a[0], ay + lerp(0.55, z, easeIn(down)), a[2]], next: V3 = i < 4 ? [b[0], ay + 0.55, b[2]] : [JB[0] - 0.1, 1.85, JB[2] + 0.35]; sh = lerp3(from, next, mv); if (rev <= 0) sh = lerp3([JB[0] - 0.1, 1.85, JB[2] + 0.35], from, inv(0, 0.06, g)); } head.m = T(...sh); jib.hidden = !on; jib.m = aim(JB, [sh[0], sh[1] + 0.46, sh[2]]);
    /* 票柱、过半线、爪子 */
    const vote = ph(0.33, 0.5), sink = 1 - inv(0.02, 0.32, h), hs = still.map((_, j) => { const grow = easeOut(inv(0.18 + j * 0.03, 0.97, vote)) * R1[j]; if (runoff <= 0) return j === 0 || j === WIN ? grow : grow * sink; const fallB = grow * (1 - inv(0, 0.18, runoff)), r2 = easeOut(inv(0.26, 0.76, runoff)) * (j === WIN ? R2[j] : R2[j] * (1 - inv(0.78, 0.9, runoff))); return j === 0 || j === WIN ? Math.max(fallB, r2) : 0; }); const away = ph(0.84, 1); if (away > 0) hs[WIN] *= 1 - easeInOut(inv(0, 0.3, away));
    const out = 1 - easeInOut(inv(0.62, 0.96, h)); TL.set(hs, on ? out : 0, h > 0 ? 1 - easeInOut(inv(0.86, 1, h)) : inv(0.38, 0.46, V), jig * 0.05); if (h > 0 && h < 1) s.awake();
    /* 选票沿右轨滑到票柱顶上 */
    const flow = vote > 0 && vote < 1 ? vote : runoff > 0.2 && runoff < 0.8 ? inv(0.2, 0.8, runoff) : -1, el = m.ch === "elec" && m.t < 7 && !s.reduced; slips.forEach((q, i) => { let u = flow < 0 ? -1 : flow * 1.9 - i * 0.055, j = runoff > 0 ? (i % 2 ? WIN : 0) : i % 4; if (el) { u = (m.t * 0.32 + i / 16) % 1; j = i % 4; } if (s.reduced || u <= 0 || u >= 1) { q.hidden = true; return; } q.hidden = false; const a = inv(0, 0.72, u), b = inv(0.72, 1, u), t = RIGHT.at(0.3 + (SE - 0.3) * a), e = slot(j, 0.46), top = (el ? 0.1 : hs[j]) + CH; const p1: V3 = [t.x, 0.34 + Math.sin(a * 22 + i) * 0.03, t.z], p2: V3 = b > 0 ? [lerp(t.x, e[0], b), lerp(0.34, top, b) + Math.sin(b * Math.PI) * 1.0, lerp(t.z, e[1], b)] : p1; q.m = mul(T(...p2), RY(i), RX(-1.0 + Math.sin(i) * 0.3), S(b > 0.85 ? Math.max(0.05, (1 - b) / 0.15) : 1)); });
    /* 任职令 */
    const dec = ph(0.7, 0.84), sl = inv(0, 0.56, dec), at1 = DECREE.at(0.3 + (DECREE.len - 0.3) * sl), prs = Math.sin(inv(0.58, 0.72, dec) * Math.PI), hang = easeInOut(inv(0.72, 0.88, dec)); sled.m = mul(T(at1.x, 0, at1.z), RY(at1.a)); press.m = T(0, lerp(1.0, 0.2, prs), 0); paper.skin = dec >= 0.65 ? 1 : 0; paper.hidden = s.enter < 0.9;
    { const a: V3 = [at1.x, 0.2, at1.z - DHH / 2], b = pp(-0.72, SLOT_Y - 0.1, PZ + PB + 0.14), q = lerp3(a, b, hang); q[1] += Math.sin(hang * Math.PI) * 0.5; paper.m = mul(T(...q), face(PT0 * hang), RX((-Math.PI / 2) * (1 - hang))); }
    /* 就职 */
    const oa = ph(0.86, 0.985), low = easeInOut(inv(0, 0.26, oa)), ang = lerp(-1.45, 0, low), dir = Math.atan2(BB[0] - BA[0], BB[2] - BA[2]), dip = Math.asin((BA[1] - BB[1]) / bl); half[0].m = mul(T(...BA), RY(dir), RX(dip * low + ang)); half[1].m = mul(T(...BB), RY(dir + Math.PI), RX(-dip * low + ang)); if (low >= 1 && !m.hit[0]) { m.hit[0] = true; s.kick(0.25); } if (low < 1) m.hit[0] = false;
    const wk = inv(0.24, 0.98, oa), ends: V3[] = [[BA[0] + 0.35, BA[1], BA[2]], BA, BB, [AS[0] + 1.1, 0.34, AS[1] + 0.75], [AS[0], 0.52, AS[1] + 0.52]], cut = [0, 0.1, 0.62, 0.88, 1]; man.hidden = oa < 0.2; let wi = 1; while (wi < 4 && wk > cut[wi]) wi++; const mp = lerp3(ends[wi - 1], ends[wi], inv(cut[wi - 1], cut[wi], wk)), bob = wk > 0 && wk < 1 && !s.reduced ? Math.abs(Math.sin(wk * 40)) * 0.05 : 0; man.m = mul(T(mp[0], mp[1] + bob, mp[2]), RZ(wk > 0 && wk < 1 && !s.reduced ? Math.sin(wk * 40) * 0.05 : 0), S(0.5));
    A.forEach((q, i) => light(q, m.ch === "parl" ? wave(m.t, i / A.length) : 0));
    /* 点进某一章时动一小会儿 */
    if (m.ch !== (s.chapter || "")) { m.ch = s.chapter || ""; m.t = 0; } const act = !!m.ch && !s.reduced && m.t < 7; if (act) { m.t += s.dt; s.awake(); } const fade = act ? Math.min(1, m.t * 2, (7 - m.t) * 1.5) : 0;
    /* 左轨：演完以后自己亮一遍，只亮，不动 */
    const lit = m.ch === "exec" || m.ch === "elec" ? (s.reduced ? 1 : inv(0.3, 3.2, m.t)) : s.p("left"), n1 = LS.L.length; LS.L.forEach((q, i) => (q.hidden = lit * (n1 + 1) < i + 1)); const cut1 = LEFT1.P.length / (LEFT1.P.length + LEFT2.P.length); E.forEach((q, i) => light(q, lit > cut1 ? (lit - cut1) * 24 - i : 0));
    M.forEach((q, i) => light(q, m.ch === "parl" || m.ch === "exec" ? wave(m.t, i / M.length) : 0)); X.forEach((q) => light(q, m.ch === "jud" ? clamp(fade) : 0)); if (m.ch === "jud" && !s.latched) C.seat.forEach((q, a) => q.forEach((e, i) => light(e, act ? wave(m.t, (i + a * 6) / 12) : 0)));
    HU.forEach(({ n }, i) => (n.m = T(0, m.ch === "local" ? 0.24 * fade * Math.max(0, Math.sin(m.t * 3 - i * 0.7)) : 0, 0))); RV.set(m.t, m.ch === "party" ? fade : 0);
  };
  const c = gp(0, 0.95), barAt = { node: F, p: [c[0], 0.5, c[1]] as V3 }, me = { zh: "审查资格", en: "Review eligibility" }, no = RIGHT.at(SE - 0.1);
  return { lever: L, update, grips: [{ gate: 0, name: me, from: { node: F, p: [G[0], 0.9, G[1]] }, to: { node: F, p: [G[0], 2.2, G[1]] } }], lens: (s) => (s.jam === 0 || (s.gate(0) > 0.8 && s.gate(0) < 1) ? { at: barAt, zoom: 2.4 } : s.jam === 1 ? { at: { node: F, p: [no.x + 0.35, 0.75, no.z] }, zoom: 1.7 } : null) };
};
/** 一阵一阵亮过去 */
const wave = (t: number, u: number) => (t <= 0 || t > 6.4 ? 0 : clamp(1.6 - Math.abs((t * 0.42) % 1.5 - u) * 6));
/** 后面的山：几层剪纸山脊，插在台面边上。正中留空，不给任何一座楼当背景 */
const ridgeP: Paint = (x, w, h, P, r) => { speck(x, r, w, h); for (let i = 1; i < P.length - 2; i++) if (P[i][1] < P[i - 1][1] && P[i][1] < P[i + 1][1]) { const [a, b] = P[i]; for (let q = 0; q < 5; q++) ln(x, [a + q * 0.16, b + q * 0.2 + 0.06], [a + q * 0.16 + (h - b) * 0.26, Math.min(h, b + q * 0.2 + (h - b) * 0.62)], 0.022, 0.26); } pl(x, P, 0.05, 0.4); };
const peaks = (k: Kit, F: Node) => {
  const p = k.part("peaks"), Q: { a: number; r: number; w: number; m: string; y: number[] }[] = [
    { a: -147, r: 10.1, w: 6.2, m: "sand", y: [0.7, 2.3, 1.7, 3.5, 2.5, 3.0, 1.5, 1.9, 0.5] }, { a: -144, r: 9.35, w: 5.0, m: "base", y: [0.4, 1.5, 1.0, 2.2, 1.4, 1.8, 0.7, 0.3] },
    { a: 150, r: 10.1, w: 5.6, m: "sand", y: [0.5, 1.8, 1.4, 2.9, 2.2, 3.3, 2.0, 2.4, 0.8] }, { a: 146, r: 9.3, w: 4.4, m: "base", y: [0.3, 1.2, 0.8, 1.9, 1.2, 1.5, 0.4] }];
  Q.forEach(({ a, r, w, m, y }, i) => { const [x, z] = at(a, r), n = y.length - 1, P: V2[] = [[-w / 2, 0], ...y.map((h, j): V2 => [-w / 2 + (w * (j + (j % 2 ? 0.12 : -0.06) * (j && j < n ? 1 : 0))) / n, h]), [w / 2, 0]], g = p.joint("r" + i, { how: "pop", at: 0.1 + i * 0.04, base: [x, 0, z] }); g.m = mul(T(x, 0, z), face((a < 0 ? a + 180 : a - 180) * 0.8)); g.put(card(P, m, [ridgeP, {}, { den: 0.6 }], [PT.bare, {}, { den: 0.3 }], 0.09)); });
  k.place(p, { to: F });
};

const step = (id: string, a: number, b: number, focus: string[]) => ({ id, at: [a, b] as [number, number], focus });
export const model: PaperModel = {
  id: "IR", scene, page: { tint: ["#A9B8CC", "#DEC491", "#B9AFC8"] },
  palette: palette({
    // 夜里的灯偏黄，会把蓝和紫压成灰，所以这几种都比剧本里的色卡多给一点蓝；两条轨单独配色，还要再艳一点
    indigo: ["#4C78B4", "#365F9A", "#294A7A", "#1C3253", "#C9D8EE"], indigoL: ["#A6C1E4", "#86A6D2", "#6483AE", "#476086", "#EAF1FA"], violet: ["#9A8CC6", "#7F70AE", "#5F5388", "#443C63", "#E8E2F6"], violetL: ["#CDC2EA", "#B5A8DA", "#9082B6", "#6A5E8A", "#F4F0FC"],
    railR: ["#3F78CC", "#2F62B2", "#234A8A", "#18335F", "#CFE0FA"], railRL: ["#8DB4F0", "#6F9BE0", "#4F77B6", "#375587", "#E6F0FF"], railL: ["#8F72DC", "#7759C4", "#573F98", "#3C2B6C", "#E9DFFF"], railLL: ["#C6B0FF", "#AD94F0", "#8469C4", "#5E4992", "#F5F0FF"], railOn: ["#E2D0FF", "#D3BBFF", "#B498EA", "#957AD0", "#FFFFFF"],
    terra: ["#C48E67", "#A9714B", "#83563A", "#5E3E2B", "#F2DFD0"], terraL: ["#DDB596", "#CB9C7B", "#A3795C", "#775742", "#F8EBE0"], wheat: ["#EBCB82", "#D8B25E", "#AD8C45", "#7D6533", "#FBEFCF"], table: ["#F9F3E6", "#F1E8D6", "#CFC4AD", "#A29781", "#FFFDF6"], base: ["#DED4C0", "#CFC3AC", "#A99D86", "#7D7363", "#F4EEE1"], straw: ["#D3C193", "#BFAC7C", "#998860", "#6F6246", "#F3EBD5"], lamp: ["#FFF0C4", "#FFE7AC", "#F2D088", "#D8B25E", "#FFF9E6"],
  }),
  lever: { dur: 10, ready: ["voters", "council", "president"], runs: { main: {
    steps: [step("stand", 0.015, 0.16, ["voters", "council"]), step("check", 0.17, 0.32, ["council", "president"]), step("vote", 0.32, 0.5, ["voters", "president"]), step("runoff", 0.51, 0.68, ["voters", "president"]), step("decree", 0.695, 0.84, ["leader", "president"]), step("oath", 0.855, 1, ["president", "assembly", "judiciary", "council"])],
    gates: [{ at: 0.16, by: "press", say: "jam", then: "check", dur: 4.6, name: { zh: "审查资格", en: "Review eligibility" }, focus: ["council"] }, { at: 0.5, by: "release", wait: 0.8, say: "short", then: "short", dur: 2, name: { zh: "前两名决选", en: "Hold the runoff" }, focus: ["president", "voters"] }],
    after: [{ id: "hold", from: 0, to: 0.7, say: "oath", focus: ["president", "assembly", "judiciary", "council"] }, { id: "left", from: 0.7, to: 4, say: "done", focus: ["voters", "experts", "leader", "president"] }],
  } } },
  chapters: { exec: { turn: 0, lift: { roof: 0.3 }, nodes: ["leader", "experts", "president", "cabinet"] }, parl: { turn: 6, lift: { hall: 0.5, roof: 0.5 }, nodes: ["assembly", "council", "cabinet"] }, elec: { turn: 0, nodes: ["voters", "council", "president", "assembly", "experts"] }, jud: { turn: 10, lift: { roof: 0.5 }, nodes: ["council", "expediency", "judiciary"] }, local: { turn: 26, lift: { roof: 0.6 }, nodes: ["local"] }, party: { turn: 22, nodes: ["revision", "leader", "voters"] } },
};
