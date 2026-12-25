/* 英国。一眼要看出的一点：首相楼没有自己的底座，靠一座描图纸桥挂在下议院旁边。
   不透光的实纸是法律写的，透光、带虚线边的描图纸是惯例。
   一根因果线：座席坐满往下沉 → 齿条压着轮子转 → 轮子把桥推出去 → 桥头的斜面把首相楼抬起来。
   座席一松，桥抽回来，楼沉一格，名牌却还在槽里，拉条就顶在岔口上：要插进一块描图纸牌，把断开的轨道接上，才走得下去。 */
import {
  type Kit, type Mat, type Paint, type Solid, type V2, type V3, D2R, FACE, Node, PT, R4, RX, RY, RZ, S, S3, T, aim, arcP, at, ball, ballot, ballotBox, box, card, circ, clamp, columns, crowd, curtain, draw, easeIn, easeInOut,
  folder, gable, hip, house, ink, inv, lerp, lerp3, lever, mini, moved, mul, ngon, paint, palette, prism, rng, rod, seen, skin, smooth, steps, strip, strut, thin, trees, turntable, windows, words,
} from "../kit";
import { type Built, type PaperData, type PaperModel, type Show } from "../play/types";

/* ───────── 尺寸 ─────────
   一条轴线 x = AX：选民、票箱、格子架、下议院的过道、君主的书桌都在上面。
   下议院 X0…X1、Z0…Z1，地面高 F；两边各 ROWS 排座席，越往外越高。 */
const AX = -2.1, X0 = -5.4, X1 = 1.2, Z0 = -4.4, Z1 = 3.6, F = 1.7, ROWS = 5, GAP = 0.62, SD = 0.5, SH = 0.2, ZA = -3.75, ZB = 3.3;
/* 首相楼：中心 TX、TZ，半宽 TW。YL 沉下去时楼底的高度，YH 桥托住时的高度。
   桥：高正好是 YH-YL，桥头是一个长 NR 的斜面；桥尖从 XN0 走到 XN1，碰到楼的左脚（TX-TW）楼才开始升 */
const TX = 5.6, TZ = -0.2, TW = 1, TD = 0.9, TH = 2.8, YL = 0.68, YH = 1.58, XN0 = 1.7, XN1 = 6.4, NR = 1.1, LB = 5.7, BW = 0.72, TOUCH = (TX - TW - XN0) / (XN1 - XN0);
/* 座席沉 SINK，齿条压着小轴（半径 WR·SINK/桥的行程），大轮半径 WR 贴着桥面走 */
const SINK = 0.36, WR = 0.62, WX = 2, WY = YH + WR;
/* 君主的敞厅：台高 PY，书桌、收信口、寄信口；绳子的高度 YC；解散的推杆在 YR */
const PZ = -7.4, PY = 2.6, YC = 4.5, YR = 2.35, ZD = -6.55, ZG0 = Z0 + 0.42, ZG1 = Z1 - 0.34;
/* 格子架和票箱 */
const ZR = 5.1, COLS = 13, CW = 0.4, ZX = 7.35;
/* 岔口板：u 是行程；主道从 KA 到 KF，岔成上下两条，中间断开的一截等着插牌 */
const KA = 2.9, KF = 0.1, KP: V2 = [-2.35, -0.45], KE = -3, KY = 0.75, KB = [1.17, 0.33], PH = 0.74, FP = seen(2.55, 7.75), FT = 14;
/* 一届五年（gbD4），数据里没有这个数 */
const TERM = 5;
const DASH = "#62583A", { ln, pl, rf, fillP, speck, rule, hatch, ring, dot } = paint;
const bare = (M: Solid) => skin(M, PT.bare);
const pt = (m: Mat, p: V3): V3 => [m[0] * p[0] + m[1] * p[1] + m[2] * p[2] + m[9], m[3] * p[0] + m[4] * p[1] + m[5] * p[2] + m[10], m[6] * p[0] + m[7] * p[1] + m[8] * p[2] + m[11]];
const dashed = (x: CanvasRenderingContext2D, f: () => void, a = 0.24, b = 0.13) => { x.setLineDash([a, b]); f(); x.setLineDash([]); };

/* ───────── 描图纸：看得见后面，一圈虚线边 ───────── */
const traceP: Paint = (x, w, h, P, _r, o) => { rf(x, "#FFFDF4", 0.12, 0, 0, w, h); dashed(x, () => pl(x, paint.inset(P, 0.04), 0.08, 1, DASH)); if (o.t) bold(x, o.t as string, w / 2, h / 2, (o.z as number) || 0.4, w * 0.84); };
/* 描图纸上的字：先垫一块不透的底，再描粗一点 */
const bold = (x: CanvasRenderingContext2D, t: string, X: number, Y: number, z: number, w: number) => { for (const [a, b] of [[-0.011, 0], [0.011, 0]]) words(x, t, X + a, Y + b, z, w, { c: "#201C12" }); };
const trace = (M: Solid, o: Record<string, unknown> = {}, p: Paint = traceP, a = 0.5) => { M.alpha = a; M.line = false; M.f.forEach((f) => { f.m = "trace"; ink(f, p, o, { grain: 0, den: 1.3 }); }); return M; };
/** 一张立着的描图纸片，底边在原点。背面先画，正面的字才不会被盖灰 */
const sheet = (P: V2[], p: Paint = traceP, o: Record<string, unknown> = {}, a = 0.5) => { const M = card(P, "trace", [p, o, { grain: 0, den: 1.5 }], [traceP, {}, { grain: 0 }], 0.02); M.alpha = a; M.line = false; M.f = [M.f[1], M.f[0]]; return M; };
/* 信：一个信封，没有火漆 */
const letterP: Paint = (x, w, h, P, r) => { traceP(x, w, h, P, r, {}); pl(x, [[0.05, 0.05], [w / 2, h * 0.58], [w - 0.05, 0.05]], 0.03, 0.85, DASH, false); for (const v of [0.7, 0.82]) ln(x, [w * 0.3, h * v], [w * 0.7, h * v], 0.026, 0.6, DASH); };
/* 名牌：一个人的外形，下面一条写字 */
const PLATE: V2[] = [[-0.82, 0], [0.82, 0], [0.82, 0.8], ...arcP(0, 0.8, 0.68, 0.62, 0, 72, 7), ...arcP(0, 1.7, 0.35, 0.35, -56, 236, 18), ...arcP(0, 0.8, 0.68, 0.62, 108, 180, 7), [-0.82, 0.8]];
const plateP: Paint = (x, w, h, P, _r, o) => { const c = w / 2; fillP(x, P, "#FFFDF4", 0.34); rf(x, "#FFFDF4", 0.72, 0.06, h - 0.76, w - 0.12, 0.7); fillP(x, circ(c, h - 1.7, 0.27, 20), "#B9783F", 0.34); ring(x, c, h - 1.7, 0.27, 0.035, DASH, 0.9); pl(x, [[c - 0.2, h - 1.38], [c, h - 0.92], [c + 0.2, h - 1.38]], 0.035, 0.8, DASH, false); dashed(x, () => { pl(x, paint.inset(P, 0.045), 0.08, 1, DASH); ln(x, [0.06, h - 0.79], [w - 0.06, h - 0.79], 0.05, 0.9, DASH); }); bold(x, o.t as string, c, h - 0.4, 0.56, w * 0.84); };

const DITCH: V2[] = [[X1, TZ - 1.5], [TX - 0.4, TZ - 1.8], ...arcP(TX + 0.35, TZ, 1.75, 1.8, -90, 90, 12), [TX - 0.4, TZ + 1.8], [X1, TZ + 1.5]];
/* ───────── 台面：割过的草坪，一条宽路，首相楼底下是一条沟，只有虚线画的空地基 ───────── */
const ground = (k: Kit) => turntable(k, { m: "table", rim: "bone", band: "#6B7045", marks: [{ c: "#6B7045", shape: "arch" }, { c: "#B9783F", shape: "bar" }, { c: "#6B7045", shape: "arch" }, { c: "#77708A", shape: "bar" }], draw: (x) => {
  x.save(); x.beginPath(); x.arc(0, 0, 9.3, 0, 7); x.clip(); for (let i = -7; i < 7; i++) rf(x, i % 2 ? "#A9AE7E" : "#C6C99E", 0.42, i * 1.4, -9.4, 1.4, 18.8);
  rf(x, "#EEE7D8", 1, AX - 1.5, -9.4, 3, 18.8); for (const s of [-1.5, 1.5]) ln(x, [AX + s, -9.4], [AX + s, 9.4], 0.03, 0.4); for (let i = 0; i < 26; i++) ln(x, [AX - 1.5, -9.4 + i * 0.74], [AX + 1.5, -9.4 + i * 0.74], 0.016, 0.16);
  x.restore(); /* 桥下和楼下是一条深沟：楼悬在上面，没有地基，只有虚线 */
  const Q = DITCH; fillP(x, Q, "#3C3F45", 0.96); pl(x, Q, 0.09, 1, "#FBF8F0"); pl(x, Q, 0.03, 0.8); for (let i = 0; i < 16; i++) { const a = X1 + 0.5 + ((i * 1.37) % 5.6), b = TZ - 1.55 + ((i * 0.83) % 3.1); ln(x, [a, b], [a + 0.42, b], 0.03, 0.3, "#FBF8F0"); }
  dashed(x, () => pl(x, R4(TX - TW, TZ - TD, TW * 2, TD * 2), 0.08, 0.95, "#F3EFE2"), 0.26, 0.17); dashed(x, () => { ln(x, [TX - TW, TZ - TD], [TX + TW, TZ + TD], 0.035, 0.6, "#F3EFE2"); ln(x, [TX + TW, TZ - TD], [TX - TW, TZ + TD], 0.035, 0.6, "#F3EFE2"); });
} });

/* ───────── 下议院：揭了顶的长厅，两边座席面对面 ───────── */
/* 座席台面：一席一道刻线 */
const tickP: Paint = (x, w, h, P, r, o) => { const n = o.n as number, v = h > w; speck(x, r, w, h, 0.4); for (let i = 1; i < n; i++) { const a = ((v ? h : w) * i) / n; if (v) ln(x, [w * 0.12, a], [w * 0.88, a], 0.022, 0.62); else ln(x, [a, h * 0.12], [a, h * 0.88], 0.022, 0.62); } pl(x, P, 0.03, 0.5); };
const aisleP: Paint = (x, w, h, P, r) => { speck(x, r, w, h); const v = h > w; for (let i = 1; i < 14; i++) { const a = ((v ? h : w) * i) / 14; if (v) ln(x, [0, a], [w, a], 0.018, 0.3); else ln(x, [a, 0], [a, h], 0.018, 0.3); } if (v) rf(x, "#2B2C20", 0.85, w / 2 - 0.06, 0.3, 0.12, h - 0.6); else rf(x, "#2B2C20", 0.85, 0.3, h / 2 - 0.06, w - 0.6, 0.12); rule(x, P, 0.05, 0.03, 0.5); };
const calP: Paint = (x, w, h, P, r) => { speck(x, r, w, h); const c = w / TERM; for (let i = 0; i < TERM; i++) { rf(x, i % 2 ? "#EEE7D8" : "#FBF8F0", 1, i * c + 0.05, 0.16, c - 0.1, h - 0.22); pl(x, R4(i * c + 0.05, 0.16, c - 0.1, h - 0.22), 0.026, 0.7); for (let j = 0; j < 3; j++) ln(x, [i * c + 0.12, 0.26 + j * 0.1], [i * c + c - 0.12, 0.26 + j * 0.1], 0.016, 0.4); dot(x, (i + 0.5) * c, 0.08, 0.03, "#36332D"); } pl(x, P, 0.04, 0.8); };

interface Seat { n: Node; p: V3; a: number; t0: number; cx: number; sd: number; v: number }
const commons = (k: Kit, seats: number) => {
  const p = k.part("commons"), PER = Math.max(6, Math.min(13, Math.round(seats / 50))), base = box(X0, X1, 0, F, Z0, Z1, "leaf", { cap: "bone" });
  for (const i of [1, 2, 3, 4]) { windows(base.f[i], i % 2 ? 6 : 8, { w: 0.42, h: 0.62, y: 0.42, arch: true, pad: 0.4, skip: i === 2 ? [2, 3, 4, 5] : [] }); strip(base.f[i], F - 0.2, 0.14); strip(base.f[i], 0, 0.16); }
  /* 右墙上的口子：桥从这里出来 */
  draw(base.f[2], "mouth", (x, _r, _w, h) => { const u = Z1 - TZ, P = R4(u - BW - 0.09, h - YH - 0.07, BW * 2 + 0.18, YH - YL + 0.14); fillP(x, P, "#23241A"); pl(x, P, 0.06, 0.95, "#4B4F2F"); });
  p.fold(skin(base, PT.stone, PT.floor, { s: 0.28 }), { at: 0.1 });
  const up = p.lift("hall", 1.9), floor = box(AX - GAP, AX + GAP, F, F + 0.03, Z0 + 0.2, Z1, "table"); ink(floor.f[5], aisleP); p.put(bare(floor), { to: up, at: 0.3 });
  /* 两边座席：一整件，坐满就往下沉 */
  const bank = p.joint("bank", { to: up, how: "pop", at: 0.34, base: [AX, F, 0] }), xs = (s: number, r: number) => AX + s * (GAP + (r + 0.5) * SD), top = (r: number) => F + 0.12 + r * SH;
  for (const s of [-1, 1]) for (let r = 0; r < ROWS; r++) { const M = box(xs(s, r) - SD / 2, xs(s, r) + SD / 2, F - 0.5, top(r), ZA, ZB, "olive", { cap: "leaf" }); ink(M.f[5], tickP, { n: Math.round(seats / (ROWS * 2)) }, { den: 1.2 }); bank.put(bare(M)); }
  const R = rng(7), cache = Array.from({ length: 6 }, (_, i) => mini("#EFD199", i)), list: Seat[] = [];
  for (const s of [-1, 1]) for (let r = 0; r < ROWS; r++) for (let j = 0; j < PER; j++) { const z = lerp(ZB, ZA, (j + 0.5) / PER), n = bank.sub("seat", cache[(r * 5 + j * 3 + (s > 0 ? 2 : 0)) % 6]); list.push({ n, p: [xs(s, r), top(r) + 0.012, z], a: (s < 0 ? 61 : 241) * D2R, t0: ((j + r * 0.18) / (PER + 1)) * 0.52 + 0.1, cx: AX + (((r * 5 + j * 4 + (s > 0 ? 7 : 0)) % COLS) - (COLS - 1) / 2) * CW, sd: s, v: R() }); }
  /* 墙：左边和后面高一点，右边和前面低 */
  const wall = (M: Solid, f: number, n: number) => { windows(M.f[f], n, { w: 0.4, h: 0.72, y: 0.62, arch: true, pad: 0.3 }); strip(M.f[f], 1.4, 0.1); return bare(M); };
  p.put([wall(box(X0, X0 + 0.18, F, F + 1.62, Z0, Z1, "leaf", { cap: "olive" }), 2, 8)], { to: up, at: 0.42 }); p.put([bare(box(X1 - 0.18, X1, F, F + 1.16, Z0, Z1, "leaf", { cap: "olive" }))], { to: up, at: 0.44 });
  for (const s of [-1, 1]) p.put(bare(box(AX + s * (GAP + ROWS * SD) - (s < 0 ? 0 : ROWS * SD), AX + s * (GAP + ROWS * SD) + (s < 0 ? ROWS * SD : 0), F, F + 0.34, Z1 - 0.18, Z1, "leaf", { cap: "olive" })), { to: up, at: 0.46 });
  const G = card([[X0, F], [X1, F], [X1, F + 1.3], [AX, F + 2.5], [X0, F + 1.3]], "leaf", [PT.stone, { s: 0.28 }], [PT.stone, { s: 0.28 }], 0.18), g = p.joint("gable", { to: up, how: "grow", at: 0.48, base: [AX, F, Z0] }); g.put(G); g.m = T(0, 0, Z0 + 0.18);
  /* 五格日历：实纸，挂在山墙上 */
  const cal = p.joint("cal", { to: up, how: "drop", at: 0.7 }), CX = 2.7; cal.put(card(R4(AX - CX / 2, F + 1.06, CX, 0.72), "white", [calP], [PT.plain], 0.06)); cal.m = T(0, 0, Z0 + 0.3); const mark = cal.sub("mark", thin(card([[-0.27, -0.02], [0.27, -0.02], [0.27, 0.6], [-0.27, 0.6]], "copper", [PT.plain], undefined, 0.03)), ball([0, 0.72, 0], 0.08, "copper", 10, 6));
  /* 过道里：一张长案、一把椅子，和地槽里跑的滑块 */
  p.put([skin(box(AX - 0.3, AX + 0.3, F, F + 0.5, -2.7, -1.5, "copper", { cap: "apricot" }), PT.wood), skin(box(AX - 0.34, AX + 0.34, F, F + 0.48, -3.9, -3.5, "olive"), PT.wood)], { to: up, at: 0.6 });
  const run = p.joint("run", { to: up, how: "pop", at: 0.66 }); run.put(bare(box(-0.16, 0.16, 0, 0.2, -0.2, 0.2, "copper")), ball([0, 0.3, 0], 0.12, "copper", 10, 6));
  /* 解散的推杆：一道贴着台阶的横杆，从后往前把座席一排排按平 */
  const comb = p.joint("comb", { to: up, how: "pop", at: 0.68, base: [AX, F, 0] }), q = 0.075; for (const s of [-1, 1]) for (let r = 0; r < ROWS; r++) { const y = top(r) + 0.17; comb.put(thin(box(xs(s, r) - SD / 2 - q, xs(s, r) + SD / 2 + q, y - q, y + q, -q, q, "copper"))); if (r) comb.put(thin(box(xs(s, r) - (s * SD) / 2 - q, xs(s, r) - (s * SD) / 2 + q, y - SH, y, -q, q, "copper"))); }
  comb.put(box(AX - GAP, AX + GAP, top(0) + 0.115, top(0) + 0.225, -q, q, "copper"), box(AX - 0.07, AX + 0.07, top(0) + 0.1, YR, -0.07, 0.07, "copper"), ball([AX, YR, 0], 0.13, "copper", 10, 6));
  const shaft = up.sub("shaft", strut(0.12, "copper"));
  /* 齿条：钉在右边座席上，跨过矮墙伸到外面，跟着座席沉 */
  const zw = TZ + 0.34, bar = p.joint("bar", { to: up, how: "pop", at: 0.72, base: [WX, F, zw] }), hub = (WR * SINK) / (XN1 - XN0), rackP: Paint = (x, w, h, P, r) => { speck(x, r, w, h); for (let i = 0; i < h / 0.09; i++) ln(x, [w * 0.45, i * 0.09], [w, i * 0.09], 0.03, 0.8); pl(x, P, 0.03, 0.7); };
  bar.put(bare(box(X1 - 0.6, WX - hub, F + 1.24, F + 1.4, zw - 0.09, zw + 0.09, "olive")), skin(box(WX - hub - 0.16, WX - hub, F - 0.02, F + 1.4, zw - 0.09, zw + 0.09, "olive"), rackP), prism(ngon(X1 - 0.5, zw, 0.13, 10), F + 0.9, F + 1.24, "olive"));
  const gear: V2[] = Array.from({ length: 80 }, (_, i) => { const a = ((i + 0.5) / 80) * Math.PI * 2, v = i % 4 < 2 ? WR : WR * 0.89; return [Math.cos(a) * v, Math.sin(a) * v]; }), gearP: Paint = (x, w, h, P, r) => { const c = w / 2; speck(x, r, w, h); ring(x, c, h / 2, c * 0.74, 0.03, undefined, 0.6); for (let i = 0; i < 5; i++) { const a = (i / 5) * 6.2832 - 1.57; fillP(x, circ(c + Math.cos(a) * c * 0.47, h / 2 + Math.sin(a) * c * 0.47, c * 0.17, 14), "#4A2F18", 0.85); } pl(x, P, 0.03, 0.7); };
  const w = k.part("wheel"), wh = w.joint("wheel", { how: "grow", at: 0.7, base: [WX, WY, zw - 0.2] }); wh.put(card(gear, "copper", [gearP], undefined, 0.12), rod([0, 0, -0.05], [0, 0, 0.26], hub * 2.4, "bone", 10)); w.put(thin(rod([X1, WY, zw - 0.36], [WX, WY, zw - 0.36], 0.09, "bone")), { at: 0.68 }); k.place(w); k.tie("works", w.node, "assembly", "pm", "lever");
  p.top = up; p.label = [X0 + 0.1, F + 1.7, Z1 - 1.1]; p.line = [AX, F + 1.4, 0]; k.place(p, { org: "assembly" });
  k.glows.push({ node: up, p: [AX, F + 1, 0.4], r: 5, a: 0.15 }, { node: p.node, p: [AX, 0.9, Z1], r: 3, a: 0.12 });
  const st = { key: "" };
  return {
    up, list, floor: () => up.m[10],
    /** 座席：idle 摆好等着；el 选出来几成；v 举牌几成；zg 横杆扫到哪；sink 沉多少 */
    set(idle: number, el: number, v: number, zg: number, sink: number) {
      bank.m = T(0, -sink, 0); bar.m = T(0, -sink, 0); comb.m = T(0, 0, zg); shaft.m = aim([AX, YR, Z0 - 0.2], [AX, YR, zg]); const key = [idle, el, v, zg].join(); if (key === st.key) return; st.key = key;
      for (const q of list) {
        const t = idle > 0 ? 1 : inv(q.t0, q.t0 + 0.36, el), up1 = v > 0 && q.v < 0.56 ? smooth(inv(q.v * 0.9, q.v * 0.9 + 0.3, v)) : 0, f = smooth(inv(-0.1, 0.42, zg - ZG0 - (q.p[2] - ZG0))) * (zg > ZG0 + 0.01 ? 1 : 0); q.n.hidden = t <= 0; if (t <= 0) continue; q.n.skin = up1 > 0.45 && f < 0.5 ? 3 : 0;
        if (t < 1) { const A: V3 = [q.cx, 1.5, ZR - 0.45], B: V3 = [AX + q.sd * 0.24, F + 0.85, Z1 + 0.2], C: V3 = [AX + q.sd * 0.24, F + 0.6, q.p[2]], w = t < 0.32 ? lerp3(A, B, smooth(t / 0.32)) : t < 0.7 ? lerp3(B, C, (t - 0.32) / 0.38) : lerp3(C, q.p, smooth((t - 0.7) / 0.3)); if (t >= 0.7) w[1] += Math.sin(((t - 0.7) / 0.3) * Math.PI) * 0.5; q.n.m = mul(T(...w), RY(lerp(FACE * D2R, q.a, inv(0.7, 1, t))), S(0.62)); continue; }
        q.n.m = mul(T(q.p[0], q.p[1] + up1 * 0.16, q.p[2]), RX(f * 1.5), RY(q.a), S3(0.62, 0.62 * (idle > 0 ? Math.max(0.02, idle) : 1), 0.62));
      }
    },
    slide(u: number, on: boolean) { run.m = T(AX, F + 0.03, lerp(Z1 - 0.3, -1.2, u)); run.hidden = !on; }, turn(u: number) { mark.m = T(AX - CX / 2 + (CX / TERM) * (0.5 + u * (TERM - 1)), F + 1.08, 0.05); }, wheel(d: number) { wh.m = mul(T(WX, WY, zw - 0.2), RZ(d / WR)); },
  };
};

/* ───────── 描图纸桥 ───────── */
const girderP: Paint = (x, w, h, P, r, o) => { traceP(x, w, h, P, r, {}); if (!o.t) return; const n = Math.round((w - NR) / 0.72); dashed(x, () => { for (let i = 0; i < n; i++) { const a = ((w - NR) * i) / n, b = ((w - NR) * (i + 1)) / n; ln(x, [b, 0.06], [b, h - 0.06], 0.05, 0.8, DASH); if (i < n - 6 || i > n - 3) { ln(x, [a, 0.06], [b, h - 0.06], 0.04, 0.7, DASH); ln(x, [b, 0.06], [a, h - 0.06], 0.04, 0.7, DASH); } } }); rf(x, "#FFFDF4", 0.6, w - 4.42, 0.16, 1.9, h - 0.32); bold(x, o.t as string, w - 3.47, h / 2, 0.66, 1.7); };
const bridge = (k: Kit) => {
  const h = YH - YL, P: V2[] = [[-LB, 0], [0, -0.02], [-NR, -h], [-LB, -h]], M = moved(prism(P, -BW, BW, "trace"), RX(Math.PI / 2)), p = k.part("bridge"), n = p.joint("deck", { how: "grow", at: 0.8, base: [X1, YL, TZ] }); trace(M, {}, girderP, 0.6); ink(M.f[M.f.length - 1], girderP, { t: k.t("惯例", "Convention") }, { grain: 0, den: 1.5 }); n.put(M);
  k.place(p); k.tie("trace", p.node, "president", "pm", "assembly", "lever"); return n;
};

/* ───────── 首相楼：四根导杆中间悬着，楼脚不着地 ───────── */
const slotP: Paint = (x, w, h, P, r) => { PT.brick(x, w, h, P, r, {}); const c = w / 2, Q = R4(c - 0.86, h - 2.72, 1.72, 2.16); fillP(x, Q, "#3B2817"); pl(x, Q, 0.07, 0.9, "#F5E0CB"); };
const tower = (k: Kit) => {
  const g = k.part("rails"); for (const a of [-1, 1]) for (const b of [-1, 1]) { const X = TX + a * (TW + 0.13), Z = TZ + b * (TD + 0.13); g.put([box(X - 0.06, X + 0.06, 0, YL + 2.6, Z - 0.06, Z + 0.06, "bone"), box(X - 0.17, X + 0.17, 0, 0.1, Z - 0.17, Z + 0.17, "bone"), box(X - a * 0.24 - 0.09, X - a * 0.24 + 0.15, YL - 0.1, YL - 0.012, Z - 0.09, Z + 0.09, "bone")], { at: 0.4 }); }
  k.place(g);
  const p = k.part("pm"), n = p.joint("body"); n.m = T(TX, YH, TZ); const B = box(-TW, TW, 0.16, TH, -TD, TD, "apricot"); ink(B.f[1], slotP); for (const i of [2, 3, 4]) { windows(B.f[i], 2, { rows: 3, w: 0.38, h: 0.6, y: 0.3, pad: 0.24 }); strip(B.f[i], 1.02, 0.07); strip(B.f[i], 1.92, 0.07); } p.fold(skin(B, PT.brick, PT.plain), { to: n, at: 0.44 }); p.put([bare(box(-TW - 0.1, TW + 0.1, 0, 0.16, -TD - 0.1, TD + 0.1, "copper")), bare(box(-0.92, 0.92, 0.5, 0.62, TD, TD + 0.26, "copper"))], { to: n, at: 0.5 });
  const up = p.lift("roof", 1.3, n), R = gable(-TW - 0.16, TW + 0.16, TH + 0.12, 1.45, -TD - 0.16, TD + 0.16, "copper", "z", "apricot"); R.f.forEach((f, i) => { if (i === 2 || i === 4) ink(f, PT.tile, { s: 0.24 }); else if (i) { windows(f, 1, { w: 0.4, h: 0.5, y: 0.3, arch: true }); ink(f, PT.plain); } }); p.fold(R, { to: up, at: 0.54 }); p.put([bare(box(-TW - 0.18, TW + 0.18, TH, TH + 0.13, -TD - 0.18, TD + 0.18, "bone")), skin(box(0.34, 0.8, TH + 0.5, TH + 1.75, -0.62, -0.22, "apricot", { cap: "bone" }), PT.brick), prism(ngon(0.46, -0.42, 0.09, 8), TH + 1.75, TH + 1.98, "copper"), prism(ngon(0.68, -0.42, 0.09, 8), TH + 1.75, TH + 1.98, "copper")], { to: up, at: 0.6 });
  /* 收绳子的小臂，两个滑轮 */
  p.put([rod([-TW, TH - 0.1, TD - 0.1], [-TW - 0.42, TH - 0.1, TD + 0.42], 0.09, "bone"), ...[0, -0.36].map((y) => prism(ngon(-TW - 0.42, TD + 0.42, 0.14, 12), TH - 0.12 + y, TH - 0.04 + y, "copper")), rod([-TW - 0.42, TH - 0.5, TD + 0.42], [-TW - 0.42, TH, TD + 0.42], 0.06, "bone")], { to: n, at: 0.7 });
  p.top = n; p.label = [TW * 0.3, TH + 1.1, TD]; p.line = [0, TH + 1.7, 0]; k.place(p, { org: "pm" }); k.belong("pm", g.node); k.glows.push({ node: n, p: [TW, 1.8, 0], r: 2.2, a: 0.24 }, { node: n, p: [0, 1.4, TD], r: 2, a: 0.14 }); return n;
};

/* ───────── 君主：高台上的敞厅，一张书桌，左边收信，右边寄信，没有人像 ───────── */
const monarch = (k: Kit) => {
  const p = k.part("monarch"); for (let i = 0; i < 3; i++) { const v = i * 0.24, y = [0, 1.2, 2, PY]; p.fold(skin(box(-2.15 + v, 2.15 - v, y[i], y[i + 1], -1.7 + v, 1.7 - v, "bone", { cap: "table" }), PT.stone, PT.floor, { s: 0.3 }), { at: 0.16 + i * 0.05 }); }
  p.put([columns(-1.42, 1.42, 0.98, 2, PY, PY + 2.2, 0.13, "table"), columns(-1.42, 1.42, -0.98, 4, PY, PY + 2.2, 0.13, "table")].flat(), { at: 0.36 });
  const up = p.lift("roof", 1.3); p.fold(skin(box(-1.75, 1.75, PY + 2.2, PY + 2.46, -1.3, 1.3, "apricot", { cap: "copper" }), PT.band, PT.seam, { n: 2 }), { to: up, at: 0.44 }); const H = hip(-1.55, 1.55, PY + 2.46, 0.5, -1.1, 1.1, "copper", 0.8); p.fold(skin(H, PT.seam, PT.plain), { to: up, at: 0.5 });
  const dz = ZD - PZ, desk = [skin(box(-0.72, 0.72, PY + 0.66, PY + 0.78, dz - 0.36, dz + 0.36, "copper", { cap: "apricot" }), PT.wood), ...[-0.62, 0.62].map((x) => bare(box(x - 0.09, x + 0.09, PY, PY + 0.66, dz - 0.3, dz + 0.3, "copper")))]; p.put(desk, { at: 0.56 });
  const tray = (x: number, t: string) => { const M = box(x - 0.36, x + 0.36, PY, PY + 0.94, dz - 0.2, dz + 0.42, "apricot", { cap: "copper" }); ink(M.f[1], (c, w, h, P, r, o) => { PT.bare(c, w, h, P, r, {}); rf(c, "#2B1C10", 0.95, w * 0.14, 0.1, w * 0.72, 0.11); words(c, o.t as string, w / 2, h * 0.62, 0.52, w * 0.8); rule(c, P, 0.05, 0.026, 0.5); }, { t }, { den: 1.5 }); return [skin(M, PT.bare, PT.slot), rod([x, PY + 0.94, dz - 0.1], [x, YC + 0.05, dz - 0.1], 0.07, "bone"), prism(ngon(x, dz - 0.1, 0.14, 12), YC - 0.06, YC + 0.04, "copper")]; };
  p.put([...tray(-1.2, k.t("收", "In")), ...tray(1.2, k.t("寄", "Out"))], { at: 0.6 });
  /* 闸：书桌中间一块压板，压下去，前面的实纸闸柄跟着翻，推动推杆 */
  const pad = p.joint("pad", { how: "pop", at: 0.62, base: [0, PY + 0.78, dz] }); pad.put(bare(box(-0.4, 0.4, 0, 0.1, -0.24, 0.24, "olive"))); const gate = p.joint("gate", { how: "pop", at: 0.64, base: [0, PY, dz + 0.5] }); gate.put(bare(box(-0.07, 0.07, 0, 0.62, -0.05, 0.05, "olive")), rod([-0.3, 0.6, 0], [0.3, 0.6, 0], 0.13, "olive", 8)); p.put([bare(box(-0.16, 0.16, YR - 0.2, PY + 0.04, 1.2, 1.46, "olive"))], { at: 0.64 });
  p.top = up; p.label = [-1.3, PY + 2.5, 1.3]; p.line = [0, PY + 3, 0]; k.place(p, { org: "president", at: [AX, PZ] }); k.glows.push({ node: p.node, p: [0, PY + 1.2, dz], r: 2.8, a: 0.26 });
  return { set(u: number) { pad.m = T(0, PY + 0.8 - u * 0.09, dz); gate.m = mul(T(0, PY + 0.02, dz + 0.52), RX(u * 1.15)); } };
};

/* ───────── 格子架：一格一席 ───────── */
const colP: Paint = (x, w, h, P, r, o) => { speck(x, r, w, h); const n = 3, c = h / n; for (let i = 0; i < n; i++) { const Q = R4(0.045, i * c + 0.05, w - 0.09, c - 0.1); fillP(x, Q, "#2F3120"); if (o.on) { fillP(x, R4(0.09, i * c + 0.12, w - 0.18, c - 0.17), "#FBF3DF"); dot(x, w / 2, i * c + c * 0.42, 0.07, "#6B7045"); fillP(x, [[w / 2 - 0.1, i * c + c * 0.82], [w / 2 + 0.1, i * c + c * 0.82], [w / 2 + 0.07, i * c + c * 0.56], [w / 2 - 0.07, i * c + c * 0.56]], "#6B7045"); } pl(x, Q, 0.02, 0.6); } pl(x, P, 0.025, 0.6); };
const rack = (k: Kit) => {
  const p = k.part("rack"), W = (COLS * CW) / 2, H = 1.74; p.put([bare(box(-W - 0.14, W + 0.14, 0, 0.16, -0.24, 0.24, "olive")), bare(box(-W - 0.14, -W, 0.16, H + 0.16, -0.2, 0.2, "olive")), bare(box(W, W + 0.14, 0.16, H + 0.16, -0.2, 0.2, "olive")), bare(box(-W - 0.14, W + 0.14, H + 0.16, H + 0.26, -0.24, 0.24, "olive")), bare(box(-W, W, 0.16, H + 0.16, -0.16, 0, "leaf"))]);
  const cols = Array.from({ length: COLS }, (_, i) => { const n = p.joint("col" + i, { how: "pop", base: [0, 0.16, 0] }), M = card(R4(-CW / 2, 0, CW, H), "leaf", [colP, { on: 0 }, { den: 1.3 }], null, 0), f = M.f[0], b = f.ink!; ink(f, colP, { on: 1 }, { den: 1.3 }); f.skins = [f.ink!]; f.ink = b; M.f.length = 1; M.line = false; n.put(M); n.m = T(-W + (i + 0.5) * CW, 0.16, 0.012); return n; });
  p.label = [-W + 0.4, H + 0.3, 0.2]; p.line = [0, H + 0.5, 0]; k.place(p, { org: "funnel", at: [AX, ZR] }); return { cols, H: H + 0.3 };
};

/* ───────── 岔口板：轨道上实线是法律，虚线是惯例。两条岔道都断了一截，插进一块牌才接得上 ───────── */
/* 桌面坐标 → 板上坐标用同一个矩阵，旋钮和牌子都靠它对位 */
const FM: Mat = mul(T(FP[0], 0, FP[1]), RY(FT * D2R));
const knobAt = (u: number, b: number): V2 => (u <= 0.64 ? [lerp(KA, KF, u / 0.64), KY] : u < 0.68 ? [lerp(KF, KP[1], (u - 0.64) / 0.04), lerp(KY, KB[b], (u - 0.64) / 0.04)] : u < 0.8 ? [lerp(KP[1], KP[0], (u - 0.68) / 0.12), KB[b]] : [lerp(KP[0], KE, (u - 0.8) / 0.2), KB[b]]);
const forkP: Paint = (x, w, h, P, r, o) => {
  speck(x, r, w, h); const X = (v: number) => v + w / 2, Y = (v: number) => h - v, C = "#4B4F2F", ph = o.ph as [number, number][], solid = (a: V2, b: V2) => { ln(x, [X(a[0]), Y(a[1])], [X(b[0]), Y(b[1])], 0.13, 1, "#FBF8F0"); ln(x, [X(a[0]), Y(a[1])], [X(b[0]), Y(b[1])], 0.085, 1, C); }, soft = (a: V2, b: V2) => { ln(x, [X(a[0]), Y(a[1])], [X(b[0]), Y(b[1])], 0.13, 1, "#FBF8F0"); dashed(x, () => ln(x, [X(a[0]), Y(a[1])], [X(b[0]), Y(b[1])], 0.085, 1, DASH), 0.17, 0.12); };
  solid(knobAt(0, 0), knobAt(ph[0][1], 0)); soft(knobAt(ph[0][1], 0), [KF, KY]); for (const b of [0, 1]) { soft([KF, KY], [KP[1] + 0.04, KB[b]]); const Q = R4(X(KP[0]), Y(KB[b] - 0.18 + PH), KP[1] - KP[0], PH); fillP(x, Q, "#CBC2AE", 0.8); dashed(x, () => pl(x, Q, 0.045, 0.95, DASH)); (b ? solid : soft)([KP[0] - 0.03, KB[b]], [KE, KB[b]]); dot(x, X(KE), Y(KB[b]), 0.12, b ? C : DASH); }
  for (const [a] of ph) { const q = knobAt(a, 0); ln(x, [X(q[0]), Y(KY + 0.13)], [X(q[0]), Y(KY + 0.34)], 0.035, 0.7); } dot(x, X(KA), Y(KY), 0.12, C); dot(x, X(KF), Y(KY), 0.15, "#36332D"); rule(x, P, 0.08, 0.03, 0.55);
};
/* 牌子下边印着接上去的那一截 */
const choiceP: Paint = (x, w, h, P, r, o) => { rf(x, "#FFFDF4", 0.66, 0.06, 0.06, w - 0.12, h - 0.12); traceP(x, w, h, P, r, {}); dashed(x, () => ln(x, [0, h - 0.18], [w, h - 0.18], 0.085, 1, "#5E5638"), 0.17, 0.12); const t = o.t as string; bold(x, t, w / 2, h * 0.4, t.length > 12 ? 0.27 : 0.46, w * 0.9); };
const fork = (k: Kit, d: PaperData) => {
  const p = k.part("fork"), M = box(-3.25, 3.25, 0.1, 1.98, -0.4, 0, "table", { cap: "bone" }), ph = Object.values(d.motion.phases || {}).filter((q) => q[0] < 0.64).sort((a, b) => a[0] - b[0]); ink(M.f[1], forkP, { ph: ph.length ? ph : [[0.04, 0.2]] }, { den: 1.4 }); p.fold(skin(M, PT.stone, PT.bare, { s: 0.3 })); p.put(bare(box(-3.4, 3.4, 0, 0.1, -0.55, 0.2, "bone")));
  k.place(p, { m: FM, rise: 0.66 }); k.tie("fork", p.node, "pm", "assembly", "lever"); const knob = k.table.sub("knob", ball([0, 0, 0.13], 0.17, "copper", 14, 8), rod([0, 0, 0], [0, 0, 0.13], 0.1, "bone", 8)); k.belong("fork", knob);
  /* 台边：两片纸样，和两块等着插的牌 */
  const s = k.part("samples"), sol = card(R4(-0.62, 0, 1.24, 0.86), "olive", [(x, w, h, P, r, o) => { speck(x, r, w, h); words(x, o.t as string, w / 2, h / 2, 0.46, w * 0.84, { c: "#FAF7EF" }); pl(x, paint.inset(P, 0.06), 0.03, 0.8, "#FAF7EF"); }, { t: k.t("法律", "Law") }, { den: 1.5 }], [PT.plain], 0.12); s.joint("law", { how: "drop" }).put(sol, bare(box(-0.72, 0.72, -0.12, 0, -0.26, 0.14, "bone"))); s.on.law.m = mul(T(seen(-0.45, 9.75)[0], 0.12, seen(-0.45, 9.75)[1]), RY(FACE * D2R));
  s.joint("way", { how: "drop" }).put(bare(box(-0.92, 0.92, -0.12, 0, -0.26, 0.14, "bone"))); s.on.way.m = mul(T(seen(1.3, 9.75)[0], 0.12, seen(1.3, 9.75)[1]), RY(FACE * D2R)); s.on.way.sub("sheet", sheet(R4(-0.84, 0, 1.68, 0.86), traceP, { t: k.t("惯例", "Convention"), z: 0.5 }, 0.6)); k.place(s, { rise: 0.8 }); k.tie("samples", s.node, "president", "pm", "assembly", "lever", "voters", "funnel");
  const w = KP[1] - KP[0], stand = k.part("stand"), PR = [seen(3.35, 9.5), seen(5.3, 9.05)]; PR.forEach(([x, z], i) => { const j = stand.joint("s" + i, { how: "pop" }); j.m = mul(T(x, 0, z), RY(FACE * D2R)); j.put(bare(box(-0.98, 0.98, 0, 0.14, -0.2, 0.16, "bone"))); }); k.place(stand, { rise: 0.8 }); k.tie("fork", stand.node, "pm", "assembly", "lever");
  const plates = [k.t("辞职", "Resign"), k.t("请求解散", "Request dissolution")].map((t) => { const n = k.table.sub("choice", sheet(R4(-w / 2, 0, w, PH), choiceP, { t }, 0.62)); k.belong("trace", n); return n; });
  return { knob, plates, PR };
};

/* ───────── 周围 ───────── */
/* 上议院：小一号的长厅，和下议院平行。旁边一条窄道绕过去，通到君主那里 */
const lords = (k: Kit) => {
  const C: V2 = [-8.1, -1.2], p = k.part("lords"), w = 1.35, d = 2.3, b = 0.7, M = box(-w, w, 0, b, -d, d, "bone", { cap: "table" }); p.fold(skin(M, PT.stone, PT.floor, { s: 0.24 })); const up = p.lift("side", 1), L: Solid[] = [], P: V3[] = []; for (const s of [-1, 1]) for (let r = 0; r < 2; r++) { const x = s * (0.42 + r * 0.42), y = b + 0.12 + r * 0.18, Q = box(x - 0.21, x + 0.21, b, y, -d + 0.5, d - 0.3, "violet", { cap: "lilac" }); ink(Q.f[5], tickP, { n: 30 }); L.push(bare(Q)); for (let j = 0; j < 7; j++) P.push([x, y, lerp(-d + 0.75, d - 0.55, j / 6)]); } p.put(L, { to: up });
  const wall = (a: Solid, f: number, n: number) => { windows(a.f[f], n, { w: 0.28, h: 0.56, y: 0.36, arch: true, pad: 0.2 }); return bare(a); }; p.put([wall(box(-w, -w + 0.12, b, b + 1.2, -d, d, "lilac", { cap: "violet" }), 2, 6), wall(box(-w, w, b, b + 1.35, -d, -d + 0.12, "lilac", { cap: "violet" }), 1, 4), bare(box(w - 0.12, w, b, b + 0.55, -d, d, "lilac", { cap: "violet" }))], { to: up });
  const people = p.joint("people", { to: up, how: "pop", base: [0, b, 0] }), men = [0, 1, 2, 3].map((i) => mini("#B7AFC4", i)); P.forEach((q, i) => people.put(moved(men[i % 4], mul(T(...q), RY((q[0] < 0 ? 61 : 241) * D2R), S(0.56)))));
  p.top = up; p.label = [-w, b + 1.3, 0.6]; p.line = [0, b + 1.5, 0]; k.place(p, { org: "senate", at: C }); k.glows.push({ node: p.node, p: [0, 1.4, 0], r: 2.4, a: 0.14 });
  /* 窄道 */
  const way = k.part("lane"), LN: V2[] = [[X0 - 0.1, 1.9], [-6.15, 1.9], [-6.15, -5.2], [-4.4, -6.6]], strips: Solid[] = []; for (let i = 0; i < 3; i++) { const [a, c] = LN[i], [e, f] = LN[i + 1], l = Math.hypot(e - a, f - c), nx = (-(f - c) / l) * 0.2, nz = ((e - a) / l) * 0.2, Q = prism([[a + nx, c + nz], [e + nx, f + nz], [e - nx, f - nz], [a - nx, c - nz]], 0, 0.05 + i * 0.004, "olive", { cap: "leaf" }); strips.push(skin(Q, PT.bare, PT.band, { n: Math.round(l / 0.6) })); } way.put(strips, { how: "grow" }); k.place(way); k.tie("lane", way.node, "senate", "assembly"); const bill = k.table.sub("bill", card(R4(-0.3, 0, 0.6, 0.78), "white", [PT.band, { n: 6 }], [PT.plain], 0.05)); bill.hidden = true; k.belong("lane", bill);
  return { bill, LN };
};
/* 法院：平顶柱廊，旁边一块布告板。声明只贴在板上，不接解散的那根杆 */
const courts = (k: Kit) => {
  const p = k.part("courts"), up = p.lift("side", 1.1), w = 1.75, d = 1.05, h = 2.5; p.fold(skin(box(-w - 0.2, w + 0.2, 0, 0.34, -d - 0.2, d + 0.35, "bone", { cap: "table" }), PT.stone, PT.floor, { s: 0.2 })); p.put(steps(1.8, 0.34, d + 1, d + 0.35, "table")); const B = box(-w + 0.2, w - 0.2, 0.34, h, -d, d - 0.6, "lilac"); curtain(B.f[1], 6, 2, { a: 0.14, b: 0.2, t: 0.3 }); windows(B.f[2], 2, { w: 0.34, h: 1 }); p.fold(skin(B, PT.stone, PT.plain, { s: 0.3 }), { at: 0.5 }); p.put(columns(-w + 0.12, w - 0.12, d - 0.06, 6, 0.34, h, 0.12, "table"));
  p.fold(skin(box(-w - 0.12, w + 0.12, h, h + 0.4, -d - 0.12, d + 0.14, "violet", { cap: "lilac" }), PT.band, PT.floor, { n: 3 }), { to: up }); const j = p.joint("board", { how: "pop", base: [2.5, 0, 1.2] }); j.put(rod([2.5 - 0.5, 0, 1.2], [2.5 - 0.5, 1.7, 1.2], 0.09, "bone"), rod([3, 0, 1.2], [3, 1.7, 1.2], 0.09, "bone"), moved(card(R4(-0.68, 0.7, 1.36, 1.02), "violet", [PT.plain], [PT.plain]), T(2.5, 0, 1.28)));
  const note = j.sub("note", card(R4(-0.27, 0, 0.54, 0.7), "white", [PT.band, { n: 6 }], [PT.plain], 0.03)); p.top = up; p.label = [w * 0.3, h + 0.45, d]; p.line = [0, h + 0.7, 0]; k.place(p, { org: "council", at: seen(8.2, -3.1), turn: 12, scale: 0.9 }); k.glows.push({ node: p.node, p: [0, 1.4, d], r: 2.4, a: 0.2 });
  return { put(u: number, w2: number) { note.m = mul(T(2.5, lerp(3.2, 0.86, u), 1.31), RZ(w2)); } };
};
/* 三地议会：三座一样大的小厅，屋顶形状各不相同，并排放，不拼地图 */
const devolved = (k: Kit) => ([["gable", -44], ["hip", -61], ["shed", -78]] as ["gable" | "hip" | "shed", number][]).map(([kind, a], i) => { const h = house(k, { w: 1.7, d: 1.25, h: 0.86, floors: 1, bays: 3, kind, roofH: 0.6, wall: "lilac", roof: "violet", trim: "bone", lift: "side", open: 0.8, arch: true, door: false }); h.label = [0, 1.5, 0]; h.line = [0, 1.8, 0]; k.place(h, { org: "local", at: at(a, 9.35), turn: a + 70, scale: 1 }); if (i === 1) k.glows.push({ node: h.node, p: [0, 0.6, 0.6], r: 2.4, a: 0.16 }); return h; });
/* 选民 */
const voters = (k: Kit) => {
  const P = [[-32, 10.2], [-26.5, 9.8], [-21, 10.25], [-15.5, 9.8], [-10, 10.3], [-4.5, 9.85], [1, 10.25]].map(([a, r]) => at(a, r)), c = crowd(k, P, { s: 0.6, turn: 18, coats: ["#C9AA6E", "#96A89A", "#B7AFC4", "#C98F6B", "#ADACAA", "#A9AE7E", "#8D8AA0"] }); c.label = [P[2][0], 1.45, P[2][1]]; c.line = [P[2][0], 1.7, P[2][1]]; k.place(c, { org: "voters" });
  const b = ballotBox(k, { w: 1.3, h: 1.05, m: "olive", mark: "sheet" }); k.place(b, { org: "voters", at: [AX, ZX] }); const glow = { node: b.node, p: [0, 0.9, 0.3] as V3, r: 2.6, a: 0.1 }; k.glows.push(glow); const fly = Array.from({ length: 7 }, () => { const n = k.table.sub("vote", ballot({ s: 0.42, mark: true })); n.hidden = true; k.belong("voters", n); return n; }); return { P, fly, glow };
};
/* 政党：一排没有名字的牌子，一本登记册 */
const parties = (k: Kit) => {
  const p = k.part("parties"); p.put([bare(box(-1.05, 1.05, 0, 0.2, -0.36, -0.02, "bone")), rod([-1, 0.62, -0.26], [1, 0.62, -0.26], 0.06, "bone")]); const cards = [0, 1, 2, 3].map((i) => { const n = p.joint("c" + i, { how: "drop", base: [0, 0.2, 0] }); n.put(card(R4(-0.21, 0, 0.42, 0.86), ["table", "lilac", "leaf", "apricot"][i], [PT.plain], [PT.plain], 0.05)); n.m = T(-0.75 + i * 0.5, 0.2, -0.16); return n; });
  const f = folder(k, { text: k.t("登记册", "Register"), m: "violet" }); f.node.m = mul(T(0.1, 0, 0.62), S(0.7)); p.node.add(f.node); p.rises.push(...f.rises); p.label = [0.4, 1.1, 0]; p.line = [0, 1.3, 0]; k.place(p, { org: "parties", at: seen(-2.35, 8.55), turn: FACE }); return { cards, f };
};
/* 改变宪制：一格书架，许多薄册子，没有一本厚的 */
const shelf = (k: Kit) => {
  const p = k.part("shelf"), r = rng(23), W = 1.45; p.put([bare(box(-W, W, 0, 0.3, -0.45, 0.45, "bone")), ...[0.3, 1.38, 2.46].map((y) => bare(box(-W, W, y, y + 0.1, -0.4, 0.4, "violet"))), bare(box(-W, -W + 0.1, 0.4, 2.46, -0.4, 0.4, "violet")), bare(box(W - 0.1, W, 0.4, 2.46, -0.4, 0.4, "violet")), bare(box(-W, W, 0.4, 2.46, -0.4, -0.32, "lilac"))]);
  const sets = [0, 1, 2, 3].map((i) => p.joint("b" + i, { how: "pop", at: 0.7, base: [0, 0.4, 0] })); for (const y of [0.4, 1.48]) for (let i = 0; i < 17; i++) { const x = -W + 0.2 + i * 0.158, h = 0.62 + r() * 0.24; sets[i % 4].put(bare(box(x, x + 0.1, y, y + h, -0.28, 0.16 + r() * 0.12, ["table", "lilac", "leaf", "white", "apricot"][Math.floor(r() * 5)]))); }
  p.label = [0, 2.6, 0.3]; p.line = [0, 2.8, 0]; k.place(p, { org: "revision", at: at(-125, 9.4), turn: 22 }); return sets;
};
/* 后面：几道缓坡，两朵下雨的云 */
const hillP: Paint = (x, w, h, P, r, o) => { speck(x, r, w, h, 0.4); for (let i = 1; i < 6; i++) dashed(x, () => pl(x, P.map(([a, b]): V2 => [w / 2 + (a - w / 2) * (1 - i * 0.13), h - (h - b) * (1 - i * 0.16)]), 0.026, 0.4, undefined, false), 9, 0.001); if (o.h) hatch(x, w, h, 0.28, 0.12); pl(x, P, 0.05, 0.55); };
const rainP: Paint = (x, w, h, P, r) => { speck(x, r, w, h, 0.4); hatch(x, w, h, 0.24, 0.16); pl(x, P, 0.045, 0.55); };
const backdrop = (k: Kit) => {
  const hill = (r: number, f: number, w: number, h: number, m: string, sk: number, o = {}) => { const P: V2[] = [[-w / 2, 0], [w / 2, 0], ...Array.from({ length: 23 }, (_, i): V2 => { const t = i / 22; return [w / 2 - w * t, h * Math.pow(Math.sin(Math.PI * Math.pow(t, sk)), 0.62) + 0.02]; }).slice(1, -1)], p = k.part("hill"); p.joint("c", { how: "grow" }).put(card(P, m, [hillP, o, { den: 0.8 }], [PT.bare], 0.06)); k.place(p, { at: seen(r, f), turn: FACE }); };
  hill(-3.4, -9.6, 7.4, 4.6, "leaf", 1.3); hill(2.6, -9.9, 7, 6.4, "lilac", 0.84, { h: 1 }); hill(6, -8.3, 6.4, 3.9, "sand", 0.76);
  const cloud = (r: number, f: number, y: number, s: number) => { const p = k.part("cloud"), C: V2[] = [[-1.3, 0], [1.3, 0], ...arcP(1, 0.42, 0.55, 0.42, -40, 100, 6), ...arcP(0.2, 0.72, 0.72, 0.62, 15, 165, 9), ...arcP(-0.86, 0.46, 0.56, 0.46, 90, 235, 6)]; p.put(rod([0, 0, -0.08], [0, y, -0.08], 0.09, "bone"), { how: "grow" }); const n = p.joint("c", { how: "grow" }); n.m = mul(T(0, y, 0), S(s)); n.put(card(C, "white", [rainP], undefined, 0.06)); for (let i = 0; i < 6; i++) n.put(thin(rod([-0.95 + i * 0.36, -0.16, 0], [-1.13 + i * 0.36, -0.62 - (i % 2) * 0.16, 0], 0.035, "lilac", 4))); k.place(p, { at: seen(r, f), turn: FACE - 6 }); };
  cloud(6.2, -6.9, 8.2, 1.15); cloud(-3.4, -8.7, 7.4, 0.85); trees(k, [[121, 7.4, 0.6, 1.8], [130, 8.2, 0.46, 1.4], [138, 7.2, 0.5, 1.5], [127, 10.3, 0.42, 1.3], [-104, 10.2, 0.5, 1.6], [-96, 10.3, 0.4, 1.2], [92, 10, 0.5, 1.5], [82.5, 10.2, 0.38, 1.1], [-139, 10.2, 0.5, 1.6]], { kind: "round", m: "moss" });
};

const scene = (k: Kit, d: PaperData): Built => {
  ground(k); const seats = d.nodes.assembly.seats || d.figures.seats, H = commons(k, seats), body = tower(k), M = monarch(k), R = rack(k), Q = lords(k), J = courts(k), V = voters(k), Y = parties(k), B = shelf(k); devolved(k); backdrop(k);
  const K = fork(k, d), L = k.place(lever(k, { side: "leaf", bar: "bone" }), { at: at(71, 9.7), turn: 71, rise: 0.8 }), link = k.table.sub("link", strut(0.14, "bone")), pivot = k.table.sub("pivot", ball([0, 0, 0], 0.16, "copper", 10, 6)); k.belong("lever", link); k.belong("lever", pivot);
  /* 描图纸零件按从后到前放：绳子、桥、信、名牌 */
  const own = (n: Node) => { k.belong("trace", n); return n; }, cord = () => own(k.table.sub("cord", ...Array.from({ length: 26 }, (_, i) => thin(rod([0, 0, i / 26], [0, 0, (i + 0.58) / 26], 0.06, "string", 4))))), cords = [cord(), cord()], deck = bridge(k), mail = [0, 1].map(() => { const n = own(k.table.sub("letter", sheet(R4(-0.5, 0, 1, 0.66), letterP, {}, 0.62))); n.hidden = true; return n; });
  const plates = [k.say(d.nodes.pm.name), k.t("新首相", "New PM")].map((t) => { const n = own(k.table.sub("plate", sheet(PLATE, plateP, { t }, 0.6))); n.hidden = true; return n; });
  const st = { ch: "", t: 0, press: -1, shake: 0, jam: false, held: false }, OUT: V3 = [AX + 1.2, YC, ZD - 0.1], IN: V3 = [AX - 1.2, YC, ZD - 0.1];

  const update = (s: Show) => {
    const el = s.p("elect"), co = s.p("confidence"), iv = s.p("invite"), go = s.p("govern"), lo = s.p("lose"), re = s.p("resign"), rq = s.p("request"), di = s.p("dissolve"), idle = s.latched ? 0 : 1 - inv(0, 0.035, s.pull);
    /* 点进某一章时动一小会儿 */
    if (st.ch !== (s.chapter || "")) { st.ch = s.chapter || ""; st.t = 0; } const on = !!st.ch && !s.reduced && st.t < 6 && idle === 1; if (on) { st.t += s.dt; s.awake(); } const ct = on ? st.t : 0, ch = (id: string, a: number, b: number) => (on && st.ch === id ? inv(a, b, ct) : 0), wave = (id: string) => (on && st.ch === id ? Math.min(1, ct * 2, (6 - ct) * 1.5) : 0);
    /* 信任有几成：坐满以后先压到桥头碰着楼脚，再压到底；举完牌就松开 */
    let press = (TOUCH * smooth(co) + (1 - TOUCH) * easeInOut(go)) * (1 - easeInOut(inv(0.55, 1, lo))); if (re > 0) press = TOUCH * smooth(inv(0.4, 0.5, re)) + (1 - TOUCH) * easeInOut(inv(0.84, 0.99, re)); press = Math.max(press, smooth(idle));
    const xn = lerp(XN0, XN1, press), ty = lerp(YL, YH, clamp((xn - (TX - TW)) / NR)); if (Math.abs(press - st.press) > 1e-5) st.shake = 1; else st.shake = Math.max(0, st.shake - s.dt * 4); st.press = press; const sh = s.reduced ? 0 : Math.sin(s.time * 47) * 0.012 * st.shake; if (st.shake > 0 && !s.reduced) s.awake();
    deck.m = mul(T(xn, YL + sh * 0.6, TZ), RZ(sh * 0.25)); H.wheel(xn - XN0); body.m = T(TX, ty, TZ);
    /* 座席、横杆、日历 */
    const sweep = Math.max(easeInOut(inv(0.3, 0.92, di)), ch("parl", 2.5, 3.9) * (1 - ch("parl", 4.9, 5.8))), zg = lerp(ZG0, ZG1, sweep), vote = re > 0 ? 1 - inv(0.3, 0.45, re) : inv(0, 0.55, lo); H.set(idle, el, vote, zg, SINK * press); H.slide(el, el > 0 && el < 1); H.turn(on && st.ch === "parl" ? ch("parl", 0.3, 2.4) * (1 - ch("parl", 4.9, 5.8)) : (0.3 * Math.max(idle, inv(0, 1, go) * 0.4 + inv(0, 0.6, lo) * 0.6)) * (1 - inv(0.35, 0.6, di)));
    M.set(easeInOut(inv(0.16, 0.3, di))); R.cols.forEach((n, i) => { const o = ((i * 5) % COLS) / COLS; n.skin = (idle > 0 ? idle > 0.5 && !(wave("elec") > 0 && ct < 0.8 + o * 2.6) : el > 0.06 + o * 0.42) && sweep < 0.6 ? 1 : 0; });
    V.fly.forEach((n, i) => { const e = on && st.ch === "elec" ? (ct * 0.42 + i / 7) % 1 : el > 0 && el < 1 ? inv(i * 0.055, i * 0.055 + 0.34, el) : 0; n.hidden = e <= 0.02 || e >= 0.98; if (n.hidden) return; const a: V3 = [V.P[i][0], 1.1, V.P[i][1]], b: V3 = [AX, 1.25, ZX], c: V3 = [AX + (i - 3) * CW * 1.8, R.H + 0.15, ZR], w = e < 0.55 ? lerp3(a, b, smooth(e / 0.55)) : lerp3(b, c, smooth((e - 0.55) / 0.45)); w[1] += Math.sin((e < 0.55 ? e / 0.55 : (e - 0.55) / 0.45) * Math.PI) * 0.9; n.m = mul(T(...w), RY(FACE * D2R), RZ(Math.sin(e * 14 + i) * 0.4)); });
    V.glow.a = 0.1 + 0.4 * (s.latched && s.run === "dissolve" ? inv(0.2, 1.2, s.T) : 0);
    /* 绳子、信、名牌 */
    const E: V3 = [TX - TW - 0.42, ty + TH - 0.08, TZ + TD + 0.42], E2: V3 = [E[0], E[1] - 0.36, E[2]], slot: V3 = [TX, ty + 0.62, TZ + TD + 0.12]; cords[0].m = aim(OUT, E); cords[1].m = aim(IN, E2);
    const hang = (n: Node, a: V3, b: V3, u: number) => { const w = lerp3(a, b, u); n.hidden = false; n.m = mul(T(w[0], w[1] - 0.72, w[2]), RY(FACE * D2R), RZ(s.reduced ? 0 : Math.sin(u * 22) * 0.09 * Math.sin(u * Math.PI))); }, stand = (n: Node, w = 1) => { n.hidden = w <= 0.02; n.m = mul(T(slot[0], slot[1], slot[2] + sh * 0.5), RZ(sh * 0.6), S3(Math.max(0.02, w), 1, 1)); };
    /* 信翻成名牌：0 还是绳头的信，1 名牌站在槽里 */
    const flip = (a: Node, b: Node, v: number) => { const w = lerp3([E[0], E[1] - 0.72, E[2]], slot, smooth(v)), c = Math.abs(Math.cos(v * Math.PI)); a.hidden = v >= 0.5; b.hidden = v < 0.5; const n = v < 0.5 ? a : b; n.m = mul(T(w[0], w[1], w[2] + Math.sin(v * Math.PI) * 0.5), RY(FACE * D2R * (1 - v)), S3(Math.max(0.03, c), 1, 1)); };
    mail.forEach((n) => (n.hidden = true)); plates.forEach((n) => (n.hidden = true)); const [out, back] = mail, land = (n: Node, a: V3, v: number) => { n.hidden = false; n.m = mul(T(a[0], lerp(YC - 0.72, PY + 0.62, easeIn(v)), ZD + 0.02), RY(FACE * D2R * (1 - v)), S(0.62 + 0.38 * (1 - v))); };
    if (idle > 0) stand(plates[0], idle); else if (iv < 0.12) { if (iv > 0) { out.hidden = false; out.m = mul(T(OUT[0], lerp(PY + 0.5, YC - 0.72, smooth(iv / 0.12)), OUT[2]), RY(FACE * D2R), S(0.7 + iv * 2.5)); } } else if (iv < 0.7) hang(out, OUT, E, smooth(inv(0.12, 0.7, iv))); else if (iv < 1) flip(out, plates[0], inv(0.7, 1, iv));
    else if (re <= 0) stand(plates[0]); else if (re < 0.1) flip(back, plates[0], 1 - re / 0.1);
    if (re >= 0.1) { if (re < 0.34) hang(back, E2, IN, smooth(inv(0.1, 0.34, re))); else land(back, IN, inv(0.34, 0.4, re)); if (re > 0.48) { if (re < 0.53) { out.hidden = false; out.m = mul(T(OUT[0], lerp(PY + 0.5, YC - 0.72, smooth(inv(0.48, 0.53, re))), OUT[2]), RY(FACE * D2R)); } else if (re < 0.72) hang(out, OUT, E, smooth(inv(0.53, 0.72, re))); else if (re < 0.83) flip(out, plates[1], inv(0.72, 0.83, re)); else stand(plates[1]); } }
    /* 请求解散：名牌留着，另有一封信从楼里出来 */
    if (rq > 0) { if (rq < 0.14) { back.hidden = false; back.m = mul(T(...lerp3([slot[0], slot[1] + 1, slot[2] + 0.3], [E2[0], E2[1] - 0.72, E2[2]], smooth(rq / 0.14))), RY(FACE * D2R), S(Math.max(0.05, rq / 0.14))); } else if (rq < 0.82) hang(back, E2, IN, smooth(inv(0.14, 0.82, rq))); else if (di <= 0) land(back, IN, inv(0.82, 1, rq)); else { const v = smooth(inv(0, 0.14, di)), z = easeInOut(inv(0.16, 0.3, di)) * 0.09; back.hidden = false; back.m = mul(T(lerp(IN[0], AX, v), lerp(PY + 0.62, PY + 0.94, v) + Math.sin(v * Math.PI) * 0.5 - z, ZD + 0.04), RX(-1.2 * v), S(0.62)); } }
    if (on && st.ch === "exec") hang(out, OUT, E, ch("exec", 0.4, 3.4)); if (on && st.ch === "exec" && ct > 3.4) out.hidden = true;
    /* 岔口：拉到 .64 就没有轨道了，插进一块牌才接得上 */
    const g = s.gate(0), b = s.run === "dissolve" ? 1 : 0, lim = s.latched ? 1 : g >= 1 ? 1 : 0.64, u = clamp(Math.min(s.lever, lim + (s.jam === 0 ? 0.012 : 0))), kp = knobAt(u, b); K.knob.m = mul(FM, T(kp[0], kp[1], 0)); const w0 = (KP[0] + KP[1]) / 2;
    K.plates.forEach((n, i) => { const v = i === b ? easeInOut(g) : 0, from: V3 = [K.PR[i][0], 0.14, K.PR[i][1]], to = pt(FM, [w0, KB[i] - 0.18, 0.035]), w = lerp3(from, to, v); w[1] += Math.sin(v * Math.PI) * 1.1; if (s.jam === 0 && !s.reduced) { w[1] += Math.abs(Math.sin(s.jamT * 2.4 + i * 1.5)) * 0.13; s.awake(); } n.m = mul(T(...w), RY(lerp(FACE, FT, v) * D2R), S(lerp(0.96, 1, v))); });
    if (s.jam === 0 && !st.jam) s.kick(0.7); st.jam = s.jam === 0; const locked = press > 0.995 && idle < 1 && (go >= 1 || re > 0.9); if (locked && !st.held) s.kick(0.4); st.held = locked;
    const r = lerp(-7, 95, s.lever) * D2R, m: Mat = mul(T(at(71, 9.7)[0], 0.95, at(71, 9.7)[1]), RY(71 * D2R)), a0 = pt(m, [0, Math.cos(r) * 1.9, Math.sin(r) * 1.9]); link.hidden = pivot.hidden = K.knob.hidden = s.enter < 1; link.m = aim(a0, pt(FM, [kp[0], kp[1], -0.62])); pivot.m = T(...a0);
    /* 章节里的小动作 */
    const p1 = ch("parl", 0.4, 4.4); Q.bill.hidden = p1 <= 0 || p1 >= 1; if (!Q.bill.hidden) { const v = p1 * 3, i = Math.min(2, Math.floor(v)), [a, c] = Q.LN[i], [e, f] = Q.LN[i + 1]; Q.bill.m = mul(T(lerp(a, e, v - i), 0.06, lerp(c, f, v - i)), RY(FACE * D2R)); }
    J.put(on && st.ch === "jud" ? easeIn(ch("jud", 0.3, 1.1)) : 1, wave("jud") * Math.sin(ct * 9) * 0.12 * Math.exp(-ct)); const wp = wave("party"); Y.cards.forEach((n, i) => (n.m = T(-0.75 + i * 0.5, 0.2 + Math.max(0, Math.sin(ct * 3 - i * 0.7)) * 0.3 * wp, -0.16))); Y.f.open(wp * 0.55); B.forEach((n, i) => (n.m = T(0, 0, Math.max(0, Math.sin(ct * 2.6 - i * 1.2)) * 0.26 * wp)));
  };
  return {
    lever: L, update,
    lens: (s) => { const w: V3 = [3.4, 1.7, TZ + BW], f = pt(FM, [-0.95, 1.05, 0]); if (s.latched) return null; if (s.jam === 0 || (s.gate(0) > 0 && s.pull <= 0.67)) return { at: { node: k.table, p: f }, zoom: 1.75 }; return s.pull > 0.2 && s.pull < 0.64 ? { at: { node: k.table, p: w }, zoom: 1.9 } : null; },
  };
};
const step = (d: string, a: number, b: number, focus: string[]) => ({ id: d, at: [a, b] as [number, number], focus });
/* 两条路共有的前半段。步子的末尾比关口和终点早一点点，一步一停的时候每一步才都讲得到 */
const first = [step("elect", 0.04, 0.2, ["voters", "funnel", "assembly"]), step("confidence", 0.2, 0.32, ["assembly", "pm"]), step("invite", 0.32, 0.44, ["president", "pm", "assembly"]), step("govern", 0.44, 0.52, ["pm", "assembly"]), step("lose", 0.52, 0.625, ["assembly", "pm"])];
const resign = { zh: "辞职", en: "Resign" }, dissolve = { zh: "请求解散", en: "Request dissolution" };
const gates = (then: string) => [{ at: 0.64, then, choices: [{ run: "resign", name: resign }, { run: "dissolve", name: dissolve }], focus: ["pm", "assembly"] }];
/* 结尾：实纸暗一档，描图纸单独亮一次，再一起亮回来 */
const after = [{ id: "trace", say: "done", from: 0.1, to: 3.2, focus: ["trace"] }];
export const model: PaperModel = {
  id: "GB", scene,
  palette: palette({
    olive: ["#868B5E", "#6B7045", "#525636", "#393D26", "#E6E6CE"], leaf: ["#CDCFAC", "#B8BB91", "#959870", "#6D7052", "#F5F5E6"], copper: ["#D09159", "#B9783F", "#925B2D", "#67401F", "#F7E4D0"], apricot: ["#EED2AE", "#E0B98F", "#BC9168", "#8C6849", "#FCF2E5"],
    violet: ["#938CA5", "#77708A", "#5B556C", "#403B4E", "#EBE8F0"], lilac: ["#CBC5D4", "#B5AEC1", "#918A9E", "#69637A", "#F3F1F6"], table: ["#F2ECDF", "#E6DECD", "#C9C0AC", "#9D9482", "#FCFAF3"], bone: ["#DDD5C3", "#CBC2AE", "#A79E8B", "#7C7464", "#F6F2E8"],
    trace: ["#FBF8EE", "#F2EEDF", "#E8E4D4", "#DAD5C3", "#8C8468", "#FFFAEB", "#FFF6E0", "#F6ECD3", "#E6DABD", "#B7AC8A"], string: ["#A89F80", "#8C8468", "#7C7358", "#655D46", "#8C8468"],
  }),
  page: { ink: "#4B4F2F", tint: ["#B9BD92", "#E2B78C", "#B5AEC1"] },
  lever: { meet: 0.52, ready: ["assembly", "pm"], first: "resign", runs: { resign: { name: resign, steps: [...first, step("resign", 0.64, 0.97, ["pm", "president", "assembly"])], gates: gates("resign"), after }, dissolve: { name: dissolve, steps: [...first, step("request", 0.64, 0.8, ["pm", "president"]), step("dissolve", 0.8, 0.97, ["president", "assembly"])], gates: gates("request"), after } } },
  chapters: {
    exec: { turn: 6, nodes: ["president", "pm", "assembly"] }, parl: { turn: 14, nodes: ["assembly", "senate", "president"], lift: { side: 0.35 } }, elec: { turn: 16, nodes: ["voters", "funnel", "assembly"] },
    jud: { turn: -46, nodes: ["council", "assembly", "pm"] }, local: { turn: 40, nodes: ["local", "assembly"] }, party: { turn: 30, nodes: ["revision", "parties"] },
  },
};

