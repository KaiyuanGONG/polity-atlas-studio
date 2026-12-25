/* 法国。一眼要看出的一点：议会能把总理弹下去，下一位却是楼顶的总统用线放下来的。
   总理站在一块弹簧活板上。活板下面是议席，上面是总统的吊臂。
   拉杆拖动正面的齿条，齿条带大轮收绳，绳子把“不信任案”沿檐口往正中拖；
   齿条上的挡块先撞上两天的大钟，走满四十八格，缺口朝上才过得去；提案走到正中，过道上的插销被拉开，活板弹起来。 */
import {
  type Kit, type Node, type Paint, type Solid, type V2, type V3, Chamber, COAT, D2R, FACE, INK, PAGE_Y, PT, R4, RX, RY, RZ, S, S3, T, aim, arcP, archP, at, ball, ballot, box, card, clamp, crowd, doc, dome,
  easeBack, easeIn, easeInOut, easeOut, figure, gable, hamlet, ink, inv, lamp, lawBook, lawcourt, lerp, lerp3, lever, mini, moved, mul, ngon, paint, palette, prism, rng, rod, sector, seen, skin, smooth, strip, strut, thin, trees, turntable, windows, words,
} from "../kit";
import { type Built, type PaperData, type PaperModel, type Show } from "../play/types";

/* ───────── 尺寸 ─────────
   半圆的议会：圆心 (0, ZC)，朝前鼓。YB 底座顶，R0 底座半径，RT 每一级的半径，每级高 ST。
   YP 总理那层的地面；主楼后面立着，YW 墙顶，YR 屋顶平台。 */
const ZC = -0.4, R0 = 6.9, YB = 2.35, ST = 0.36, RT = [6.35, 5.55, 4.75, 3.95, 3.15], RP = 2.35, YP = YB + ST * 6;
const WX = 4.1, ZB = -5, ZF = -0.5, YW = 7.5, YE = 7.86, YR = 9.4, YT = 9.54;
const PZ = 0.78, TOP = YP + 0.42, FS = 0.88, FH = 2.43 * FS;
/* 每排左右各几个小纸人：左 58、右 57，一人约算 5 席 */
const LEFT = [16, 13, 12, 9, 8], RIGHT = [15, 14, 11, 10, 7];
/* 正面的机器按全景的“右、前”来摆：ZM 板面，YK 齿条底边，BXP 小齿轮，CX 大钟 */
const ZM = 6.64, YK = 1.8, GX = 0.3, GY = 1.5, G1 = 0.28, G2 = 0.72, CX = 2.36, CY = 0.98, CR = 0.9, CUT = 0.6, LINK = 3.6, PIN = 2.7, VA = (71 - FACE) * D2R, LV: V2 = [Math.sin(VA) * 9.7, Math.cos(VA) * 9.7];
/* 檐口上的导轨：A0 提案停的地方，A1 开始计票，0 是过半 */
const A0 = -56, A1 = -48, RR = R0 + 0.1;
const HOUSES = [-68, -77, -86, 88, 97, 106, 150, 159, 168, 177, 186, 195, 204, 213];
const { ln, pl, rf, fillP, speck, rule, dot, ring } = paint;
const bare = (M: Solid) => skin(M, PT.bare);
/** 平时盖在里面的大面印得粗一点，省显存。i 是第几面，默认顶面 */
const coarse = (M: Solid, den: number, ...ix: number[]) => { (ix.length ? ix : [M.f.length - 1]).forEach((i) => { const f = M.f[i]; if (f.ink) ink(f, f.ink.paint, f.ink.o, { den }); }); return M; };
const half = (r: number, n = 24): V2[] => sector(r, -90, 90, n).map(([x, z]): V2 => [x, z + ZC]);
/** 半圆上一点。a 是度数，0 朝前 */
const arc = (a: number, r: number, y: number): V3 => [Math.sin(a * D2R) * r, y, ZC + Math.cos(a * D2R) * r];
/** 檐口上的一小段 */
const seg = (a: number, b: number, r0: number, r1: number, y0: number, y1: number, m: string) => thin(prism(sector(r1, a, b, 1, r0).map(([x, z]): V2 => [x, z + ZC]), y0, y1, m));

/* ───────── 台面：扇形小石块铺的地，外面一圈花圃 ───────── */
const ground = (k: Kit) => turntable(k, {
  m: "sand", rim: "sage", band: "#54645B", marks: [{ c: "#C9AA6E", shape: "bar" }, { c: "#C9AA6E", shape: "bar" }, { c: "#7D9184", shape: "bar" }, { c: "#7D9184", shape: "bar" }],
  draw: (x) => {
    x.save(); x.beginPath(); x.arc(0, 0, 9.3, 0, 7); x.clip(); const w = 1.05;
    for (let j = -20; j < 21; j++) for (let i = -10; i < 11; i++) { const X = (i + (j % 2 ? 0.5 : 0)) * w, Y = j * w * 0.5; for (const q of [0.52, 0.37, 0.22]) { x.beginPath(); x.arc(X, Y, w * q, Math.PI * 1.02, Math.PI * 1.98); x.strokeStyle = `rgba(90,72,52,${q > 0.5 ? 0.42 : 0.2})`; x.lineWidth = q > 0.5 ? 0.03 : 0.018; x.stroke(); } }
    x.restore(); x.beginPath(); x.arc(0, 0, 10.3, 0, 7); x.arc(0, 0, 9.3, 7, 0, true); x.fillStyle = "rgba(150,168,154,.62)"; x.fill("evenodd");
    for (let i = 0; i < 16; i++) { const a = (i / 16) * Math.PI * 2, q = i % 4 ? (i % 2 ? 7.5 : 8.2) : 9.1, p = (b: number, r: number): V2 => [Math.sin(b) * r, Math.cos(b) * r]; fillP(x, [p(a, q), p(a + 0.09, 4), p(a, 3.4)], "#C9AA6E", 0.62); fillP(x, [p(a, q), p(a - 0.09, 4), p(a, 3.4)], "#EADBB8", 0.72); }
  },
});

/* ───────── 国民议会：半圆阶梯 ───────── */
const bayP: Paint = (x, w, h, P, r) => { PT.stone(x, w, h, P, r, { s: 0.36 }); rf(x, "#54645B", 0.22, 0, h - 0.26, w, 0.26); ln(x, [0, h - 0.26], [w, h - 0.26], 0.03, 0.5); };
const deskP: Paint = (x, w, h, _P, r) => { speck(x, r, w, h); const n = Math.max(1, Math.round(w / 0.42)); for (let i = 0; i <= n; i++) ln(x, [(w * i) / n, 0], [(w * i) / n, h], 0.022, 0.4); rf(x, INK, 0.16, 0, h - 0.08, w, 0.08); ln(x, [0, 0.07], [w, 0.07], 0.026, 0.55); };
const planP: Paint = (x, w, h, P, r) => { speck(x, r, w, h); for (const q of [2.3, 3.9, 5.5]) ring(x, w / 2, 0, q, 0.03, INK, 0.35); for (let i = 1; i < 12; i++) { const a = (i / 12) * Math.PI; ln(x, [w / 2 + Math.cos(a) * 2.3, Math.sin(a) * 2.3], [w / 2 + Math.cos(a) * 6.6, Math.sin(a) * 6.6], 0.024, 0.3); } pl(x, P, 0.05, 0.5); };
const assembly = (k: Kit) => {
  const p = k.part("assembly"), B = prism(half(R0), 0, YB - 0.33, "sage", { cap: "sage" }), N = 24;
  B.f.slice(1, N + 1).forEach((f) => windows(f, 1, { w: 0.44, h: 1.18, y: 0.42, arch: true, pad: 0.1 })); p.fold(coarse(skin(B, bayP, PT.bare), 0.25), { at: 0.1 });
  p.put(coarse(skin(prism(half(R0 + 0.07), YB - 0.33, YB, "ochre", { cap: "sand" }), PT.band, planP, { n: 3 }), 0.6), { at: 0.3 });
  p.fold(coarse(skin(box(-WX, WX, 0, YB, ZB, ZF, "stone"), PT.stone, PT.floor), 0.5), { at: 0.12 });
  const up = p.lift("hall", 1.7), T5: Solid[] = [], Q = [...RT, RP], aisle: Solid[] = [];
  Q.forEach((r, i) => { const y0 = YB + ST * i + (i ? 0 : 0.006), y1 = YB + ST * (i + 1), last = i === Q.length - 1; T5.push(coarse(skin(prism(half(r, last ? 16 : 24), y0, y1, last ? "ochre" : "sageL", { cap: last ? "sand" : "cream" }), deskP, last ? PT.floor : PT.bare), last ? 1 : 0.45)); if (!last) aisle.push(bare(box(-0.33, 0.33, y0, y1 + 0.016, ZC + Q[i + 1] - 0.05, ZC + r + 0.03, "slate"))); });
  T5.forEach((M, i) => p.put(M, { to: up, at: 0.34 + i * 0.035, base: [0, YB, ZC] })); p.put(aisle, { to: up, at: 0.6, base: [0, YB, ZC] });
  /* 小纸人：按从左到右的角度排次序，过半正好落在过道上 */
  const C = new Chamber(k, "seats"), L: { a: number; r: number; y: number; l: boolean }[] = []; up.add(C.node);
  RT.forEach((R, i) => { const r = R - 0.42, g = (0.47 / r) / D2R; for (const [n, s] of [[LEFT[i], -1], [RIGHT[i], 1]]) for (let j = 0; j < n; j++) L.push({ a: s * lerp(g, 87, (j + 0.5) / n), r, y: YB + ST * (i + 1) + 0.01, l: s < 0 }); });
  L.sort((a, b) => a.a - b.a); const coats = ["#A599B9", "#C08D7C", "#96A89A", "#C9AA6E", "#ADA79C", "#A87F8E", "#7F9296"], cache = new Map<string, Solid>();
  L.forEach((q, i) => { const c = coats[(i * 3 + Math.round(q.r * 5)) % coats.length], h = (i * 5) % 6, key = c + h; let M = cache.get(key); if (!M) cache.set(key, (M = mini(c, h))); const v = arc(q.a, q.r, q.y), m = mul(T(...v), RY((q.a * 0.45 + FACE * 0.55) * D2R), S(0.86)), n = C.joint("s" + i, { how: "pop", base: v, at: 0.62 + (i / L.length) * 0.2 }); n.m = m; n.put(M); C.list.push({ node: n, m, bloc: 0, rank: (i + 0.5) / L.length, i, up: 0 }); });
  /* 拆开以后看得见的夹层：三只平放的齿轮 */
  for (const [x, z, r, m] of [[-2.6, 2.1, 1.5, "ochre"], [0.55, 3.35, 1.72, "sageL"], [3.35, 1.7, 1.35, "ochre"]] as [number, number, number, string][]) p.put(gearFlat(x, z, r, YB + 0.02, m), { at: 0.3, how: "grow", base: [x, YB, z] });
  p.top = up; p.label = [-5.1, YB + 0.9, ZC + 2.2]; p.line = [0, YP, 2.4]; k.place(p, { org: "assembly" }); k.belong("assembly", C.node); k.groups.push(C.rises);
  k.glows.push({ node: up, p: [0.6, 3.9, 3.6], r: 6, a: 0.13 });
  return { p, up, C };
};
const gearP = (r: number, n: number): V2[] => Array.from({ length: n * 4 }, (_, i) => { const a = ((i + 0.5) / (n * 4)) * Math.PI * 2, q = i % 4 < 2 ? r : r - 0.13; return [Math.cos(a) * q, Math.sin(a) * q]; });
const gearInk: Paint = (x, w, h, P, r, o) => { const c = w / 2, n = o.n as number; speck(x, r, w, h); ring(x, c, h / 2, c * 0.76, 0.03, INK, 0.55); ring(x, c, h / 2, c * 0.26, 0.03, INK, 0.6); for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2, b = a + Math.PI / n; fillP(x, arcP(c, h / 2, c * 0.68, c * 0.68, a / D2R + 9, (2 * b - a) / D2R - 9, 6).concat(arcP(c, h / 2, c * 0.34, c * 0.34, (2 * b - a) / D2R - 16, a / D2R + 16, 6)), "#3A3428", 0.4); } pl(x, P, 0.03, 0.55); };
const gearFlat = (x: number, z: number, r: number, y: number, m: string): Solid => moved(card(gearP(r, Math.round(r * 13)), m, [gearInk, { n: 6 }], undefined, 0.1), mul(T(x, y + 0.1, z), RX(-Math.PI / 2)));

/* ───────── 主楼：两层石墙，大拱门，金色檐口，蒙萨尔屋顶 ───────── */
const roundP: Paint = (x, w, h, P, r) => { speck(x, r, w, h); rule(x, P, 0.13, 0.03, 0.55); const c: V2 = [w / 2, h * 0.64]; dot(x, c[0], c[1], 0.27, "#3A4456"); ring(x, c[0], c[1], 0.27, 0.06, "#FFFFFF", 0.7); ln(x, [c[0] - 0.27, c[1]], [c[0] + 0.27, c[1]], 0.03, 0.8, "#EDE3CC"); ln(x, [c[0], c[1] - 0.27], [c[0], c[1] + 0.27], 0.03, 0.8, "#EDE3CC"); };
const gateP: Paint = (x, w, h, P) => { rf(x, "#2E3644", 1, 0, 0, w, h); const g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, "rgba(12,14,22,.6)"); g.addColorStop(1, "rgba(120,96,70,.35)"); x.fillStyle = g; x.fillRect(0, 0, w, h); for (const s of [0, 1]) for (const [a, b] of [[0.1, 0.62], [0.68, 0.94]]) pl(x, R4(w * (0.08 + s * 0.46), h * (0.32 + a * 0.68), w * 0.38, h * 0.68 * (b - a)), 0.03, 0.55, "#C9AA6E"); ln(x, [w / 2, h * 0.3], [w / 2, h], 0.035, 0.8, "#C9AA6E"); ln(x, [0, h * 0.33], [w, h * 0.33], 0.05, 0.8, "#C9AA6E"); for (let i = 1; i < 6; i++) { const a = (i / 6) * Math.PI; ln(x, [w / 2, h * 0.33], [w / 2 - Math.cos(a) * w / 2, h * 0.33 - Math.sin(a) * w / 2], 0.026, 0.6, "#C9AA6E"); } pl(x, P, 0.05, 0.6); };
const signP: Paint = (x, w, h, P, r, o) => { fillP(x, P, "#F6EEDC"); speck(x, r, w, h); rule(x, P, 0.06, 0.028, 0.6); words(x, o.t as string, w / 2, h / 2, 0.5, w * 0.84); };
const railP: Paint = (x, w, h, _P, r) => { speck(x, r, w, h); const n = Math.max(2, Math.round(w / 0.26)); for (let i = 0; i < n; i++) rf(x, "#3D4859", 0.5, ((i + 0.28) * w) / n, h * 0.26, (w / n) * 0.44, h * 0.5); ln(x, [0, h * 0.16], [w, h * 0.16], 0.03, 0.6); };
const palace = (k: Kit, up: Node, name: string) => {
  const p = k.part("palace"), M = box(-WX, WX, YB, YW, ZB, ZF, "stone", { cap: "stone" });
  windows(M.f[1], 5, { w: 0.86, h: 2, y: 2.55, arch: true, skip: [2], pad: 0.3 });
  for (const i of [2, 4]) { windows(M.f[i], 4, { rows: 2, w: 0.62, h: 1.75, y: 0.25, arch: true, pad: 0.25 }); strip(M.f[i], 2.5, 0.12); } windows(M.f[3], 7, { rows: 2, w: 0.6, h: 1.7, y: 0.25, arch: true }); strip(M.f[3], 2.5, 0.12);
  p.fold(coarse(coarse(skin(M, PT.stone, PT.floor, { s: 0.4 }), 0.5), 0.6, 3), { to: up, at: 0.2 });
  /* 壁柱、门、门楣上的字 */
  const col = (x0: number, x1: number, z0: number, z1: number) => bare(box(x0, x1, YB + 0.02, YW - 0.02, z0, z1, "cream"));
  p.put([...[-3.98, -1.42, 1.42, 3.98].map((x) => col(x - 0.16, x + 0.16, ZF, ZF + 0.1)), ...[ZB + 0.16, -2.75, ZF - 0.16].flatMap((z) => [col(WX, WX + 0.1, z - 0.16, z + 0.16), col(-WX - 0.1, -WX, z - 0.16, z + 0.16)])], { to: up, at: 0.44 });
  const g = p.joint("gate", { to: up, how: "pop", at: 0.5, base: [0, YP, ZF] }); g.sub("frame", card(archP(-1.04, 0, 2.08, 2.42), "cream", [PT.bare], null, 0.05)).m = T(0, YP, ZF + 0.06); const leaf = card(archP(-0.8, 0, 1.6, 2.2), "ink", [gateP, {}, { den: 1.2 }], null, 0.02); g.sub("leaf", leaf).m = T(0, YP, ZF + 0.09);
  const B = box(-1.2, 1.2, YP + 2.42, YP + 2.94, ZF, ZF + 0.16, "cream"); ink(B.f[1], signP, { t: name }, { den: 1.5 }); p.put(bare(B), { to: up, at: 0.54 });
  /* 屋顶另起一层，能单独抬起来 */
  const top = p.lift("attic", 2.1, up), e = 0.3; p.put([coarse(skin(box(-WX - e, WX + e, YW, YE - 0.05, ZB - e, ZF + e, "ochre", { cap: "sand" }), PT.band, PT.bare, { n: 3 }), 0.2), coarse(bare(box(-WX - e - 0.09, WX + e + 0.09, YE - 0.1, YE, ZB - e - 0.09, ZF + e + 0.09, "ochre")), 0.4)], { to: top, at: 0.46 });
  const RF = prism([[-WX, ZF], [WX, ZF], [WX, ZB], [-WX, ZB]], YE, YR, "zinc", { top: [[-WX + 0.92, ZF - 0.92], [WX - 0.92, ZF - 0.92], [WX - 0.92, ZB + 0.92], [-WX + 0.92, ZB + 0.92]] }); p.fold(skin(RF, PT.tile, PT.bare, { s: 0.26 }), { to: top, at: 0.5 });
  const tri = gable(-2.35, 2.35, YE, 1.05, ZF - 1.2, ZF + 0.42, "zinc", "z", "cream"); ink(tri.f[1], roundP); [0, 2, 4].forEach((i) => ink(tri.f[i], PT.fold)); p.fold(tri, { to: top, at: 0.56 }); p.put([-1, 1].map((s) => { const a = Math.atan2(1.05, 2.35), L = Math.hypot(1.05, 2.35) + 0.12; return moved(bare(box(0, L, 0, 0.16, ZF + 0.3, ZF + 0.56, "ochre")), s < 0 ? mul(T(-2.47, YE - 0.03, 0), RZ(a)) : mul(T(2.47, YE - 0.03, 0), RY(Math.PI), T(0, 0, -2 * (ZF + 0.43)), RZ(a))); }), { to: top, at: 0.62 });
  /* 老虎窗 */
  const dorm = (x: number, z: number, t: number) => { const b = box(-0.36, 0.36, 0, 0.72, -0.62, 0.12, "stone"), r = gable(-0.46, 0.46, 0.72, 0.34, -0.72, 0.2, "ochre", "z", "cream"); windows(b.f[1], 1, { w: 0.38, h: 0.52, y: 0.04, arch: true, pad: 0.06 }); r.f.forEach((f, i) => i && ink(f, PT.bare)); const m = mul(T(x, YE + 0.16, z), RY(t * D2R)); return [moved(bare(b), m), moved(r, m)]; };
  p.put([dorm(-3.22, ZF - 0.16, 0), dorm(3.22, ZF - 0.16, 0), ...[-1.65, -2.75, -3.85].map((z) => dorm(WX - 0.16, z, 90)), ...[-2.75, -3.85].map((z) => dorm(-WX + 0.16, z, -90)), dorm(-1.8, ZB + 0.16, 180), dorm(1.8, ZB + 0.16, 180)].flat(), { to: top, at: 0.64 });
  /* 平台和栏杆 */
  const x = WX - 0.8, z0 = ZB + 0.8, z1 = ZF - 0.8; p.put(skin(box(-x, x, YR, YT, z0, z1, "ochre", { cap: "sand" }), PT.bare, PT.floor), { to: top, at: 0.6 });
  const rail = (a: number, b: number, c: number, d: number) => skin(box(a, b, YT, YT + 0.38, c, d, "cream"), railP, PT.bare); p.put([rail(-x, x, z0, z0 + 0.1), rail(-x, -x + 0.1, z0 + 0.1, z1 - 0.1), rail(x - 0.1, x, z0 + 0.1, z1 - 0.1), rail(-x, -0.42, z1 - 0.1, z1), rail(0.42, x, z1 - 0.1, z1)], { to: top, at: 0.68 });
  p.put(([[2.75, ZB + 0.55, 1.15], [-WX + 0.42, ZF - 1, 0.35]] as V3[]).flatMap(([X, Z, h]) => [skin(box(X - 0.32, X + 0.32, YE + 0.3, YT + h, Z - 0.24, Z + 0.24, "rust"), PT.brick), bare(box(X - 0.38, X + 0.38, YT + h, YT + h + 0.11, Z - 0.3, Z + 0.3, "cream")), ...[-0.17, 0.17].map((d) => prism(ngon(X + d, Z, 0.09, 8), YT + h + 0.11, YT + h + 0.38, "rust"))]), { to: top, at: 0.7 });
  k.place(p); k.belong("assembly", p.node); k.glows.push({ node: up, p: [0, 5.8, 0], r: 3.4, a: 0.12 }, { node: up, p: [WX, 5, -2.6], r: 3.4, a: 0.16 });
  return { p, top };
};

/* ───────── 总统：楼顶的平台、线轴和吊臂 ───────── */
const MAN: V3 = [-2.6, YT, -2.1], SP: V3 = [1.62, YT + 0.86, -2.9], MZ = ZF - 1.02, YJ = YT + 2.5, PS = 0.8;
const spokeP: Paint = (x, w, h, P, r) => { speck(x, r, w, h); const c = w / 2; for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; ln(x, [c, h / 2], [c + Math.cos(a) * c * 0.86, h / 2 + Math.sin(a) * c * 0.86], 0.05, 0.6); } dot(x, c, h / 2, c * 0.24, "#7A5F3A"); pl(x, P, 0.05, 0.6); };
const woundP: Paint = (x, w, h) => { rf(x, "#C5452B", 0.95, 0, 0, w, h); for (let i = 0; i < 16; i++) ln(x, [0, (h * i) / 16], [w, (h * (i + 0.4)) / 16], 0.018, 0.5, i % 2 ? "#7A2A1C" : "#F0A184"); };
const president = (k: Kit, top: Node) => {
  const p = k.part("president"); top.add(p.node); const lay = (x0: number, L: number) => mul(T(x0, 0, 0), RZ(-Math.PI / 2)), disc = (x0: number) => { const M = prism(ngon(0, 0, 0.7, 24), 0, 0.09, "ochre"); ink(M.f[0], spokeP); return moved(skin(M, PT.bare, spokeP), lay(x0, 0)); };
  p.put([bare(box(SP[0] - 0.98, SP[0] - 0.84, YT, SP[1] + 0.16, SP[2] - 0.2, SP[2] + 0.2, "slate")), bare(box(SP[0] + 0.84, SP[0] + 0.98, YT, SP[1] + 0.16, SP[2] - 0.2, SP[2] + 0.2, "slate")), bare(box(SP[0] - 1.05, SP[0] + 1.05, YT, YT + 0.1, SP[2] - 0.45, SP[2] + 0.45, "rust"))], { at: 0.74 });
  const spool = p.joint("spool", { how: "grow", at: 0.78, base: SP }), core = spool.sub("turn", disc(-0.8), disc(0.71), moved(skin(prism(ngon(0, 0, 0.44, 18), 0.09, 1.51, "ball"), woundP, PT.bare), lay(-0.8, 0)), rod([-1.12, 0, 0], [1.02, 0, 0], 0.12, "steel"), rod([-1.12, 0, 0], [-1.12, 0.42, 0], 0.09, "steel"), ball([-1.14, 0.44, 0], 0.12, "ochre", 10, 6)); core.m = T(...SP);
  /* 吊臂：一根立柱，一根伸到活板正上方的横杆 */
  p.put([bare(box(-0.13, 0.13, YT, YJ + 0.24, MZ - 0.13, MZ + 0.13, "slate")), bare(box(-0.09, 0.09, YJ, YJ + 0.17, MZ - 0.6, PZ + 0.3, "slate")), rod([0, YT + 1.25, MZ + 0.08], [0, YJ + 0.02, MZ + 1.3], 0.1, "slate"), bare(box(-0.24, 0.24, YJ + 0.24, YJ + 0.32, MZ - 0.24, MZ + 0.24, "ochre")), bare(box(-0.24, 0.24, YT, YT + 0.12, MZ - 0.24, MZ + 0.24, "ochre"))], { at: 0.8, base: [0, YT, MZ] });
  const cart = p.joint("cart", { how: "grow", at: 0.88, base: [0, YJ, MZ + 0.4] }); cart.put(bare(box(-0.15, 0.15, -0.1, 0.22, -0.13, 0.13, "ochre")), ball([0.17, 0.08, 0], 0.09, "steel", 10, 6));
  const man = p.joint("man", { how: "drop", at: 0.86 }), fig = man.sub("fig", figure("#8F6A7B", 5)); man.put(prism(ngon(MAN[0], MAN[2], 0.44, 14), YT, YT + 0.03, "card"));
  p.label = [MAN[0], YT + 2.43 * PS + 0.1, MAN[2]]; p.line = [MAN[0], YT + 1.5, MAN[2]]; k.groups.push(p.rises); k.belong("president", p.node, { label: { node: top, p: p.label }, line: { node: top, p: p.line } }); k.glows.push({ node: top, p: [-0.4, YT + 0.9, -2], r: 2.8, a: 0.16 });
  return { node: p.node, core, cart, fig };
};

/* ───────── 活板：一块板，底下压着弹簧，前面一根插销 ───────── */
const zig = (w: number, n: number, t: number): V2[] => { const A: V2[] = [], B: V2[] = []; for (let i = 0; i <= n; i++) { const x = i % 2 ? w : -w, y = i / n; A.push([x, y]); B.push([x + (i % 2 ? -t : t), y]); } return [...A, ...B.reverse()]; };
const trapP: Paint = (x, w, h, P, r) => { speck(x, r, w, h); for (let i = -4; i < 14; i++) fillP(x, [[i * 0.3, h], [i * 0.3 + 0.13, h], [i * 0.3 + 0.13 + h, 0], [i * 0.3 + h, 0]], "#7A5A2C", 0.12); rule(x, P, 0.1, 0.035, 0.7); };
const trap = (k: Kit, up: Node) => {
  const p = k.part("trap"), y = YP; up.add(p.node); p.put([skin(box(-0.86, 0.86, y, y + 0.1, PZ - 0.74, PZ + 0.74, "slate"), PT.bare), bare(box(-0.92, -0.78, y, y + 0.34, PZ - 0.74, PZ + 0.74, "rust")), bare(box(0.78, 0.92, y, y + 0.34, PZ - 0.74, PZ + 0.74, "rust"))], { at: 0.66 });
  const plate = p.joint("plate", { how: "pop", at: 0.7, base: [0, y, PZ] }); plate.put(skin(box(-0.76, 0.76, -0.1, 0, -0.68, 0.68, "ochre"), PT.bare, trapP), bare(box(-0.2, -0.1, -0.09, 0.05, 0.68, 0.86, "rust")), bare(box(0.1, 0.2, -0.09, 0.05, 0.68, 0.86, "rust")));
  const springs = [0.62, 0, -0.62].map((z) => { const n = p.joint("spring" + z, { how: "pop", at: 0.68 }); n.put(card(zig(0.56, 7, 0.09), "steel", [PT.bare], undefined, 0.05)); return { n, z }; });
  /* 插销和过道上的拉杆是一整根 */
  const bolt = p.joint("bolt", { how: "pop", at: 0.72, base: [0, y, 2] }), a: V3 = [0, y + 0.36, PZ + 0.6], b: V3 = [0, y + 0.3, ZC + RP + 0.12], c: V3 = [0, YB + 0.42, ZC + R0 - 0.3]; bolt.put(rod(a, b, 0.13, "clay", 8), rod(b, c, 0.13, "clay", 8), ball(b, 0.095, "clay", 8, 6), ball(c, 0.13, "ochre", 10, 6));
  p.put([1, 3].map((i) => bare(box(-0.19, 0.19, YB + ST * (5 - i) + 0.02, YB + ST * (5 - i) + 0.4, ZC + RT[4 - i] - 0.36, ZC + RT[4 - i] - 0.26, "ochre"))), { at: 0.72 });
  const crank = p.joint("crank", { how: "pop", at: 0.74, base: [0, YB, ZC + R0] }); crank.put(card([[-0.09, -0.02], [0.09, -0.02], [0.13, 0.5], [0, 0.62], [-0.13, 0.5]], "ochre", [PT.plain], undefined, 0.07), ball([0, 0.1, 0.02], 0.08, "steel", 8, 6));
  k.place(p, { to: up }); k.tie("trap", p.node, "assembly", "pm", "lever"); k.glows.push({ node: up, p: [0, YP + 0.7, PZ], r: 2.8, a: 0.1 });
  const d = [c[1] - b[1], c[2] - b[2]], l = Math.hypot(d[0], d[1]);
  return { node: p.node,
    /** rise 活板弹起多高，tilt 往前歪多少；pull 插销拉出来几成 */
    set(rise: number, tilt: number, pull: number) { plate.m = mul(T(0, TOP + rise, PZ), RZ(tilt), RX(tilt * 0.8)); springs.forEach(({ n, z }) => { const h = Math.max(0.1, TOP - 0.1 + rise - (YP + 0.1) - Math.sin(tilt * 0.8) * z); n.m = mul(T(0, YP + 0.1, PZ + z), S3(1, h, 1)); }); const q = pull * 0.42; bolt.m = T(0, (d[0] / l) * q * (pull > 0.5 ? 1 : 0.5), (d[1] / l) * q); crank.m = mul(T(0, YB + 0.03, ZC + R0 - 0.06), RZ(lerp(0.62, -0.62, pull))); } };
};

/* ───────── 正面的机器：齿条、小齿轮带大轮、两天的大钟 ───────── */
const dayP: Paint = (x, w, h, P, r, o) => {
  const R = w / 2, cy = h - R, a0 = o.a0 as number, n = o.n as number, to = (a: number): V2 => [Math.cos(a * D2R), -Math.sin(a * D2R)], span = 360 - 2 * a0; fillP(x, P, "#F8F5ED"); speck(x, r, w, h);
  for (let i = 0; i < 4; i++) { const s = 90 + a0 + (i / 4) * span, e = s + span / 4, m = to((s + e) / 2), night = i % 2 === 1; fillP(x, [[R, cy], ...Array.from({ length: 13 }, (_, j): V2 => { const v = to(lerp(s, e, j / 12)); return [R + v[0] * R * 0.78, cy + v[1] * R * 0.78]; })], night ? "#4A5670" : "#F1DDAE"); const c: V2 = [R + m[0] * R * 0.53, cy + m[1] * R * 0.53]; if (night) { dot(x, c[0], c[1], R * 0.12, "#F3EFE6"); dot(x, c[0] + R * 0.06, c[1] - R * 0.03, R * 0.1, "#4A5670"); } else { dot(x, c[0], c[1], R * 0.095, "#C9893C"); for (let j = 0; j < 8; j++) { const v = to(j * 45); ln(x, [c[0] + v[0] * R * 0.125, c[1] + v[1] * R * 0.125], [c[0] + v[0] * R * 0.175, c[1] + v[1] * R * 0.175], 0.02, 1, "#C9893C"); } } }
  for (let i = 0; i <= n; i++) { const v = to(90 + a0 + (i / n) * span), big = i % 12 === 0, q = big ? 0.8 : 0.88; ln(x, [R + v[0] * R * 0.985, cy + v[1] * R * 0.985], [R + v[0] * R * q, cy + v[1] * R * q], big ? 0.045 : 0.022, 0.9); }
  ring(x, R, cy, R * 0.78, 0.026, INK, 0.7); dot(x, R, cy, R * 0.27, "#FBF8F0"); ring(x, R, cy, R * 0.27, 0.03, INK, 0.8); words(x, String(n), R, cy, R * 0.34, R * 0.42); pl(x, P, 0.05, 0.85);
};
const panelP: Paint = (x, w, h, P, r) => { speck(x, r, w, h); rf(x, "#3A463F", 0.9, 0.16, 0.2, w - 0.32, h - 0.42); pl(x, R4(0.16, 0.2, w - 0.32, h - 0.42), 0.04, 0.8); for (let i = 1; i < 12; i++) ln(x, [0.16 + ((w - 0.32) * i) / 12, 0.2], [0.16 + ((w - 0.32) * i) / 12, h - 0.22], 0.016, 0.28, "#E8E2CF"); for (let j = 1; j < 4; j++) ln(x, [0.16, 0.2 + ((h - 0.42) * j) / 4], [w - 0.16, 0.2 + ((h - 0.42) * j) / 4], 0.016, 0.28, "#E8E2CF"); rule(x, P, 0.06, 0.026, 0.5); };
/** 拉杆转到哪，连杆那头的销子就在哪（全景坐标） */
const pin = (v: number): V3 => { const a = lerp(-7, 95, v) * D2R, h = Math.sin(a) * PIN; return [LV[0] + Math.sin(VA) * h, 0.95 + Math.cos(a) * PIN, LV[1] + Math.cos(VA) * h]; };
const BZ = ZM + 0.36, BY = YK + 0.12;
/** 齿条的右头：连杆一样长，照勾股算 */
const bar = (v: number) => { const p = pin(v), dy = p[1] - BY, dz = p[2] - BZ; return p[0] - Math.sqrt(Math.max(0.1, LINK * LINK - dy * dy - dz * dz)); };
const JAM = 0.34;
const works = (k: Kit, hours: number) => {
  const p = k.part("works"), x0 = -2.35, x1 = 3.72, F = box(x0, x1, 0, YB - 0.02, ZM - 1.3, ZM, "stone"); ink(F.f[1], panelP); p.fold(skin(F, PT.stone, PT.bare, { s: 0.36 }), { at: 0.36 });
  p.put([skin(box(x0 - 0.08, x1 + 0.08, YB - 0.02, YB + 0.1, ZM - 1.34, ZM + 0.1, "ochre", { cap: "sand" }), PT.bare, PT.floor), bare(box(x0 - 0.05, x1 + 0.05, 0, 0.16, ZM - 1.3, ZM + 0.08, "cream"))], { at: 0.5 });
  const B0 = bar(0), rest = B0, a0 = Math.acos(CUT) / D2R, hw = CR * Math.sin(a0 * D2R), tooth = CX - hw - 0.1 - (bar(JAM) - B0);
  const g = p.joint("train", { how: "pop", at: 0.62, base: [0.7, 0, ZM] });
  const wheel = g.sub("wheel", card(gearP(G2, 22), "ochre", [gearInk, { n: 5 }], undefined, 0.07), rod([0, 0, -0.02], [0, 0, 0.36], 0.12, "steel")), small = g.sub("pinion", card(gearP(G1, 9), "clay", [PT.plain], undefined, 0.1)), dial = g.sub("dial", card(arcP(0, 0, CR, CR, 90 + a0, 450 - a0, 56), "white", [dayP, { n: hours, a0 }, { den: 1.5 }], [PT.bare], 0.06));
  /* 齿条：下沿一排齿，正好扣着小齿轮；挡块吊在后面 */
  const n = 31, w = (2 * Math.PI * (G1 - 0.05)) / 9, L = GX - 2.55 - rest, teeth: V2[] = []; for (let i = 0; i < n; i++) { const x = L + i * w * 0.5; if (x > GX + 0.35 - rest) break; const dn = i % 2 === 0; teeth.push([x + 0.012, dn ? 0 : 0.11], [x + w * 0.5 - 0.012, dn ? 0 : 0.11]); } const end = teeth[teeth.length - 1][0];
  const rack = g.sub("rack", card([[L, 0.3], ...teeth, [end, 0.08], [0.1, 0.08], [0.1, 0.3]], "blue", [PT.plain], undefined, 0.09), bare(box(tooth - rest - 0.09, tooth - rest + 0.09, -0.24, 0.16, -0.27, -0.12, "ball")), ball([0, 0.14, 0.03], 0.13, "ochre", 10, 6));
  g.put(...[-0.95, 1.35].map((x) => bare(box(x - 0.13, x + 0.13, YK + 0.05, YK + 0.36, ZM, BZ + 0.05, "slate"))));
  /* 绳子：从大轮的顶上绕到檐口 */
  const p0: V3 = [GX, GY + G2 - 0.04, ZM + 0.12], p1: V3 = [x0 - 0.06, GY + G2 - 0.04, ZM + 0.12], e = arc(1.2, RR, YB - 0.17), c = Math.cos(FACE * D2R), s = Math.sin(FACE * D2R), p2: V3 = [e[0] * c - e[2] * s, e[1], e[0] * s + e[2] * c]; g.put(rod(p0, p1, 0.055, "rust", 5), rod(p1, p2, 0.055, "rust", 5), ball(p1, 0.09, "ochre", 8, 6));
  const link = p.node.sub("link", strut(0.15, "blue")), peg = p.node.sub("peg", ball([0, 0, 0], 0.16, "ochre", 10, 6)); k.place(p, { turn: FACE }); k.tie("works", p.node, "assembly", "lever");
  k.glows.push({ node: p.node, p: [CX, 1.1, ZM + 0.2], r: 2.6, a: 0.2 }, { node: p.node, p: [0, 1.3, ZM + 0.2], r: 2.4, a: 0.14 });
  const span = (360 - 2 * a0) * D2R;
  return { node: p.node, set(v: number, u: number, on: boolean) { const X = bar(v), d = X - rest, t = -d / (G1 - 0.05); rack.m = T(X, YK, BZ); small.m = mul(T(GX, GY, BZ + 0.005), RZ(t)); wheel.m = mul(T(GX, GY, ZM + 0.1), RZ(t)); dial.m = mul(T(CX, CY, ZM + 0.2), RZ(span * (1 - u))); link.hidden = peg.hidden = !on; const q = pin(v); link.m = aim([X, YK + 0.14, BZ + 0.1], q); peg.m = T(...q); } };
};

/* ───────── 檐口上的导轨和提案 ───────── */
/* 过半的那个数，尖头指着檐口上的红杆 */
const goalP: Paint = (x, w, h, P, r, o) => { fillP(x, P, "#FCFAF3"); speck(x, r, w, h); fillP(x, [[0, h / 2], [0.22, 0], [0.3, 0], [0.3, h], [0.22, h]], "#C5452B"); words(x, o.t as string, w / 2 + 0.14, h * 0.5, 0.42, w * 0.6); pl(x, P, 0.03, 0.7); };
const rail = (k: Kit, goal: number) => {
  const p = k.part("rail"), y = YB - 0.25, N = 24, st = (0 - A1) / N; p.put(Array.from({ length: 19 }, (_, i) => seg(lerp(A0 - 3, 1.5, i / 19), lerp(A0 - 3, 1.5, (i + 1) / 19), R0 + 0.05, R0 + 0.075, y - 0.02, y + 0.2, "cream")), { at: 0.5, how: "grow" });
  const red = Array.from({ length: N }, (_, i) => { const n = p.joint("r" + i); n.put(seg(A1 + st * i, A1 + st * (i + 1) + 0.05, R0 + 0.06, R0 + 0.13, y, y + 0.16, "ball")); return n; }), M = 28, cs = (1.2 - A0) / M, cord = Array.from({ length: M }, (_, i) => { const n = p.joint("c" + i, { how: "grow", at: 0.6 }); n.put(seg(A0 + cs * i, A0 + cs * (i + 1) + 0.05, R0 + 0.07, R0 + 0.115, y + 0.055, y + 0.105, "rust")); return n; });
  const post = (a: number, h: number, m: string) => { const v = arc(a, RR + 0.02, 0); return rod([v[0], y - 0.1, v[2]], [v[0], y + h, v[2]], 0.07, m); }; p.put([post(A1, 0.36, "slate"), post(0, 0.36, "ball")], { at: 0.6 });
  const v = seen(-1.62, ZM - 0.05), f = p.joint("goal", { how: "grow", at: 0.7, base: [v[0], YB, v[1]] }); f.put(card([[-0.66, 0.31], [-0.44, 0], [0.5, 0], [0.5, 0.62], [-0.44, 0.62]], "white", [goalP, { t: String(goal) }, { den: 1.6 }], [PT.plain], 0.05)); f.m = mul(T(v[0], YB + 0.1, v[1]), RY(FACE * D2R));
  const cart = p.joint("cart", { how: "grow", at: 0.72, base: arc(A0, RR, y) }); cart.put(bare(box(-0.3, 0.3, -0.1, 0.24, -0.02, 0.24, "ochre")), bare(box(-0.05, 0.05, 0.24, 0.42, 0.06, 0.12, "slate"))); const bill = cart.sub("bill", doc(k.t("不信任案", "Censure"), { w: 1.72, h: 0.98, band: "#C9AA6E", tilt: 0.06 }));
  k.place(p); k.tie("rail", p.node, "assembly", "pm", "lever");
  return { p, bill, set(a: number, skinOn: boolean, wob: number) { red.forEach((n, i) => (n.hidden = a < A1 + st * (i + 0.5))); cord.forEach((n, i) => (n.hidden = a > A0 + cs * (i + 0.5))); cart.m = mul(T(...arc(a, RR, y)), RY(a * D2R)); bill.m = mul(T(0, 0.4, 0.1), RY((FACE - a) * 0.72 * D2R), RZ(wob)); bill.skin = skinOn ? 1 : 0; } };
};

/* ───────── 周围 ───────── */
const senate = (k: Kit) => {
  const p = dome(k, { w: 4, d: 3.7, h: 2.7, r: 1.28, drum: 0.66, wall: "rose", roof: "zinc", trim: "ochre", lift: "side", open: 2.2, bays: 4 }); k.place(p, { org: "senate", at: [-6.75, -3.55], label: [-0.2, 3.7, 1.7], line: [0, 4.4, 0] });
  const n = p.node, cache = ["#C6989B", "#A599B9", "#C9AA6E"].map((c, i) => mini(c, i + 2)); [[5, 0.44], [9, 0.76], [15, 1.07]].forEach(([m, r], j) => { for (let i = 0; i < m; i++) { const a = lerp(-100, 100, (i + 0.5) / m) * D2R; n.sub("sen", cache[(i + j) % 3]).m = mul(T(Math.sin(a) * r, 2.71, -0.2 + Math.cos(a) * r), RY(FACE * D2R), S(0.42)); } });
  k.glows.push({ node: n, p: [0, 1.5, 1.9], r: 2.6, a: 0.2 });
};
const council = (k: Kit) => {
  const p = lawcourt(k, { w: 3.3, d: 2.5, h: 2.25, wall: "white", trim: "cream", roof: "plum", lift: "side", open: 1.6 }); k.place(p, { org: "council", at: seen(8.35, -1.75), turn: 4 });
  const M = [0, 1, 2].map((i) => mini(["#8F6A7B", "#C9AA6E", "#96A89A"][i], i)); for (let i = 0; i < 9; i++) p.node.sub("m", M[i % 3]).m = mul(T((i % 3 - 1) * 0.5, 2.86, (Math.floor(i / 3) - 1) * 0.62), RY(FACE * D2R), S(0.62)); k.glows.push({ node: p.node, p: [0, 1.8, 1.9], r: 2.4, a: 0.22 });
};
const hopper = (y0: number, y1: number, r0: number, r1: number, m: string): Solid => { const M = prism(ngon(0, 0, r0, 8, Math.PI / 8), y0, y1, m, { top: ngon(0, 0, r1, 8, Math.PI / 8), cap: "ink" }); return skin(M, PT.fold, PT.bare); };
/* 两轮投票：上面的大斗过两道红线，没人过得去就落进下面的小斗，再落进箱子 */
const FN = at(-9, 9.35);
const election = (k: Kit) => {
  const f = k.part("funnel"); f.put([bare(box(-0.72, 0.72, 0, 0.5, -0.5, 0.5, "slate")), ...[[-0.62, -0.4], [0.62, -0.4], [-0.62, 0.4], [0.62, 0.4]].map(([x, z]) => rod([x, 0.5, z], [x * 1.05, 2.05, z * 1.1], 0.07, "steel"))]);
  const slotTop = box(-0.72, 0.72, 0.5, 0.56, -0.5, 0.5, "steel"); ink(slotTop.f[5], PT.slot); f.put(bare(slotTop)); f.put(hopper(0.78, 1.28, 0.16, 0.56, "clay"), { how: "grow" }); f.put(hopper(1.52, 2.25, 0.24, 1.0, "ochre"), { how: "grow" }); f.put([1.88, 2.1].map((y) => { const r = lerp(0.24, 1, (y - 1.52) / 0.73) + 0.012; return thin(prism(ngon(0, 0, r, 8, Math.PI / 8), y, y + 0.05, "ball", { top: ngon(0, 0, r + 0.05, 8, Math.PI / 8) })); }), { how: "grow" });
  const fly = Array.from({ length: 9 }, (_, i) => { const n = f.joint("b" + i); n.put(ballot({ s: 0.36, shape: "sheet", mark: i % 3 === 0 })); return n; }); f.label = [0, 2.3, 0.6]; f.line = [0, 2.6, 0]; k.place(f, { org: "funnel", at: FN, turn: FACE });
  const P = [[-43, 10], [-38.5, 9.2], [-34, 10.2], [-29.5, 9.35], [-25, 10.25], [-20.5, 9.5], [4.5, 10.2], [9, 9.5], [13.5, 10.25], [18, 9.7]].map(([d, r]) => at(d, r)), c = crowd(k, P, { s: 0.6, turn: 21, seed: 3 }); c.label = [P[2][0], 1.45, P[2][1]]; c.line = [P[2][0], 1.7, P[2][1]]; k.place(c, { org: "voters" }); k.glows.push({ node: f.node, p: [0, 1.3, 0.4], r: 1.8, a: 0.16 });
  return { fly, set(t: number, on: number) { fly.forEach((n, i) => {
    if (!on) { const a = i * 2.3, r = 0.2 + (i % 3) * 0.22; n.hidden = i > 6; n.m = mul(T(Math.sin(a) * r, 2.2 + (i % 2) * 0.06, Math.cos(a) * r), RY(a), RX(-1.05 + (i % 3) * 0.3)); return; }
    const u = (t * 0.2 + i / 9) % 1, keep = i % 3 === 0; n.hidden = false; let y: number, x = 0, z = 0, s = 1; const w = (i % 5 - 2) * 0.3;
    if (u < 0.35) { const q = u / 0.35; y = lerp(3.6, 1.9, easeIn(q)); x = w * (1 - q * 0.7); } else if (!keep) { const q = inv(0.35, 0.8, u), sd = i % 2 ? 1 : -1; y = lerp(1.9, 0.1, easeIn(q)); x = w * 0.3 + sd * easeOut(q) * 1.25; z = 0.5 * q; s = 1 - inv(0.8, 0.9, u); if (u > 0.9) n.hidden = true; } else { const q = inv(0.35, 0.85, u); y = lerp(1.5, 0.5, q); x = w * 0.1; s = 1 - inv(0.82, 0.92, u) * 0.9; if (u > 0.92) n.hidden = true; }
    n.m = mul(T(x, y, z + 0.1), RZ(Math.sin(t * 5 + i) * 0.5), S(Math.max(0.05, s * on))); }); } };
};
/* 政党：几面不印字的小旗 */
const flagP: Paint = (x, w, h, P, r) => { speck(x, r, w, h); for (let i = 1; i < 4; i++) ln(x, [(w * i) / 4, 0], [(w * i) / 4, h], 0.018, 0.22); rule(x, P, 0.07, 0.026, 0.45); };
const parties = (k: Kit) => { const p = k.part("parties"), m = ["ochre", "cream", "mauve", "sage", "clay"], P: V2[] = [[0, 0], [0.95, 0.06], [0.8, 0.31], [0.95, 0.56], [0, 0.62]]; const F = m.map((c, i) => { const [x, z] = at(48 + i * 3.6, 9.8 + (i % 2) * 0.55), h = 1.15 + (i % 2) * 0.4, n = p.joint("p" + i, { how: "grow", base: [x, 0, z] }); n.m = mul(T(x, 0, z), RY(FACE * D2R)); n.put(prism(ngon(0, 0, 0.2, 10), 0, 0.05, "slate"), rod([0, 0, 0], [0, h + 0.72, 0], 0.065, "rust"), ball([0, h + 0.74, 0], 0.07, "ochre", 8, 6)); const f = n.sub("flag", card(P, c, [flagP], undefined, 0.03)); f.m = T(0.03, h, 0); return { f, h }; }); const [x, z] = at(55, 10.1); p.label = [x, 1.9, z]; p.line = [x, 2.2, z]; k.place(p, { org: "parties" }); return F; };
/* 拉杆旁边的扇形刻度：十分之一、四十八小时、到底 */
const fanP: Paint = (x, w, h, P, r, o) => { speck(x, r, w, h); const c: V2 = [o.x as number, o.y as number], R = o.r as number, q = o.q as number, a = (v: number) => lerp(-7, 95, v) * D2R, at2 = (v: number, r2: number): V2 => [c[0] + Math.sin(a(v)) * r2, c[1] - Math.cos(a(v)) * r2]; const [j, t] = o.k as number[]; fillP(x, [...Array.from({ length: 8 }, (_, i) => at2(lerp(j, t, i / 7), R)), ...Array.from({ length: 8 }, (_, i) => at2(lerp(t, j, i / 7), q))], "#4A5670", 0.35); for (let i = 0; i <= 40; i++) ln(x, at2(i / 40, R), at2(i / 40, R - (i % 5 ? 0.14 : 0.24)), i % 5 ? 0.02 : 0.035, 0.65); for (const v of [j, t]) ln(x, at2(v, q), at2(v, R), 0.045, 0.85); ln(x, at2(0.985, q), at2(0.985, R), 0.1, 1, "#C5452B"); pl(x, P, 0.04, 0.6); };
const fan = (k: Kit) => { const R = 3.75, q = 3.1, P: V2[] = [...Array.from({ length: 27 }, (_, i): V2 => { const a = lerp(-8, 97, i / 26) * D2R; return [Math.sin(a) * R, Math.cos(a) * R]; }), ...Array.from({ length: 27 }, (_, i): V2 => { const a = lerp(97, -8, i / 26) * D2R; return [Math.sin(a) * q, Math.cos(a) * q]; })], x0 = Math.min(...P.map((v) => v[0])), y1 = Math.max(...P.map((v) => v[1])), n = k.table.sub("fan", card(P, "cream", [fanP, { x: -x0, y: y1, r: R, q, k: [0.3, 0.4] }], [PT.bare, {}, { den: 0.4 }], 0.06)), [X, Z] = at(71, 9.7); n.m = mul(T(X, 0.95, Z), RY(71 * D2R), T(0.72, 0, 0), RY(-Math.PI / 2)); k.belong("lever", n); return n; };

const scene = (k: Kit, d: PaperData): Built => {
  ground(k); const A = assembly(k), H = palace(k, A.up, k.t("总理", "Prime Minister")), P = president(k, H.top), D = trap(k, A.up), hours = d.hours || 48, W = works(k, hours), goal = d.goal || 289, R = rail(k, goal); senate(k); council(k);
  k.place(hamlet(k, { list: HOUSES, r: 9.95, walls: ["stone", "cream", "stone", "white"], roofs: ["zinc", "clay", "rust", "zinc"], seed: 5, size: 0.92 }), { org: "local" }); const E = election(k), flags = parties(k);
  const law = k.place(lawBook(k, { text: k.t("宪法", "Constitution"), m: "plum" }), { org: "revision", at: at(-56, 9.55), turn: -12, label: [0, 1.3, 0] });
  trees(k, [[-50, 8.3, 0.4, 1.5], [115, 10.3, 0.42, 1.6], [141, 10.2, 0.42, 1.5], [222, 10.2, 0.42, 1.5], [231, 10.3, 0.42, 1.7], [240, 10.3, 0.42, 1.5]]); trees(k, [[79, 10.3, 0.36, 1.2], [246, 9.4, 0.5, 1.7]], { kind: "round" }); for (const [a, r] of [[-15, 8.05], [28, 10.4]]) k.place(lamp(k, { h: 1.9, m: "slate" }), { at: at(a, r) });
  /* 两位总理，都从活板上过 */
  const pm = k.part("pm"), now = pm.joint("now", { how: "drop", at: 0.9 }), next = pm.joint("next"), nowF = now.sub("fig", figure(COAT[6], 1)), paper = next.sub("paper", doc(k.t("任命", "Appointed"), { w: 1.3, h: 0.84, band: "#C9AA6E", tilt: -0.1 })); next.sub("fig", figure(COAT[3], 2)); paper.skin = 1; paper.m = mul(T(0, 0.98, 0.1), S(0.92)); next.hidden = true;
  k.place(pm); k.belong("pm", pm.node, { label: { node: A.up, p: [-0.05, TOP + FH + 0.03, PZ] }, line: { node: A.up, p: [0, TOP + 1.2, PZ] } });
  const letter = k.table.sub("letter", doc(k.t("辞呈", "Resignation"), { w: 1.3, h: 0.86, band: "#A599B9", tilt: 0.1 })); letter.hidden = true; k.belong("president", letter);
  const thread = [0.05, 0.05, 0.05].map((w) => { const n = k.table.sub("thread", strut(w, "ball")); k.belong("president", n); return n; }), hook = k.table.sub("hook", ball([0, 0, 0], 0.09, "ball", 8, 6)); k.belong("president", hook);
  const rr = rng(23), slips = Array.from({ length: 16 }, () => { const n = k.table.sub("slip", card(R4(-0.2, -0.27, 0.4, 0.54), "white", [PT.sheets], [PT.bare], 0.015)); n.hidden = true; return { n, a: rr() * 6.28, v: 0.6 + rr() * 2.6, y: 1 + rr() * 2.4, w: rr() * 9, k: 2 + rr() * 4 }; });
  const L = k.place(lever(k, { base: "slate", side: "ochre", bar: "cream" }), { at: at(71, 9.7), turn: 71, rise: 0.8 }), F = fan(k);

  const LAND = seen(-8.9, 9.6), seats = A.C.list, nL = seats.filter((q) => q.m[9] < 0).length, sign = Math.ceil(((d.signTo || 58) / (d.figures.seats || 577)) * seats.length), st = { sg: -1, v: -1, dn: -1, ch: "", t: 0, hit: false, seal: false, land: false }, hall = k.glows[0];
  const update = (s: Show) => {
    const g = s.gate(0), sg = s.p("sign"), vote = s.p("vote"), fall = s.p("fall"), let_ = s.p("letter"), th = s.p("thread"), up = A.up.m[10], top = up + H.top.m[10], jig = s.jam === 0 && s.jamT < 0.5 && !s.reduced ? Math.sin(s.jamT * 58) * 0.01 * Math.exp(-6 * s.jamT) : 0;
    F.hidden = s.enter < 0.9;
    /* 机器：齿条跟着拉杆，大钟一格一格走 */
    const cut = g * hours, step = Math.floor(cut), u = s.latched ? 1 : Math.min(hours, step + (s.reduced ? cut - step : easeInOut(clamp((cut - step) * 1.6)))) / hours; W.set(clamp(s.lever, 0, 1.02) + jig, u, s.enter >= 1); if (g > 0 && g < 1) s.awake();
    R.set(vote > 0 || s.latched ? lerp(A1, 0, vote) : lerp(A0, A1, sg), sg >= 0.99, s.latched ? 0 : Math.sin(s.lever * 40) * 0.03);
    /* 议席：先十分之一签名，再从左边一个个举起来，过半正好数到过道 */
    const down = easeInOut(inv(0.75, 1, th)); if (sg !== st.sg || vote !== st.v || down !== st.dn) { st.sg = sg; st.v = vote; st.dn = down; seats.forEach((_, i) => { const v = clamp(vote * (nL + 1.2) - i), w = clamp(sg * (sign + 1) - i) * (vote > 0 ? 1 - Math.min(1, vote * 10) : 1); A.C.set(i, Math.max(v * (1 - down * 0.75), w * 0.45), v > 0.4 ? 2 : w > 0.4 ? 1 : 0); }); }
    hall.a = 0.12 + 0.12 * vote;
    /* 活板：插销拉开，弹簧顶起来；下一位落下之前合上，插销再插回去 */
    const T1 = s.latched ? s.T : 0, open = s.latched ? inv(0, 0.14, T1) * (1 - easeInOut(inv(0.3, 0.42, th))) : 0.2 * inv(0.93, 1, vote), spring = inv(0, 0.5, fall), shut = easeInOut(inv(0.08, 0.28, th)), ph = Math.max(0, T1 - 0.15), wob = s.latched && !s.reduced ? Math.exp(-3.2 * ph) * Math.cos(ph * 17) : 0, rise = fall > 0 ? (1 - wob) * 1.02 * Math.min(1, spring * 6) * (1 - shut) : 0; D.set(Math.max(0, rise), 0.2 * Math.min(1, rise) * (1 - shut), open); if (s.latched && !s.reduced && ph < 1.6) s.awake();
    if (fall > 0 && !st.hit) { st.hit = true; s.kick(0.8); } if (!s.latched) st.hit = st.seal = st.land = false;
    /* 现任：站着 → 弹出去翻两个跟头 → 躺在书页上 */
    const a: V3 = [0, TOP + up + FH / 2, PZ], b: V3 = [LAND[0], PAGE_Y + 0.08, LAND[1]], f = inv(0.04, 1, fall), sh = vote > 0.5 && !s.latched && !s.reduced ? Math.sin(s.lever * 260) * 0.03 * (vote - 0.5) * 2 : 0;
    if (f <= 0) nowF.m = mul(T(0, TOP + up, PZ), RY(FACE * 0.8 * D2R), RZ(sh), S(FS)); else { const q = lerp3(a, b, f); q[1] += 4 * f * (1 - f) * 4.3; const e = easeOut(f); nowF.m = mul(T(...q), RY(FACE * D2R + 1.05 * e), RZ(0.6 * Math.sin(e * Math.PI)), RX(-(Math.PI / 2 + Math.PI * 2) * smooth(f)), T(0, -FH / 2, 0), S(FS)); } if (f >= 1 && !st.land) { st.land = true; s.kick(0.35); }
    slips.forEach((q, i) => { const t = T1 - 0.3 - (i % 4) * 0.05; q.n.hidden = !s.latched || t <= 0 || s.reduced; if (q.n.hidden) return; const gr = 1 - Math.exp(-1.5 * t), c = Math.min(1, t / 1.3), X = lerp(0, LAND[0] * 0.92, c * (0.55 + (i % 5) * 0.11)) + Math.sin(q.a) * q.v * gr, Z = lerp(PZ, LAND[1] * 0.92, c * (0.55 + (i % 5) * 0.11)) + Math.cos(q.a) * q.v * gr, off = Math.hypot(X, Z) > 11, fl = off ? PAGE_Y + 0.03 + i * 0.004 : 0.03, h2 = Math.hypot(X / (R0 + 0.3), (Z - ZC) / (R0 + 0.3)) < 1 && Z > ZC ? YB + 0.9 + up : fl, y = Math.max(h2, TOP + 1 + ((q.y + 3) * gr) / 1.5 - 2.7 * t); const lie = y <= h2 + 1e-3; q.n.hidden = lie && h2 > 1; q.n.m = mul(T(X, y, Z), RY(q.w + (lie ? 0 : Math.sin(t * q.k) * 0.8)), RX(-Math.PI / 2 + (lie ? 0 : Math.sin(t * q.k * 1.3 + q.w) * 0.9)), S(0.92)); if (!lie) s.awake(); });
    /* 辞呈：从他身边飞到总统手里，盖上章 */
    letter.hidden = let_ <= 0; if (!letter.hidden) { const e = easeInOut(inv(0.08, 0.86, let_)), from: V3 = [LAND[0], PAGE_Y + 0.5, LAND[1]], to: V3 = [MAN[0] + 0.66, MAN[1] + top + 0.62, MAN[2] + 0.62], q = lerp3(from, to, e); q[1] += Math.sin(e * Math.PI) * 2.6; const z = easeBack(inv(0, 0.14, let_), 1.2) * lerp(1.15, 0.82, e) + 0.35 * Math.sin(e * Math.PI) + (let_ >= 0.86 ? 0.16 * Math.sin(inv(0.86, 1, let_) * Math.PI) : 0); letter.m = mul(T(...q), RY(FACE * D2R), RZ(Math.sin(e * Math.PI * 2) * 0.24), S(Math.max(0.02, z))); letter.skin = let_ >= 0.92 ? 1 : 0; if (letter.skin && !st.seal) { st.seal = true; s.kick(0.4); } }
    /* 总统：接信时欠一下身，放线时摇线轴 */
    const nod = Math.sin(inv(0.8, 1, let_) * Math.PI) * 0.08, walk = easeInOut(inv(0.1, 0.32, th)), low = easeInOut(inv(0.34, 0.92, th)); P.fig.m = mul(T(MAN[0], MAN[1] + 0.03, MAN[2]), RY(FACE * D2R), RZ(-nod), S(PS)); P.core.m = mul(T(...SP), RX(-low * 21 - walk * 5));
    /* 下一位：在平台上立起来，沿横杆送到前面，再放到活板上 */
    const cz = lerp(MZ + 0.42, PZ, walk), up0 = easeBack(inv(0, 0.1, th), 1.4), hang = YJ - 0.32 + top, feet0 = YT + 0.14 + top, feet = lerp(feet0, TOP + up, low), hy = feet + FH * 0.985; next.hidden = th <= 0; if (th > 0) { const sw = s.reduced ? 0 : Math.sin(s.T * 5.2) * 0.1 * Math.sin(inv(0.12, 0.95, th) * Math.PI); next.m = mul(T(0, hy, cz), RZ(sw), T(0, -FH * 0.985, 0), RY(FACE * 0.8 * D2R), S3(1, Math.max(0.03, up0), 1), S(FS)); }
    P.cart.m = T(0, YJ, cz); const p0: V3 = [SP[0] - 0.3, SP[1] + top + 0.44, SP[2]], p1: V3 = [0, YJ + top + 0.3, MZ], p2: V3 = [0, YJ + top + 0.05, cz], p3: V3 = [0, th > 0 ? hy : hang, cz]; thread[0].m = aim(p0, p1); thread[1].m = aim(p1, p2); thread[2].m = aim(p2, p3); hook.m = T(...p3); for (const n of [...thread, hook]) n.hidden = s.enter < 1;
    /* 点进某一章时动一小会儿 */
    if (st.ch !== (s.chapter || "")) { st.ch = s.chapter || ""; st.t = 0; } const on = !!st.ch && !s.reduced && st.t < 7; if (on) { st.t += s.dt; s.awake(); } const fade = on ? Math.min(1, st.t * 2, (7 - st.t) * 1.5) : 0;
    E.set(st.t, st.ch === "elec" ? fade : 0); law.on.pen.m = st.ch === "party" ? T(Math.sin(st.t * 4) * 0.22 * fade, 0, 0) : T(0, 0, 0); flags.forEach((q, i) => { q.f.m = mul(T(0.03, q.h, 0), RY((st.ch === "party" ? Math.sin(st.t * 4 - i) * 0.4 * fade : 0) - 0.1)); });
  };
  return { lever: L, update, lens: (s) => (s.jam === 0 || (s.gate(0) > 0 && !s.latched && s.pull <= JAM + 0.03) ? { at: { node: W.node, p: [CX - 0.35, CY + 0.42, ZM + 0.3] }, zoom: 2.2 } : null) };
};

const step = (id: string, a: number, b: number, focus: string[]) => ({ id, at: [a, b] as [number, number], focus });
export const model: PaperModel = {
  id: "FR", scene, page: { tint: ["#A9BBAA", "#DCC38F", "#C9A3A6"] },
  palette: palette({ stone: ["#F7EFDD", "#EBDFC6", "#CFC0A2", "#A39581", "#FFFBF1"], sageL: ["#C6D0C2", "#B3C0B0", "#8E9E8F", "#6B7A6E", "#F0F4EC"], zinc: ["#8296A0", "#687D88", "#4D606B", "#36454E", "#DDE7EA"] }),
  lever: { dur: 5, meet: 0, ready: ["assembly", "pm", "president"], runs: { main: {
    steps: [step("sign", 0.03, 0.3, ["assembly", "pm"]), step("wait", 0.3, 0.42, ["assembly", "pm"]), step("vote", 0.42, 0.97, ["assembly", "pm"])],
    gates: [{ at: JAM, by: "release", say: "wait", wait: 0.9, dur: 2.2, name: { zh: "等满 48 小时", en: "Let 48 hours pass" }, focus: ["assembly", "pm"] }],
    after: [{ id: "fall", from: 0.15, to: 1.5, focus: ["pm", "assembly"] }, { id: "letter", from: 1.6, to: 3.2, focus: ["president", "pm"] }, { id: "thread", from: 3.3, to: 6.1, focus: ["president", "pm"] }],
  } } },
  chapters: { exec: { turn: 8, lift: { attic: 0.35 } }, parl: { turn: 6, lift: { hall: 0.55, side: 0.9 } }, elec: { turn: 28 }, jud: { turn: -30, lift: { side: 0.9 } }, local: { turn: 44, lift: { roof: 0.7 } }, party: { turn: 10 } },
};
