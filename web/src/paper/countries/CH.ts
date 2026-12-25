/* 瑞士。一眼要看出的一点：台面正中是七把一样高的椅子，没有哪一把更高。没有总统楼，也没有首相楼，只有一张七个人的桌子。
   第二眼：椅子坐得上去，中途拉不下来。椅背后面有一根撑杆，椅子一立直，撑杆头就落进台边的齿里。
   撑杆只有台下的顶圈抬得动，顶圈只听年历盘背后那块凸轮的，四年转一圈才抬一次。拉杆底下有三根绳：一根管两院的齿轮，一根管年历盘，通往撑杆的那根是断的。 */
import {
  type Kit, type Mat, type Paint, type Part, type Solid, type V2, type V3, D2R, FACE, Node, PT, R4, RX, RY, RZ, S, S3, T, aim, arcP, at, ball, ballot, ballotBox, box, card, clamp, columns, crowd, curtain, damp, door, easeBack, easeIn, easeInOut,
  gable, hemicycle, ink, inv, lawcourt, lerp, lerp3, lever, mini, moved, mul, ngon, paint, palette, pipe, prism, rod, seen, skin, smooth, strip, strut, thin, trees, turntable, windows, words,
} from "../kit";
import { type Built, type PaperData, type PaperModel, type Show } from "../play/types";
import { type Hinge } from "../engine/geom";
import { cross as crossV, dot as dotV, norm as normV, sub as subV } from "../engine/math";
import { Fold } from "../engine/scene";

const { ln, pl, rf, fillP, speck, rule, dot, ring, hatch, head, spline, INK } = paint;
const bare = (M: Solid) => skin(M, PT.bare);
const ap = (m: Mat, p: V3): V3 => [m[0] * p[0] + m[1] * p[1] + m[2] * p[2] + m[9], m[3] * p[0] + m[4] * p[1] + m[5] * p[2] + m[10], m[6] * p[0] + m[7] * p[1] + m[8] * p[2] + m[11]];

/* ───────── 尺寸 ─────────
   这个文件里的坐标都按全景看到的方向写：x 向右，z 朝读者，零件一律 turn: FACE 摆上去。角度 0 朝前，90 朝右，180 朝后。
   圆台：半径 RS，台板底 YS，台面 YT。轴心在台上偏前的 HB，七把椅子都离它 RC，隔的角度一样。
   年历盘：圆心高 CY，凸轮的圆边正好托着顶圈。两院：半圆的圆心在后面的 HZ，绕转盘中心滑动 60 度。 */
const FM = RY(FACE * D2R), RS = 5.15, YB = 0.25, YS = 2.8, YT = 3.05, HB = 1.7, RC = 4.3, SPAN = 124;
const SEAT = 0.72, HINGE = 0.9, BACK = 1.5, DESK = 0.86, R0 = 3.25, R1 = 3.75, STAY = 1.42, PIV = 0.42, NOTCH = -1.13;
const CY = 1.2, CAM = 1.06, NOSE = 35, HALF = 24, LIFT = 0.38, RY0 = CY + CAM + 0.06, ZC = 4.6, TUBE = 1.62;
const HZ = -5.4, HR = 3.7, HF = 4.2, HD = 4.38, TOP = 6.95, SLIDE = 60, GEAR = 7.2;
/* 斜槽两头 */
const G0: V3 = [0, 5.75, -6.45], G1: V3 = [0, 3.66, -4.5];
const LV = at(71, 9.7), SPOOL = at(44, 8.1);
/** 每年谁当主席（第几把椅子）：相邻两年不是同一把，最后一个是下一届的第一年 */
const PRES = [1, 4, 0, 5, 2], PARK = -97;
/* 26 个州围成一圈，其中几座是半宽的 */
const CANTONS = 26, RH = 10.12, HALVES = [2, 6, 11, 15, 19, 24];

const PAL = palette({
  lake: ["#8DADBD", "#6E90A3", "#527286", "#3A5365", "#E0EAEE"], pine: ["#7C9B8F", "#5D7E72", "#456157", "#2F443C", "#DDE8E2"], gold: ["#DDBC7E", "#C8A05A", "#A07D44", "#735A33", "#F8ECD2"],
  shale: ["#747D89", "#59616C", "#434A54", "#2E343C", "#D5DADF"], linen: ["#F6F2E9", "#EAE5D9", "#CCC6BA", "#A29D94", "#FFFDF7"], mist: ["#DBD6CB", "#CBC5B9", "#A9A499", "#84807A", "#F4F1E9"],
}, { day: "#7E97A6", night: "#FFE0AC" });
/** 选民和议员的衣服：只为分得清一个个人 */
const COATS = ["#8399AB", "#96A89A", "#C9AA6E", "#7C8AA0", "#ADACAA", "#8D9268"], MEMBER = "#6F7F97";

/** 从轴心看：a 是离正后方几度，右边为正 */
const hub = (a: number, r: number): V2 => [Math.sin(a * D2R) * r, HB - Math.cos(a * D2R) * r];
/** 从两院圆心看，a 同上 */
const hp = (a: number, r: number): V2 => [Math.sin(a * D2R) * r, HZ - Math.cos(a * D2R) * r];
/** 从转盘中心看，a 同上 */
const tp = (a: number, r: number): V2 => [Math.sin(a * D2R) * r, -Math.cos(a * D2R) * r];
const range = (n: number) => Array.from({ length: n }, (_, i) => i);
/** 小纸片只留正反两面，侧边省掉 */
const flatCard = (M: Solid) => { M.f.length = 2; return M; };
/** 平放的纸片：外形按 [x, z] 写 */
const lay = (P: V2[], y: number, h: number, m: string, face: Paint = PT.bare) => moved(card(P.map(([a, b]): V2 => [a, -b]), m, [face], undefined, h), mul(T(0, y, 0), RX(-Math.PI / 2)));
/** 一段圆弧形的条，外边或里边可以带齿 */
const arcBar = (a0: number, a1: number, r0: number, r1: number, teeth = 0, out = true): V2[] => {
  const n = teeth ? teeth * 4 : Math.max(2, Math.round((a1 - a0) / 4)), L: V2[] = [], M: V2[] = []; for (let i = 0; i <= n; i++) { const a = lerp(a0, a1, i / n), t = teeth && i % 4 > 1 ? 0.1 : 0; L.push(tp(a, r1 + (out ? t : 0))); M.push(tp(a, r0 - (out ? 0 : t))); } return [...L, ...M.reverse()];
};
/** 一面纸换着用几张花纹 */
const skins = (M: Solid, i: number, p: Paint, list: Record<string, unknown>[], den = 1) => { const f = M.f[i], L = list.map((o) => { ink(f, p, o, { den }); return f.ink!; }); f.ink = L[0]; f.skins = L.slice(1); return M; };
/** 凸轮：圆边上鼓出来一块。d 是离鼓包正中几度 */
const bump = (d: number) => { d = Math.abs(((d + 540) % 360) - 180); return d < HALF ? LIFT * Math.cos((d / HALF) * Math.PI * 0.5) ** 2 : 0; };

/* ───────── 台面：等高线地形图 ───────── */
const ground = (k: Kit) => turntable(k, {
  m: "linen", rim: "mist", band: "#59616C", ticks: false, marks: [{ c: "#6E90A3", shape: "arch" }, { c: "#C8A05A", shape: "dot" }, { c: "#5D7E72", shape: "arch" }, { c: "#59616C", shape: "dot" }],
  draw: (x, r) => {
    const q = (a: number, b: number): V2 => seen(a, b), B = range(9).map(() => [(r() - 0.5) * 19, (r() - 0.5) * 19, 2.2 + r() * 2.6, 0.55 + r() * 0.7]), n = 104, st = 22 / n, V = range(n + 1).map((j) => range(n + 1).map((i) => { const X = -11 + i * st, Y = -11 + j * st; return B.reduce((s, [a, b, w, h]) => s + h * Math.exp(-((X - a) ** 2 + (Y - b) ** 2) / (w * w)), 0) + 0.05 * Math.sin(X * 1.7 + Y * 0.6) + 0.04 * Math.sin(Y * 2.3 - X * 0.8); }));
    x.save(); x.beginPath(); x.arc(0, 0, 9.56, 0, 7); x.clip();
    for (const [c, P] of [["#A9C0CB", [q(-9.4, -1), q(-8.6, 3.2), q(-5.6, 7), q(-3.4, 8.3), q(-4, 6.4), q(-6.2, 3.6), q(-7.4, 0.4), q(-8.6, -2.6)]], ["#A9C0CB", [q(3.6, 8.6), q(6, 7.2), q(8.8, 4), q(9.3, 1.4), q(7.8, 3), q(5.4, 5.2), q(3.2, 7)]]] as [string, V2[]][]) { const L = spline(P, 8, true); fillP(x, L, c, 0.55); x.save(); x.beginPath(); L.forEach((p, i) => (i ? x.lineTo(p[0], p[1]) : x.moveTo(p[0], p[1]))); x.clip(); for (let i = -40; i < 40; i++) ln(x, [-11, i * 0.27], [11, i * 0.27 + 0.6], 0.016, 0.3, "#3A5365"); x.restore(); pl(x, L, 0.03, 0.6, "#3A5365"); }
    for (let l = 1; l < 13; l++) {
      const v = l * 0.135; x.beginPath();
      for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const a = V[j][i], b = V[j][i + 1], c = V[j + 1][i + 1], d = V[j + 1][i], E: V2[] = [], X = -11 + i * st, Y = -11 + j * st; if (a < v !== b < v) E.push([X + ((v - a) / (b - a)) * st, Y]); if (b < v !== c < v) E.push([X + st, Y + ((v - b) / (c - b)) * st]); if (d < v !== c < v) E.push([X + ((v - d) / (c - d)) * st, Y + st]); if (a < v !== d < v) E.push([X, Y + ((v - a) / (d - a)) * st]); for (let e = 0; e + 1 < E.length; e += 2) { x.moveTo(...E[e]); x.lineTo(...E[e + 1]); } }
      x.strokeStyle = l % 4 === 0 ? "rgba(93,88,70,.5)" : "rgba(93,88,70,.32)"; x.lineWidth = l % 4 === 0 ? 0.038 : 0.02; x.stroke();
    }
    x.restore();
    /* 小屋站的一圈路 */
    for (const [R, w, a] of [[9.58, 0.035, 0.7], [10.68, 0.035, 0.7], [10.9, 0.05, 0.6]]) ring(x, 0, 0, R, w, INK, a); for (let i = 0; i < 108; i++) { const a = (i / 108) * 360; ln(x, at(a, 10.68), at(a, i % 4 ? 10.78 : 10.9), 0.022, 0.55); }
    /* 两院平时站的地方，画着虚线刀口 */
    x.save(); x.setLineDash([0.18, 0.12]); for (const [a, b, m] of [[-90, 30, SLIDE], [30, 90, -SLIDE]]) { const M = mul(FM, RY(m * D2R)), P = [hp(0, 0), ...range(13).map((i) => hp(lerp(a, b, i / 12), HR + 0.22))].map(([X, Z]): V2 => { const t = ap(M, [X, 0, Z]); return [t[0], t[2]]; }); pl(x, P, 0.04, 0.6); fillP(x, P, "#6E90A3", 0.14); }
    /* 该有一根绳的地方：从拉杆到椅子脚下，只剩虚线 */
    pl(x, spline([q(5.3, 5.3), q(6.3, 3.5), q(6.1, 1.6), q(5.4, -0.2)], 8), 0.05, 0.75, INK, false); x.restore();
  },
});

/* ───────── 联邦委员会：圆台、马蹄桌、七把椅子 ───────── */
const slabP: Paint = (x, w, h, _P, r) => {
  speck(x, r, w, h); x.save(); x.translate(w / 2, h / 2); for (const [R, l, a] of [[RS - 0.1, 0.05, 0.6], [RS - 0.26, 0.02, 0.45]]) ring(x, 0, 0, R, l, INK, a); x.beginPath(); x.arc(0, 0, RS - 0.26, 0, 7); x.clip();
  for (let i = 1; i < 14; i++) ring(x, 0, HB, 0.42 + i * 0.47, 0.016, INK, 0.24); for (let i = 0; i < 36; i++) { const a = (i / 36) * 360; ln(x, hub(a, 0.9), hub(a, 11), 0.014, 0.2); }
  fillP(x, [...range(41).map((i) => hub(-104 + i * 5.2, R0 - 0.12)), ...range(41).map((i) => hub(104 - i * 5.2, R1 + 0.12))], "#5D7E72", 0.22); x.restore();
};
/* 台板的侧边：一圈小齿 */
const rimP: Paint = (x, w, h, P, r) => { speck(x, r, w, h); const n = Math.max(1, Math.round(w / 0.17)), s = w / n; for (let i = 0; i < n; i++) fillP(x, [[i * s, h], [(i + 0.5) * s, h * 0.42], [(i + 1) * s, h]], "#1E2C27", 0.5); rule(x, P, 0.02, 0.02, 0.4); };
const floorP: Paint = (x, w, h, _P, r) => { speck(x, r, w, h); const c = w / 2; for (let i = 1; i < 9; i++) ring(x, c, c, i * 0.62, 0.02, INK, 0.3); for (let i = 0; i < 24; i++) { const a = (i / 24) * 6.2832; ln(x, [c + Math.cos(a), c + Math.sin(a)], [c + Math.cos(a) * 5.1, c + Math.sin(a) * 5.1], 0.018, 0.26); } };
const coreP: Paint = (x, w, h, P, r) => { speck(x, r, w, h); for (let i = 1; i < 5; i++) ln(x, [0, (h * i) / 5], [w, (h * i) / 5], 0.022, 0.4); rf(x, "#1E2C27", 0.3, w * 0.24, 0.2, w * 0.52, h - 0.4); rule(x, P, 0.03, 0.026, 0.5); };
/* 桌子的前板。hole：下面开一个小洞，推杆从这里进去 */
const panelP: Paint = (x, w, h, P, r, o) => { speck(x, r, w, h); rule(x, P, 0.06, 0.024, 0.55); if (o.hole) { fillP(x, [[w / 2 - 0.14, h], ...arcP(w / 2, h - 0.2, 0.14, 0.12, 180, 360, 8), [w / 2 + 0.14, h]], "#1E2C27", 0.95); ln(x, [w / 2, 0.12], [w / 2, h - 0.42], 0.02, 0.4); } else rf(x, "#1E2C27", 0.16, 0.08, 0.1, w - 0.16, h - 0.2); };
const deskP: Paint = (x, w, h, P, r) => { speck(x, r, w, h); rule(x, P, 0.05, 0.022, 0.45); };
/* 椅背：折着的时候看到背面，立着看到正面 */
const backP: Paint = (x, w, h, P, r, o) => {
  speck(x, r, w, h); if (o.b) { for (let i = 0; i < 4; i++) rf(x, "#5B4526", 0.3, 0.13 + i * ((w - 0.26) / 4) + 0.03, 0.26, (w - 0.26) / 4 - 0.06, h - 0.46); ln(x, [0.08, 0.17], [w - 0.08, 0.17], 0.03, 0.6); ln(x, [0.08, h - 0.12], [w - 0.08, h - 0.12], 0.03, 0.6); }
  else { fillP(x, [[0.12, h - 0.1], [0.12, 0.2], ...arcP(w / 2, 0.24, w / 2 - 0.12, 0.13, 180, 360, 8), [w - 0.12, 0.2], [w - 0.12, h - 0.1]], "#F1E2BF", 0.85); pl(x, [[0.12, h - 0.1], [0.12, 0.2], ...arcP(w / 2, 0.24, w / 2 - 0.12, 0.13, 180, 360, 8), [w - 0.12, h - 0.1]], 0.024, 0.55); } pl(x, P, 0.03, 0.6);
};
const chairP: Paint = (x, w, h, P, r) => { speck(x, r, w, h); if (h > 0.5) rf(x, "#5B4526", 0.24, 0.1, 0.14, w - 0.2, h - 0.24); rule(x, P, 0.045, 0.024, 0.55); };
/* 坐着的委员：半身，七个完全一样 */
const BUST: V2[] = [...arcP(0, 1.42, 0.27, 0.27, -68, 248, 13), ...arcP(-0.31, 0.92, 0.25, 0.24, 90, 180, 3), [-0.55, 0.26], [-0.45, 0.19], [-0.41, 0], [0.41, 0], [0.45, 0.19], [0.55, 0.26], ...arcP(0.31, 0.92, 0.25, 0.24, 0, 90, 3)];
const bustP: Paint = (x, w, h, P, _r, o) => {
  const c = w / 2, q = (a: V2[], col: string, al = 1) => fillP(x, a.map(([p, v]): V2 => [c + p, h - v]), col, al); fillP(x, P, MEMBER); q([[-0.6, 1.2], [-0.35, 1.2], [-0.4, 0], [-0.6, 0]], "#93A1B6"); q([[0, 1.2], [0.6, 1.2], [0.6, 0], [0, 0]], "#3F4B60", 0.62); for (const s of [-1, 1]) ln(x, [c + s * 0.36, h - 0.88], [c + s * 0.4, h - 0.2], 0.026, 0.6);
  if (o.b) ln(x, [c, h - 1.14], [c, h], 0.024, 0.5); else { q([[-0.18, 1.18], [0.18, 1.18], [0, 0.56]], "#FAF7EF"); q([[0, 1.18], [0.18, 1.18], [0, 0.56]], "#CFCAC4", 0.8); ln(x, [c - 0.18, h - 1.18], [c, h - 0.56], 0.024, 0.6); ln(x, [c + 0.18, h - 1.18], [c, h - 0.56], 0.024, 0.6); ln(x, [c, h - 0.56], [c, h], 0.024, 0.6); dot(x, c - 0.2, h - 0.62, 0.05, "#E9D9B4"); }
  head(x, c, h - 1.42, 0.27, 3, !!o.b); pl(x, P, 0.03, 0.55);
};
const plaqueP: Paint = (x, w, h, P, r, o) => { speck(x, r, w, h, 0.5); rf(x, "#C8A05A", 1, 0, 0, w, h * 0.16); words(x, o.t as string, w / 2, h * 0.58, 0.36, w * 0.88); pl(x, P, 0.035, 0.75); };
/* 年历盘：一圈四格，一格一年。那一格轮到了就换成赭黄。四格只排成一圈，缝不通到圆心 */
const yearP: Paint = (x, w, h, P, r, o) => { speck(x, r, w, h); if (o.on) fillP(x, P, "#DDB05A"); const n = 12, cx = -0.05, cy = h + 0.05; for (let i = 1; i < n; i++) { const a = lerp(5, 85, i / n) * D2R, q = i % 3 ? 0.8 : 0.72; ln(x, [cx + Math.sin(a) * 0.87, cy - Math.cos(a) * 0.87], [cx + Math.sin(a) * q, cy - Math.cos(a) * q], i % 3 ? 0.022 : 0.04, 0.75); } pl(x, P, 0.036, 0.8); };
const stackP: Paint = (x, w, h, _P, r) => { rf(x, "#F6F2E9", 1, 0, 0, w, h); const n = 26; for (let i = 1; i < n; i++) ln(x, [0, (h * i) / n], [w, (h * i) / n + (r() - 0.5) * 0.02], 0.014, 0.5); };
const scaleP: Paint = (x, w, h) => { for (let i = 0; i <= 10; i++) ln(x, [w * (i % 5 ? 0.45 : 0.1), (h * i) / 10], [w, (h * i) / 10], i % 5 ? 0.022 : 0.04, 0.8); };

const council = (k: Kit, d: PaperData) => {
  const N = d.figures.council || 7, p = k.part("council"), top = p.lift("stage", 2.3), lampUp = p.lift("lamp", 0.7, top), A = range(N).map((i) => (i / (N - 1) - 0.5) * SPAN), M = A.map((a) => { const [x, z] = hub(a, RC); return mul(T(x, YT, z), RY(-a * D2R)); });
  /* 台座：底盘、一圈柱子、当中的机芯。四面敞着，看得见里面的顶圈 */
  p.put(skin(prism(ngon(0, 0, RS + 0.12, 48), 0, YB, "pine", { cap: "mist" }), PT.bare, floorP), { how: "grow", at: 0.05 });
  p.put([23, 45, 67, 90, 120].flatMap((a) => [a, -a]).flatMap((a) => { const [x, z] = at(a, RS - 0.17); return columns(x, x, z, 1, YB, YS, 0.13, "pine").map((M, i) => (i ? thin(M) : M)); }), { at: 0.14 });
  p.put([skin(prism(ngon(0, HB - 0.4, 1.35, 12), YB, YS, "pine"), coreP, PT.bare), skin(prism(ngon(0, HB - 0.4, 1.5, 12), YB, YB + 0.3, "shale"), PT.bare)], { at: 0.12 });
  p.put(box(-1.2, 1.2, YB, YB + 0.012, ZC - 0.35, ZC + 0.45, "ink"), { how: "none" });
  p.put(skin(prism(ngon(0, 0, RS, 60), YS, YT, "pine", { cap: "linen" }), rimP, slabP), { to: top, how: "grow", at: 0.22, base: [0, YS, 0] });
  /* 马蹄桌：开口朝读者 */
  const st = SPAN / (N - 1) / 2; p.put(range(21).map((j) => { const a = (j - 10) * st, q = prism([hub(a - st / 2, R0), hub(a + st / 2, R0), hub(a + st / 2, R1), hub(a - st / 2, R1)], YT, YT + DESK, "pine"); ink(q.f[1], panelP, { hole: Math.abs(j - 10) <= N - 1 && j % 2 === 0 ? 1 : 0 }); q.line = j % 2 === 0; return skin(q, PT.bare, deskP); }), { to: top, at: 0.32 });
  /* 椅子不动的部分：座、扶手、脚后的齿 */
  const TEETH: V2[] = [[0.8, 0], [0.84, 0.06], [-NOTCH - 0.02, 0.34], [-NOTCH, 0.08], [1.29, 0.08], [1.32, 0.3], [1.38, 0.3], [1.38, 0]];
  A.forEach((_, i) => p.put([skin(box(-0.46, 0.46, 0.1, SEAT, -0.36, 0.34, "gold"), chairP), thin(bare(box(-0.4, 0.4, 0, 0.1, -0.3, 0.28, "shale"))), bare(box(0.46, 0.54, 0.1, 1.08, -0.36, 0.26, "gold")), bare(box(-0.54, -0.46, 0.1, 1.08, -0.36, 0.26, "gold")), moved(card(TEETH, "pine", [PT.bare], undefined, 0.3), mul(T(-0.15, 0, 0), RY(Math.PI / 2)))].map((q) => moved(q, M[i])), { to: top, at: 0.4 + i * 0.025 }));
  const J = (name: string, i: number, Ms: Solid[], how: "pop" | "none" = "pop") => { const n = p.joint(name + i, { to: top, how, at: 0.46 + i * 0.025, base: [M[i][9], YT, M[i][11]] }); n.put(...Ms); return n; };
  const BP: V2[] = [[-0.42, 0], [0.42, 0], [0.42, BACK - 0.16], ...arcP(0.26, BACK - 0.16, 0.16, 0.16, 0, 90, 3), ...arcP(-0.26, BACK - 0.16, 0.16, 0.16, 90, 180, 3), [-0.42, BACK - 0.16]];
  const backs = A.map((_, i) => J("back", i, [card(BP, "gold", [backP], [backP, { b: 1 }], 0.1), thin(rod([-0.46, 0, -0.05], [0.46, 0, -0.05], 0.14, "shale", 8))]));
  const busts = A.map((_, i) => J("bust", i, [flatCard(card(BUST, "white", [bustP, {}, { den: 1.4 }], [bustP, { b: 1 }], 0.06))]));
  const stays = A.map((_, i) => J("stay", i, [thin(rod([0, 0, 0], [0, 0, STAY], 0.1, "shale")), thin(rod([0, 0.02, STAY - 0.03], [0, -0.16, STAY + 0.02], 0.12, "shale")), ball([0, 0, 0], 0.1, "gold", 8, 5)]));
  /* 推杆：从轴心伸向每把椅子，一样长 */
  const rods = A.map((_, i) => { const n = p.joint("rod" + i, { to: top, how: "grow", at: 0.6, base: [0, YT, HB] }); n.put(bare(box(-0.06, 0.06, 0.05, 0.17, 0.5, 3.45, "gold")), bare(box(-0.11, 0.11, 0.03, 0.2, 3.36, 3.5, "shale"))); return n; });
  /* 计票的玻璃纸柱：选票从下面往上堆，过了一半那道线，柱底的推杆才顶出去 */
  const H = p.joint("hub", { to: top, how: "pop", at: 0.62, base: [0, YT, HB] }); H.m = T(0, YT, HB);
  const gl = pipe([[0, 0.3, 0], [0, 0.3 + TUBE, 0]], 0.4, "glass", { bend: 0, n: 16, alpha: 0.26 }); gl.noCast = true;
  H.put(skin(prism(ngon(0, 0, 0.7, 14), 0, 0.3, "shale", { cap: "gold" }), PT.bare), skin(prism(ngon(0, 0, 0.47, 14), 0.3 + TUBE, 0.42 + TUBE, "shale", { cap: "ink" }), PT.bare), gl, moved(card(R4(0, 0, 0.16, TUBE), "linen", [scaleP], undefined, 0.02), T(0.44, 0.3, 0.12)));
  for (const s of [-1, 1]) H.put(moved(card([[0, 0], [0.3, -0.15], [0.3, 0.15]], "gold", [PT.bare], undefined, 0.05), mul(T(s * 0.44, 0.3 + TUBE / 2, 0.16), RY(s < 0 ? Math.PI : 0))));
  H.put(thin(prism(ngon(0, 0, 0.425, 16), 0.3 + TUBE / 2 - 0.022, 0.3 + TUBE / 2 + 0.022, "ink")));
  const stack = H.sub("stack", skin(prism(ngon(0, 0, 0.27, 8), 0, 1, "white"), stackP)), float = H.sub("float", prism(ngon(0, 0, 0.35, 14), 0, 0.09, "gold")), trip = H.sub("trip", card([[0, 0], [0.4, 0.11], [0, 0.22]], "gold", [PT.bare], undefined, 0.04), rod([0, -0.12, 0], [0, 0.24, 0], 0.05, "shale"));
  k.tie("pm/hub", H, "pm", "joint", "lever");
  /* 台后的漏斗，和台板底下通到柱底的管子 */
  p.put([skin(prism(ngon(0, G1[2] - 0.1, 0.2, 4, Math.PI / 4), YT, YT + 0.5, "shale", { top: ngon(0, G1[2] - 0.1, 0.5, 4, Math.PI / 4), cap: "ink" }), PT.bare), thin(pipe([[0, YS, G1[2] - 0.1], [0, 2.3, G1[2] - 0.1], [0, 2.3, HB - 1.6]], 0.15, "steel", { bend: 0.4 }))], { to: top, at: 0.5 });
  /* 七盏一样高的灯，挂在一根水平的弯梁上 */
  const LY = YT + 3.45, La = range(15).map((i) => lerp(-SPAN / 2 - 5, SPAN / 2 + 5, i / 14)); p.put(La.slice(1).map((a, i) => { const u = hub(La[i], RC), v = hub(a, RC); return thin(rod([u[0], LY, u[1]], [v[0], LY, v[1]], 0.09, "shale")); }), { to: lampUp, how: "grow", at: 0.6, base: [0, LY, 0] });
  for (const a of [-SPAN / 4, SPAN / 4]) { const [x, z] = hub(a, RC + 0.62), [u, v] = hub(a, RC); p.put([rod([x, YT, z], [x, LY - 0.3, z], 0.11, "shale"), rod([x, LY - 0.3, z], [u, LY, v], 0.09, "shale"), prism(ngon(x, z, 0.2, 10), YT, YT + 0.1, "shale")], { to: lampUp, at: 0.55 }); }
  A.forEach((a, i) => { const [x, z] = hub(a, RC); p.put([thin(rod([x, LY, z], [x, LY - 0.3, z], 0.05, "shale")), bare(prism(ngon(x, z, 0.24, 8), LY - 0.5, LY - 0.28, "pine", { top: ngon(x, z, 0.08, 8) })), thin(prism(ngon(x, z, 0.13, 8), LY - 0.58, LY - 0.5, "glow"))], { to: lampUp, at: 0.64 + i * 0.01 }); k.glows.push({ node: lampUp, p: [x, LY - 0.7, z], r: 1.5, a: 0.16 }); });
  p.top = top; const [lx, lz] = hub(A[0], RC); p.label = [lx - 0.2, YT + 1.2, lz]; p.line = [0, YT + 2.4, HB - RC]; k.place(p, { org: "pm", turn: FACE, rise: 0.1 });

  /* 台板底下：顶圈带七根顶针，前头搭在凸轮上；年历盘在凸轮前面 */
  const y = k.part("year"), rg = y.joint("ring", { how: "grow", at: 0.3, base: [0, RY0, 0] }), side = (s: number): V2[] => range(8).map((i) => { const [a, b] = at(s * lerp(0, 84, i / 7), ZC); return [a, b]; }), loop: V2[] = [...side(-1).reverse(), ...side(1).slice(1), ...range(13).map((i) => hub(lerp(SPAN / 2, -SPAN / 2, i / 12), RC + 1.2))];
  rg.put(...loop.map((a, i) => { const b = loop[(i + 1) % loop.length]; return thin(rod([a[0], RY0, a[1]], [b[0], RY0, b[1]], 0.16, "pine", 6)); }), ...A.flatMap((a) => { const [x, z] = hub(a, RC + 1.2); return [thin(rod([x, RY0, z], [x, YT - 0.05, z], 0.09, "gold")), ball([x, RY0, z], 0.11, "gold", 8, 5)]; }), bare(box(-0.16, 0.16, RY0 - 0.06, RY0 + 0.12, ZC - 0.14, ZC + 0.14, "gold")));
  const dn = y.joint("dial", { how: "grow", at: 0.34, base: [0, CY, ZC] }), camP: V2[] = range(72).map((i) => { const g = i * 5, R = CAM + bump(g - NOSE); return [Math.sin(g * D2R) * R, Math.cos(g * D2R) * R]; });
  dn.put(card(camP, "gold", [PT.bare], undefined, 0.2)); const TP: V2[] = range(4).flatMap((q) => [...range(9).map((i): V2 => { const g = (q * 90 + 45 + 6 + i * 9.4) * D2R; return [Math.sin(g) * 0.95, Math.cos(g) * 0.95]; }), [Math.sin((q * 90 + 134) * D2R) * 1.16, Math.cos((q * 90 + 134) * D2R) * 1.16] as V2]);
  dn.sub("disc", card(TP, "pine", [PT.bare], undefined, 0.1)).m = T(0, 0, 0.16); const years = range(4).map((i) => { const n = dn.sub("y" + i, skins(card([...range(7).map((j): V2 => { const g = lerp(2.5, 87.5, j / 6) * D2R; return [Math.sin(g) * 0.89, Math.cos(g) * 0.89]; }), ...range(5).map((j): V2 => { const g = lerp(86, 4, j / 4) * D2R; return [Math.sin(g) * 0.55, Math.cos(g) * 0.55]; })], "linen", [yearP], undefined, 0.03), 0, yearP, [{}, { on: 1 }], 1.2)); n.m = mul(T(0, 0, 0.2), RZ((45 + i * 90) * D2R)); return n; }); dn.sub("nut", moved(card(gearRim(12, 0.36), "shale", [gearP], undefined, 0.08), T(0, 0, 0.22)), ball([0, 0, 0.24], 0.15, "gold", 12, 8));
  /* 两边的架子和一根不动的指针 */
  y.put([bare(box(-1.62, -1.5, YB, YS - 0.05, ZC - 0.05, ZC + 0.12, "shale")), bare(box(1.5, 1.62, YB, YS - 0.05, ZC - 0.05, ZC + 0.12, "shale")), rod([0, CY, ZC - 1.8], [0, CY, ZC + 0.1], 0.12, "steel")], { at: 0.3 }); const pin = y.joint("pin", { how: "grow", at: 0.4 }); pin.put(card([[0, -0.09], [0.52, 0], [0, 0.09]], "gold", [PT.bare], undefined, 0.06));
  k.place(y, { turn: FACE, rise: 0.3 }); k.tie("pm/year", y.node, "pm", "president", "lever"); const glow = { node: y.node, p: [0, CY + 0.2, ZC + 0.6] as V3, r: 2.4, a: 0.12 }; k.glows.push(glow);

  /* 主席牌：一块小立牌，在桌面的槽里换位置 */
  const tag = p.joint("plaque", { to: top, how: "drop", at: 0.84 }); tag.put(card(R4(-0.68, 0.06, 1.36, 0.56), "white", [plaqueP, { t: k.say(d.nodes.president?.tag || d.nodes.president?.name) }, { den: 1.8 }], [PT.plain], 0.06), bare(box(-0.5, 0.5, 0, 0.07, -0.16, 0.1, "gold"))); const pin2 = tag.sub("spot"); k.belong("president", tag, { label: { node: pin2, p: [0, 0.64, 0] }, line: { node: tag, p: [0, 0.7, 0] } });

  const setStay = (i: number, psi: number, lock: number, pinY: number) => {
    const c = Math.cos(psi), s = Math.sin(psi), py = HINGE + PIV * c + 0.1 * s, pz = -0.3 + PIV * s - 0.1 * c; let ty = 0.2, tz = -1; const ramp = (z: number) => (z > NOTCH ? lerp(0.08, 0.36, inv(-0.8, NOTCH, z)) : 0.36);
    for (let j = 0; j < 3; j++) { ty = Math.max(lerp(ramp(tz), 0.1, lock), pinY); tz = pz - Math.sqrt(Math.max(0.01, STAY * STAY - (py - ty - 0.14) ** 2)); } stays[i].m = mul(M[i], aim([0, py, pz], [0, ty + 0.14, tz], 1));
  };
  return {
    p, top, M, A, N, glow,
    /** 第 i 把椅子：b 椅背立起几成，q 纸人坐起几成，lock 撑杆落进齿里几成，shake 椅背晃几度，up 顶圈抬了多高 */
    chair(i: number, b: number, q: number, lock: number, shake: number, up: number) { const psi = (lerp(90, -4, b) + shake) * D2R; backs[i].m = mul(M[i], T(0, HINGE, -0.3), RX(psi)); busts[i].hidden = q < 0.02; busts[i].m = mul(M[i], T(0, HINGE, -0.05), RX((lerp(90, -2, q) + shake) * D2R), RY(A[i] * 0.55 * D2R * clamp(q)), S(0.78)); setStay(i, psi, lock, up - 0.06); return mul(FM, T(0, top.m[10], 0), backs[i].m); },
    rod(i: number, u: number) { rods[i].m = mul(T(0, YT, HB), RY(Math.PI - A[i] * D2R), T(0, 0, lerp(-1, 0, u))); },
    /** 柱子里的选票堆到几成，1 是满柱 */
    votes(u: number) { const h = Math.max(0.012, u * TUBE - 0.08); stack.m = mul(T(0, 0.3, 0), S3(1, h, 1)); float.m = T(0, 0.3 + h, 0); trip.m = mul(T(-0.52, 0.3 + TUBE / 2, 0.05), RY(Math.PI), RZ(lerp(-0.9, 0.25, easeBack(inv(0.5, 0.56, u))))); },
    /** 年历走了几格。返回顶圈抬了多高 */
    year(t: number) { dn.m = mul(T(0, CY, ZC), RZ(-t * 90 * D2R)); const up = bump(NOSE + t * 90), f = t - Math.floor(t); rg.m = T(0, up, 0); years.forEach((n, i) => { n.skin = Math.round(t) % 4 === i ? 1 : 0; }); pin.m = mul(T(-1.56, CY, ZC + 0.24), RZ(-Math.exp(-((f - 0.86) ** 2) * 90) * 0.4)); return up; },
    /** 主席牌：在桌面哪个角度，离桌面多高 */
    plaque(a: number, h: number) { const [x, z] = hub(a, R0 + 0.22); tag.m = mul(T(x, YT + DESK + h, z), RY(-a * 0.4 * D2R)); const u = clamp((a - PARK) / 24); pin2.m = T(0, 1.05 * u, -0.95 * u); },
  };
};

/* ───────── 两院：同一个半圆切成两块，一样高 ───────── */
const paneP: Paint = (x, w, h, _P, r) => { if (r() < 0.8) fillP(x, [[w * 0.1, h], [w * 0.5, 0], [w * 0.75, 0], [w * 0.35, h]], "#FFFFFF", 0.16); for (const v of [0.03, 0.5, 0.97]) ln(x, [0, h * v], [w, h * v], 0.04, 0.75, "#527286"); };
const cutP: Paint = (x, w, h, P, r) => { speck(x, r, w, h); hatch(x, w, h, 0.2, 0.3); rf(x, "#F6F2E9", 0.75, 0, h * 0.48, w, 0.12); rule(x, P, 0.05, 0.03, 0.6); };
interface Wing { p: Part; run: Node; up: Node; seats: { n: Node; x: number; y: number; z: number; a: number; s: number }[]; mid: number; side: number }
const wing = (k: Kit, o: { org: string; a0: number; a1: number; n: number; side: number; seats: number; rise: number }): Wing => {
  const p = k.part(o.org), run = p.joint("run"), up = p.lift("floor", 1.5, run), arc = (R: number) => range(o.n + 1).map((i) => hp(lerp(o.a0, o.a1, i / o.n), R)), poly = (R: number): V2[] => [hp(0, 0), ...arc(R)], mid = (o.a0 + o.a1) / 2, flatF = o.side < 0 ? 1 : o.n + 2, cutF = o.side < 0 ? o.n + 2 : 1;
  p.put(skin(prism(poly(HR + 0.14), 0.32, 0.6, "mist"), PT.bare), { to: run, at: o.rise });
  const B = prism(poly(HR), 0.6, HF, "lake", { cap: "linen" }); B.f.forEach((f, i) => { if (!i || i > o.n + 2) return; if (i === cutF) { ink(f, cutP); return; } if (i === flatF) { windows(f, 5, { rows: 2, w: 0.42, h: 1.12, arch: true, y: 0.42 }); } else windows(f, 1, { rows: 2, w: 0.36, h: 1.12, arch: true, y: 0.42, pad: 0.04 }); strip(f, 1.9, 0.1); strip(f, HF - 0.86, 0.12); }); p.fold(skin(B, PT.stone, PT.floor, { s: 0.36 }), { to: run, at: o.rise + 0.02 });
  p.put(skin(prism(poly(HR + 0.16), HF, HD, "linen"), PT.bare, PT.floor), { to: up, how: "grow", at: o.rise + 0.24 });
  /* 席位：一个小纸人代表 4 席 */
  const C = hemicycle(k, { seats: o.seats, limit: Math.ceil(o.seats / 4), rows: 4, r0: 1.82, r1: 3.2, arc: o.a1 - o.a0 - 13, tilt: 0.4, s: 0.7, mat: "lake", dais: false }); C.node.m = mul(T(0, HD, HZ), RY(-mid * D2R)); up.add(C.node); C.list.forEach((q, i) => { q.node.pieces = [{ M: mini(COATS[(i * 5 + (i >> 2)) % COATS.length], i % 6) }]; }); C.rises.forEach((r, i) => { r.at = o.rise + 0.3 + (i / C.rises.length) * 0.18; });
  const cols = arc(HR); p.put(cols.map(([x, z]) => bare(prism(ngon(x, z, 0.065, 6), HD, TOP, "linen"))), { to: up, at: o.rise + 0.28 });
  const G = prism(poly(HR), HD, TOP, "glass"); G.f = G.f.slice(2, o.n + 2); G.f.forEach((f) => { f.two = true; ink(f, paneP, {}, { grain: 0 }); }); G.alpha = 0.2; G.line = false; G.noCast = true; p.put(G, { to: up, at: o.rise + 0.3 });
  p.put(range(o.n).map((i) => { const a = lerp(o.a0, o.a1, i / o.n), b = lerp(o.a0, o.a1, (i + 1) / o.n), M = skin(prism([hp(a, HR + 0.1), hp(b, HR + 0.1), hp(b, HR - 0.16), hp(a, HR - 0.16)], TOP, TOP + 0.2, "lake", { cap: "linen" }), PT.bare); M.line = false; return M; }), { to: up, how: "grow", at: o.rise + 0.34, base: [0, TOP, HZ] });
  /* 半边票箱和半边斜槽：另外半边在对面那块上 */
  const L = Math.hypot(G0[1] - G1[1], G0[2] - G1[2]), m = mul(T(...G0), RX(Math.atan2(G0[1] - G1[1], G1[2] - G0[2]))), s = o.side, X = (a: number, b: number): [number, number] => (s < 0 ? [-b, -a] : [a, b]);
  p.put([moved(bare(box(...X(0, 0.36), -0.07, 0, 0, L, "gold")), m), moved(bare(box(...X(0.3, 0.38), 0, 0.24, 0, L, "gold")), m), skin(box(...X(0, 0.46), G0[1] - 0.3, G0[1] + 0.34, G0[2] - 0.5, G0[2] + 0.02, "gold", { cap: "ink" }), PT.bare), bare(box(...X(0, 0.2), HD, G0[1] - 0.3, G0[2] - 0.36, G0[2] - 0.12, "shale"))], { to: up, at: o.rise + 0.4 });
  const wall = hp(lerp(o.a0, o.a1, 0.5), HR); p.top = up; p.label = [wall[0], TOP + 0.2, wall[1]]; const c = hp(mid, 1.9); p.line = [c[0], TOP + 0.5, c[1]]; k.place(p, { org: o.org, turn: FACE }); k.glows.push({ node: up, p: [c[0], HD + 1.4, c[1]], r: 2.9, a: 0.15 }, { node: run, p: [wall[0], 2.4, wall[1]], r: 2.6, a: 0.12 });
  return { p, run, up, side: s, mid, seats: C.list.map((q) => ({ n: q.node, x: q.m[9], y: q.m[10], z: q.m[11], a: Math.atan2(q.m[9], -q.m[11]) / D2R + mid, s: 0.7 })) };
};
/** 席位上的纸人总是大致朝着读者：楼转开多少，纸人就转回多少 */
const sit = (w: Wing, turn: number, hop: (i: number) => [number, number, number]) => w.seats.forEach((q, i) => { const [up, spin, sk] = hop(i); q.n.m = mul(T(q.x, q.y + up * 0.26, q.z), RY((clamp(-(q.a - turn) * 0.3, -36, 36) - turn + w.mid) * D2R + spin), S(q.s)); q.n.skin = sk; });

/* ───────── 联席会议：平时空着的半圆底座和一把撑开的纸伞 ───────── */
const seatMapP: Paint = (x, w, h, _P, r) => { speck(x, r, w, h); x.save(); x.translate(w / 2, h); x.setLineDash([0.16, 0.1]); for (const R of [1.7, 2.3, 2.9, 3.5]) { x.beginPath(); x.arc(0, 0, R, Math.PI, 0); x.strokeStyle = "rgba(42,48,64,.6)"; x.lineWidth = 0.035; x.stroke(); } x.setLineDash([]); for (let i = 1; i < 12; i++) { const a = (i / 12) * Math.PI; ln(x, [Math.cos(a) * 1.4, -Math.sin(a) * 1.4], [Math.cos(a) * 3.7, -Math.sin(a) * 3.7], 0.016, 0.3); } x.restore(); };
const rayP: Paint = (x, w, h, P, r) => { speck(x, r, w, h, 0.6); const v = P[0], a = P[1], b = P[2]; for (let i = 1; i < 5; i++) { const t = i / 5; ln(x, v, [lerp(a[0], b[0], t), lerp(a[1], b[1], t)], 0.016, 0.28); } pl(x, P, 0.03, 0.4); };
const joint = (k: Kit) => {
  const p = k.part("joint"); p.put(skin(prism(range(19).map((i) => hp(-90 + i * 10, HR + 0.26)), 0, 0.18, "mist", { cap: "linen" }), PT.bare, seatMapP), { how: "grow", at: 0.05 });
  p.put([5.85, 8.6].flatMap((R) => [thin(lay(arcBar(-92, 92, R - 0.07, R + 0.07), 0.3, 0.1, "steel"))]), { how: "grow", at: 0.08 }); p.put(range(24).map((i) => { const a = -88 + (i * 176) / 23, u = tp(a, 5.6), v = tp(a, 8.85); return thin(rod([u[0], 0.1, u[1]], [v[0], 0.1, v[1]], 0.1, "shale", 4)); }), { how: "grow", at: 0.06 });
  const up = p.lift("canopy", 1.1), mx = -0.66, mz = -9.5, C: V3 = [0, 8.45, -5.75], n = 11, R = 3.55; p.put([rod([mx, 0, mz], [mx, 8.2, mz], 0.24, "shale", 8), prism(ngon(mx, mz, 0.42, 12), 0, 0.16, "shale")], { at: 0.3 });
  /* 伞面：一张纸来回折，摊开是半个圆 */
  const v: V3[] = [C, ...range(2 * n + 1).map((i): V3 => { const a = (-90 + (i * 90) / n) * D2R; return [Math.sin(a) * R, C[1] - 0.5 * Math.cos(a) + (i % 2 ? 0.26 : -0.08), C[2] - Math.cos(a) * R]; })], fan: Solid = { v, f: range(2 * n).map((i) => { const ids = [0, i + 1, i + 2], q = ids.map((j) => v[j]), a = [q[1][0] - q[0][0], q[1][1] - q[0][1], q[1][2] - q[0][2]], b = [q[2][0] - q[0][0], q[2][1] - q[0][1], q[2][2] - q[0][2]], c = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], l = Math.hypot(...c), g = c[1] < 0 ? -1 : 1; return { i: g < 0 ? [0, i + 2, i + 1] : ids, p: g < 0 ? [q[0], q[2], q[1]] : q, n: [(c[0] / l) * g, (c[1] / l) * g, (c[2] / l) * g] as V3, m: i % 2 ? "linen" : "lake", two: true }; }) }; fan.f.forEach((f) => ink(f, rayP)); p.fold(fan, { to: up, at: 0.42 });
  p.put([ball([C[0], C[1] + 0.06, C[2]], 0.2, "gold", 12, 8), ...[-1, 1].map((s) => rod([mx, 7.1, mz], [s * 1.8, C[1] - 0.24, C[2] - 1.9], 0.09, "shale")), rod([mx, 8.1, mz], [C[0], C[1], C[2]], 0.11, "shale")], { to: up, at: 0.6 });
  p.top = up; p.label = [2.6, C[1] + 0.1, C[2] - 1.2]; p.line = [0, C[1] + 0.3, C[2]]; k.place(p, { org: "joint", turn: FACE, rise: 0.14 }); k.glows.push({ node: p.node, p: [0, 7.4, HZ - 0.6], r: 2.6, a: 0.1 });
};

/* ───────── 传动：齿轮、两条齿条、三根绳 ───────── */
const gearRim = (n: number, r: number): V2[] => range(n * 4).map((i) => { const a = ((i + 0.5) / (n * 4)) * 6.2832, q = i % 4 < 2 ? r + 0.05 : r - 0.06; return [Math.cos(a) * q, Math.sin(a) * q]; });
const gearP: Paint = (x, w, h, P, r) => { speck(x, r, w, h); const c = w / 2; ring(x, c, c, c * 0.62, 0.04, INK, 0.7); for (let i = 0; i < 6; i++) { const a = (i / 6) * 6.2832; dot(x, c + Math.cos(a) * c * 0.4, c + Math.sin(a) * c * 0.4, c * 0.12, "#1E2C27", 0.7); } pl(x, P, 0.03, 0.6); };
const works = (k: Kit, N: Wing, Z: Wing) => {
  const p = k.part("works"); N.run.put(thin(lay(arcBar(-6, 66, GEAR + 0.58, GEAR + 0.76, 42, false), 0.3, 0.1, "gold"))); Z.run.put(thin(lay(arcBar(-66, 6, GEAR - 0.76, GEAR - 0.58, 36, true), 0.3, 0.1, "gold")));
  const g = p.joint("gear", { how: "grow", at: 0.2, base: [0, 0.2, -GEAR] }); g.put(lay(gearRim(14, 0.5), 0.1, 0.1, "gold", gearP), ball([0, 0.12, 0], 0.12, "shale", 8, 5));
  /* 绕绳的三个轮子 */
  const c = Math.cos(44 * D2R), s = Math.sin(44 * D2R), sp = (o: number, y = 0.62, z = 0): V3 => [SPOOL[0] + c * o + s * z, y, SPOOL[1] - s * o + c * z], G = mul(T(SPOOL[0], 0, SPOOL[1]), RY(44 * D2R)); p.put([bare(box(-0.86, 0.86, 0, 0.16, -0.36, 0.36, "shale")), bare(box(-0.86, -0.76, 0.16, 0.86, -0.2, 0.2, "shale")), bare(box(0.76, 0.86, 0.16, 0.86, -0.2, 0.2, "shale"))].map((q) => moved(q, G)), { at: 0.5 });
  const drums = [-0.48, 0, 0.48].map((o, i) => { const n = p.joint("drum" + i, { how: "grow", at: 0.54, base: sp(o) }); n.put(thin(moved(card(gearRim(10, 0.3), i === 1 ? "mist" : "gold", [gearP], undefined, 0.22), mul(T(0.11, 0, 0), RY(Math.PI / 2))))); return { n, m: mul(T(...sp(o)), RY(44 * D2R)) }; });
  const cord = (P: V3[], m = "gold") => { const M = pipe(P, 0.045, m, { bend: 0.3, n: 5 }); return M; }, posts = [66, 84, 102, 120, 138, 156, 172].map((a): V3 => { const [x, z] = at(a, 9.26); return [x, 0.4, z]; });
  p.put(posts.map(([x, , z]) => thin(bare(prism(ngon(x, z, 0.09, 8), 0, 0.52, "shale")))), { at: 0.4 }); const A: V3[] = [sp(0.48, 0.92), ...posts, [0.1, 0.24, -9.2], [0.1, 0.24, -GEAR]], B: V3[] = [sp(-0.48, 0.92), [0.95, 0.34, ZC + 0.62], [0.2, CY - 0.8, ZC + 0.3]];
  p.put([cord(A), cord(B)], { how: "grow", at: 0.56, base: sp(0) });
  /* 断开的那根：两头都散着，中间空着一大段 */
  const tail = (P: V3[], end: V3): Solid[] => { const e = P[P.length - 1]; return [cord(P, "shale"), ...[-0.5, 0, 0.5].map((a) => { const dx = end[0] - e[0], dz = end[2] - e[2]; return thin(rod(e, [e[0] + (dx * Math.cos(a) - dz * Math.sin(a)) * 0.34, e[1] + 0.05 + Math.abs(a) * 0.12, e[2] + (dx * Math.sin(a) + dz * Math.cos(a)) * 0.34], 0.05, "gold", 4)); })]; }, [tx, tz] = hub(SPAN / 2, RC + 1.28);
  const cut = p.joint("cut", { how: "grow", at: 0.6, base: sp(0) }); cut.put(...tail([sp(0, 0.92), [6, 0.1, 4.9], [6.35, 0.08, 4]], [6.4, 0.08, 3]), ...tail([[tx, YT + 0.2, tz], [tx + 0.32, YT - 0.1, tz + 0.12], [tx + 0.42, 0.5, tz + 0.34], [6.02, 0.08, 0.5]], [6.25, 0.08, 1.4]));
  const beads = range(6).map((i) => { const n = p.joint("bead" + i); n.put(ball([0, 0, 0], 0.1, "shale", 8, 5)); return n; }), len = (P: V3[]) => { const L = [0]; for (let i = 1; i < P.length; i++) L.push(L[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1], P[i][2] - P[i - 1][2])); return L; }, LA = len(A), LB = len(B), on = (P: V3[], L: number[], v: number): V3 => { const t = clamp(v, 0.02, 0.98) * L[L.length - 1]; let i = 1; while (i < P.length - 1 && L[i] < t) i++; return lerp3(P[i - 1], P[i], inv(L[i - 1], L[i], t)); };
  const link = p.joint("link"); link.put(strut(0.1, "lake")); k.place(p, { turn: FACE, rise: 0.4 }); k.tie("joint/works", p.node, "joint", "lever", "pm"); k.tie("lever/cut", cut, "pm", "lever");
  return {
    /** j 两院合拢几成；t 年历走了几格；v 拉杆 */
    set(j: number, t: number, v: number, shown: boolean) {
      g.m = mul(T(0, 0.2, -GEAR), RY(-j * 16)); drums[2].n.m = mul(drums[2].m, RX(-j * 14)); drums[0].n.m = mul(drums[0].m, RX(-t * 3)); drums[1].n.m = mul(drums[1].m, RX(-v * 9));
      beads.forEach((b, i) => { b.hidden = !shown; b.m = T(...(i < 4 ? on(A, LA, ((i + 1) / 4 - j * 0.24)) : on(B, LB, (i - 3) / 2 - t * 0.11))); });
      const r = lerp(-7, 95, v) * D2R, q = ap(mul(T(...seenAt(LV)), RY(44 * D2R)), [0, 0.95 - Math.cos(r) * 0.44, -Math.sin(r) * 0.44]), e = ap(drums[1].n.m, [0.2, Math.cos(0.6) * 0.2, Math.sin(0.6) * 0.2]); link.hidden = !shown; link.m = aim(e, q);
    },
  };
};
/** 转盘坐标换回看到的方向 */
const seenAt = ([x, z]: V2): V3 => { const c = Math.cos(FACE * D2R), s = Math.sin(FACE * D2R); return [x * c - z * s, 0, x * s + z * c]; };

/* ───────── 要求公投：一道闸门，两个钥匙孔 ───────── */
const holeP: Paint = (x, w, h, P, r, o) => { speck(x, r, w, h); const c = w / 2, y = h * 0.62; dot(x, c, y, 0.105, "#1B2128"); fillP(x, [[c - 0.045, y], [c + 0.045, y], [c + 0.08, y + 0.26], [c - 0.08, y + 0.26]], "#1B2128"); ring(x, c, y + 0.03, 0.21, 0.025, INK, 0.5); const v = h * 0.25; if (o.who) { dot(x, c, v - 0.09, 0.075, "#F6F2E9"); fillP(x, [[c - 0.13, v + 0.16], [c - 0.1, v], [c + 0.1, v], [c + 0.13, v + 0.16]], "#F6F2E9"); } else { rf(x, "#F6F2E9", 1, c - 0.11, v, 0.22, 0.16); fillP(x, [[c - 0.16, v], [c + 0.16, v], [c, v - 0.17]], "#F6F2E9"); } rule(x, P, 0.04, 0.024, 0.5); };
const slatP: Paint = (x, w, h, P, r) => { speck(x, r, w, h); for (let i = 1; i < 7; i++) rf(x, "#1E2C27", 0.4, (w * i) / 7 - 0.02, 0.05, 0.04, h - 0.1); ln(x, [0, h * 0.24], [w, h * 0.24], 0.05, 0.5); ln(x, [0, h * 0.76], [w, h * 0.76], 0.05, 0.5); rule(x, P, 0.03, 0.026, 0.5); };
const KEY: V2[] = [...arcP(0, 0.34, 0.12, 0.12, -60, 240, 8), [-0.03, 0], [0.12, 0], [0.12, 0.06], [0.04, 0.06], [0.04, 0.1], [0.1, 0.1], [0.1, 0.16], [0.03, 0.16]];
const referendum = (k: Kit, from: V3[], who: V3) => {
  const p = k.part("gate"), up = p.lift("side", 0.7), O: V2 = at(-43, 7.45), M = mul(T(O[0], 0, O[1]), RY(10 * D2R)), w = 1; p.node.m = M; p.fold(skin(box(-w - 0.62, w + 0.62, 0, 0.16, -0.5, 0.6, "mist", { cap: "linen" }), PT.bare, PT.floor));
  for (const s of [-1, 1]) { const q = box(s * w - 0.3, s * w + 0.3, 0.16, 1.9, -0.28, 0.28, "pine"); ink(q.f[1], holeP, { who: s < 0 ? 1 : 0 }, { den: 1.3 }); p.fold(skin(q, PT.bare)); } p.fold(skin(box(-w - 0.44, w + 0.44, 1.9, 2.2, -0.36, 0.36, "shale", { cap: "linen" }), PT.band, PT.bare, { n: 3 }), { to: up }); p.put(prism(ngon(0, 0, 0.16, 8), 2.2, 2.5, "gold", { top: ngon(0, 0, 0.05, 8) }), { to: up });
  const bar = p.joint("bar", { how: "pop" }); bar.put(skin(box(-w + 0.3, w - 0.3, 0.16, 1.7, -0.08, 0.08, "gold"), slatP));
  /* 左边一摞签名纸 */
  p.put([bare(box(-2.42, -1.74, 0, 0.12, -0.1, 0.7, "shale"))]); const pile = p.joint("pile", { how: "grow" }); pile.put(skin(box(-2.32, -1.84, 0, 1, 0, 0.6, "white"), stackP, PT.band, { n: 6 })); const kp = p.joint("kp"), sheets = range(4).map((i) => { const n = p.joint("sheet" + i); n.put(ballot({ s: 0.42 })); n.hidden = true; return n; });
  kp.put(flatCard(card(KEY, "gold", [PT.bare], [PT.bare], 0.05))); const keys = from.map((_, i) => { const n = p.joint("key" + i); n.put(flatCard(card(KEY, "gold", [PT.bare], [PT.bare], 0.05))); n.hidden = true; return n; });
  p.label = [0, 2.45, 0]; p.line = [0, 2.7, 0]; k.place(p, { org: "referendum", m: mul(FM, M), rise: 0.55 }); k.glows.push({ node: p.node, p: [0, 1.1, 0.5], r: 1.8, a: 0.2 });
  const back = ([x, y, z]: V3): V3 => { const c = Math.cos(10 * D2R), s = Math.sin(10 * D2R), a = x - O[0], b = z - O[1]; return [a * c - b * s, y, a * s + b * c]; }, F = from.map(back), W = back(who), hole = (s: number): V3 => [s * w, 0.62, 0.34];
  return (t: number) => {
    /* 先走签名那一路，再走八个州那一路，两路各开一次门 */
    const a = inv(0.2, 2.4, t), on = t > 0, h = 0.14 + 0.9 * a * (1 - inv(4.1, 4.7, t)); pile.m = mul(T(0, 0.12, 0), S3(1, h, 1)); const g1 = easeInOut(inv(2.9, 3.4, t)) * (1 - easeInOut(inv(4, 4.5, t))), g2 = easeInOut(inv(7.1, 7.6, t)) * (1 - easeInOut(inv(8.4, 8.9, t))); bar.m = T(0, 1.5 * Math.max(g1, g2), 0);
    sheets.forEach((n, i) => { const f = (t * 1.1 + i / 4) % 1; n.hidden = !on || t < 0.2 || t > 2.3; if (n.hidden) return; const q = lerp3([W[0] + (i - 1.5) * 0.7, 1, W[2]], [-2.08, 0.2 + h, 0.3], easeInOut(f)); n.m = mul(T(q[0], q[1] + Math.sin(f * Math.PI) * 1.1, q[2]), RY(f * 2), RX(-f * 1.4)); });
    const k1 = easeInOut(inv(2.35, 2.75, t)), H1 = hole(-1); kp.m = mul(T(...lerp3([-2.08, 0.3 + h, 0.3], H1, k1)), RZ(easeInOut(inv(2.75, 2.95, t)) * 1.4 - 0.1)); kp.hidden = t < 2.3 || t > 4.4;
    keys.forEach((n, i) => { const f = easeInOut(inv(4.7 + i * 0.1, 6.2 + i * 0.1, t)), H2 = hole(1); n.hidden = !on || t < 4.7 || t > 8.7 || (f >= 1 && i < keys.length - 1); if (n.hidden) return; const q = lerp3(F[i], H2, f); n.m = mul(T(q[0], q[1] + Math.sin(f * Math.PI) * (1.6 + (i % 3) * 0.4), q[2]), RZ(f >= 1 ? easeInOut(inv(6.95, 7.15, t)) * 1.4 - 0.1 : Math.sin(f * 9 + i) * 0.5), S(1.15)); });
  };
};

/* ───────── 修宪：前后两道横杆，两道都要抬起 ───────── */
const armP: Paint = (x, w, h, P, r) => { speck(x, r, w, h); for (let i = 0; i < 6; i += 2) rf(x, "#F6F2E9", 0.92, (w * i) / 6, 0, w / 6, h); pl(x, P, 0.02, 0.6); };
const markP: Paint = (x, w, h, P, r, o) => { speck(x, r, w, h); const c = w / 2, v = h * 0.34; if (o.who) for (const [a, s] of [[-0.13, 0.8], [0.13, 0.8], [0, 1]]) { dot(x, c + a, v - 0.1 * s, 0.07 * s, "#F6F2E9"); fillP(x, [[c + a - 0.11 * s, v + 0.15], [c + a - 0.08 * s, v - 0.01], [c + a + 0.08 * s, v - 0.01], [c + a + 0.11 * s, v + 0.15]], "#F6F2E9"); } else for (const a of [-0.13, 0.13]) { rf(x, "#F6F2E9", 1, c + a - 0.09, v, 0.18, 0.15); fillP(x, [[c + a - 0.13, v], [c + a + 0.13, v], [c + a, v - 0.14]], "#F6F2E9"); } rule(x, P, 0.04, 0.022, 0.5); };
const revision = (k: Kit, text: string) => {
  const p = k.part("revision"), O: V2 = at(79, 7.95), M = mul(T(O[0], 0, O[1]), RY(-12 * D2R)); p.fold(skin(box(-1.15, 1.15, 0, 0.14, -1.25, 1.25, "mist", { cap: "linen" }), PT.bare, PT.floor)); p.put(bare(box(-0.42, 0.42, 0.14, 0.17, -1.2, 1.2, "lake")), { how: "grow" });
  const arms = [0.62, -0.62].map((z, i) => { const q = box(-1.08, -0.56, 0.14, 1.16, z - 0.2, z + 0.2, "lake"); ink(q.f[1], markP, { who: i ? 0 : 1 }, { den: 1.4 }); p.fold(skin(q, PT.bare)); p.put(bare(box(0.86, 1, 0.14, 1.04, z - 0.08, z + 0.08, "shale"))); const n = p.joint("arm" + i, { how: "pop", base: [-0.82, 1, z] }); n.put(skin(box(0, 1.86, -0.09, 0.09, 0.22, 0.3, "shale"), armP), bare(box(-0.3, 0, -0.15, 0.15, 0.2, 0.32, "gold")), ball([0, 0, 0.32], 0.09, "gold", 8, 5)); return (u: number) => { n.m = mul(T(-0.82, 0.96, z), RZ(u * 1.25)); }; });
  const bk = p.joint("book", { how: "drop" }), L = box(-0.36, 0.36, 0, 0.5, -0.09, 0.09, "gold"); ink(L.f[1], PT.plain); bk.put(bare(L), moved(card(R4(-0.3, 0, 0.6, 0.42), "white", [textP, { t: text }, { den: 1.8 }], [PT.bare], 0.01), T(0, 0.04, 0.105))); p.label = [0, 1.2, 0.6]; p.line = [0, 1.6, 0]; k.place(p, { org: "revision", m: mul(FM, M), rise: 0.6 }); k.glows.push({ node: p.node, p: [0, 0.9, 0.8], r: 1.6, a: 0.18 });
  return (t: number) => { const end = 1 - easeInOut(inv(5.4, 6, t)); arms[0](easeBack(inv(0.4, 1, t)) * end); arms[1](easeBack(inv(2.8, 3.4, t)) * end); const z = lerp(1, 0, easeInOut(inv(1.1, 1.9, t))) - easeInOut(inv(3.5, 4.4, t)), nudge = t > 1.9 && t < 2.8 ? Math.sin((t - 1.9) * 14) * 0.04 : 0; bk.m = T(0, 0.17, z > -1 && t < 5.4 ? z + nudge : lerp(-1, 1, easeInOut(inv(5.4, 6, t)))); };
};
const textP: Paint = (x, w, h, P, r, o) => { speck(x, r, w, h, 0.4); words(x, o.t as string, w / 2, h / 2, 0.26, w * 0.88); pl(x, P, 0.02, 0.5); };

/* ───────── 周围：法院、选民、布告亭、一圈小屋、树 ───────── */
const court = (k: Kit) => { const c = lawcourt(k, { w: 3.5, d: 2.6, h: 2.3, wall: "lake", roof: "shale", trim: "linen" }), [x, z] = at(-73, 8.05); k.place(c, { org: "council", m: mul(FM, T(x, 0, z), RY(24 * D2R), S(0.62)) }); k.glows.push({ node: c.node, p: [0, 1.7, 1.6], r: 1.7, a: 0.22 }); };
const noteP: Paint = (x, w, h, P, r) => { speck(x, r, w, h); const C = ["#6E90A3", "#C8A05A", "#5D7E72", "#ADACAA"]; for (let i = 0; i < 2; i++) { const X = w * (0.12 + r() * 0.1), Y = 0.12 + i * h * 0.45, a = w * 0.68, b = h * 0.36; rf(x, C[Math.floor(r() * 4)], 0.9, X, Y, a, b); rf(x, "#F6F2E9", 0.85, X + 0.05, Y + b * 0.42, a - 0.1, b * 0.46); } rule(x, P, 0.02, 0.02, 0.5); };
const parties = (k: Kit) => { const p = k.part("kiosk"), [x, z] = at(19, 8.95), up = p.lift("side", 0.5); p.put([bare(prism(ngon(x, z, 0.52, 8), 0, 0.14, "mist")), skin(prism(ngon(x, z, 0.38, 8), 0.14, 1.3, "linen"), noteP, PT.bare)]); p.put([bare(prism(ngon(x, z, 0.5, 8), 1.3, 1.42, "pine")), skin(prism(ngon(x, z, 0.46, 8), 1.42, 1.78, "pine", { top: ngon(x, z, 0.06, 8) }), PT.bare), ball([x, 1.84, z], 0.08, "gold", 8, 5)], { to: up }); p.label = [x, 1.8, z]; p.line = [x, 2.1, z]; k.place(p, { org: "parties", turn: FACE }); };
const VP = [[-27, 7.9], [-21.5, 8.6], [-16.5, 7.75], [-11.5, 8.75], [-6, 7.9], [-0.5, 8.8], [5, 8]].map(([a, r]) => at(a, r)), BOXES: V2[] = [[2.1, 7.5], [-4.6, 8.3]];
const voters = (k: Kit) => {
  const c = crowd(k, VP, { s: 0.6, turn: 0, coats: COATS }); c.node.walk((n) => n.pieces.forEach(({ M }) => { if (M.f.length < 20) M.line = false; })); c.label = [VP[1][0], 1.45, VP[1][1]]; c.line = [VP[3][0], 1.7, VP[3][1]]; k.place(c, { org: "voters", turn: FACE }); const b = k.part("boxes"); BOXES.forEach(([x, z], i) => { const q = ballotBox(k, { m: i ? "lake" : "pine", mark: "sheet", w: 0.92, h: 0.88 }); q.node.m = mul(T(x, 0, z), RY((i ? 16 : -14) * D2R)); b.node.add(q.node); b.rises.push(...q.rises); }); k.place(b, { org: "voters", turn: FACE });
  const fly = range(6).map((i) => { const n = b.joint("fly" + i); n.put(ballot({ s: 0.36 })); n.hidden = true; const v = VP[[5, 4, 6, 0, 1, 2][i]], o = BOXES[i < 3 ? 0 : 1]; return { n, a: [v[0] + 0.2, 1, v[1] + 0.1] as V3, b: [o[0], 0.95, o[1]] as V3 }; });
  return (t: number, on: boolean) => fly.forEach((q, i) => { const f = (t + i / 6) % 1; q.n.hidden = !on || f > 0.9; if (q.n.hidden) return; const w = lerp3(q.a, q.b, inv(0.05, 0.75, f)); w[1] += Math.sin(inv(0.05, 0.75, f) * Math.PI) * 0.8 - inv(0.76, 0.9, f) * 0.4; q.n.m = mul(T(...w), RZ(Math.sin(t * 15 + i) * 0.4), S(1 - inv(0.8, 0.9, f) * 0.6)); });
};
const shingleP: Paint = (x, w, h, P, r) => { speck(x, r, w, h, 0.5); const n = Math.max(3, Math.round(h / 0.13)); for (let j = 1; j < n; j++) ln(x, [0, (h * j) / n], [w, (h * j) / n], 0.018, 0.42); for (let j = 0; j < n; j++) for (let a = (j % 2) * 0.1 + 0.05; a < w; a += 0.2) ln(x, [a, (h * j) / n], [a, (h * (j + 1)) / n], 0.014, 0.35); pl(x, P, 0.024, 0.4); };
/** 第 i 座小屋的角度：正前方留给选民和公投闸门，右前方留给拉杆 */
const houseAt = (i: number) => (i ? 56 + (i - 1) * (243 / (CANTONS - 2)) : 29);
/* 屋形都一样，只有宽窄不同。不写州名，也不排成地图 */
const cantons = (k: Kit) => {
  const p = k.part("cantons"), spots: { a: number; p: V2; half: boolean }[] = []; range(CANTONS).forEach((i) => {
    const a = houseAt(i), half = HALVES.includes(i), [x, z] = at(a, RH), w = half ? 0.29 : 0.58, m = mul(T(x, 0, z), RY(a * D2R)), B = box(-w, w, 0.1, 0.92, -0.4, 0.4, "linen"); for (const j of [1, 3]) { curtain(B.f[j], half ? 1 : 3, 1, { a: half ? 0.13 : 0.12, b: 0.26, t: 0.16, plain: true, k: 0.9 }); } for (const j of [2, 4]) { curtain(B.f[j], 2, 1, { a: 0.14, b: 0.26, t: 0.16, plain: true, k: 0.75 }); } if (!half) door(B.f[3], 0.22, 0.5, { x: 0.58 }); skin(B, PT.bare);
    const H = gable(-w - 0.1, w + 0.1, 0.92, 0.56, -0.54, 0.54, "shale", "x", "linen"); H.f.forEach((f, j) => j && ink(f, j === 2 || j === 4 ? shingleP : PT.plain)); const G = thin(bare(box(-w - 0.06, w + 0.06, 0, 0.1, -0.46, 0.46, "mist"))); p.put([B, H, G].map((q) => moved(q, m)), { name: "h" + i }); spots.push({ a, p: [x, z], half });
  }); const f = spots[4].p; p.label = [f[0], 1.4, f[1]]; const g = spots[5].p; p.line = [g[0], 1.7, g[1]]; k.place(p, { org: "local", turn: FACE, rise: 0.3 }); return { spots, nodes: range(CANTONS).map((i) => p.on["h" + i]) };
};
const greens = (k: Kit) => { const L = [5, 6, 10, 14, 15, 19, 1, 23].map((j, i): [number, number, number, number] => [houseAt(j + 0.5) + FACE, 10.15, 0.27 + (i % 3) * 0.04, [2.2, 3, 3.2, 3.1, 2.4, 2.8, 1.5, 1.6][i]]); trees(k, L.filter((_, i) => i % 2 === 0), { m: "pine" }); trees(k, L.filter((_, i) => i % 2), { m: "sage" }); };

/* ───────── 钩子：从拉杆头垂下来的一根细线 ───────── */
const hookLine = (k: Kit) => { const n = 8, root = k.table.sub("hook"), seg = range(n).map(() => root.sub("seg", bare(box(-0.055, 0.055, -0.055, 0.055, 0, 1, "ink")))), h = root.sub("claw", ...range(9).map((i) => { const q = (j: number): V3 => { const a = lerp(100, -170, j / 9) * D2R; return [Math.cos(a) * 0.21, -0.27 + Math.sin(a) * 0.21, 0]; }; return thin(rod(q(i), q(i + 1), 0.1, "gold", 5)); }), ball([0, 0, 0], 0.08, "shale", 8, 5)); k.tie("pm/hook", root, "pm", "lever"); return (A: V3, B: V3, sag: number, show: boolean, turn: number) => { root.hidden = !show; if (!show) return; const P = range(n + 1).map((i): V3 => { const q = lerp3(A, B, i / n); q[1] -= sag * 4 * (i / n) * (1 - i / n); return q; }); seg.forEach((s, i) => { s.m = aim(P[i], P[i + 1]); }); h.m = mul(T(...B), RY(turn)); }; };

/** 高一点的方盒子换一种剪法：四面连成一长条，两片侧面错开挂在两头。照公用的剪法，书页上会印出一个个十字，瑞士这一本不要 */
const recut = (k: Kit) => k.rises.forEach((r) => {
  const F = r.fold, f = F?.M.f; if (!F || !f || f.length !== 6 || f.some((q) => q.i.length !== 4)) return; const size = (a: number) => { const L = F.M.v.map((p) => p[a]); return Math.max(...L) - Math.min(...L); }; if (size(1) < 0.35 * Math.min(size(0), size(2))) return;
  const M: Solid = { ...F.M, net: undefined, tabs: [] }, to: Record<number, number> = { 1: 0, 5: 1, 3: 5, 2: 0, 4: 3 };
  M.net = [0, 1, 5, 3, 2, 4].map((i): Hinge => {
    if (!i) return { i, par: -1, a: [0, 0, 0], k: [0, 1, 0], phi: 0, e: [0, 0] }; const par = to[i], A = f[par].i, B = f[i].i, j = A.findIndex((a, n) => { const b = B.indexOf(A[(n + 1) % 4]); return b >= 0 && B[(b + 1) % 4] === a; }), e: [number, number] = [A[j], A[(j + 1) % 4]], ax = normV(subV(M.v[e[1]], M.v[e[0]])), n0 = f[i].n, n1 = f[par].n;
    return { i, par, a: M.v[e[0]], k: ax, phi: Math.atan2(dotV(crossV(n0, n1), ax), dotV(n0, n1)), e };
  });
  const N = new Fold(M, F.name), up = F.parent!; N.m = F.m; N.pick = F.pick; N.parent = up; up.kids[up.kids.indexOf(F)] = N; r.fold = N;
});

/* ───────── 合起来 ───────── */
const scene = (k: Kit, d: PaperData): Built => {
  ground(k); joint(k); const Q = council(k, d), seatsN = d.nodes.assembly?.seats || d.figures.seats, seatsS = d.nodes.senate?.seats || d.figures.states;
  const NR = wing(k, { org: "assembly", a0: -90, a1: 30, n: 10, side: -1, seats: seatsN, rise: 0.16 }), SR = wing(k, { org: "senate", a0: 30, a1: 90, n: 5, side: 1, seats: seatsS, rise: 0.2 }), W = works(k, NR, SR); court(k); const vote = voters(k), C = cantons(k);
  /* 八个州：公投那一路从哪几座小屋递钥匙 */
  const eight = range(8).map((i): V3 => { const q = C.spots[(18 + i) % CANTONS]; return [q.p[0], 1.1, q.p[1]]; }), gate = referendum(k, eight, [VP[1][0], 1, VP[1][1]]), rev = revision(k, k.t("宪法", "Constitution")); parties(k); greens(k);
  const L = k.place(lever(k, { base: "shale", side: "lake", bar: "linen", ball: "gold" }), { at: LV, turn: 71, rise: 0.8 }), hook = hookLine(k), slips = range(7).map(() => { const n = k.table.sub("slip", ballot({ s: 0.34 })); n.hidden = true; k.belong("joint", n); return n; });
  const n = Q.N, st = { u: -1, key: "", show: 0, on: "", t: 0, click: -1, plaque: 0 };

  /** 一轮选举走到第几席：q 从 0 到 n。返回第 i 席在自己那一段里走了几成 */
  const turnOf = (q: number, i: number) => (i ? q - (i - 0.5) : q / 0.5);
  const update = (s: Show) => {
    const t2 = s.latched ? s.T : 0, u = smooth(s.p("join")), idle = s.pull < 0.01 && !s.latched && s.enter >= 1, want = idle && (s.chapter === "exec" || s.org === "pm" || s.org === "president") ? 1 : 0; if (st.show !== want) { st.show = s.reduced || Math.abs(st.show - want) < 0.004 ? want : damp(st.show, want, 5, s.dt); s.awake(); }
    /* 年历：拉杆后半程走三格，到底以后走第四格，凸轮在这一格里转到顶上 */
    const rp = s.p("renew") * 3, i0 = Math.min(3, Math.floor(rp + 1e-6)), yf = i0 < 3 ? easeInOut(clamp((rp - i0) * 1.5)) : 0, tick = s.latched ? 3 + ((360 - NOSE) / 90 - 3) * easeInOut(inv(0.9, 1.45, t2)) + (NOSE / 90) * easeInOut(inv(2.15, 2.55, t2)) : i0 + yf, up = Q.year(tick), fold = easeIn(inv(1.45, 1.95, t2));
    W.set(u, tick, s.lever, s.enter >= 1); Q.glow.a = 0.1 + 0.24 * Math.max(s.gate(1) * (s.latched ? 1 : 0.8), s.p("renew"));
    /* 两轮选举：第一轮跟着拉杆，第二轮在到期以后，快三倍 */
    const q1 = s.p("seat") * n, q2 = inv(2.6, 4.25, t2) * n, live = q2 > 0 ? q2 : q1, cur = Math.min(n - 1, Math.floor(live + 0.5)), v0 = live >= n ? 1 : turnOf(live, cur), stack = live <= 0 || live >= n - 0.001 ? 0 : v0 < 0.5 ? 0.62 * easeInOut(v0 / 0.5) : v0 < 0.86 ? 0.62 : 0.62 * (1 - inv(0.86, 1, v0)); Q.votes(stack);
    const jig = s.jam === 1 && !s.reduced ? Math.sin(s.jamT * 34) * 5 * Math.exp(-3.4 * s.jamT) : 0; let topM: Mat = FM, seated = 0;
    for (let i = 0; i < n; i++) {
      const v = turnOf(q1, i), w = q2 > 0 ? turnOf(q2, i) : -1, rise = (x: number) => (x <= 0.6 ? 0 : easeBack(inv(0.6, 0.84, x), 1.2)), man = (x: number) => (x <= 0.72 ? 0 : easeBack(inv(0.72, 0.98, x), 1.3)), lk = (x: number) => inv(0.84, 0.9, x), keep = 1 - fold, b = Math.max(rise(v) * keep, rise(w), st.show * (i <= st.show * n ? 1 : 0)), m = Math.max(man(v) * keep, man(w), st.show), lock = Math.max(lk(v) * (up > 0.12 || fold > 0 ? 0 : 1), lk(w), st.show > 0.95 ? 1 : 0);
      const tm = Q.chair(i, b, m, lock, i === n - 1 ? jig : 0, up); if (i === n - 1) topM = tm; const x = q2 > 0 ? w : v; Q.rod(i, inv(0.5, 0.62, x) * (1 - inv(1, 1.25, x))); if (lock >= 1) seated++;
    }
    if (st.click >= 0 && seated > st.click && s.enter >= 1 && !st.show) s.kick(0.22); st.click = seated;
    /* 主席牌：停在桌子一头，选出来以后滑到那把椅子前；每年换一把 */
    const a0 = (i: number) => Q.A[PRES[i] % n], hop = (a: number, b: number, e: number, h = 0.36): [number, number] => [lerp(a, b, e), Math.sin(clamp(e) * Math.PI) * h]; let pq: [number, number] = hop(PARK, a0(0), easeInOut(Math.max(s.p("chair"), st.show)));
    if (s.latched) pq = t2 < 2 ? hop(a0(3), PARK, easeInOut(inv(0.95, 1.45, t2)), 0.5) : hop(PARK, a0(4), easeInOut(inv(4.3, 5, t2)), 0.5); else if (rp > 0) pq = i0 < 3 ? hop(a0(i0), a0(i0 + 1), yf) : [a0(3), 0]; Q.plaque(...pq);
    /* 两院滑到一起。投票时一个个举起票；国民院改选时翻一遍 */
    const wave = s.latched ? inv(0, 1.05, t2) : 0, casting = live > 0 && live < n, turnN = SLIDE * (1 - u), key = [u, casting ? live : 0, wave].join(); NR.run.m = RY(turnN * D2R); SR.run.m = RY(-turnN * D2R);
    if (key !== st.key) { st.key = key; const cast = casting ? clamp(v0 / 0.45) : 0, f = (i: number, len: number, spin: boolean): [number, number, number] => { const o = ((i * 7) % len) / len, c = cast > o && v0 < 0.9 ? 1 : 0; return [c * 0.5, spin && !s.reduced ? 6.2832 * easeInOut(clamp((wave * 1.4 - (i / len) * 1) / 0.4)) : 0, c ? 3 : 0]; }; sit(NR, turnN, (i) => f(i, NR.seats.length, true)); sit(SR, -turnN, (i) => f(i + 3, SR.seats.length, false)); }
    slips.forEach((e, i) => { const f = (live * 1.0 + i / slips.length) % 1; e.hidden = !casting || v0 > 0.55 || s.reduced; if (e.hidden) return; const o = i % 4 === 3 ? SR : NR, q = o.seats[(i * 11 + cur * 5) % o.seats.length], a = hp(q.a, Math.hypot(q.x, q.z)), A: V3 = [a[0], HD + q.y + 0.6 + NR.up.m[10], a[1]], B: V3 = [0, G0[1] + 0.4 + NR.up.m[10], G0[2] - 0.2], E: V3 = [0, G1[1] + 0.05 + Q.top.m[10], G1[2]], g = inv(0, 0.45, f), h = inv(0.45, 1, f), w = f < 0.45 ? lerp3(A, B, g) : lerp3(B, E, h); if (f < 0.45) w[1] += Math.sin(g * Math.PI) * 0.9; e.m = mul(FM, T(...w), RX(f < 0.45 ? 0 : -0.8), RZ(f < 0.45 ? g * 3 : 0)); });
    /* 钩子 */
    const kb = ap(L.node.m, L.knob(s.lever)), hang: V3 = [kb[0], kb[1] - 1.75, kb[2]], tip = ap(topM, [0, BACK - 0.02, -0.05]), g1 = s.gate(1), reach = easeInOut(inv(0.69, 0.774, s.pull)) * (s.latched ? 0 : 1 - easeInOut(inv(0.05, 0.85, g1))), swing = g1 > 0.5 && !s.latched && !s.reduced ? Math.sin(s.time * 5) * 0.25 : 0, E = lerp3([hang[0] + swing, hang[1], hang[2] + swing * 0.5], tip, reach); E[1] += Math.sin(reach * Math.PI) * 1.1; hook([kb[0], kb[1] - 0.9 * (1 - reach), kb[2]], E, reach > 0.99 ? 0.02 + Math.abs(jig) * 0.05 : reach * 1.2 * (1 - reach) + reach * 0.25, s.latched || s.pull > 0.68, -0.4);
    /* 点进某一章、某个机构时动一会儿 */
    const act = s.org || s.chapter || ""; if (st.on !== act) { st.on = act; st.t = 0; } const has = s.org === "referendum" || s.org === "revision" || s.org === "voters" || s.chapter === "elec" || s.chapter === "party", on = has && !s.reduced && st.t < 9.2; if (on) { st.t += s.dt; s.awake(); }
    const el = s.chapter === "elec" && !s.org; gate(on && (s.org === "referendum" || el) ? st.t : 0); rev(on && (s.org === "revision" || (s.chapter === "party" && !s.org)) ? st.t : 0); const poll = wave > 0 && wave < 1; vote(poll ? t2 * 1.3 : st.t * 0.6, !s.reduced && (poll || (on && (s.org === "voters" || el) && st.t < 6)));
    /* 天黑下来时，一圈小屋的窗依次亮 */
    if (s.day > 0 && s.day < 1) C.nodes.forEach((h, i) => { const z = (1 - s.day) * 1.5 - i / CANTONS; h.lit = z > 0 && z < 0.4 ? 0.5 * Math.sin((z / 0.4) * Math.PI) : 0; });
  };
  const chairAt = (i: number, q: V3): V3 => ap(Q.M[i], q);
  recut(k);
  return {
    lever: L, update,
    lens: (s) => (s.jam === 1 || (s.gate(1) > 0 && !s.latched && s.pull < 0.79) ? { at: { node: Q.top, p: chairAt(n - 1, [0.1, 1.2, -0.6]) }, zoom: 2.15 } : s.p("seat") > 0 && s.p("seat") < 2.1 / n ? { at: { node: Q.top, p: [0, YT + 1.05, HB] }, zoom: 2.3 } : s.latched && s.T > 0.75 && s.T < 2.6 ? { at: { node: k.table, p: ap(FM, [0, 2.05, ZC]) }, zoom: 2.1 } : null),
  };
};

const step = (id: string, a: number, b: number, focus: string[], count?: string) => ({ id, at: [a, b] as [number, number], focus, count });
export const model: PaperModel = {
  id: "CH", palette: PAL, scene, page: { ink: "#456157", tint: ["#A9C0CB", "#DDCBA0", "#A9BDB3"] },
  cut: ["no-dismissal"], accent: { night: "#E3BC72", day: "#456157" },
  /* 各步的起止和 data/paper/CH.json 的 motion.phases 一样 */
  lever: { ready: ["pm", "assembly", "senate"], dur: 8, runs: { main: {
    steps: [step("join", 0.03, 0.15, ["joint", "assembly", "senate"]), step("seat", 0.15, 0.6, ["pm", "joint", "assembly", "senate"], "council"), step("full", 0.6, 0.62, ["pm"]), step("chair", 0.62, 0.74, ["pm", "president"]), step("renew", 0.79, 1, ["pm", "president"])],
    gates: [{ at: 0.605, by: "wait", wait: 0.6, dur: 0.1, say: "full", then: "full", focus: ["pm"] }, { at: 0.78, by: "release", wait: 2.6, then: "release", focus: ["pm"] }],
    after: [{ id: "reseat", say: "renew", from: 0, to: 5.1, focus: ["pm", "president", "assembly", "senate", "joint", "voters"] }],
  } } },
  chapters: { exec: { turn: 0, lift: { stage: 0.3, lamp: 0.4 }, nodes: ["president", "pm", "joint"] }, parl: { turn: 0, lift: { floor: 0.5 } }, elec: { turn: 14, nodes: ["voters", "referendum", "local"] }, jud: { turn: 34, lift: { roof: 0.7 } }, local: { turn: -104 }, party: { turn: -18, lift: { side: 0.5 } } },
};
