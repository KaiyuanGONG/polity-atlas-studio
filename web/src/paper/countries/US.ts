/* 美国。一眼要看出的一点：总统楼单独站在自己的底座上，和国会之间隔着一道空沟，没有桥。选总统的票从台边一圈一样大的州小屋来，不从国会来。
   国会正面是计票台：三条竖槽，槽口上压着一根横杆。票垛（或者州牌）从下面把横杆顶起来，齿条带轮子，轮子收绳，绳抽开总统楼的门闩，名牌才能沿绳滑过空沟。
   横杆不动，门闩就不开。第一次有人过半；第二次分成三垛，谁也碰不到横杆，要由众议院按州再选。 */
import {
  type Kit, type Paint, type Solid, type V2, type V3, D2R, FACE, Node, PT, R4, RX, RY, RZ, S, S3, T, aim, arcP, archP, at, ball, ballotBox, bench, box, card, circ, clamp, columns, crowd, damp, door, draw, easeBack, easeIn, easeInOut,
  figure, fit, gable, hemicycle, hip, ink, inv, lerp, lerp3, lever, line, mini, moved, mul, nameplate, ngon, paint, palette, prism, rng, rod, sector, seen, skin, smooth, steps, strut, thin, trees, turntable, windows, words, NUM,
} from "../kit";
import { type Built, type PaperData, type PaperModel, type Show } from "../play/types";

const { ln, pl, rf, fillP, speck, rule, dot, ring, hatch, INK } = paint;
const bare = (M: Solid) => skin(M, PT.bare);

/* ───────── 尺寸 ─────────
   三块底座各有自己的坐标：国会 CO、总统 PO、最高法院 JO。cg()、pr() 把零件自己的坐标换成转盘坐标，票、州牌、名牌都照它飞。 */
const CT = FACE - 10, PT0 = FACE - 12, JT = FACE - 5, CO = seen(-3.8, 0.2), PO = seen(4.65, -2.95), JO = seen(-3.1, -6.05);
const frame = (o: V2, deg: number) => { const c = Math.cos(deg * D2R), s = Math.sin(deg * D2R); return (x: number, y: number, z: number): V3 => [o[0] + c * x + s * z, y, o[1] - s * x + c * z]; };
const cg = frame(CO, CT), pr = frame(PO, PT0);
/* 国会：楼身宽 9，屋顶平台 YT；众议院、参议院的圆心 */
const YT = 4.1, HX = -1.95, HZ = 0.62, SNX = 2.6, SNZ = 0.8;
/* 计票台：三条槽的中线、槽底、横杆底边（F0 到 YB 正好是过半那么高）、台面 */
const SX = [-0.75, 0.5, 1.75], F0 = 0.62, YB = 2.86, YD = 3.84, HB = YB - F0, BL = -1.8, BR = 2.47, ZF = 3.46, SUM = 1.1;
/* 绳：A1 是计票台右边的滑轮，B1 是总统楼的挂钩。名牌挂在绳下面走 */
const GY = 5.36, A1: V3 = cg(3.12, GY, 3);
/* 总统楼：底座高、底层高、敞厅地面、敞厅净高；名牌最后站的地方 */
const PB = 1.2, PL = PB + 2, PF = PL + 0.22, PH = 2.2, B1: V3 = pr(-1.66, PF + 1.86, 1.6), HOMEP: V3 = pr(0, PF + 0.1, 1.02);
/* 各州：一圈排开，前面给选民和拉杆留出口子。角度是看到的方向，0 朝前，90 朝右 */
const RH = 10.12, A_FROM = 55, A_TO = 333, RING = [8.86, 9.24];

const PAL = palette({
  pine: ["#5F8C85", "#45726C", "#325651", "#213C39", "#DDE9E5"], gold: ["#E0B26B", "#CC974E", "#A17337", "#735128", "#F9EACF"], barn: ["#BC9071", "#A37656", "#7E5940", "#593D2C", "#F1E1D3"], dusk: ["#9D8A9C", "#826C80", "#635162", "#463948", "#EDE4EC"],
  oat: ["#F8F1E2", "#EFE6D3", "#D3C7B0", "#ABA08C", "#FFFDF6"], flax: ["#DDD3BF", "#CDC1AA", "#AA9F88", "#827866", "#F6F0E2"], char: ["#5C5449", "#474037", "#343029", "#25211C", "#D8CDBB"],
});
/* 衣服：几种中性色，只为看得清一个个人，不代表谁 */
const COATS = ["#B8A48A", "#8FA39A", "#A08D9E", "#C4AB7C", "#9B8777", "#85948C"];
const clear = (k: V2[], c: string, x: CanvasRenderingContext2D, a = 1) => fillP(x, k, c, a);

/* ───────── 台面：测量员的方格地，三块底座中间是同一道空沟 ───────── */
const ground = (k: Kit) => {
  const quad = (f: (x: number, y: number, z: number) => V3, w: number, d: number): V2[] => ([[-w, d], [w, d], [w, -d], [-w, -d]] as V2[]).map(([a, b]) => { const p = f(a, 0, b); return [p[0], p[2]]; });
  const jd = frame(JO, JT), moat: V2[][] = [quad(cg, 5.6, 3.4), quad(jd, 3.3, 2.4), circ(PO[0], PO[1], 3.2, 60), quad((x, y, z) => { const p = seen(0.2 + x, -4.6 + z); return [p[0], y, p[1]]; }, 3.4, 2.2)].map((P) => (P.reduce((a, q, i) => a + q[0] * P[(i + 1) % P.length][1] - q[1] * P[(i + 1) % P.length][0], 0) < 0 ? P.slice().reverse() : P)), hole = (x: CanvasRenderingContext2D) => { x.beginPath(); for (const P of moat) { P.forEach((p, i) => (i ? x.lineTo(p[0], p[1]) : x.moveTo(p[0], p[1]))); x.closePath(); } };
  const lane = (x: CanvasRenderingContext2D, P: V2[], c: string, w: number) => { pl(x, P, w + 0.1, 0.34, "#4A4136", false); pl(x, P, w, 0.92, c, false); for (let i = 1; i < P.length; i++) { const a = P[i - 1], b = P[i], L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.floor(L / 0.46), u = [(b[0] - a[0]) / L, (b[1] - a[1]) / L]; for (let j = 0; j < n; j++) { const q = 0.23 + j * 0.46, X = a[0] + u[0] * q, Y = a[1] + u[1] * q; clear([[X - u[0] * 0.1 - u[1] * w * 0.32, Y - u[1] * 0.1 + u[0] * w * 0.32], [X + u[0] * 0.12, Y + u[1] * 0.12], [X - u[0] * 0.1 + u[1] * w * 0.32, Y - u[1] * 0.1 - u[0] * w * 0.32]], "#FBF6EA", x, 0.75); } } };
  return turntable(k, {
    m: "oat", rim: "flax", band: "#635162", ticks: false, marks: [{ c: "#A37656", shape: "tri" }, { c: "#CC974E", shape: "tri" }, { c: "#45726C", shape: "bar" }, { c: "#826C80", shape: "tri" }],
    draw: (x, r) => {
      x.save(); x.beginPath(); x.arc(0, 0, 8.72, 0, 7); x.clip(); x.save(); x.rotate(0.14); const g = 1.18; for (let i = -8; i < 8; i++) for (let j = -8; j < 8; j++) { const q = r(); if (q < 0.24) rf(x, ["#A37656", "#CC974E", "#45726C", "#826C80"][Math.floor((q / 0.24) * 4)], 0.24, i * g, j * g, g, g); else if (q < 0.33) { x.save(); x.beginPath(); x.rect(i * g, j * g, g, g); x.clip(); x.translate(i * g, j * g); hatch(x, g, g, 0.15, 0.13); x.restore(); } }
      for (let i = -8; i <= 8; i++) { const w = i % 3 ? 0.016 : 0.032, a = i % 3 ? 0.3 : 0.42; ln(x, [i * g, -9], [i * g, 9], w, a, "#5A4E3E"); ln(x, [-9, i * g], [9, i * g], w, a, "#5A4E3E"); } x.restore();
      /* 空沟：像把台面挖掉一块。外面一圈短刻线，边上一道刀口，里面深色 */
      hole(x); x.save(); x.lineWidth = 0.36; x.strokeStyle = "#5A4E3E"; x.setLineDash([0.035, 0.15]); x.stroke(); x.restore(); x.lineWidth = 0.15; x.strokeStyle = "#FFFDF6"; x.stroke(); x.save(); x.clip(); rf(x, "#4A4238", 1, -11, -11, 22, 22); x.rotate(0.14); for (let i = -60; i < 60; i++) ln(x, [i * 0.21, -11], [i * 0.21, 11], 0.022, 0.45, "#211D18"); x.restore(); x.restore();
      /* 选民到国会的一条直路：选众议员、参议员。选总统的那条走外圈 */
      const s = (a: number, b: number): V2 => seen(a, b), q = (a: number, b: number): V2 => { const p = cg(a, 0, b); return [p[0], p[2]]; }; lane(x, [s(-0.2, 9), s(-0.6, 6.6), s(-5.3, 5.2), q(-3.05, 3.5)], "#5F8C85", 0.3); lane(x, [s(-0.6, 6.6), s(1.1, 5.6), q(4.05, 3.5)], "#5F8C85", 0.3);
      for (const [R, w, a] of [[8.78, 0.03, 0.7], [9.32, 0.03, 0.7], [10.62, 0.02, 0.5], [10.9, 0.05, 0.6]]) ring(x, 0, 0, R, w, "#4A4136", a); const N = 51, st = (A_TO - A_FROM) / (N - 1); for (let i = 0; i <= N; i++) { const a = A_FROM + (i - 0.5) * st + FACE; ln(x, at(a, 9.32), at(a, 10.9), 0.018, 0.42, "#4A4136"); }
    },
  });
};

/* ───────── 国会：一座楼，屋顶平台上两个揭了顶的议事厅 ───────── */
const wallP: Paint = (x, w, h, P, r) => { speck(x, r, w, h, 1.2); paint.washV(x, w, h, "#16211F", 0, 0.16); for (let y = 0.34; y < h; y += 0.34) ln(x, [0, y], [w, y], 0.016, 0.34, "#16211F"); rule(x, P, 0.05, 0.03, 0.55); };
const corniceP: Paint = (x, w, h, P, r) => { speck(x, r, w, h); const n = Math.max(2, Math.round(w / 0.3)); for (let i = 0; i < n; i++) rf(x, "#45726C", 0.75, ((i + 0.22) * w) / n, h * 0.36, (w / n) * 0.56, h * 0.4); rule(x, P, 0.03, 0.022, 0.5); };
/* 半圆的墙：剖开的样子，上沿露出纸芯色 */
const shell = (r0: number, r1: number, h: number, m: string, a = 96, n = 16): Solid[] => Array.from({ length: n }, (_, i) => { const st = (a * 2) / n, M = prism(sector(r1, -st / 2, st / 2, 1, r0), 0, h, m, { cap: "oat" }); skin(M, PT.band, PT.bare, { n: 3 }); const q = moved(M, RY((180 - a + (i + 0.5) * st) * D2R)); q.line = i % 4 === 0; return q; });
const tiers = (R: number[], gap: number, tilt: number, m: string, arc: number): Solid[] => R.flatMap((r, i) => { const N = 14, st = (arc + 6) / N; return Array.from({ length: N }, (_, j) => { const M = prism(sector(r + gap / 2, -st / 2, st / 2, 1, r - gap / 2), 0, 0.05 + tilt * (i + 1), m, { cap: "oat" }); skin(M, PT.bare); const q = moved(M, RY((180 - (arc + 6) / 2 + (j + 0.5) * st) * D2R)); q.line = false; return q; }); });
/** 一排排摊开的位置：[角度, 半径, 第几排] */
const rowsOf = (n: number, R: number[], arc: number) => { const sum = R.reduce((a, b) => a + b, 0), c = R.map((r) => Math.round((n * r) / sum)); c[R.length - 1] += n - c.reduce((a, b) => a + b, 0); return R.flatMap((r, i) => Array.from({ length: c[i] }, (_, j) => ({ a: 180 + arc / 2 - ((j + 0.5) / c[i]) * arc, r, i, u: (j + 0.5) / c[i] }))).sort((p, q) => p.u - q.u || p.i - q.i); };

const congress = (k: Kit, d: PaperData) => {
  const p = k.part("congress"), W = 4.5, D = 2.15, B = box(-W, W, 0.4, YT - 0.3, -D, D, "pine", { cap: "flax" });
  p.fold(skin(box(-W - 0.2, W + 0.2, 0, 0.4, -D - 0.2, D + 0.2, "flax", { cap: "oat" }), PT.stone, PT.floor, { s: 0.24 }), { at: 0.1 });
  windows(B.f[1], 9, { rows: 2, w: 0.5, h: 1.15, skip: [1, 3, 4, 5, 6, 7], y: 0.3 }); draw(B.f[1], "bay", (x, _r, _w, h) => { for (const X of [1.5, 8.6]) { rf(x, "#25211C", 1, X - 0.3, h - 1.25, 0.6, 1.25); pl(x, R4(X - 0.3, h - 1.25, 0.6, 1.25), 0.09, 0.9, "#EFE6D3"); ln(x, [X, h], [X, h - 1.2], 0.03, 0.7, "#EFE6D3"); } });
  (B.f[1].lit ||= []).push({ P: R4(1.24, 2.2, 0.52, 0.62), k: 0.9 }); draw(B.f[1], "over", (x) => { rf(x, "#CFE0E6", 0.9, 1.24, 0.62, 0.52, 0.62); pl(x, R4(1.24, 0.62, 0.52, 0.62), 0.06, 0.9, "#EFE6D3"); }); for (const i of [2, 3, 4]) windows(B.f[i], i === 3 ? 9 : 4, { rows: 2, w: 0.5, h: 1.15, y: 0.3 });
  p.fold(skin(B, wallP, PT.floor), { at: 0.14 }); p.put([-3, 4.1].flatMap((X) => moved(steps(1, 0.42, 3.1, 2.4, "oat", 3)[0], T(X, 0, 0))), { at: 0.5 }); p.put([-4.42, -2.35, 3.52, 4.42].map((X) => bare(box(X - 0.09, X + 0.09, 0.4, YT - 0.3, D, D + 0.09, "oat"))), { at: 0.42 });
  const up = p.lift("hall", 1.9); p.fold(skin(box(-W - 0.2, W + 0.2, YT - 0.3, YT, -D - 0.2, D + 0.2, "oat", { cap: "flax" }), corniceP, PT.floor), { to: up, at: 0.3 }); k.place(p, { at: CO, turn: CT }); k.tie("congress", p.node, "assembly", "senate"); k.glows.push({ node: p.node, p: [-3, 1.6, D], r: 2.6, a: 0.16 });

  /* 众议院：每个小纸人代表 5 席 */
  const n = d.nodes.assembly.seats || 435, C = hemicycle(k, { seats: [0, 1, 2, 3, 4, 5].map((i) => ({ n: n / 6, coat: COATS[i] })), limit: Math.round(n / 5), rows: 6, r0: 0.82, r1: 2.27, tilt: 0.1, arc: 184, s: 0.5, mat: "pine", floor: "oat", dais: false });
  C.put(shell(2.47, 2.62, 1.22, "pine"), { at: 0.5, base: [0, 0, 0] }); C.put([bare(prism(sector(0.62, -90, 90, 8), 0, 0.2, "flax", { cap: "oat" })), bare(box(-0.34, 0.34, 0.2, 0.52, 0.02, 0.24, "pine", { cap: "oat" })), bare(box(-0.2, 0.2, 0.2, 0.92, -0.16, -0.06, "char", { cap: "oat" }))], { at: 0.6 }); C.rises.forEach((r, i) => { if (r.at < 0) r.at = 0.6 + (i / C.rises.length) * 0.22; });
  C.label = [-1.9, 1.3, -1.7]; C.line = [0, 1.7, -0.6]; k.place(C, { org: "assembly", to: up, at: [HX, HZ], y: YT });
  /* 衣服颜色分组只是数据结构需要；打散，免得看成一块块的 */
  const mix = C.list.map((s) => s.node.pieces.slice()); C.list.forEach((s, i) => { s.node.pieces = mix[(i * 37) % mix.length]; });

  /* 参议院：两席一组，一州一组 */
  const q = k.part("senate"), sn = d.nodes.senate.seats || 100, R = [0.62, 0.96, 1.3, 1.64, 1.98].map((v) => v * 0.94), gap = 0.32, tilt = 0.11; q.put(tiers(R, gap, tilt, "pine", 188), { at: 0.5, base: [0, 0, 0] }); q.put(shell(2.03, 2.17, 1.04, "pine"), { at: 0.54, base: [0, 0, 0] });
  const pairs = rowsOf(sn / 2, R, 184).map((v, i, L) => { const a = v.a * D2R, m = mul(T(Math.sin(a) * v.r, 0.06 + tilt * (v.i + 1), Math.cos(a) * v.r), RY((a - Math.PI) * 0.35)), j = q.joint("pair" + i, { how: "pop", at: 0.66 + (i / L.length) * 0.16, base: [m[9], m[10], m[11]] }); j.m = m; const c = COATS[(i * 5) % 6]; for (const s of [-1, 1]) j.put(moved(mini(c, (i * 7 + s + 1) % 6), mul(T(s * 0.088, 0, 0), S(0.4)))); j.put(thin(box(-0.19, 0.19, 0, 0.1, 0.05, 0.09, "gold"))); return { j, m }; });
  q.label = [1.5, 1.1, -1.4]; q.line = [0, 1.6, -0.5]; k.place(q, { org: "senate", to: up, at: [SNX, SNZ], y: YT }); k.glows.push({ node: up, p: [HX, YT + 0.8, HZ - 0.8], r: 3, a: 0.16 }, { node: up, p: [SNX, YT + 0.8, SNZ - 0.6], r: 2.3, a: 0.14 });

  /* 副总统：参议院正前方的高背椅，坐的人一转身就朝着总统楼 */
  const v = k.part("vice"); v.put([bare(prism(ngon(0, 0, 0.5, 20), 0, 0.12, "gold", { cap: "oat" }))]); const chair = v.joint("chair", { how: "drop" }); chair.put(card(archP(-0.3, 0.12, 0.6, 0.86), "gold", [PT.plain], [PT.plain], 0.08), bare(box(-0.27, 0.27, 0.12, 0.36, -0.3, 0.26, "dusk", { cap: "oat" }))); const man = v.joint("man", { how: "drop" }); man.put(figure("#826C80", 2)); v.label = [0.1, 1.1, 0.1]; v.line = [0, 1.4, 0]; k.place(v, { org: "vice", to: up, at: [SNX, SNZ + 0.42], y: YT, rise: 0.86 });
  return { p, up, C, pairs, chair, man };
};

/* ───────── 计票台 ───────── */
const mark = (x: CanvasRenderingContext2D, i: number, X: number, Y: number, s: number, c: string) => { const P: V2[] = i === 0 ? circ(X, Y, s, 24) : i === 1 ? R4(X - s * 0.88, Y - s * 0.88, s * 1.76, s * 1.76) : [[X, Y - s * 1.05], [X + s * 1.05, Y + s * 0.8], [X - s * 1.05, Y + s * 0.8]]; fillP(x, P, c); pl(x, P, s * 0.16, 0.85); };
const MK = ["#E0B26B", "#BC9071", "#9D8A9C"];
const one = (x: CanvasRenderingContext2D, t: string, X: number, Y: number, size: number, w: number, c = INK) => { const z = fit(x, t, size, w, NUM); line(x, t, X, Y + z * 0.36, z, { align: "center", c, f: NUM }); };
const baseP: Paint = (x, w, h, P, r) => { speck(x, r, w, h); rule(x, P, 0.05, 0.028, 0.6); };
const lintelP: Paint = (x, w, h, P, r) => { speck(x, r, w, h); SX.forEach((v, i) => mark(x, i, v - BL, h / 2, h * 0.32, MK[i])); rule(x, P, 0.03, 0.022, 0.5); };
const flipP: Paint = (x, w, h, P, r, o) => { const t = o.t as string, n = /^\d+$/.test(t); fillP(x, P, o.c as string); speck(x, r, w, h); if (n) { for (let i = 0; i <= 40; i++) if (Math.abs(i - 20) > 6) ln(x, [(w * i) / 40, h], [(w * i) / 40, h * (i % 5 ? 0.78 : 0.6)], 0.02, 0.6); one(x, t, w / 2, h / 2, h * 0.95, w * 0.4); } else { const z = fit(x, t, h * 0.78, w * 0.9); line(x, t, w / 2, h / 2 + z * 0.36, z, { align: "center", c: INK }); } pl(x, P, 0.05, 0.85); };
const scaleP: Paint = (x, w, h, P, r, o) => { speck(x, r, w, h); const n = o.n as number, y0 = h - (F0 - 0.62), u = HB / (o.g as number); for (let v = 0; v <= n; v += 10) { const y = y0 - v * u; if (y > 0.05) ln(x, [w, y], [w - (v % 50 ? 0.12 : 0.26), y], v % 50 ? 0.016 : 0.034, 0.75); } const y = y0 - HB; clear([[w * 0.1, y - 0.12], [w * 0.1, y + 0.12], [w * 0.5, y]], "#C5452B", x); ln(x, [w * 0.4, y], [w, y], 0.04, 0.9, "#C5452B"); rule(x, P, 0.03, 0.02, 0.4); };
const sheafP: Paint = (x, w, h, P) => { for (const v of [0.3, 0.62]) ln(x, [0, h * v], [w, h * v], h * 0.05, 0.3); pl(x, P, 0.02, 0.4); };
/* 州牌：一座小屋的样子，每一块都一样 */
const stateP: Paint = (x, w, h, P, r) => { speck(x, r, w, h); const c = w / 2; fillP(x, [[c - 0.24, h * 0.8], [c - 0.24, h * 0.44], [c, h * 0.2], [c + 0.24, h * 0.44], [c + 0.24, h * 0.8]], "#F8F1E2"); rf(x, "#593D2C", 1, c - 0.065, h * 0.56, 0.13, h * 0.24); pl(x, P, 0.05, 0.7, "#F8F1E2"); };
const signP: Paint = (x, w, h, P, r, o) => { speck(x, r, w, h); words(x, o.t as string, w / 2, h / 2, 0.42, w * 0.8); rule(x, P, 0.06, 0.028, 0.6); };
/* 翻过来：一条路分成三岔 */
const forkP: Paint = (x, w, h, P, r) => { speck(x, r, w, h); const c = w / 2; for (const s of [-1, 0, 1]) { pl(x, [[c, h * 0.14], [c, h * 0.36], [c + s * w * 0.3, h * 0.6], [c + s * w * 0.3, h * 0.72]], 0.07, 0.9, INK, false); mark(x, s + 1, c + s * w * 0.3, h * 0.8, 0.085, MK[s + 1]); } rule(x, P, 0.05, 0.026, 0.6); };
const gearP: Paint = (x, w, h, P, r) => { speck(x, r, w, h); const c = w / 2; ring(x, c, c, c * 0.62, 0.03, INK, 0.6); for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; dot(x, c + Math.cos(a) * c * 0.42, c + Math.sin(a) * c * 0.42, c * 0.13, "#474037", 0.85); } dot(x, c, c, c * 0.14, "#474037"); pl(x, P, 0.022, 0.6); };
const gear = (r: number, n: number, m: string, z = 0.12): Solid => card(Array.from({ length: n * 4 }, (_, i): V2 => { const a = ((i + 0.5) / (n * 4)) * Math.PI * 2, q = i % 4 < 2 ? r : r * 0.84; return [Math.cos(a) * q, Math.sin(a) * q]; }), m, [gearP], undefined, z);

const tally = (k: Kit, d: PaperData, goal: number, total: number) => {
  const p = k.part("tally"), z0 = 2.15, zm = ZF - 0.12, W = [[BL, SX[0] - 0.53], [SX[0] + 0.53, SX[1] - 0.53], [SX[1] + 0.53, SX[2] - 0.53], [SX[2] + 0.53, BR]];
  const base = box(BL - 0.1, BR + 0.1, 0, F0, z0, ZF, "oat"); ink(base.f[1], baseP); p.fold(skin(base, PT.bare), { at: 0.24 }); const back = box(BL, BR, F0, YD - 0.26, z0, z0 + 0.1, "char"); p.put([bare(back), ...W.map(([a, b], i) => { const M = box(a, b, F0, YD - 0.26, z0, zm, "pine"); if (!i) { ink(M.f[1], scaleP, { n: goal * 1.6, g: goal }, { den: 1.4 }); M.f[1].m = "oat"; } return bare(M); })], { at: 0.5 });
  const lintel = box(BL - 0.1, BR + 0.1, YD - 0.26, YD, z0, ZF, "oat", { cap: "flax" }); ink(lintel.f[1], lintelP, {}, { den: 1.3 }); const holes: Paint = (x, w, h, P, r) => { speck(x, r, w, h); SX.forEach((v) => rf(x, "#25211C", 0.95, v - BL + 0.1 - 0.42, 0.16, 0.84, 0.42)); rule(x, P, 0.05, 0.026, 0.5); }; p.put(skin(lintel, PT.bare, holes), { at: 0.62 });
  /* 横杆和底座各有一块翻牌：平时写过半要多少、一共多少，换众议院来选时两块一起翻面 */
  const bar = p.joint("bar", { how: "pop", at: 0.68, base: [0.4, YB, ZF] }), cut = (key: string, zh: RegExp, en: RegExp, a: string, b: string) => { const q = d.script[key]?.t, e = q?.en.match(en)?.[1] || b; return k.t(q?.zh.match(zh)?.[1] || a, e[0].toUpperCase() + e.slice(1)); }, two = (h: number, w: number, c: string, n: number, t: string) => { const M = card(R4(-w / 2, -h / 2, w, h), "oat", [flipP, { t: String(n), c }, { den: 1.8 }], [PT.bare], 0.05), f = M.f[0], keep = f.ink!; ink(f, flipP, { t, c }, { den: 1.8 }); f.skins = [f.ink!]; f.ink = keep; return M; };
  bar.put(bare(box(BL - 0.02, BR + 0.26, 0, 0.4, 2.4, ZF + 0.02, "gold")), bare(box(BR + 0.14, BR + 0.28, 0, 1.05, ZF - 0.3, ZF - 0.12, "steel")), thin(rod([BR + 0.28, 0.1, ZF - 0.2], [BR + 0.28, 1, ZF - 0.2], 0.05, "ink", 4)));
  const num = bar.sub("num", two(0.4, BR - BL - 0.12, "#E9BE78", goal, cut("states", /得到(.+?)。/, /takes (.+?)\./, "全体州的过半数", "A majority of all the States"))), sum = p.joint("sum", { how: "pop", at: 0.66, base: [SUM, F0 / 2, ZF] }); sum.put(two(0.44, 2.5, "#F4ECDB", total, cut("house", /，(.+?)。/, /\. (.+?)\.$/, "每州一票", "Each State has one vote")));
  /* 齿条推小齿轮，同一根轴上的大轮收绳 */
  const wx = BR + 0.47, wheel = p.joint("wheel", { how: "grow", at: 0.72, base: [wx, YB + 0.6, ZF] }); wheel.put(gear(0.42, 14, "gold")); wheel.add(new Node("pin")).put(gear(0.2, 8, "steel", 0.3)); p.put([rod([wx, 0, 3], [wx + 0.18, GY, 3], 0.12, "char"), rod([-1.62, YD, 3], [-1.62, GY, 3], 0.1, "char"), rod([-1.7, GY, 3], [3.2, GY, 3], 0.07, "steel"), bare(box(wx - 0.42, wx + 0.42, 0, 0.3, 2.65, 3.4, "flax", { cap: "oat" }))], { at: 0.66 });
  const drum = p.joint("drum", { how: "grow", at: 0.74 }); drum.put(gear(0.24, 10, "gold", 0.1)); p.put(thin(rod([wx + 0.1, YB + 0.7, ZF - 0.02], [3.2, GY, 3.1], 0.045, "gold", 4)), { at: 0.76 });
  k.place(p, { at: CO, turn: CT }); k.tie("tally", p.node, "funnel", "assembly", "senate", "lever"); const gl = { node: p.node, p: [0.4, 1.6, ZF - 0.4] as V3, r: 2.6, a: 0.08 }; k.glows.push(gl);
  /* 「分票」牌：背面是三岔 */
  const s = k.part("split"), word = (zh: string, en: string, a: RegExp, b: RegExp) => { const q = d.script.split?.s; return k.t(q?.zh.match(a)?.[1] || zh, q?.en.match(b)?.[1] || en); }, sign = s.joint("sign", { how: "pop" }); s.put([rod([0, 0, 0], [0, 2.1, 0], 0.09, "char"), bare(prism(ngon(0, 0, 0.3, 12), 0, 0.09, "flax"))]); sign.put(card(R4(-0.62, -0.42, 1.24, 0.84), "oat", [signP, { t: word("分票", "Split", /「(.+?)」/, /“(.+?)”/) }, { den: 1.5 }], [forkP, {}, { den: 1.5 }], 0.05)); k.place(s, { at: [cg(-2.75, 0, 3.95)[0], cg(-2.75, 0, 3.95)[2]], turn: FACE - 4 }); k.tie("tally", s.node, "funnel", "assembly", "senate", "lever");
  const root = k.table.sub("piles"); k.belong("tally", root);
  return {
    p, root, sign, gl, num,
    set(up: number, turn: number, flip: number) { bar.m = T(0, YB + up, 0); const tip = RX((flip < 0.5 ? flip : flip - 1) * Math.PI); num.m = mul(T((BL + BR) / 2, 0.2, ZF + 0.09), tip); sum.m = mul(T(SUM, F0 / 2, ZF + 0.05), tip); num.skin = sum.skin = flip >= 0.5 ? 1 : 0; wheel.m = mul(T(wx, YB + 0.62, ZF + 0.04), RZ(-turn)); drum.m = mul(T(3.12, GY, 3.12), RZ(-turn * 1.7)); },
  };
};

/* ───────── 总统楼 ───────── */
const emptyP: Paint = (x, w, h, _P, r) => { speck(x, r, w, h); rf(x, "#25211C", 0.35, 0, 0, w, h); x.translate(w / 2, h); x.scale(0.92, 0.92); const c = 0, b = -0.08, Q: V2[] = [[c - 0.66, b], [c - 0.66, b - 0.62], [c - 0.52, b - 0.66], ...arcP(c, b - 0.7, 0.5, 0.52, 180, 246, 6), ...arcP(c, b - 1.36, 0.29, 0.29, 130, 410, 18), ...arcP(c, b - 0.7, 0.5, 0.52, 294, 360, 6), [c + 0.52, b - 0.66], [c + 0.66, b - 0.62], [c + 0.66, b]]; fillP(x, Q, "#EFE6D3", 0.12); x.setLineDash([0.13, 0.09]); pl(x, Q, 0.04, 0.85, "#F8F1E2"); x.setLineDash([]); };
const dayP: Paint = (x, w, h, P, r, o) => { speck(x, r, w, h); rf(x, "#826C80", 1, 0, 0, w, h * 0.24); if (o.b) { one(x, o.a as string, w / 2, h * 0.36, h * 0.17, w * 0.8); one(x, o.b as string, w / 2, h * 0.68, h * 0.46, w * 0.8); } else for (let i = 0; i < 5; i++) for (let j = 0; j < 4; j++) rf(x, INK, 0.28, w * (0.12 + i * 0.16), h * (0.34 + j * 0.15), w * 0.1, h * 0.09); pl(x, P, 0.04, 0.8); };
const boltP: Paint = (x, w, h, P, r) => { speck(x, r, w, h); for (let a = -h; a < w; a += 0.36) clear([[a, h], [a + 0.18, h], [a + 0.18 + h, 0], [a + h, 0]], "#F8F1E2", x, 0.92); pl(x, P, 0.04, 0.8); };
const president = (k: Kit, d: PaperData) => {
  const p = k.part("president"), N = 32, dr = prism(ngon(0, 0, 2.2, N), 0, PB, "flax", { cap: "oat" });
  p.put([skin(dr, PT.stone, PT.floor, { s: 0.3 }), bare(prism(ngon(0, 0, 2.32, N), PB - 0.14, PB, "oat", { cap: "oat" })), bare(prism(ngon(0, 0, 2.34, N), 0, 0.14, "flax"))], { at: 0.14, how: "pop", base: [0, 0, 0] });
  /* 四格：每格一年。空着时是深色的凹口，任期开始一格一格扣上 */
  const deg = [-51, -17, 17, 51]; p.put(deg.map((a) => { const M = moved(prism(sector(2.23, -14.5, 14.5, 4, 2.1), 0.26, 0.92, "char"), RY(a * D2R)); return bare(M); }), { at: 0.4 }); const years = deg.map((a, i) => { const n = p.joint("year" + i); n.put(bare(moved(prism(sector(2.36, -13, 13, 4, 1.98), 0.31, 0.87, "gold", { cap: "oat" }), RY(a * D2R)))); return { n, a: a * D2R }; });
  const B = box(-1.4, 1.4, PB, PL, -1.15, 1.15, "gold"); windows(B.f[1], 3, { rows: 1, w: 0.42, h: 1, skip: [0, 1], y: 0.42 }); door(B.f[1], 0.56, 1.24, { x: 1.62, c: "#343029" }); for (const i of [2, 3, 4]) windows(B.f[i], 3, { rows: 1, w: 0.4, h: 1, y: 0.42 }); p.fold(skin(B, PT.wall, PT.floor), { at: 0.2 }); p.put(moved(steps(0.8, 0.2, 1.62, 1.15, "oat", 2)[0], T(0.22, PB, 0)), { at: 0.6 });
  /* 日历挂在门边 */
  const w = d.script.win?.s, m = w?.zh.match(/(\d+)\s*月\s*(\d+)\s*日/), e = w?.en.match(/(\d+)\s+(January|February|March|April|May|June|July|August|September|October|November|December)|([A-Z][a-z]+)\s+(\d+)/), page = (o: Record<string, unknown>) => card(R4(-0.4, -0.98, 0.8, 0.98), "oat", [dayP, o, { den: 1.8 }], [PT.bare], 0.02), cal = p.joint("cal", { how: "drop", at: 0.8 }), last = page(m && e ? { a: k.t(`${m[1]} 月`, e[2] || e[3]), b: k.t(m[2], e[1] || e[4]) } : {}); cal.m = T(-0.85, PL - 0.42, 1.2); cal.put(rod([-0.42, 0.02, 0], [0.42, 0.02, 0], 0.09, "char")); cal.sub("last", last); const leaf = [0, 1].map((i) => { const n = cal.sub("leaf", page({})); n.m = T(0, 0, 0.04 + i * 0.03); return n; });
  /* 上层：敞厅。后墙上印着空名牌的样子，名牌要站到这里来 */
  p.fold(skin(box(-1.72, 1.72, PL, PF, -1.4, 1.5, "oat"), corniceP, PT.floor), { at: 0.32 }); const wall = box(-1.42, 1.42, PF, PF + PH, -1.2, -1.04, "gold"); p.put([skin(wall, PT.wall), bare(box(1.28, 1.42, PF, PF + PH, -1.04, -0.1, "gold"))], { at: 0.52 });
  p.put([[-1.42, 1.3], [1.42, 1.3], [-1.42, -1.1]].map(([a, b]) => bare(box(a - 0.1, a + 0.1, PF, PF + PH, b - 0.1, b + 0.1, "oat"))), { at: 0.56 }); p.put([...[box(-0.86, 0.86, PF, PF + 0.1, 0.78, 1.28, "char"), box(-0.86, 0.86, PF + 0.1, PF + 0.2, 1.16, 1.26, "gold")].map(bare), moved(card(R4(-0.78, 0, 1.56, 1.62), "char", [emptyP, {}, { den: 1.3 }], [PT.bare], 0.05), T(0, PF + 0.1, 0.84))], { at: 0.7 });
  const up = p.lift("loft", 1.5), top = PF + PH; p.put(bare(box(-1.7, 1.7, top, top + 0.24, -1.38, 1.5, "oat")), { to: up, at: 0.6 }); p.fold(skin(hip(-1.92, 1.92, top + 0.24, 1.5, -1.6, 1.72, "char", 0.66), PT.tile, PT.seam, { s: 0.26 }), { to: up, at: 0.44 }); p.put([bare(box(-1.98, 1.98, top + 0.24, top + 0.34, -1.66, 1.78, "gold")), bare(box(-0.92, 0.92, top + 1.7, top + 1.86, -0.62, 0.74, "gold", { cap: "oat" })), prism(ngon(0, 0.06, 0.16, 8), top + 1.86, top + 2.4, "oat", { top: ngon(0, 0.06, 0.05, 8) }), ball([0, top + 2.46, 0.06], 0.14, "gold", 12, 8)], { to: up, at: 0.66 });
  /* 门闩：一根横臂拦在敞厅口上，左头搭在卡子里。绳把插销往上抽，横臂绕右边的轴落下去，口子就开了 */
  p.put([bare(box(-1.6, -1.26, PF + 0.72, PF + 0.88, 1.4, 1.78, "char")), bare(box(-1.6, -1.26, PF + 0.72, PF + 1.3, 1.4, 1.5, "char")), bare(box(1.26, 1.58, PF + 0.72, PF + 1.3, 1.4, 1.52, "char"))], { at: 0.74 }); const bolt = p.joint("bolt", { how: "pop", at: 0.78, base: [0, PF + 1, 1.6] }), M = box(-3.02, 0.24, -0.12, 0.12, -0.06, 0.08, "char"); ink(M.f[1], boltP); bolt.put(bare(M), moved(prism(ngon(0, 0, 0.13, 12), 0, 0.08, "gold"), mul(T(0, 0, 0.08), RX(Math.PI / 2))));
  const hook = p.joint("hook", { how: "grow", at: 0.8 }), pin = p.joint("pin", { how: "drop", at: 0.8 }); hook.put(gear(0.24, 10, "gold", 0.1)); pin.put(bare(box(-0.07, 0.07, -0.3, 0.22, -0.05, 0.05, "gold")), thin(rod([0, 0.2, 0], [0, 0.72, 0], 0.045, "gold", 4)));
  p.top = up; p.label = [0.5, top + 1.3, 1]; p.line = [0, top + 1.6, 0]; k.place(p, { org: "president", at: PO, turn: PT0 }); k.glows.push({ node: p.node, p: [0, PF + 1, 0.2], r: 2.2, a: 0.17 }, { node: p.node, p: [0.3, PB + 0.9, 1.2], r: 1.7, a: 0.16 });
  return { p, up, years, leaf, bolt, hook, pin };
};

/* ───────── 最高法院：第三块底座。高台阶，平顶柱廊，九把椅子，中间那把高一点 ───────── */
const court = (k: Kit) => {
  const p = k.part("court"), h = 3.35, w = 2.35, y = h + 2.15; p.fold(skin(box(-w, w, 0, h, -1.2, 1.1, "flax", { cap: "oat" }), PT.stone, PT.floor, { s: 0.36 }), { at: 0.12 }); p.put(steps(2.6, h, 2.3, 1.1, "oat", 14), { at: 0.36 }); p.put([-1.5, 1.5].map((X) => bare(box(X - 0.17, X + 0.17, 0, h * 0.55, 1.1, 2.2, "flax", { cap: "oat" }))), { at: 0.4 });
  const back = box(-w + 0.16, w - 0.16, h, y, -1.06, -0.92, "dusk"); p.put([skin(back, PT.wall), bare(box(-w + 0.16, -w + 0.3, h, y, -0.92, 0.1, "dusk")), bare(box(w - 0.3, w - 0.16, h, y, -0.92, 0.1, "dusk"))], { at: 0.44 }); p.put([...columns(-w + 0.32, w - 0.32, 0.84, 2, h, y, 0.13, "oat"), ...columns(-0.62, 0.62, 0.84, 2, h, y, 0.13, "oat")], { at: 0.52 });
  const up = p.lift("court", 1.5); p.fold(skin(box(-w - 0.12, w + 0.12, y, y + 0.36, -1.3, 1.22, "dusk", { cap: "dusk" }), PT.band, PT.seam, { n: 3 }), { to: up, at: 0.3 }); p.put([bare(box(-w - 0.22, w + 0.22, y + 0.36, y + 0.46, -1.4, 1.32, "oat")), bare(box(-w + 0.3, w - 0.3, y + 0.46, y + 0.62, -0.9, 0.8, "dusk", { cap: "oat" }))], { to: up, at: 0.56 });
  const C = bench(k, { seats: 9, w: 3.7, s: 0.78, mat: "dusk" }); C.list.forEach((s, i) => { const n = Math.abs(i - 4) < 0.5 ? 1 : 0; s.m = mul(T(0, n * 0.2, 0), s.m); s.node.m = s.m; }); C.put([-4, -3, -2, -1, 0, 1, 2, 3, 4].map((i) => bare(box(i * 0.387 - 0.15, i * 0.387 + 0.15, 0.3, i ? 1.16 : 1.42, -0.62, -0.54, "char", { cap: "oat" })))); C.rises.forEach((r) => { r.at = 0.66; }); C.node.m = T(0, h, -0.1); p.node.add(C.node);
  p.top = up; p.label = [-1.6, y + 0.45, 1]; p.line = [0, y + 0.8, 0]; k.place(p, { org: "council", at: JO, turn: JT }); k.glows.push({ node: p.node, p: [0, h + 1, 0.4], r: 2.6, a: 0.28 }); return { C, seat: (u: number) => { const s = C.list[8]; s.node.m = mul(T(0, (1 - u) * 1.4, 0), s.m, S(Math.max(0.01, u))); } };
};

/* ───────── 各州：五十座一样大的小屋，加一座平顶小亭（首都特区，不算州） ───────── */
const letterP: Paint = (x, w, h, P, r, o) => { speck(x, r, w, h); if (o.o) { fillP(x, [[0, 0], [w, 0], [w / 2, h * 0.62]], "#A37656", 0.55); pl(x, [[0, 0], [w / 2, h * 0.62], [w, 0]], 0.03, 0.8, INK, false); } else { pl(x, [[0, 0], [w / 2, h * 0.6], [w, 0]], 0.026, 0.75, INK, false); dot(x, w / 2, h * 0.56, 0.075, "#A37656"); } pl(x, P, 0.03, 0.7); };
const slipP: Paint = (x, w, h, P, _r, o) => { fillP(x, P, "#FDF9EF"); rf(x, o.c as string, 1, 0, 0, w, h * 0.34); for (const v of [0.54, 0.76]) ln(x, [w * 0.18, h * v], [w * 0.82, h * v], 0.026, 0.6); pl(x, P, 0.026, 0.7); };
const geeseP: Paint = (x, w, h, P, r) => { speck(x, r, w, h); const m: V2 = [(P[1][0] + P[2][0]) / 2, (P[1][1] + P[2][1]) / 2]; fillP(x, [P[0], P[3], m], "#45726C", 0.9); pl(x, P, 0.016, 0.5); };
const leafP: Paint = (x, w, h, P) => { pl(x, R4(w * 0.2, h * 0.14, w * 0.6, h * 0.3), 0.02, 0.6); dot(x, w * 0.8, h * 0.56, 0.025, "#F1E1D3"); pl(x, P, 0.03, 0.9, "#F1E1D3"); };
const states = (k: Kit, n: number) => {
  const all = n + 1, st = (A_TO - A_FROM) / (all - 1), p = k.part("states"), W = box(-0.4, 0.4, 0, 0.6, -0.31, 0.31, "oat"), G = gable(-0.46, 0.46, 0.6, 0.42, -0.38, 0.38, "barn", "x", "oat"); windows(W.f[1], 2, { w: 0.17, h: 0.24, y: 0.16, pad: 0.06, k: 1 }); for (const i of [2, 4]) windows(W.f[i], 1, { w: 0.17, h: 0.24, y: 0.16, pad: 0.1, k: 0.8 }); draw(W.f[3], "hole", (x, _r, w, h) => { rf(x, "#25211C", 1, w / 2 - 0.15, h - 0.45, 0.3, 0.45); pl(x, R4(w / 2 - 0.15, h - 0.45, 0.3, 0.45), 0.04, 0.8); }); (W.f[3].lit ||= []).push({ P: R4(0.25, 0.15, 0.3, 0.45), k: 0.7 });
  G.f.forEach((f, i) => i && ink(f, i === 2 || i === 4 ? PT.tile : PT.bare, { s: 0.16 })); const body = [skin(W, PT.bare), G], flat = [skin(box(-0.4, 0.4, 0, 0.12, -0.31, 0.31, "flax", { cap: "oat" }), PT.bare), ...[[-0.32, -0.24], [0.32, -0.24], [-0.32, 0.24], [0.32, 0.24]].map(([a, b]) => bare(box(a - 0.045, a + 0.045, 0.12, 0.62, b - 0.045, b + 0.045, "oat"))), bare(box(-0.46, 0.46, 0.62, 0.76, -0.38, 0.38, "dusk", { cap: "oat" }))];
  /* 门、信封里的两联票太小，边线画在花纹里，不再描 */
  const calm = (M: Solid) => { M.line = false; return M; }, leaf = calm(card(R4(0, 0, 0.3, 0.45), "barn", [leafP, {}, { den: 1.2 }], [PT.plain], 0.03)), f0: V2[] = R4(-0.35, 0, 0.7, 0.48), env = card(f0, "oat", [letterP, {}, { den: 1.3 }], [PT.plain], 0.025), f = env.f[0], keep = f.ink!; ink(f, letterP, { o: 1 }, { den: 1.3 }); f.skins = [f.ink!]; f.ink = keep;
  const two = [["#CC974E", -0.17], ["#826C80", 0.17]].map(([c, x]) => calm(moved(card(R4(-0.15, 0, 0.3, 0.42), "oat", [slipP, { c }, { den: 1.4 }], [PT.bare], 0.015), T(x as number, 0, -0.03)))), root = k.table.sub("letters"); k.belong("funnel", root);
  const L = Array.from({ length: all }, (_, i) => { const a = (A_FROM + i * st + FACE) * D2R, m = mul(T(Math.sin(a) * RH, 0, Math.cos(a) * RH), RY(a)); return { i, a, m, dc: i === all - 1, door: null as Node | null, env: root.sub("env", env), slips: null as Node | null, p: [m[2] * -0.62 + m[9], 0, m[8] * -0.62 + m[11]] as V3 }; });
  for (let g = 0; g < L.length; g += 3) { const j = p.joint("lot" + g, { how: "pop", at: 0.3 + 0.4 * (g / L.length), base: [L[g].m[9], 0, L[g].m[11]] }); for (const q of L.slice(g, g + 3)) { const b = j.sub("home", ...(q.dc ? flat : body)); b.m = q.m; if (!q.dc) q.door = b.sub("door", leaf); } }
  L.forEach((q) => { q.slips = q.env.sub("slips", ...two); }); const A = L[Math.round(all * 0.76)], E = L[Math.round(all * 0.93)]; p.label = [A.m[9], 0.95, A.m[11]]; p.line = [A.m[9], 1.4, A.m[11]]; k.place(p, { org: "local" }); k.spot("funnel", { node: k.table, p: [E.p[0], 0.3, E.p[2]] }, { node: k.table, p: [E.p[0], 0.8, E.p[2]] });
  /* 圆环：拉杆带着它转，环上三个凸块从门前走过，门就开；转回来，信封就推出去 */
  const q = k.part("ring"), rg = q.joint("rim", { how: "grow", at: 0.2 }), Z = 90, seg = prism(sector(RING[1], -180 / Z, 180 / Z, 1, RING[0]), 0.02, 0.13, "flax", { cap: "oat" }); ink(seg.f[seg.f.length - 1], geeseP); bare(seg); for (let i = 0; i < Z; i++) { const M = moved(seg, RY(((i * 360) / Z) * D2R)); M.line = false; rg.put(M); }
  const third = all / 3, cam = (a: number) => { const M = moved(prism([[-0.34, 9.22], [0.1, 9.42], [0.22, 9.42], [0.22, 9.02], [-0.34, 9.02]], 0.1, 0.36, "gold"), RY(a * D2R)); return bare(M); }; for (let i = 0; i < 3; i++) rg.put(cam(A_FROM + FACE + (i * third - 1) * st)); k.place(q); k.tie("rim", q.node, "local", "funnel", "lever");
  /** 环转过几成的时候轮到第 i 座 */
  const turn = (i: number) => ((i % third) + 1) / (third + 1);
  return { L, turn, set(u: number) { rg.m = RY(u * (third + 1) * st * D2R); }, span: (third + 1) * st * D2R };
};

/* ───────── 台前和背景 ───────── */
const voteP: Paint = (x, w, h, P) => { fillP(x, P, "#FDF9EF"); rf(x, "#45726C", 1, 0, 0, w, h * 0.26); pl(x, [[w * 0.26, h * 0.62], [w * 0.44, h * 0.8], [w * 0.76, h * 0.42]], 0.045, 0.9, INK, false); pl(x, P, 0.024, 0.7); };
const front = (k: Kit) => {
  const P = [-18.5, -14.2, -9.9, -5.6, -1.3, 3, 7.3].map((a, i) => at(a + FACE, 9.95 + (i % 2) * 0.36)), c = crowd(k, P, { s: 0.6, turn: 21, coats: COATS }); c.label = [P[1][0], 1.45, P[1][1]]; c.line = [P[3][0], 1.7, P[3][1]]; k.place(c, { org: "voters", rise: 0.62 }); const [bx, bz] = at(FACE + 13.5, 10), b = k.place(ballotBox(k, { m: "char", mark: "sheet", w: 0.96, h: 0.92 }), { at: [bx, bz], turn: FACE - 14 }); k.belong("voters", b.node);
  const fly = Array.from({ length: 6 }, () => { const n = k.table.sub("vote", card(R4(-0.13, 0, 0.26, 0.34), "oat", [voteP, {}, { den: 1.4 }], [voteP, {}, { den: 1.4 }], 0.02)); k.belong("voters", n); n.hidden = true; return n; });
  /* 政党：一个摊位，几块空白牌子 */
  const q = k.part("parties"); q.put([skin(box(-1, 1, 0, 0.6, -0.36, 0.36, "dusk", { cap: "oat" }), PT.hatch, PT.wood, { g: 0.2 }), bare(box(-1.08, 1.08, 0.6, 0.68, -0.44, 0.44, "oat"))]); ([[-0.68, circ(0, 0.3, 0.3, 24)], [-0.22, R4(-0.27, 0, 0.54, 0.5)], [0.26, circ(0, 0.3, 0.32, 6)], [0.72, [[0, 0], [0.3, 0.3], [0, 0.6], [-0.3, 0.3]]]] as [number, V2[]][]).forEach(([X, O], i) => { const n = q.joint("s" + i, { how: "grow" }); n.m = T(X, 0.68, -0.05); n.put(rod([0, 0, -0.05], [0, 0.5 + (i % 2) * 0.2, -0.05], 0.06, "char")); n.sub("c", card(O, i % 2 ? "flax" : "oat", [PT.plain])).m = T(0, 0.42 + (i % 2) * 0.2, 0); }); q.label = [0.7, 1.3, 0]; q.line = [0, 1.6, 0]; k.place(q, { org: "parties", at: seen(3.7, 5.75), turn: FACE - 8 });
  /* 修宪：下一级提出，上一级批准，书在上下之间走 */
  const v = k.part("revision"), word = (t: string): [Paint, Record<string, unknown>] => [signP, { t }], lo = box(-0.95, 0.95, 0, 0.45, 0.1, 0.95, "flax", { cap: "oat" }), hi = box(-0.95, 0.95, 0, 1.3, -0.75, 0.1, "flax", { cap: "oat" }); ink(lo.f[1], ...word(k.t("提出", "Propose")), { den: 1.5 }); ink(hi.f[1], stepP, { t: k.t("批准", "Ratify") }, { den: 1.5 }); v.put([bare(lo), bare(hi)]); const bk = v.joint("book", { how: "drop" }), cover = box(-0.62, 0.62, 0.26, 0.32, -0.36, 0.36, "dusk"); ink(cover.f[5], coverP, { t: k.t("宪法", "Constitution") }, { den: 1.6 }); bk.put(bare(box(-0.62, 0.62, 0, 0.06, -0.36, 0.36, "dusk")), skin(box(-0.58, 0.58, 0.06, 0.26, -0.33, 0.33, "oat"), PT.sheets), bare(cover)); bk.m = T(0, 0.45, 0.54); v.label = [-0.75, 1.3, -0.3]; v.line = [0, 1.8, 0]; k.place(v, { org: "revision", at: seen(-5.5, 5.6), turn: FACE + 6 });
  return { P, fly, box: [bx, bz] as V2, book: bk };
};
const stepP: Paint = (x, w, h, P, r, o) => { speck(x, r, w, h); words(x, o.t as string, w / 2, h * 0.19, 0.36, w * 0.8); rule(x, P, 0.05, 0.026, 0.5); };
const coverP: Paint = (x, w, h, P, r, o) => { speck(x, r, w, h); words(x, o.t as string, w / 2, h / 2, 0.34, w * 0.84, { c: "#F8F1E2" }); rule(x, P, 0.06, 0.026, 0.6); };
/* 平顶的山和几棵树：立在小屋后面的布景 */
const mesaP: Paint = (x, w, h, P, r, o) => { const k = o.k as number, y = (u: number, i: number): V2[] => Array.from({ length: 15 }, (_, j) => [(w * j) / 14, h * u + Math.sin(j * 1.1 + i * 2 + k) * 0.05]); x.save(); x.beginPath(); P.forEach((p, i) => (i ? x.lineTo(p[0], p[1]) : x.moveTo(p[0], p[1]))); x.clip(); [[0.1, 0.2, "#F8F1E2", 0.2], [0.3, 0.36, "#593D2C", 0.24], [0.44, 0.5, "#F8F1E2", 0.14]].forEach(([a, b, c, q], i) => fillP(x, [...y(a as number, i), ...y(b as number, i + 1).reverse()], c as string, q as number)); for (let i = 0; i < 26; i++) { const X = r() * w, u = 0.04 + r() * 0.42; ln(x, [X, h * u], [X + 0.03, h * (u + 0.05 + r() * 0.09)], 0.02, 0.34, "#2B1E15"); } for (let i = 0; i < 30; i++) { const X = r() * w, u = 0.58 + r() * 0.3, d = X < w / 2 ? -1 : 1; ln(x, [X, h * u], [X + d * 0.3, h * (u + 0.1)], 0.018, 0.3, "#2B1E15"); } x.restore(); speck(x, r, w, h, 0.6); pl(x, P, 0.05, 0.6); };
const scenery = (k: Kit) => {
  ([[203, 3.5, 3.5, "sand"], [184, 3.1, 4.5, "barn"], [160, 3.5, 3.9, "kraft"], [139, 2.9, 2.7, "barn"]] as [number, number, number, string][]).forEach(([a, w, h, m], i) => { const p = k.part("mesa"), n = p.joint("c", { how: "pop" }), f = i % 2 ? -1 : 1, O = ([[-1, 0], [-0.74, 0.36], [-0.63, 0.45], [-0.59, 0.96], [-0.5, 1], [0.32, 1], [0.38, 0.86], [0.52, 0.84], [0.56, 0.48], [0.7, 0.38], [1, 0]] as V2[]).map(([x, y]): V2 => [x * w * f, y * h]); n.put(card(f > 0 ? O : O.reverse(), m, [mesaP, { k: i * 1.7 }], [PT.hatch], 0.06)); k.place(p, { at: at(a + FACE, 10.68 + (i % 2) * 0.1), turn: FACE + (180 - a) * -0.6, rise: 0.2 + i * 0.05 }); });
  trees(k, [[FACE + 86, 8.35, 0.36, 1.3], [FACE + 95, 8.1, 0.44, 1.8], [FACE + 172, 8.3, 0.4, 1.6], [FACE + 180, 8.1, 0.34, 1.2]], { m: "moss" });
};

/* ───────── 搭起来 ───────── */
const scene = (k: Kit, d: PaperData): Built => {
  /* 一共多少票、过半多少，都从资料里取 */
  const nums = (d.script.line?.t.zh.match(/\d+/g) || []).map(Number), goal = d.goal || Math.min(...nums, 270), total = Math.max(...nums, goal * 2 - 2), nSt = Math.round((d.nodes.senate.seats || 100) / 2), most = Math.floor(nSt / 2) + 1;
  ground(k); const G = congress(k, d), Y = tally(k, d, goal, total), PRZ = president(k, d), J = court(k), U = states(k, nSt), F = front(k); scenery(k);
  const Lv = k.place(lever(k, { base: "char", side: "steel", bar: "oat" }), { at: at(71, 9.7), turn: 71, rise: 0.8 }), cog = k.part("cog"), cg0 = cog.joint("cog", { how: "grow" }), CP = at(71, RING[0] - 0.56); cg0.put(gear(0.66, 16, "gold", 0.12)); k.place(cog, { rise: 0.8 }); k.tie("rim", cog.node, "local", "funnel", "lever");

  /* ── 票：每州一叠，厚薄不一，加起来正好是全部。哪一叠是哪个州不标 ── */
  const r = rng(1787), wt = U.L.map((q) => (q.dc ? 0 : 0.25 + r() ** 2.4 * 5)), sw = wt.reduce((a, b) => a + b, 0), votes = wt.map((w) => 3 + Math.floor((w / sw) * (total - U.L.length * 3))); for (let i = 0, left = total - votes.reduce((a, b) => a + b, 0); left > 0; i++, left--) votes[(i * 7) % nSt]++;
  const vh = HB / goal, order = U.L.map((q) => q.i).sort((a, b) => U.turn(b) - U.turn(a) || a - b), share = (S0: number[]) => { const sum = [0, 0, 0], to: number[] = []; let all = 0; for (const i of order) { all += votes[i]; let b = 0, v = -1e9; S0.forEach((s, j) => { const q = s * all - sum[j]; if (q > v) { v = q; b = j; } }); to[i] = b; sum[b] += votes[i]; } return to; };
  const split3 = { majority: share([0.585, 0.335, 0.08]), split: share([0.42, 0.355, 0.225]) }, slab = skin(box(-0.44, 0.44, 0, 1, -0.4, 0.38, "oat"), sheafP, PT.plain), piles = U.L.map((_q, i) => { const n = Y.root.sub("slab", slab); return { n, dx: (((i * 37) % 11) / 11 - 0.5) * 0.07, dz: (((i * 53) % 13) / 13 - 0.5) * 0.06, a: (((i * 29) % 7) / 7 - 0.5) * 0.09 }; });
  /* ── 州牌：每州一块，一样大。过半的那一块落下，正好把横杆顶起一块那么高 ── */
  const th = HB / (most - 1), plateM = skin(box(-0.46, 0.46, 0, th, -0.41, 0.39, "barn", { cap: "barn" }), PT.bare, stateP), spots = rowsOf(nSt, [1, 1.42, 1.84, 2.26], 176), cards = spots.map((v) => { const a = v.a * D2R; return { n: Y.root.sub("state", plateM), p: cg(HX + Math.sin(a) * v.r, YT + 0.1 + 0.1 * Math.round((v.r - 0.7) / 0.29), HZ + Math.cos(a) * v.r) }; });
  const WIN2 = 1, rest = nSt - most, seq: number[] = []; { const c = [Math.round(rest * 0.58), most, 0]; c[2] = rest - c[0]; const q = [0, 0, 0]; for (let i = 0; i < nSt; i++) { let b = WIN2, v = -1e9; c.forEach((s, j) => { const w = ((i + 1) * s) / nSt - q[j] + (j === WIN2 ? -0.35 : 0); if (q[j] < s && w > v) { v = w; b = j; } }); seq.push(b); q[b]++; } } const fromOrder = cards.map((_, i) => i).sort((a, b) => spots[a].r - spots[b].r || spots[a].u - spots[b].u);

  /* ── 名牌：三位，槽口上各一块，都没有名字，只用圆、方、三角区分 ── */
  const shape = (i: number): Paint => SHAPES[i], who = [0, 1, 2].map((i) => { const n = k.table.sub("runner", nameplate("", ["#C4AB7C", "#A08D9E", "#8FA39A"][i], i + 1), card(R4(-0.34, 0.12, 0.68, 0.68), "oat", [shape(i), {}, { den: 1.4 }], undefined, 0.01)); n.pieces[1].M = moved(n.pieces[1].M, T(0, 0, 0.03)); n.sub("hook", thin(rod([0, 2.36, -0.03], [0, 2.7, -0.03], 0.07, "char", 5))); k.belong("tally", n); return n; });
  /* ── 绳：到总统楼为止。名牌到了就收回来 ── */
  const cord = k.table.sub("cord", thin(strut(0.055, "gold"))), beads = [0, 1, 2, 3].map(() => k.table.sub("bead", ball([0, 0, 0], 0.085, "gold", 8, 6))); for (const n of [cord, ...beads]) k.belong("cord", n); k.ties.set("cord", ["president", "lever", "funnel"]);

  /* ── 弹劾：一条细侧轨，众议院 → 参议院 → 总统底座，两道小门 ── */
  const im = k.part("impeach"), up = G.up, z = 1.86, path: V3[] = [[HX, YT + 0.08, z], [4.42, YT + 0.08, z]], end = PO, tip = ((): V3 => { const w = cg(4.42, 0, z), dx = w[0] - end[0], dz = w[2] - end[1], l = Math.hypot(dx, dz); return [end[0] + (dx / l) * 2.1, PB + 0.05, end[1] + (dz / l) * 2.1]; })(), off = cg(4.42, YT + 0.08, z);
  im.put([bare(box(path[0][0], path[1][0] + 0.06, YT + 0.01, YT + 0.07, z - 0.13, z + 0.13, "dusk")), ...[-0.1, 0.1].map((q) => thin(box(path[0][0], path[1][0] + 0.06, YT + 0.07, YT + 0.12, z + q - 0.02, z + q + 0.02, "oat")))], { at: 0.8, how: "grow" }); const gates = [0.4, 4.2].map((X, i) => { im.put([bare(box(X - 0.06, X + 0.06, YT, YT + 0.78, z - 0.34, z - 0.22, "dusk")), bare(box(X - 0.06, X + 0.06, YT, YT + 0.78, z + 0.22, z + 0.34, "dusk")), bare(box(X - 0.08, X + 0.08, YT + 0.78, YT + 0.88, z - 0.38, z + 0.38, "dusk", { cap: "oat" }))], { at: 0.82 }); const n = im.joint("gate" + i, { how: "pop", at: 0.86 }); n.put(moved(card(R4(0, 0, 0.42, 0.64), "oat", [PT.plain], [PT.plain], 0.03), RY(Math.PI / 2))); return { n, X }; });
  k.place(im, { to: up }); k.tie("impeach", im.node, "president", "senate", "assembly"); const slide = k.table.sub("slide", bare(box(-0.13, 0.13, -0.03, 0.03, 0, 1, "dusk")), ...[-0.1, 0.1].map((q) => thin(box(q - 0.02, q + 0.02, 0.03, 0.08, 0, 1, "oat")))), cart = k.table.sub("cart", card(R4(-0.52, 0, 1.04, 0.62), "oat", [signP, { t: k.t("弹劾", "Impeach") }, { den: 1.6 }], [PT.plain], 0.04)); for (const n of [slide, cart]) k.belong("impeach", n);
  /* 其他几章用的小纸片：退回的法案、大法官的提名 */
  const bill = k.table.sub("bill", card(R4(-0.45, 0, 0.9, 0.62), "oat", [signP, { t: k.t("法案", "Bill") }, { den: 1.6 }], [PT.plain], 0.04)), nom = k.table.sub("nominee", card(R4(-0.45, 0, 0.9, 0.62), "oat", [signP, { t: k.t("提名", "Nominee") }, { den: 1.6 }], [PT.plain], 0.04)); k.belong("congress", bill); k.belong("council", nom);

  const chairAt = cg(SNX, 0, SNZ + 0.42), face = (() => { const a = Math.atan2(PO[0] - chairAt[0], PO[1] - chairAt[2]) - CT * D2R; return a - Math.PI * 2 * Math.round((a - Math.PI) / (Math.PI * 2)); })();
  const st = { bolt: 0, chair: 0, flip: 0, wheel: 0, ch: "", t: 0, land: false, run: "" }, S0 = (i: number): V3 => cg(SX[i], YD, 3.02), near = (a: number, to: number) => to - Math.PI * 2 * Math.round((to - a) / (Math.PI * 2));

  const update = (s: Show) => {
    const x = s.pull, two = s.run === "split", gone = SEATED.includes(s.chapter || ""), hl = up.m[10], W = two ? WIN2 : 0, go = (key: "bolt" | "chair" | "flip", to: number, sp: number) => { if (s.reduced || st.run !== s.run) st[key] = to; else if (st[key] !== to) { st[key] = damp(st[key], to, sp, s.dt); if (Math.abs(st[key] - to) < 0.002) st[key] = to; else s.awake(); } return st[key]; };
    if (st.ch !== (s.chapter || "")) { st.ch = s.chapter || ""; st.t = s.reduced ? 99 : 0; } if (st.ch && st.t < 12) { st.t += s.dt; s.awake(); } const ch = st.ch, t = st.t;

    /* ── 圆环和门：先转过去，门依次推开，信封立起来；再转回来，把信封推出去 ── */
    const b = inv(0.03, 0.22, x), meet = inv(0.22, 0.38, x), c1 = two ? 0.605 : 0.685, cnt = inv(0.4, c1, x); let ringU = b - cnt, doors = -1; if (ch === "local" && !s.reduced) { ringU = 0.5 - 0.5 * Math.cos(Math.min(t, 8) * Math.PI * 0.5); doors = ringU; } U.set(ringU); cg0.m = mul(T(CP[0], 0.2, CP[1]), RX(-Math.PI / 2), RZ(-(ringU * U.span * RING[0]) / 0.66)); const jig = s.jam === 1 && s.jamT < 0.5 && !s.reduced ? Math.sin(s.jamT * 58) * Math.exp(-6 * s.jamT) : 0;
    const FL = 0.085, yes = Math.ceil(nSt * 0.75), h = [0, 0, 0], top = [0, 0, 0], drain = two ? easeIn(inv(0.705, 0.76, x)) : 0;
    for (const q of U.L) {
      const g = U.turn(q.i), open = easeBack(inv(g - 0.05, g + 0.1, b), 1.4), go2 = 0.4 + (1 - g) * (c1 - 0.4), f = inv(go2, go2 + FL, x), out = easeInOut(inv(g, g + 0.16, b * 1.08)); let dr = open * (1 - inv(go2 + 0.02, go2 + 0.06, x)); if (doors >= 0) dr = Math.max(0, 1 - Math.abs(doors - g) * 7); if (ch === "party") dr = q.i < yes ? easeBack(inv(1.8 + q.i * 0.07, 2.2 + q.i * 0.07, t), 1.4) : 0; if (q.door) q.door.m = mul(T(0.15, 0, -0.325), RY(Math.PI - 1.95 * dr));
      const e = q.env; e.hidden = f >= 1; if (e.hidden) continue; const to = cg(SX[split3[two ? "split" : "majority"][q.i]], YD + 0.45, 2.5), base: V3 = [q.p[0], 0.05 + out * 0.2, q.p[2]], w = f > 0 ? smooth(f) : 0, p = lerp3(base, to, w), dist = Math.hypot(to[0] - base[0], to[2] - base[2]); p[1] += Math.sin(w * Math.PI) * (1.6 + dist * 0.24);
      const in0 = 0.24 * (1 - out); e.m = mul(T(p[0] + Math.sin(q.a) * in0, p[1], p[2] + Math.cos(q.a) * in0), RY(lerp(q.a, near(q.a, FACE * D2R), out)), RX(-(Math.PI / 2) * (1 - out)), RZ(Math.sin(f * 9 + q.i) * 0.22 * Math.sin(f * Math.PI)), S(lerp(1, 0.62, inv(0.7, 1, f)))); const m1 = easeBack(inv(g * 0.55, g * 0.55 + 0.4, meet), 1.5) * (1 - inv(0, 0.35, f)); e.skin = m1 > 0.02 || f > 0 ? 1 : 0; q.slips!.m = T(0, m1 * 0.36 - 0.02, 0); q.slips!.hidden = m1 < 0.02;
    }
    /* ── 票垛：到一叠落一叠 ── */
    const to = split3[two ? "split" : "majority"]; for (const i of order) {
      const g = U.turn(i), a = 0.4 + (1 - g) * (c1 - 0.4) + FL, u = inv(a, a + 0.022, x), q = piles[i], j = to[i], y = votes[i] * vh; q.n.hidden = u <= 0 || drain >= 1; if (u <= 0) continue; const Y0 = F0 + h[j]; h[j] += y; top[j] += y * inv(0.7, 1, u); if (q.n.hidden) continue; const p = cg(SX[j] + q.dx, lerp(YD - 0.2, Y0, easeIn(u)) - drain * (HB + 0.6), 2.92 + q.dz); q.n.m = mul(T(...p), RY(CT * D2R + q.a), S3(1, y, 1));
    }
    if (drain > 0) top.fill(0);
    /* ── 众议院：席位折平，换成每州一块牌；牌一块一块落进槽里 ── */
    const fold = two ? smooth(inv(0.72, 0.79, x)) : 0, rise = inv(0.76, 0.84, x), n2 = [0, 0, 0]; let lift = Math.max(0, Math.max(...top) - HB);
    for (let j = 0; j < nSt; j++) { const q = cards[fromOrder[j]], g = easeBack(inv((j / nSt) * 0.6, (j / nSt) * 0.6 + 0.4, rise), 1.4), a = 0.845 + (j / (nSt - 1)) * 0.108, f = two ? inv(a, a + 0.04, x) : 0, sl = seq[j]; q.n.hidden = !two || rise <= 0; if (q.n.hidden) continue; const Y1 = F0 + n2[sl] * th; n2[sl]++; if (f >= 1) { lift = Math.max(lift, (n2[sl]) * th - HB); } else if (n2[sl] * th > HB + 1e-6) lift = Math.max(lift, th * inv(0.96, 1, f));
      const w = smooth(inv(0, 0.72, f)), dn = easeIn(inv(0.72, 1, f)), A: V3 = [q.p[0], q.p[1] + hl, q.p[2]], C2 = cg(SX[sl], YD + 0.1, 2.92), p = lerp3(A, C2, w); p[1] += Math.sin(w * Math.PI) * 1.7; if (dn > 0) p[1] = lerp(C2[1], Y1, dn); const z1 = lerp(0.44 * Math.max(0.01, g), 1, w); q.n.m = mul(T(...p), RY(lerp(FACE, CT, w) * D2R), T(0, 0.41 * z1 * (1 - w), 0), RX((Math.PI / 2) * (1 - w)), S(z1)); }
    /* ── 横杆、轮子、门闩：横杆抬多少，轮子就转多少，绳就收多少 ── */
    const op = gone ? 1 : clamp(lift / (th * 0.95)), bolt = go("bolt", op, 7), flip = two ? smooth(inv(0.765, 0.8, x)) : 0; Y.set(lift + jig * 0.012, bolt * 4.4 + lift * 3 + jig * 0.05, flip); Y.num.lit = 0.1 * inv(0.58, 0.61, x); Y.gl.a = 0.08 + 0.14 * inv(0.58, 0.62, x); { const u = inv(0.25, 1, bolt), fall = u < 0.72 ? easeIn(u / 0.72) : 1 - 0.07 * Math.sin(((u - 0.72) / 0.28) * Math.PI); PRZ.pin.m = T(-1.44, PF + 1.14 + inv(0, 0.3, bolt) * 0.44 + jig * 0.02, 1.66); PRZ.bolt.m = mul(T(1.42, PF + 1, 1.62), RZ(fall * Math.PI / 2 + jig * 0.012)); PRZ.hook.m = mul(T(-1.66, PF + 1.86, 1.62), RZ(-bolt * 4.4)); }

    /* ── 名牌：从槽口上提起来，挂上绳，滑过空沟，站进敞厅 ── */
    const sl = s.p("slide"), term = s.p("term"), wind = s.p("wind"); Y.sign.m = mul(T(0, 1.72, 0.07), RY(-Math.PI * easeInOut(two ? s.gate(0) : 0)));
    who.forEach((n, i) => {
      const a = S0(i); if (i !== W || (!s.latched && !gone)) { n.hidden = false; n.m = mul(T(a[0], a[1] + (i === W ? lift * 0.4 : 0), a[2]), RY(CT * D2R), S(0.47)); if (!(gone && i === W)) return; }
      const L1 = 0.47, L2 = 0.66, dy = 2.66, e = gone ? 1 : easeInOut(sl) * 0.35 + sl * 0.65, A = cg(SX[i], GY, 3), P: V3[] = [[A[0], a[1] + dy * L1, A[2]], A, A1, B1, pr(0, PF + 1.86, 1.4), [HOMEP[0], HOMEP[1] + dy * L2, HOMEP[2]]], K = [0, 0.1, 0.32, 0.78, 0.9, 1]; let j = 1; while (j < 5 && e > K[j]) j++; const v = inv(K[j - 1], K[j], e), w = lerp3(P[j - 1], P[j], v), z2 = lerp(L1, L2, inv(0.3, 0.8, e)); let y = w[1], tilt = Math.sin(e * 26) * 0.1 * Math.sin(inv(0.1, 0.9, e) * Math.PI) * (s.reduced ? 0 : 1), drop = 0;
      if (ch === "exec") { const q = easeIn(inv(6.3, 7.3, t)); drop = q; y += 0.2 * Math.sin(Math.PI * inv(6.1, 6.4, t)); } n.hidden = drop >= 1; n.m = mul(T(w[0], y, w[2]), RY(lerp(CT, PT0, inv(0.3, 0.9, e)) * D2R), RX(-drop * 1.5, [0, 0, 0]), RZ(tilt), S(z2 * (1 - drop * 0.5)), T(0, -dy, 0)); if (drop > 0) n.m = mul(T(HOMEP[0], HOMEP[1], HOMEP[2]), RY(PT0 * D2R), T(0, -drop * 0.1, -0.9 * drop), RX(-drop * 1.45), S(z2 * (1 - drop * 0.55)));
    });
    if (s.latched && sl >= 1) { if (!st.land) { st.land = true; s.kick(0.5); } } else st.land = false;
    const back = easeInOut(wind), end1 = lerp3(B1, A1, back * 0.999); cord.hidden = back > 0.995 || s.enter < 1; cord.m = aim(A1, end1); beads.forEach((n, i) => { const u = ((i + 0.3) / 4 + (1 - ((bolt * 0.32) % 1)) + 1) % 1; n.hidden = cord.hidden || u > 1 - back; n.m = T(...lerp3(A1, B1, u)); });
    /* ── 任期：日历翻到那一天，四格一格一格扣上 ── */
    const full = gone ? 1 : 0; PRZ.leaf.forEach((n, i) => { const u = easeInOut(inv(0.02 + (1 - i) * 0.12, 0.2 + (1 - i) * 0.12, Math.max(term, full))); n.hidden = u >= 1; n.m = mul(T(0, 0, 0.04 + i * 0.03), RX(-u * 2.4)); }); PRZ.years.forEach(({ n, a }, i) => { const u = easeBack(inv(0.34 + i * 0.16, 0.48 + i * 0.16, Math.max(term, full)), 1.6), o = lerp(-0.42, 0, u); n.hidden = u <= 0; n.m = T(Math.sin(a) * o, 0, Math.cos(a) * o); });

    /* ── 分章的小动作 ── */
    const H = G.C.list.length, wave = (i: number, n: number, a: number, b2: number) => { const u = inv(a, b2, t) * 1.4 - (i / n) * 0.4; return Math.sin(clamp(u) * Math.PI); };
    G.C.list.forEach((q, i) => { let u = 0, sk = 0; if (ch === "parl") { u = wave(i, H, 0.4, 2.2); if (t > 7 && i < (H * 2) / 3) { u = easeBack(inv(7 + (i / H) * 1.2, 7.3 + (i / H) * 1.2, t)); sk = 2; } } else if (ch === "exec" && t > 0.6 && i < H * 0.55) { u = easeBack(inv(0.6 + (i / H) * 1, 0.9 + (i / H) * 1, t)); sk = u > 0.4 ? 1 : 0; } q.node.skin = sk; q.node.m = mul(T(0, u * 0.22, 0), q.m, RX(-fold * 1.5), S3(1, 1 - fold * 0.5, 1)); });
    G.pairs.forEach((q, i) => { const n = G.pairs.length; let u = 0, sk = 0; if (ch === "parl") { u = i % 3 === 0 ? wave(i, n, 2.2, 4) : 0; if (t > 8 && i < (n * 2) / 3) { u = easeBack(inv(8 + (i / n) * 1.2, 8.3 + (i / n) * 1.2, t)); sk = 2; } } else if (ch === "exec" && t > 2.9 && i < (n * 2) / 3) { u = easeBack(inv(2.9 + (i / n) * 1.2, 3.2 + (i / n) * 1.2, t)); sk = u > 0.4 ? 1 : 0; } else if (ch === "jud") u = wave(i, n, 1.6, 3.2); q.j.skin = sk; q.j.m = mul(T(0, u * 0.18, 0), q.m); });
    /* 弹劾：两道门先后打开，牌子才到得了总统的底座 */
    const on = ch === "exec", g1 = on ? easeInOut(inv(1.7, 2.1, t)) : 0, g2 = on ? easeInOut(inv(4.2, 4.6, t)) : 0; gates.forEach(({ n, X }, i) => { n.m = mul(T(X, YT + 0.1, z + 0.21), RY(-(i ? g2 : g1) * 1.6)); }); const pathAt = (u: number): V3 => (u < 1 ? cg(lerp(path[0][0] + 0.1, path[1][0], u), YT + 0.14 + hl, z) : lerp3([off[0], off[1] + 0.06 + hl, off[2]], [tip[0], tip[1] + 0.06, tip[2]], u - 1)), leg = (4.42 - HX), at1 = (0.02 - HX) / leg, at2 = (3.75 - HX) / leg;
    slide.hidden = s.enter < 1; slide.m = aim([off[0], off[1] - 0.04 + hl, off[2]], tip); cart.hidden = !on || t < 0.3; if (on) { const u = t < 2.1 ? lerp(0, at1, easeInOut(inv(0.7, 1.7, t))) : t < 4.6 ? lerp(at1, at2, easeInOut(inv(2.1, 3.2, t))) : lerp(at2, 2, easeInOut(inv(4.6, 5.9, t))), p = pathAt(u); cart.m = mul(T(...p), RY(FACE * D2R), S(0.92 * easeBack(inv(0.3, 0.6, t)))); }
    /* 副总统的椅子：平时朝参议院；总统出缺，或者到时还没选出来，转向总统楼 */
    const ct = go("chair", s.say === "fail" || (on && t > 7.4) ? 1 : 0, 4.5), ya = lerp(Math.PI, face, ct); G.chair.m = RY(ya); G.man.m = mul(T(Math.sin(ya) * 0.12, 0.3, Math.cos(ya) * 0.12), RY((FACE - CT) * D2R), S(0.4));
    /* 法案：送过去，退回来，两院各三分之二站起来 */
    const pb = ch === "parl" && t > 4.2; bill.hidden = !pb || t > 7.2; if (!bill.hidden) { const A = cg(HX, YT + 0.9 + hl, HZ + 0.4), B = pr(-0.2, PF + 0.5, 1.7), u = t < 5.6 ? easeInOut(inv(4.3, 5.4, t)) : 1 - easeInOut(inv(5.8, 6.9, t)), p = lerp3(A, B, u); p[1] += Math.sin(u * Math.PI) * 1.3; bill.m = mul(T(...p), RY(FACE * D2R), S(Math.min(inv(4.2, 4.5, t), 1 - inv(6.9, 7.2, t)) + 0.01)); }
    const pj = ch === "jud"; nom.hidden = !pj || t < 0.3 || t > 4.7; J.seat(pj ? easeBack(inv(4.4, 4.9, t)) : 1); if (!nom.hidden) { const A = pr(-0.3, PF + 0.6, 1.6), B = cg(SNX, YT + 1.7 + hl, SNZ - 0.5), q = frame(JO, JT)(1.5, 4.6, 1.3), u = easeInOut(inv(0.4, 1.6, t)), v = easeInOut(inv(3.2, 4.5, t)), p = lerp3(lerp3(A, B, u), q, v); p[1] += (Math.sin(u * Math.PI) + Math.sin(v * Math.PI)) * 0.9; nom.m = mul(T(...p), RY(FACE * D2R), S(Math.min(inv(0.3, 0.6, t), 1 - inv(4.4, 4.7, t)) + 0.01)); }
    F.book.m = ch === "party" ? T(0, lerp(0.45, 1.3, inv(4.5, 4.95, t)) + Math.sin(inv(4.4, 5.4, t) * Math.PI) * 0.4, lerp(0.54, -0.32, easeInOut(inv(4.7, 5.4, t)))) : T(0, 0.45, 0.54);
    /* 选票：先投进箱子；讲选举时，分两路走 */
    F.fly.forEach((n, i) => {
      const a = F.P[(i * 2 + 1) % 7]; if (ch !== "elec") { const u = inv(i * 0.012, 0.03 + i * 0.012, x), p = lerp3([a[0], 1.05, a[1]], [F.box[0], 1.05, F.box[1]], u); p[1] += Math.sin(u * Math.PI) * 0.8 - inv(0.85, 1, u) * 0.3; n.hidden = x <= 0.001 || u >= 1; n.m = mul(T(...p), RY(FACE * D2R), RZ(Math.sin(u * 7 + i) * 0.4)); return; }
      const v = s.reduced ? 0.55 : (t * 0.3 + i / 6) % 1, seg = (Q: V2[]) => { const f = v * (Q.length - 1), j = Math.min(Q.length - 2, Math.floor(f)); return lerp3([Q[j][0], 0.1, Q[j][1]], [Q[j + 1][0], 0.1, Q[j + 1][1]], f - j); }, q = (e: number, b2: number): V2 => { const w = cg(e, 0, b2); return [w[0], w[2]]; }; n.hidden = t >= 12 && !s.reduced; const p = i % 3 === 0 ? seg([seen(-0.2, 9), seen(-0.6, 6.6), seen(-5.3, 5.2), q(-3.05, 3.1)]) : i % 3 === 1 ? seg([seen(-0.2, 9), seen(-0.6, 6.6), seen(1.1, 5.6), q(4.05, 3.1)]) : seg(Array.from({ length: 9 }, (_, j) => at(FACE - 12 - j * 13, 9.05))); n.m = mul(T(...p), RY(FACE * D2R), S(1.25));
    });
    st.run = s.run;
  };
  return {
    lever: Lv, update,
    grips: [{ gate: 0, name: { zh: "翻过「分票」牌", en: "Turn over the “Split” plate" }, from: { node: Y.sign, p: [0, 0, 0.1] }, to: { node: Y.sign, p: [0.7, 0.9, 0] } }],
    lens: (s) => (s.jam === 1 || (s.pull > 0.58 && !s.latched && s.pull < 0.995 && s.jam < 0) ? { at: { node: k.table, p: cg(0.42, YB + 0.05, ZF) }, zoom: s.run === "split" && s.pull > 0.77 ? 1.25 : 1.9 } : null),
  };
};
const badge = (i: number): Paint => (x, w, h) => { mark(x, i, w / 2, h / 2, 0.27, MK[i]); };
const SHAPES = [0, 1, 2].map(badge);

/* 讲这几章时总统已经选出来了，名牌坐在楼里 */
const SEATED = ["exec", "parl", "jud"];
const step = (id: string, a: number, b: number, focus: string[]) => ({ id, at: [a, b] as [number, number], focus });
const first = [step("ballot", 0, 0.22, ["voters", "local", "funnel"]), step("meet", 0.22, 0.4, ["local", "funnel"]), step("count", 0.4, 0.58, ["local", "funnel", "assembly", "senate"]), step("line", 0.58, 0.7, ["funnel", "assembly", "senate"])];
const after = (say: string) => [{ id: "slide", say, from: 0.25, to: 2.45, focus: ["president", "assembly", "senate", "funnel"] }, { id: "term", say, from: 2.55, to: 4.6, focus: ["president", "assembly", "senate"] }, { id: "wind", say, from: 4.7, to: 5.7, focus: ["president", "assembly", "senate", "local"] }];
export const model: PaperModel = {
  id: "US", palette: PAL, scene, page: { ink: "#3B342A", tint: ["#A9BFB8", "#D9B98A", "#B3A3B4"] },
  lever: {
    first: "majority", dur: 7.5,
    runs: {
      majority: { name: { zh: "有人过半", en: "One candidate has a majority" }, steps: [...first, step("win", 0.7, 1, ["funnel", "assembly", "senate", "president"])], gates: [], after: after("win") },
      split: {
        name: { zh: "票很分散", en: "The votes are widely split" }, steps: [...first, step("house", 0.7, 0.84, ["assembly"]), step("states", 0.84, 1, ["assembly", "funnel", "president"])],
        gates: [{ at: 0, say: "split", then: "ready", dur: 0.8, name: { zh: "翻过「分票」牌", en: "Turn over the “Split” plate" } }, { at: 0.7, say: "jam", then: "house", dur: 0.6, name: { zh: "交给众议院来选", en: "Let the House choose" }, focus: ["funnel", "assembly", "senate", "president"] }],
        after: after("chosen"),
      },
    },
  },
  chapters: {
    exec: { turn: 8, nodes: ["president", "vice", "assembly", "senate"] }, parl: { turn: 4, lift: { hall: 0.3 }, nodes: ["assembly", "senate", "president"] }, elec: { turn: 0, nodes: ["voters", "local", "funnel"] }, jud: { turn: 26, lift: { court: 0.55 }, nodes: ["council", "president", "senate"] }, local: { turn: 60, nodes: ["local"] }, party: { turn: 14, nodes: ["revision", "local", "parties"] },
  },
};
