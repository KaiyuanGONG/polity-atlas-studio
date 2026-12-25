/* 日本。一眼要看出的一点：两院各送来一块首相名牌，中间的口子一次只过得了一块。
   对不上，就要坐下来谈；谈不拢，众议院那块过去，参议院那块让到旁边的侧袋里，留着看得见。
   机关：一根螺杆，左右两半的螺纹反着，一转，两块名牌同时往中间走，齿尖顶着齿尖，谁也对不准口子。
   参议院的滑座多一根插销。协议会谈不拢，圆桌往众议院那边一斜，桌沿的拨片把插销挑起来，众议院的名牌才推得过去。
   全场不用红色：白纸上一个红圆就是国旗。 */
import {
  type Kit, type Paint, type Solid, type V2, type V3, COAT, D2R, FACE, Node, PT, R4, RX, RY, RZ, S, S3, T, aim, arcP, ball, box, card, clamp, columns, crowd, curtain, door, draw, easeBack, easeIn, easeInOut, frame, hamlet, hemicycle,
  ink, inv, lerp, lerp3, lever, moved, mul, ngon, paint, palette, prism, rod, roof, sector, skin, smooth, steps, strip, strut, thin, tree, turntable, words,
} from "../kit";
import { type Built, type PaperData, type PaperModel, type Show } from "../play/types";

/* ───────── 尺寸 ─────────
   下面的坐标都按全景时看到的左右（x）前后（z）写，放在一个转了 27° 的节点 A 里。
   螺杆、滑座、名牌都在 z = ZR 附近横着走；口子在它们背后的墙上，正中，一块名牌宽。
   XJ：两块名牌齿尖相碰时，各自的中心离正中多远。推过去以后众议院的在 0，参议院的在 2·XJ，正好是侧袋。 */
const HW = 0.9, PH = 2, TT = 0.17, XJ = HW + TT, X0 = 5, ZR = -0.72, YR = 0.86, YS = 0.62, ZS = -0.46, PITCH = 0.62;
const WX = 3.2, OX = 1.12, WZ0 = -1.52, WZ1 = -1.05, WT = 3.52, OT = YR + PH + 0.1;
const TZ = 1.6, TR0 = 1.48, YT = 0.95, RS = 2.22, RP = 2.98, DA = 50, TIP = 9;
const EM: V2 = [-0.7, -8.55], EZ = 0.95, PM: V2 = [3.8, -6.45], CAB: V2 = [6.95, -6.1], OUT: V3 = [1.1, 1.02, EM[1] + EZ + 0.42], HOOK: V3 = [PM[0] - 0.46, 1.62, PM[1] + 1.06];
const CL: V2 = [-6.85, -1.35], CR: V2 = [6.35, -1.45], TURN = 62;
/* 协议会的成案要出席委员三分之二赞成（国会法第 92 条，JP-25） */
const NEED = 2 / 3, REACH = 0.52;
const WARM = "#D9A25C", COOL = "#4F6076", MUTE = "#B4AFA3", { ln, pl, rf, fillP, dot, ring, speck, rule, head, shadeOf } = paint;
const bare = (M: Solid) => skin(M, PT.bare), dist = (a: V3, b: V3) => Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
/** 一根方料，从 a 到 b */
const beam = (a: V3, b: V3, w: number, h: number, m: string) => thin(moved(box(-w / 2, w / 2, -h / 2, h / 2, 0, dist(a, b), m), aim(a, b, 1)));
/** 糊纸的木格 */
const paper = (M: Solid, faces: number[], nx: number, ny: number, a = 0.1, k = 0.9) => { for (const i of faces) curtain(M.f[i], nx, ny, { a, b: a, t: a, plain: true, k }); return M; };

/* ───────── 台面：一块块席子，横两张竖两张地铺 ───────── */
const ground = (k: Kit) => turntable(k, {
  m: "mat", rim: "mat", band: COOL, marks: [{ c: COOL, shape: "bar" }, { c: "#7F9076", shape: "arch" }, { c: WARM, shape: "bar" }, { c: "#8F88A3", shape: "arch" }],
  draw: (x) => {
    x.save(); x.beginPath(); x.arc(0, 0, 10.28, 0, 7); x.clip(); x.rotate(-FACE * D2R); const u = 1.56;
    for (let i = -4; i < 4; i++) for (let j = -4; j < 4; j++) for (const h of [0, 1]) {
      const v = (i + j) & 1, X = i * 2 * u + (v ? h * u : 0), Y = j * 2 * u + (v ? 0 : h * u), w = v ? u : 2 * u, d = v ? 2 * u : u; rf(x, (i * 3 + j + h) & 1 ? "#7F9076" : "#F4EFE3", 0.13, X, Y, w, d);
      for (let q = 0.11; q < u; q += 0.11) v ? ln(x, [X + q, Y], [X + q, Y + d], 0.01, 0.13) : ln(x, [X, Y + q], [X + w, Y + q], 0.01, 0.13);
      for (const e of [0, u - 0.09]) v ? rf(x, COOL, 0.34, X + e, Y, 0.09, d) : rf(x, COOL, 0.34, X, Y + e, w, 0.09); pl(x, R4(X, Y, w, d), 0.02, 0.4);
    }
    x.restore();
  },
});

/* ───────── 小纸人：两张花纹，0 还没投，1 投了（亮起来，手里有一张纸） ───────── */
const PAWN: V2[] = [[-0.28, 0], [0.28, 0], [0.21, 0.48], [0.12, 0.5], ...arcP(0, 0.66, 0.17, 0.17, -40, 220, 12), [-0.12, 0.5], [-0.21, 0.48]];
const pawnP: Paint = (x, w, h, P, _r, o) => {
  const c = w / 2, Y = (v: number) => h - v, col = o.c as string, on = o.on as number; fillP(x, P, col); fillP(x, [[c, Y(0.5)], [c + 0.21, Y(0.48)], [c + 0.28, h], [c, h]], shadeOf(col, 0.34), 0.7); head(x, c, Y(0.66), 0.17, o.k as number, !!o.b);
  if (on && !o.b) { rf(x, "#FFFDF6", 1, c - 0.14, Y(0.4), 0.28, 0.25); for (const v of [0.33, 0.26]) ln(x, [c - 0.09, Y(v)], [c + 0.09, Y(v)], 0.03, 0.8); } pl(x, P, 0.026, 0.55);
};
const pawns = new Map<string, Solid>();
const pawn = (off: string, on: string, k: number) => {
  const io = { den: 1.2, grain: 0.4 }, M = card(PAWN, "white", [pawnP, { c: off, k, on: 0 }, io], [pawnP, { c: off, k, on: 0, b: 1 }, io], 0.05); M.f.length = 2; M.line = false;
  [0, 1].forEach((b) => { const f = M.f[b], base = f.ink!; ink(f, pawnP, { c: on, k, on: 1, b }, io); f.skins = [f.ink!]; f.ink = base; }); return M;
};
const pawnOf = (off: string, on: string, k: number) => { const id = off + on + k; let M = pawns.get(id); if (!M) pawns.set(id, (M = pawn(off, on, k))); return M; };

/* ───────── 两院：一样的木架长厅，朝人那面屋顶的纸卷到外头，露出椽子和席位。大小按席数走 ───────── */
/** 矮墙上写席数，旁边画“一个纸人等于几席” */
const seatsP: Paint = (x, w, h, P, r, o) => {
  speck(x, r, w, h); const y = h / 2, n = o.n as number; words(x, o.t as string, w / 2, y, 0.42, 0.95, { c: "#2A3040" });
  const q = w * 0.755; fillP(x, [[q - 0.11, y + 0.17], [q + 0.11, y + 0.17], [q + 0.08, y - 0.02], [q - 0.08, y - 0.02]], o.c as string); dot(x, q, y - 0.09, 0.075, o.c as string); for (const v of [-0.04, 0.04]) ln(x, [q + 0.18, y + v], [q + 0.32, y + v], 0.03, 0.8);
  for (let i = 0; i < n; i++) { const X = q + 0.4 + i * 0.13; rf(x, o.c as string, 1, X, y - 0.05, 0.085, 0.15); ln(x, [X + 0.01, y - 0.14], [X + 0.01, y + 0.1], 0.026, 0.85); } rule(x, P, 0.05, 0.024, 0.5);
};
interface House { org: string; seats: number; w: number; d: number; h: number; near: 1 | -1; rows: number; r0: number; r1: number; on: string; at: V2; turn: number; face: number }
const chamber = (k: Kit, o: House) => {
  const p = k.part(o.org), B = 0.42, hw = o.w / 2, hd = o.d / 2, H = B + o.h, R = 0.72, v = 0.34, n = o.near, X = n * hw, a = Math.atan2(R, hw), L = (hw + v) / Math.cos(a);
  p.fold(skin(box(-hw - 0.26, hw + 0.26, 0, B, -hd - 0.26, hd + 0.26, "card", { cap: "white" }), PT.stone, PT.floor, { s: 0.21 }));
  /* 两面高墙是糊纸的木格，夜里透光；朝人这面只有矮墙，朝中间那面敞着 */
  const cols = Math.round(o.d / 0.62), colw = Math.round(o.w / 0.62); p.fold(skin(paper(box(-X - 0.05, -X + 0.05, B, H, -hd, hd, "white"), [2, 4], cols, 5), PT.bare)); p.fold(skin(paper(box(-hw, hw, B, H, -hd - 0.05, -hd + 0.05, "white"), [1, 3], colw, 5), PT.bare));
  const low = box(X - 0.06, X + 0.06, B, B + 0.56, -hd + 0.08, hd - 0.08, "white"), t = k.t(String(o.seats), String(o.seats)); ink(low.f[n > 0 ? 2 : 4], seatsP, { t, n: 5, c: o.on }, { den: 1.5 }); p.fold(skin(low, PT.band, PT.bare, { n: 3 }));
  const post = (x: number, z: number) => bare(box(x - 0.07, x + 0.07, B, H, z - 0.07, z + 0.07, "wood")); p.put([-hd, -hd / 3, hd / 3, hd].map((z) => post(X, z))); p.put([post(-X, hd), post(-X * 0.5, hd), post(X * 0.5, hd)]);
  /* 屋架：六榀椽子，一根脊，两根檐枋，两根檩；最外一间还盖着纸，卷起来的纸筒停在边上 */
  const up = p.lift("frame", 2.1), Y = H + R, zs = Array.from({ length: 6 }, (_, i) => lerp(-hd - 0.24, hd + 0.24, i / 5)), at = (s: number, u: number, z: number, y = 0): V3 => [s * (hw + v) * u, Y - Math.tan(a) * (hw + v) * u + y, z], z1 = hd + 0.36, zc = zs[1] + 0.12;
  p.put([...zs.flatMap((z) => [beam(at(1, 0, z), at(1, 1, z), 0.09, 0.13, "wood"), beam(at(-1, 0, z), at(-1, 1, z), 0.09, 0.13, "wood")]), beam([0, Y + 0.03, -hd - 0.36], [0, Y + 0.03, z1], 0.14, 0.18, "wood"), ...[1, -1].flatMap((s) => [beam([s * hw, H, -hd - 0.3], [s * hw, H, hd + 0.3], 0.13, 0.17, "wood"), beam(at(s, 0.5, -hd - 0.3, 0.07), at(s, 0.5, hd + 0.3, 0.07), 0.07, 0.08, "wood")])], { to: up, base: [0, H, 0] });
  const slab = (s: number, z0: number, z2: number) => { const M = moved(s > 0 ? box(0, L, 0.1, 0.17, z0, z2, "navy") : box(-L, 0, 0.1, 0.17, z0, z2, "navy"), mul(T(0, Y, 0), RZ(-s * a))); return skin(M, PT.bare, PT.seam); };
  p.put([slab(-n, -hd - 0.36, z1), slab(n, -hd - 0.36, zc)], { to: up, base: [0, H, 0] }); const roll = rod(at(n, -0.02, zc + 0.16, 0.24), at(n, 1.04, zc + 0.16, 0.24), 0.46, "navy", 12); [0, 1].forEach((i) => ink(roll.f[i], rollP)); p.put(roll, { to: up, how: "grow" });
  /* 席位：一个纸人算五席 */
  const C = hemicycle(k, { seats: o.seats, limit: Math.ceil(o.seats / 5), rows: o.rows, r0: o.r0, r1: o.r1, arc: 178, tilt: 0.1 }), q = (hd - o.r1 * 1) * 0.5 + 0.05; C.node.m = T(0, B, q + 0.28); p.node.add(C.node); p.rises.push(...C.rises);
  C.list.forEach((s, i) => { s.node.pieces.length = 0; s.node.put(pawnOf(MUTE, o.on, i % 6)); const m = s.m; s.m = mul(T(m[9], m[10], m[11]), RY((o.face - o.turn + ((i % 3) - 1) * 7) * D2R), S(0.6)); s.node.m = s.m; });
  p.top = up; p.label = [0, Y + 0.12, -hd * 0.8]; p.line = [0, Y + 0.2, 0]; k.place(p, { org: o.org, to: A(k), at: o.at, turn: o.turn }); const glow = { node: p.node, p: [0, 1.4, 0] as V3, r: 3.4, a: 0.05 }; k.glows.push(glow); return { C, glow, p };
};
const rollP: Paint = (x, w) => { const c = w / 2; dot(x, c, c, c, "#CBD4DE"); for (const q of [0.82, 0.56, 0.3]) ring(x, c, c, c * q, 0.03, COOL, 0.9); };
let AN: Node; const A = (_k: Kit) => AN;

/* ───────── 名牌：众议院的圆角、圆齿，参议院的斜角、尖齿。上面都写“首相”，没有名字 ───────── */
const TY = [0.5, 1.02, 1.54], TH = 0.15;
const ROUND: V2[] = [[-HW, 0], [HW, 0], ...TY.flatMap((y): V2[] => arcP(HW, y, TT, TH, -90, 90, 8)), [HW, PH - 0.42], ...arcP(HW - 0.42, PH - 0.42, 0.42, 0.42, 8, 90, 7), ...arcP(-HW + 0.42, PH - 0.42, 0.42, 0.42, 90, 180, 7)];
const BEVEL: V2[] = [[HW, 0], [HW, PH - 0.42], [HW - 0.42, PH], [-HW + 0.42, PH], [-HW, PH - 0.42], ...[...TY].reverse().flatMap((y): V2[] => [[-HW, y + TH], [-HW - TT, y], [-HW, y - TH]]), [-HW, 0]];
const plateP: Paint = (x, w, h, P, r, o) => {
  const c = o.m as number, Y = (v: number) => h - v, q = (a: V2[]) => a.map(([p, v]): V2 => [c + p, Y(v)]), col = o.c as string, suit = o.s as string; fillP(x, P, col); fillP(x, q([[0, PH], [HW, PH], [HW, 0], [0, 0]]), shadeOf(col, 0.3), 0.22); speck(x, r, w, h, 0.5);
  if (o.b) { for (let i = 0; i < 4; i++) ln(x, [c - 0.6, Y(0.5 + i * 0.32)], [c + 0.6, Y(0.5 + i * 0.32)], 0.03, 0.3); pl(x, P, 0.04, 0.7); return; }
  const body: V2[] = [[-0.62, 0.72], [0.62, 0.72], ...arcP(0, 0.74, 0.62, 0.5, 0, 68, 7), ...arcP(0, 0.74, 0.62, 0.5, 112, 180, 7)]; fillP(x, q(body), suit); fillP(x, q([[0, 0.72], [0.62, 0.72], ...arcP(0, 0.74, 0.62, 0.5, 0, 90, 8)]), shadeOf(suit, 0.34), 0.7); pl(x, q(body), 0.028, 0.6);
  fillP(x, q([[-0.18, 1.22], [0.18, 1.22], [0, 0.78]]), "#FAF7EF"); ln(x, [c - 0.18, Y(1.22)], [c, Y(0.78)], 0.026, 0.6); ln(x, [c + 0.18, Y(1.22)], [c, Y(0.78)], 0.026, 0.6); head(x, c, Y(1.46), 0.31, o.k as number);
  rf(x, "#FBF8F0", 1, c - HW + 0.08, Y(0.74), 2 * HW - 0.16, 0.52); pl(x, R4(c - HW + 0.08, Y(0.74), 2 * HW - 0.16, 0.52), 0.03, 0.75); words(x, o.t as string, c, Y(0.48), 0.42, 1.44); pl(x, P, 0.045, 0.8);
};
const namePlate = (P: V2[], m: number, c: string, s: string, k: number, t: string) => card(P, "white", [plateP, { m, c, s, k, t }, { den: 1.5 }], [plateP, { m: 2 * HW + TT - m, c, s, k, t: "", b: 1 }], 0.1);

/* ───────── 螺杆 ───────── */
/** 左右旋相反的螺纹。hand -1 往右送，+1 往左送 */
const screw = (x0: number, x1: number, r: number, hand: number): Solid => {
  const N = 10, v: V3[] = [], f: Solid["f"] = [], n = Math.ceil((x1 - x0) / (PITCH / 2)); for (let j = -2; j <= n + 2; j++) for (let i = 0; i <= N; i++) { const t = (i / N) * Math.PI * 2; v.push([clamp(x0 + (j / 2 + (hand * i) / N) * PITCH, x0, x1), Math.cos(t) * r, Math.sin(t) * r]); }
  for (let j = 0; j < n + 4; j++) for (let i = 0; i < N; i++) { const q = [j, j + 1].flatMap((b, e) => (e ? [b * (N + 1) + i + 1, b * (N + 1) + i] : [b * (N + 1) + i, b * (N + 1) + i + 1])), p = q.map((e) => v[e]); if (Math.max(...p.map((e) => e[0])) - Math.min(...p.map((e) => e[0])) < 1e-3) continue; const t = ((i + 0.5) / N) * Math.PI * 2; f.push({ i: q, p, n: [0, Math.cos(t), Math.sin(t)], m: j % 2 ? "white" : "navy" }); }
  f.forEach((g) => { const a = g.p[0], b = g.p[1], c = g.p[2], u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], w = [c[0] - a[0], c[1] - a[1], c[2] - a[2]], y = u[2] * w[0] - u[0] * w[2], z = u[0] * w[1] - u[1] * w[0]; if (y * g.n[1] + z * g.n[2] < 0) { g.i.reverse(); g.p.reverse(); } });
  return { v, f, line: false };
};
const gearShape = (r: number, n: number): V2[] => Array.from({ length: n * 4 }, (_, i) => { const a = ((i + 0.5) / (n * 4)) * Math.PI * 2, q = i % 4 < 2 ? r : r * 0.82; return [Math.cos(a) * q, Math.sin(a) * q]; });
const gearP: Paint = (x, w, h, P, r) => { const c = w / 2; speck(x, r, w, h); ring(x, c, h / 2, c * 0.6, 0.03); for (let i = 0; i < 3; i++) { const a = (i / 3) * Math.PI; ln(x, [c - Math.cos(a) * c * 0.6, h / 2 - Math.sin(a) * c * 0.6], [c + Math.cos(a) * c * 0.6, h / 2 + Math.sin(a) * c * 0.6], 0.05, 0.7); } pl(x, P, 0.03, 0.7); };

const works = (k: Kit, t: string) => {
  const p = k.part("works"), z0 = ZR - 0.24, z1 = ZS + 0.26, bed = skin(box(-X0 - 0.9, X0 + 0.7, 0.3, 0.42, z0, z1, "wood"), PT.bare, PT.wood); p.put(bed); p.put([-5.6, -4.1, -2.7, 2.7, 4.1, 5.4].map((x) => bare(box(x - 0.09, x + 0.09, 0, 0.3, z0 + 0.06, z1 - 0.06, "wood"))));
  const L = p.joint("left", { how: "grow" }).sub("s", screw(-X0 - 0.8, -0.03, 0.12, -1)), R = p.joint("right", { how: "grow" }).sub("s", screw(0.03, X0 + 0.6, 0.12, 1));
  p.put([-X0 - 0.85, X0 + 0.62].map((x) => bare(box(x - 0.08, x + 0.08, 0.42, 0.86, ZS - 0.2, ZS + 0.2, "moss"))));
  /* 滑座套在螺杆上，名牌插在滑座里。参议院的滑座前面多一根插销 */
  const seat = (n: Node, m: string) => n.put(bare(box(-0.42, 0.42, YS - 0.18, YR - 0.02, ZR - 0.16, ZS + 0.2, m)), box(-0.36, 0.36, YR - 0.02, YR + 0.05, ZR - 0.16, ZR + 0.08, "ink"));
  const a = p.joint("a", { how: "drop", at: 0.84 }), b = p.joint("b", { how: "drop", at: 0.86 }), slots = [seat(a.sub("seat"), "apricot"), seat(b.sub("seat"), "navy")];
  const pin = slots[1].sub("pin", bare(box(-0.07, 0.07, YS - 0.1, YT + 0.12, ZS + 0.2, ZS + 0.32, "cream")), bare(box(-0.24, 0.24, YT + 0.12, YT + 0.22, ZS + 0.18, ZS + 0.36, "apricot")));
  const A1 = a.sub("plate", namePlate(ROUND, HW, WARM, "#5B6B80", 1, t)), B1 = b.sub("plate", namePlate(BEVEL, HW + TT, COOL, "#A99B8B", 3, t));
  k.place(p, { to: AN }); k.tie("works", p.node, "assembly", "senate", "committee", "lever"); for (const n of [A1, B1]) k.tie("plates", n, "assembly", "senate", "committee", "pm", "president", "lever");
  return { L, R, slots, A1, B1, pin };
};

/* ───────── 两院协议会：并牌口的墙，圆桌，两扇门 ───────── */
const gaugeP: Paint = (x, w, h, P, r, o) => { speck(x, r, w, h); const n = o.n as number; rf(x, "#20283A", 0.9, 0.1, h * 0.36, w - 0.2, h * 0.34); for (let i = 0; i <= n; i++) { const X = 0.1 + ((w - 0.2) * i) / n; ln(x, [X, h * 0.76], [X, h * 0.94], 0.03, 0.7); } rule(x, P, 0.03, 0.026, 0.5); };
const doorP: Paint = (x, w, h, P, r) => { speck(x, r, w, h); rf(x, "#F6EEDC", 1, 0.1, 0.1, w - 0.2, h - 0.42); for (let i = 1; i < 4; i++) ln(x, [0.1 + ((w - 0.2) * i) / 4, 0.1], [0.1 + ((w - 0.2) * i) / 4, h - 0.32], 0.035, 0.8, "#3E4A3C"); for (let i = 1; i < 4; i++) ln(x, [0.1, 0.1 + ((h - 0.42) * i) / 4], [w - 0.1, 0.1 + ((h - 0.42) * i) / 4], 0.03, 0.8, "#3E4A3C"); pl(x, R4(0.1, 0.1, w - 0.2, h - 0.42), 0.04, 0.8); pl(x, P, 0.04, 0.6); };
const tableP: Paint = (x, w, h, _P, r) => { const c = w / 2; speck(x, r, w, h); ring(x, c, c, c * 0.93, 0.03, COOL, 0.7); ring(x, c, c, c * 0.86, 0.018, COOL, 0.5); ln(x, [c, c * 0.2], [c, c * 1.8], 0.024, 0.45); };
const around = (deg: number, r: number): V2 => [Math.sin(deg * D2R) * r, TZ + Math.cos(deg * D2R) * r];

const committee = (k: Kit, d: PaperData) => {
  const p = k.part("committee"), y0 = 0.2, foot: V2[] = [[RP + 0.42, WZ0 - 0.12], [-RP - 0.42, WZ0 - 0.12], [-RP - 0.42, TZ - 0.9], ...Array.from({ length: 25 }, (_, i): V2 => around(lerp(-88, 88, i / 24), RP + 0.02)), [RP + 0.42, TZ - 0.9]]; p.put(skin(prism(foot, 0, y0, "moss", { cap: "white" }), PT.bare, PT.floor), { how: "grow", at: 0.05 });
  /* 墙：左右两块，中间留一块名牌宽的口子，上面一条横梁装着同意条 */
  for (const s of [-1, 1]) { const M = box(s < 0 ? -WX : OX, s < 0 ? -OX : WX, y0, OT, WZ0, WZ1, "moss"); p.fold(skin(M, PT.wood, PT.bare)); } p.put(bare(box(-OX, OX, y0, YR - 0.05, WZ0, WZ1, "moss", { cap: "white" })));
  const up = p.lift("lintel", 0.95), M = box(-WX, WX, OT, WT, WZ0, WZ1, "moss"), n = d.figures.delegates * 2; ink(M.f[1], gaugeP, { n }, { den: 1.2 }); p.fold(skin(M, PT.bare), { to: up });
  p.put([[-OX - 0.09, -OX], [OX, OX + 0.09]].map(([a, b]) => box(a, b, YR - 0.05, OT, WZ1, WZ1 + 0.05, "cream")), { name: "jamb" }); p.put(box(-OX - 0.09, OX + 0.09, OT, OT + 0.09, WZ1, WZ1 + 0.05, "cream"), { to: up });
  const gw = 2 * WX - 0.2, gy = lerp(OT, WT, 0.47), fill = p.joint("fill", { to: up, how: "grow", base: [-gw / 2, gy, WZ1] }), slide = p.joint("slide", { to: up, how: "grow", base: [-gw / 2, gy, WZ1] }); fill.put(box(0, gw, gy - 0.085, gy + 0.085, WZ1, WZ1 + 0.04, "apricot")); slide.put(bare(box(-0.07, 0.07, OT + 0.05, WT + 0.06, WZ1, WZ1 + 0.13, "white")));
  /* 三分之二的刻线：一根竖签，上头一面小三角 */
  const gx = -gw / 2 + gw * NEED; p.put([thin(box(gx - 0.035, gx + 0.035, OT + 0.02, WT + 0.62, WZ1 + 0.02, WZ1 + 0.08, "ink")), card([[gx, WT + 0.62], [gx + 0.5, WT + 0.46], [gx, WT + 0.3]], "cream", [PT.bare], undefined, 0.03)].map((q, i) => (i ? moved(q, T(0, 0, WZ1 + 0.09)) : q)), { to: up, how: "grow", base: [gx, WT, WZ1] });
  /* 侧袋：让到旁边的名牌站在这里 */
  p.put([bare(box(2 * XJ - 0.95, 2 * XJ + 1.02, 0.42, 0.8, ZS + 0.4, ZS + 0.48, "cream")), bare(box(2 * XJ + 0.96, 2 * XJ + 1.04, 0.42, 1.5, ZR - 0.24, ZS + 0.48, "cream"))]);
  /* 圆桌：桌面能斜。右后沿伸出一片拨片，托在插销的横头底下 */
  p.put(skin(prism(ngon(0, TZ, 0.62, 16), y0, YT - 0.2, "moss", { top: ngon(0, TZ, 0.24, 16) }), PT.bare)); const top = p.joint("top", { how: "grow", base: [0, YT, TZ] }), plank = prism(ngon(0, 0, TR0, 36), -0.14, 0, "moss", { cap: "cream" }); plank.line = false; ink(plank.f[37], tableP, {}, { den: 1.2 }); const tab = top.sub("tab", bare(plank), bare(box(XJ - 0.05, XJ + 0.05, 0.02, 0.09, ZS + 0.2 - TZ, -0.9, "apricot")));
  const chips = [-1, 1].map((s) => { const c = tab.sub("chip", card(s < 0 ? [...arcP(0.17, 0.4, 0.1, 0.1, 0, 90, 4), ...arcP(-0.17, 0.4, 0.1, 0.1, 90, 180, 4), [-0.27, 0], [0.27, 0]] : [[0.27, 0], [0.27, 0.38], [0.15, 0.5], [-0.15, 0.5], [-0.27, 0.38], [-0.27, 0]], s < 0 ? "apricot" : "navy", [PT.bare], undefined, 0.04)); return c; });
  /* 一圈矮木格，左右各一扇门 */
  const rail = (a: number, b: number) => { const q = sector(RP - 0.06, a, b, Math.max(2, Math.round((b - a) / 10)), RP - 0.14).map(([x, z]): V2 => [x, z + TZ]), F = prism(q, y0, y0 + 0.36, "wood"); F.line = false; return skin(F, PT.band, PT.bare, { n: 3 }); }; p.put([rail(-DA + 13, DA - 13), rail(DA + 13, 100), rail(-100, -DA - 13)]);
  const dw = 1.3, dh = 1.28, doors = [-1, 1].map((s) => { const [x, z] = around(s * (DA - 13), RP - 0.1), h = p.joint("door" + s, { how: "pop", at: 0.8, base: [x, y0, z] }), leaf = h.sub("leaf", card(s > 0 ? R4(0, 0.05, dw, dh) : R4(-dw, 0.05, dw, dh), "moss", [doorP, {}, { den: 1.2 }], undefined, 0.08), ball([s * (dw - 0.15), 0.62, 0.06], 0.09, "apricot", 10, 6)); return { s, x, z, leaf, base: s * DA }; });
  p.put([-1, 1].flatMap((s) => [DA - 13, DA + 13].map((a) => { const [x, z] = around(s * a, RP - 0.1); return bare(prism(ngon(x, z, 0.09, 6), y0, y0 + 1.5, "wood")); })));
  /* 委员：每院十名，从本院门口走进来坐下 */
  const men = [-1, 1].map((s) => Array.from({ length: d.figures.delegates }, (_, i) => { const q = p.joint("m" + s + i); q.put(pawnOf(s < 0 ? WARM : "#6E86A0", s < 0 ? WARM : "#6E86A0", (i * 5 + (s > 0 ? 3 : 0)) % 6)); q.hidden = true; return { n: q, s, i, seat: s * lerp(122, 13, (i + 0.5) / d.figures.delegates) }; })).flat();
  p.label = [-WX + 0.3, WT, WZ1]; p.line = [0, WT + 0.2, WZ1]; p.top = up; k.place(p, { org: "committee", to: AN }); const glow = { node: p.node, p: [0, 1.6, TZ] as V3, r: 3, a: 0.05 }, slot = { node: p.node, p: [0, 1.8, WZ1] as V3, r: 1.9, a: 0.2 }; k.glows.push(glow, slot);
  /* 一名委员走到哪：本院门口 → 协议会门外 → 门里 → 沿桌边走到座位 */
  const path = (s: number, seat: number, u: number): V3 => { const a: V2 = [s * 4.9, 0.7], b = around(s * DA, RP + 0.95), c = around(s * DA, RS), L1 = Math.hypot(b[0] - a[0], b[1] - a[1]), L2 = RP + 0.95 - RS, L3 = (Math.abs(seat - s * DA) * D2R) * RS, t = u * (L1 + L2 + L3); if (t < L1) return [lerp(a[0], b[0], t / L1), 0.02, lerp(a[1], b[1], t / L1)]; if (t < L1 + L2) { const e = (t - L1) / L2; return [lerp(b[0], c[0], e), e > 0.5 ? y0 : 0.02, lerp(b[1], c[1], e)]; } const [x, z] = around(lerp(s * DA, seat, L3 ? (t - L1 - L2) / L3 : 1), RS); return [x, y0, z]; };
  return {
    p, up, glow, doors, men, gw,
    /** open 门开几成；walk 人走了几成；vote 同意条到哪（0…1，三分之二是刻线）；tip 桌子斜几成 */
    set(open: number, walk: number, vote: number, tip: number) {
      for (const q of doors) q.leaf.m = mul(T(q.x, 0.2, q.z), RY((q.base + q.s * 105 * open) * D2R)); top.m = mul(T(0, YT, TZ), RZ(TIP * D2R * tip));
      fill.m = S3(Math.max(1e-3, vote), 1, 1); fill.m[9] = -gw / 2; slide.m = T(-gw / 2 + gw * vote, 0, 0);
      for (const q of men) { const u = clamp(walk * 1.6 - q.i * 0.066); q.n.hidden = u <= 0; if (u <= 0) continue; const w = path(q.s, q.seat, u), hop = u < 1 ? Math.abs(Math.sin(u * 26 + q.i)) * 0.07 : 0; q.n.m = mul(T(w[0], w[1] + hop, w[2]), RY(-q.s * 12 * D2R), S(0.98 * Math.min(1, u * 14))); }
      chips.forEach((c, i) => { const s = i ? 1 : -1, e = easeInOut(inv(0.75, 1, walk)); c.hidden = e <= 0; c.m = mul(T(s * lerp(1.1, 0.42, e), 0.05, 0.42), RX(-Math.PI / 2), S(1.15 * Math.max(0.01, e))); });
    },
  };
};

/* ───────── 天皇的长屋：低、平、安静。一个进件口，一个出件口，没有拉杆，没有转轮 ───────── */
const portP = (f: Solid["f"][0], x: number, w: number, y: number, h: number, on: boolean) => { const q = frame(f); if (on) (f.lit ||= []).push({ P: R4(x - w / 2, q.h - y - h, w, h), k: 1 }); return draw(f, `port${[x, w, y, h, on]}`, (c) => { if (!on) rf(c, "#2B3341", 0.92, x - w / 2, q.h - y - h, w, h); pl(c, R4(x - w / 2, q.h - y - h, w, h), 0.07, 0.5, "#FFFFFF"); pl(c, R4(x - w / 2, q.h - y - h, w, h), 0.04, 0.85); }); };
const emperor = (k: Kit) => {
  const w = 5, d2 = EZ, p = k.part("emperor"), h = 1.42, b = 0.3, M = box(-w / 2, w / 2, b, b + h, -d2, d2, "white"), f = M.f[1], cx = w / 2;
  p.fold(skin(box(-w / 2 - 0.4, w / 2 + 0.4, 0, b, -d2 - 0.3, d2 + 0.62, "card", { cap: "white" }), PT.bare, PT.floor)); portP(f, cx - EM[0], 1.16, 0.52, 0.72, true); portP(f, cx + OUT[0] - EM[0], 1.0, 0.52, 0.62, false);
  draw(f, "shut", (x) => { for (const X of [0.62, 1.42]) { rf(x, "#8F88A3", 0.4, X - 0.26, 0.4, 0.52, 0.5); pl(x, R4(X - 0.26, 0.4, 0.52, 0.5), 0.035, 0.7); for (let i = 1; i < 4; i++) ln(x, [X - 0.26 + i * 0.13, 0.4], [X - 0.26 + i * 0.13, 0.9], 0.022, 0.6); } }); strip(f, 0, 0.14); p.fold(skin(M, PT.bare, PT.floor));
  const up = p.lift("roof", 0.95), R = roof("hip", w, 2 * d2, b + h, { h: 0.52, m: "wisteria", trim: "white", over: 0.44 }); p.fold(R[0], { to: up }); p.put(R[1], { to: up });
  /* 出件口前一张小案，任命状在这里盖印 */
  const ox = OUT[0] - EM[0]; p.put(bare(box(ox - 0.68, ox + 1.05, b, OUT[1] - 0.12, d2 + 0.05, d2 + 0.62, "wisteria", { cap: "cream" }))); const seal = p.joint("seal", { how: "drop" }); seal.put(prism(ngon(0, 0, 0.25, 18), 0, 0.12, "navy"), prism(ngon(0, 0, 0.1, 10), 0.12, 0.52, "wood"), ball([0, 0.6, 0], 0.16, "wood", 12, 8));
  p.top = up; p.label = [-w / 2 + 0.6, b + h + 0.3, d2]; p.line = [-0.6, b + h + 0.8, 0]; k.place(p, { org: "president", to: AN, at: EM }); k.glows.push({ node: p.node, p: [-EM[0], 1.1, d2], r: 1.5, a: 0.3 }); return { seal, up, ox, d2 };
};
/** 上坡的斜道：从口子背后一直到进件口 */
const ramp = (k: Kit) => { const p = k.part("ramp"), a: V3 = [0, YR - 0.12, WZ0], b: V3 = [0, 0.78, EM[1] + EZ], w = 1.24; p.put([skin(moved(box(-w / 2, w / 2, -0.05, 0.05, 0, dist(a, b), "white"), aim(a, b, 1)), PT.bare, PT.band, { n: 14 }), ...[-1, 1].map((s) => beam([s * w * 0.5, a[1] + 0.1, a[2]], [s * w * 0.5, b[1] + 0.1, b[2]], 0.08, 0.22, "wisteria"))], { how: "grow" }); p.put([0.2, 0.5, 0.8].flatMap((t) => [-0.5, 0.5].map((x) => { const q = lerp3(a, b, t); return bare(box(x - 0.06, x + 0.06, 0, q[1] - 0.05, q[2] - 0.06, q[2] + 0.06, "wood")); }))); k.place(p, { to: AN }); k.tie("ramp", p.node, "president", "committee", "pm", "lever"); return (t: number): V3 => lerp3([0, a[1] + 0.06, a[2]], [0, b[1] + 0.06, b[2]], t); };

/* ───────── 首相的小楼和内阁的长桌 ───────── */
const premier = (k: Kit) => {
  const p = k.part("pm"), w = 2.9, d2 = 0.95, b = 0.8, h = 3.25, M = box(-w / 2, w / 2, b, b + h, -d2, d2, "white"); p.fold(skin(box(-w / 2 - 0.3, w / 2 + 0.3, 0, b, -d2 - 0.2, d2 + 0.7, "card", { cap: "white" }), PT.stone, PT.floor, { s: 0.22 }));
  for (const i of [2, 3, 4]) curtain(M.f[i], 3, 5, { a: 0.24, b: 0.4, t: 0.3, plain: true, k: 0.4 }); door(M.f[1], 1, 1.7, { c: "#5C6B7E" }); strip(M.f[1], h - 0.98, 0.1); p.fold(skin(M, PT.wall, PT.floor));
  /* 楼上那排窗有两张，暗的和亮的 */
  const win = (on: boolean) => { const W = box(-w / 2 + 0.2, w / 2 - 0.2, b + h - 0.8, b + h - 0.2, d2, d2 + 0.05, "white"); curtain(W.f[1], 7, 2, { a: 0.06, b: 0.06, t: 0.06, plain: true, k: on ? 1 : 0.12 }); return skin(W, PT.bare); }, dark = p.joint("dark", { how: "pop", at: 0.7 }), lit = p.joint("lit", { how: "pop", at: 0.7 }); dark.put(win(false)); lit.put(win(true)); lit.hidden = true;
  const up = p.lift("roof", 0.95), R = roof("hip", w, 2 * d2, b + h, { h: 0.62, m: "navy", trim: "white", over: 0.36 }); p.fold(R[0], { to: up }); p.put(R[1], { to: up });
  p.put([rod([HOOK[0] - PM[0], HOOK[1] + 1.62, d2], [HOOK[0] - PM[0], HOOK[1] + 1.62, d2 + 0.3], 0.07, "ink"), ball([HOOK[0] - PM[0], HOOK[1] + 1.66, d2 + 0.3], 0.08, "apricot", 10, 6)], { how: "drop", name: "hook" }); p.top = up; p.label = [w / 2 - 0.2, b + h + 0.4, d2]; p.line = [0, b + h + 0.9, 0]; k.place(p, { org: "pm", to: AN, at: PM }); const glow = { node: p.node, p: [0, 2, d2 + 0.2] as V3, r: 2.6, a: 0 }; k.glows.push(glow); return { dark, lit, glow, up };
};
const cabinet = (k: Kit) => {
  const p = k.part("cabinet"), w = 2.9, d2 = 0.85, b = 0.95, h = 1.25, P = "white"; p.fold(skin(box(-w / 2 - 0.15, w / 2 + 0.15, 0, b, -d2 - 0.15, d2 + 0.2, "card", { cap: "white" }), PT.stone, PT.wood, { s: 0.3 })); p.fold(skin(paper(box(-w / 2, w / 2, b, b + h, -d2 - 0.04, -d2 + 0.04, P), [1, 3], 8, 3), PT.bare)); p.fold(skin(paper(box(w / 2 - 0.08, w / 2, b, b + h, -d2, d2, P), [2, 4], 4, 3), PT.bare));
  p.put([-w / 2 + 0.06, -w * 0.17, w * 0.17, w / 2 - 0.06].map((x) => bare(box(x - 0.055, x + 0.055, b, b + h, d2 - 0.055, d2 + 0.055, "wood")))); p.put([skin(box(-w / 2 + 0.35, w / 2 - 0.35, b + 0.36, b + 0.46, -0.02, 0.42, "wood"), PT.wood), bare(box(-w / 2 + 0.6, w / 2 - 0.6, b, b + 0.36, 0.1, 0.3, "wood"))]);
  Array.from({ length: 6 }, (_, i) => { const n = p.joint("c" + i, { how: "pop" }); n.put(pawnOf("#8D93A3", WARM, (i * 2 + 1) % 6)); n.m = mul(T(-w / 2 + 0.55 + (i * (w - 1.1)) / 5, b + 0.05, -0.36), S(1.05)); });
  const up = p.lift("roof", 0.95), R = roof("shed", w, 2 * d2, b + h, { h: 0.42, m: "navy", trim: "white", over: 0.24 }); p.fold(R[0], { to: up }); p.put(R[1], { to: up }); /* 通到首相楼的廊子 */
  p.put([skin(box(-w / 2 - 0.62, -w / 2 - 0.1, 0, b, -0.5, 0.3, "card", { cap: "white" }), PT.bare), bare(box(-w / 2 - 0.62, -w / 2 - 0.1, b + 0.92, b + 1.02, -0.6, 0.4, "navy"))]);
  p.top = up; p.label = [w / 2 - 0.3, b + h + 0.42, -d2 + 0.1]; p.line = [0, b + h + 0.6, 0]; k.place(p, { org: "cabinet", to: AN, at: CAB }); k.glows.push({ node: p.node, p: [0, b + 0.7, 0.4], r: 1.7, a: 0.2 });
};

/* ───────── 最高法院：台阶，四根方柱的门廊，后面一方一方错开的石墙 ───────── */
const court = (k: Kit) => {
  const p = k.part("court"), b = 0.5, slit: Paint = (x, w, h, P, r) => { PT.stone(x, w, h, P, r, { s: 0.42 }); }, B = (x0: number, x1: number, y1: number, z0: number, z1: number, n: number) => { const M = box(x0, x1, b, y1, z0, z1, "white", { cap: "wisteria" }); for (const i of [1, 2, 3, 4]) curtain(M.f[i], i % 2 ? n : 2, 1, { a: 0.3, b: 0.7, t: 0.55, plain: true, k: 0.6 }); return skin(M, slit, PT.floor); };
  p.fold(skin(box(-1.6, 1.6, 0, b, -1.05, 1.15, "card", { cap: "white" }), PT.stone, PT.floor, { s: 0.25 })); p.put(steps(1.9, b, 1.75, 1.15, "white")); const a = p.lift("side", 0.9), c = p.lift("side", 1.5); p.fold(B(-1.4, 0.1, 3.7, -0.9, 0.35, 3), { to: a }); p.fold(B(0.18, 1.4, 2.95, -0.9, 0.35, 2), { to: c });
  p.put(columns(-1.2, 1.2, 0.85, 4, b, 2.1, 0.12, "white")); const up = p.lift("side", 0.6); p.fold(skin(box(-1.5, 1.5, 2.1, 2.42, 0.35, 1.12, "wisteria"), PT.band, PT.floor, { n: 3 }), { to: up }); p.top = a; p.label = [-1.1, 3.6, 0.35]; p.line = [-0.6, 3.9, 0]; k.place(p, { org: "council", to: AN, at: [-5.45, -7.55], turn: 18 }); k.glows.push({ node: p.node, p: [0, 1.4, 0.8], r: 2, a: 0.18 });
};

/* ───────── 选民、两只票箱、两条滑槽、小屋、修宪的门 ───────── */
const oneP: Paint = (x, w, h, P, r) => { speck(x, r, w, h); const c = w / 2, y = h * 0.56; rf(x, "#F8F5ED", 1, c - 0.24, h * 0.18, 0.48, h * 0.62); pl(x, R4(c - 0.24, h * 0.18, 0.48, h * 0.62), 0.03, 0.7); dot(x, c, y - 0.13, 0.075, COOL); fillP(x, [[c - 0.13, y + 0.16], [c + 0.13, y + 0.16], [c + 0.09, y - 0.03], [c - 0.09, y - 0.03]], COOL); rule(x, P, 0.05, 0.028, 0.6); };
const listP: Paint = (x, w, h, P, r) => { speck(x, r, w, h); const c = w / 2; rf(x, "#F8F5ED", 1, c - 0.32, h * 0.18, 0.64, h * 0.62); pl(x, R4(c - 0.32, h * 0.18, 0.64, h * 0.62), 0.03, 0.7); for (let i = 0; i < 4; i++) { const y = h * 0.28 + i * h * 0.13; rf(x, COOL, 1, c - 0.24, y - 0.025, 0.06, 0.06); ln(x, [c - 0.12, y], [c + 0.24, y], 0.034, 0.75); } rule(x, P, 0.05, 0.028, 0.6); };
const slipP: Paint = (x, w, h, P, _r, o) => { if (o.one) { dot(x, w / 2, h * 0.36, h * 0.13, COOL); rf(x, COOL, 1, w * 0.36, h * 0.52, w * 0.28, h * 0.22); } else for (const v of [0.26, 0.44, 0.62, 0.8]) ln(x, [w * 0.2, h * v], [w * 0.8, h * v], h * 0.06, 0.7); pl(x, P, 0.02, 0.6); };
const voters = (k: Kit) => {
  const P: V2[] = [[-37, 10.1], [-32, 9.5], [-28, 10.3], [-23, 9.6], [-18.5, 10.25], [-14, 9.55], [-9.5, 10.2], [-5, 9.5], [-0.5, 10.15], [3.5, 9.5]].map(([a, r]): V2 => [Math.sin(a * D2R) * r, Math.cos(a * D2R) * r]), c = crowd(k, P, { s: 0.58, turn: 0, coats: ["#A599B9", "#8399AB", "#96A89A", "#C9AA6E", "#7C8AA0", "#ADACAA", COAT[6]] }); c.label = [P[7][0], 1.35, P[7][1]]; c.line = [P[5][0], 1.6, P[5][1]]; k.place(c, { org: "voters", to: AN });
  const f = k.part("funnel"), ends: [V3, V3, number][] = [[[-2.75, 0.92, 6.5], [-6.3, 0.5, 2.62], 0.52], [[-3.95, 0.92, 6.35], [-7.34, 0.5, 2.28], 0.98]];
  ends.forEach(([a, b, w], i) => { const dx = b[0] - a[0], dz = b[2] - a[2], L = Math.hypot(dx, dz), nx = -dz / L, nz = dx / L, off = (s: number, y: number, p: V3): V3 => [p[0] + nx * s, p[1] + y, p[2] + nz * s]; f.put([skin(moved(box(-w / 2, w / 2, -0.05, 0.02, 0, dist(a, b), "white"), aim(a, b, 1)), PT.bare), ...[-1, 1].map((s) => beam(off((s * w) / 2, 0.07, a), off((s * w) / 2, 0.07, b), 0.07, 0.2, i ? "moss" : "navy")), ...[0.16, 0.5, 0.84].map((t) => { const q = lerp3(a, b, t); return bare(box(q[0] - 0.06, q[0] + 0.06, 0, q[1] - 0.04, q[2] - 0.06, q[2] + 0.06, "wood")); })], { how: "grow" });
    const bx = a[0] + 0.32, bz = a[2] + 0.55, M = box(bx - 0.5, bx + 0.5, 0, 0.95, bz - 0.42, bz + 0.42, i ? "moss" : "navy"); ink(M.f[1], i ? listP : oneP, {}, { den: 1.3 }); ink(M.f[5], PT.slot); f.fold(bare(M)); });
  const slips = [0, 1, 2, 3, 4, 5].map((i) => { const n = f.joint("slip" + i); n.put(card(R4(-0.17, 0, 0.34, 0.42), "white", [slipP, { one: i % 2 ? 0 : 1 }], undefined, 0.02)); n.hidden = true; return { n, i, e: ends[i % 2] }; }); f.label = [-4.6, 0.9, 4.75]; f.line = [-4.9, 1.1, 4.3]; k.place(f, { org: "funnel", to: AN }); return { slips, P };
};
const boltP: Paint = (x, w, h, P, r) => { speck(x, r, w, h); PT.wood(x, w, h, P, r, {}); };
const revision = (k: Kit) => {
  const p = k.part("revision"), w = 1.15, h = 1.6; p.fold(skin(box(-w - 0.3, w + 0.3, 0, 0.18, -0.4, 0.55, "card", { cap: "white" }), PT.bare)); for (const s of [-1, 1]) p.fold(skin(box(s < 0 ? -w - 0.12 : w - 0.34, s < 0 ? -w + 0.34 : w + 0.12, 0.18, h + 0.2, -0.24, 0.18, "wisteria"), PT.stone, PT.bare, { s: 0.26 })); p.fold(skin(box(-w - 0.12, w + 0.12, h + 0.2, h + 0.42, -0.24, 0.18, "wisteria", { cap: "white" }), PT.bare));
  const L = [-1, 1].map((s) => { const n = p.joint("leaf" + s, { how: "pop" }); n.put(card(s < 0 ? R4(0, 0, w - 0.35, h) : R4(-(w - 0.35), 0, w - 0.35, h), "wood", [boltP], undefined, 0.07)); return { n, s }; });
  /* 两道闩：上面是两院（一半杏黄一半藏青），下面是国民投票 */
  const up = p.joint("b0", { how: "grow" }), low = p.joint("b1", { how: "grow" }); up.put(bare(box(-0.62, 0, 1.18, 1.36, 0.2, 0.32, "apricot")), bare(box(0, 0.62, 1.18, 1.36, 0.2, 0.32, "navy"))); const B = box(-0.62, 0.62, 0.62, 0.82, 0.2, 0.32, "cream"); ink(B.f[1], crowdP); low.put(bare(B));
  p.label = [0.3, h + 0.42, 0.1]; p.line = [0, h + 0.7, 0]; const a = 19 * D2R; k.place(p, { org: "revision", to: AN, at: [Math.sin(a) * 9.2, Math.cos(a) * 9.2], turn: 10 }); const set = (u: number, v: number, o: number) => { up.m = T(u * 1.05, 0, 0); low.m = T(-v * 1.05, 0, 0); for (const q of L) q.n.m = mul(T(q.s * (w - 0.35), 0.18, 0.06), RY(-q.s * o * D2R)); }; set(0, 0, 0); return set;
};
const crowdP: Paint = (x, w, h, P, r) => { speck(x, r, w, h); for (let i = 0; i < 9; i++) { const X = w * (0.08 + i * 0.105); dot(x, X, h * 0.36, 0.035, COOL); fillP(x, [[X - 0.045, h * 0.84], [X + 0.045, h * 0.84], [X + 0.03, h * 0.5], [X - 0.03, h * 0.5]], COOL); } pl(x, P, 0.02, 0.6); };

/* ───────── 参议院门口的翻页历：一天一页，十页 ───────── */
const dayP: Paint = (x, w, h, P, r, o) => { fillP(x, P, "#FCFAF3"); speck(x, r, w, h, 0.5); rf(x, "#7F9076", 1, 0, 0, w, h * 0.2); for (const v of [0.25, 0.75]) dot(x, w * v, h * 0.1, 0.05, "#20283A"); words(x, o.t as string, w / 2, h * 0.6, h * 0.62, w * 0.8); pl(x, P, 0.03, 0.65); };
const calendar = (k: Kit, days: number) => {
  const p = k.part("days"), w = 0.98, h = 0.96, y = 1.72, face = (z = 0.03) => { const io = { den: 1.6 }, M = card(R4(-w / 2, -h, w, h), "white", [dayP, { t: k.t("1", "1") }, io], [PT.plain], z), f = M.f[0], base = f.ink!; f.skins = Array.from({ length: days - 1 }, (_, i) => { const t = String(i + 2); ink(f, dayP, { t: k.t(t, t) }, io); return f.ink!; }); f.ink = base; return M; };
  p.put([bare(box(-0.6, 0.6, 0, 0.12, -0.3, 0.3, "moss")), bare(box(-0.07, 0.07, 0.12, y, -0.16, -0.04, "wood")), skin(box(-0.58, 0.58, y - 1.05, y + 0.08, -0.05, 0.02, "moss"), PT.bare), rod([-0.5, y + 0.02, 0.06], [0.5, y + 0.02, 0.06], 0.09, "wood")]); const under = p.joint("under", { how: "grow", base: [0, y, 0] }), over = p.joint("over", { how: "grow", base: [0, y, 0] }); under.sub("c", face()).m = T(0, y, 0.06); const o = over.sub("c", face()); k.place(p, { to: AN, at: [5.95, 2.75] }); k.tie("days", p.node, "senate", "committee");
  /** u：翻了几页（0…days） */
  const set = (u: number) => { const i = Math.min(days - 1, Math.floor(u)), f = i >= days - 1 ? 0 : easeInOut(inv(0.35, 1, u - i)); under.kids[0].skin = Math.min(days - 1, i + 1); o.skin = i; o.m = mul(T(0, y, 0.1), RX(-Math.PI * 0.94 * f)); }; set(0); return { node: p.node, set };
};

/* ───────── 背后：几条横着的霞，几扇高低不一的木格纸屏 ───────── */
const mistP: Paint = (x, w, h, P, r) => { speck(x, r, w, h, 0.5); for (let i = 1; i < 4; i++) ln(x, [h * 0.5, (h * i) / 4], [w - h * 0.5, (h * i) / 4], 0.022, 0.32); pl(x, P, 0.04, 0.5); };
const mist = (k: Kit, L: [number, number, number][], z: number, m: string, at: V2) => { const p = k.part("mist"), j = p.joint("m", { how: "grow" }); L.forEach(([x, y, w], i) => { const r = 0.38, P: V2[] = [...arcP(w / 2 - r, 0, r, r, -90, 90, 8), ...arcP(-w / 2 + r, 0, r, r, 90, 270, 8)]; j.sub("b", card(P, i % 2 ? "white" : m, [mistP], undefined, 0.05)).m = T(x, y, z - i * 0.09); }); const top = Math.max(...L.map((q) => q[1])), x = L[0][0]; p.put(rod([x, 0, z - 0.4], [x, top, z - 0.4], 0.11, "wood"), { how: "grow" }); k.place(p, { to: AN, at }); };
const backdrop = (k: Kit) => {
  const p = k.part("screens"), w = 1.36, n = 6, h = 4.5, a = 24 * D2R; let x = -n * w * Math.cos(a) * 0.5; Array.from({ length: n }, (_, i) => { const s = i % 2 ? 1 : -1, M = box(0, w, 0.14, h, -0.05, 0.05, "white"); paper(M, [1, 3], 3, 9, 0.1, 0.22); p.fold(moved(skin(M, PT.bare), mul(T(x, 0, s < 0 ? 0 : -w * Math.sin(a)), RY(-s * a)))); x += w * Math.cos(a); }); k.place(p, { to: AN, at: [-0.9, -9.75] });
  mist(k, [[0, 7.7, 3.9], [-1.1, 6.95, 3], [0.8, 6.2, 2.4]], 0, "wisteria", [5.7, -8.6]); mist(k, [[0, 6.9, 3.5], [1, 6.15, 2.6]], 0, "moss", [-7.4, -7.2]);
  for (const [a, R, h, r] of [[-91, 10.25, 1.5, 0.42], [-118, 9.9, 1.8, 0.5], [118, 9.8, 1.7, 0.46], [98, 10.1, 1.3, 0.38], [33, 10.1, 1.1, 0.34], [84, 10.1, 1.7, 0.46]] as [number, number, number, number][]) k.place(tree(k, { kind: "round", h, r, m: "moss" }), { to: AN, at: [Math.sin(a * D2R) * R, Math.cos(a * D2R) * R] });
};

/* ───────── 文书 ───────── */
const paperP: Paint = (x, w, h, P, r, o) => {
  fillP(x, P, "#FCFAF3"); speck(x, r, w, h, 0.5); rf(x, o.b as string, 1, 0, 0, w, h * 0.13); const t = o.t as string; if (t) words(x, t, w / 2, h * 0.4, h * 0.3, w * 0.8); for (const v of t ? [0.68, 0.82] : [0.36, 0.52, 0.68, 0.84]) ln(x, [w * 0.14, h * v], [w * (o.s ? 0.56 : 0.8), h * v], 0.026, 0.5);
  if (o.s) { ring(x, w * 0.77, h * 0.72, h * 0.19, 0.036, COOL, 0.95); ring(x, w * 0.77, h * 0.72, h * 0.13, 0.016, COOL, 0.9); } pl(x, P, 0.03, 0.65);
};
const sheet = (t: string, b: string, w: number, h: number) => { const io = { den: 1.6 }, M = card(R4(-w / 2, 0, w, h), "white", [paperP, { t, b, s: 0 }, io], [PT.plain], 0.03), f = M.f[0], base = f.ink!; ink(f, paperP, { t, b, s: 1 }, io); f.skins = [f.ink!]; f.ink = base; return M; };

const scene = (k: Kit, d: PaperData): Built => {
  ground(k); AN = k.table.sub("aligned"); AN.m = RY(FACE * D2R); pawns.clear();
  const verb = d.relations.find((r) => r.from === "assembly" && r.to === "pm")?.verb, pm = k.say(d.nodes.pm.name);
  const HR = chamber(k, { org: "assembly", seats: d.nodes.assembly.seats || d.figures.seats, w: 5.5, d: 4.5, h: 2.25, near: -1, rows: 5, r0: 0.95, r1: 2.42, on: "#E3AE68", at: CL, turn: TURN, face: 26 }), HC = chamber(k, { org: "senate", seats: d.nodes.senate.seats || d.figures.councillors, w: 4.6, d: 3.8, h: 1.95, near: 1, rows: 4, r0: 0.9, r1: 1.98, on: "#7F99B5", at: CR, turn: -TURN, face: -26 });
  const Q = committee(k, d), W = works(k, pm), E = emperor(k), climb = ramp(k), P = premier(k); cabinet(k); court(k); const V = voters(k), bolt = revision(k), days = calendar(k, d.figures.days);
  k.place(hamlet(k, { list: [-74, -68, -62, -56, -50, -44].map((a) => a + FACE), r: 9.95, roofs: ["navy", "moss", "wisteria", "apricot"], size: 0.94, seed: 5 }), { org: "local" }); backdrop(k);
  /* 参议院必须请求协商：一根线从参议院牵到协议会右边那扇门的把手 */
  const cord = Array.from({ length: 9 }, () => { const n = k.table.sub("cord", rod([0, 0, 0], [0, 0, 1], 0.05, "apricot", 5)); AN.add(n); k.tie("cord", n, "senate", "committee"); return n; });
  k.table.kids = k.table.kids.filter((n) => n.name !== "cord");
  const add = (name: string, M: Solid[], ...by: string[]) => { const n = AN.sub(name, ...M); k.tie(name, n, ...by); return n; };
  const letter = add("letter", [sheet(k.say(verb), WARM, 1.04, 0.74)], "president", "committee", "assembly", "pm"), deed = add("deed", [sheet(pm, "#8F88A3", 1.1, 0.78)], "president", "pm"), note = add("note", [sheet("", "#7F9076", 0.52, 0.5)], "cabinet", "president", "pm");
  /* 传动：拉杆 → 地上的长轴 → 齿轮 → 螺杆 */
  const L = k.place(lever(k, { base: "navy", side: "moss", bar: "white", ball: "apricot" }), { at: [Math.sin(71 * D2R) * 9.7, Math.cos(71 * D2R) * 9.7], turn: 71, rise: 0.8 }), box0 = k.part("gearbox"), gx = 4.72, gz = ZS + 0.5, sa: V3 = [6.35, 0.34, 6.25], sb: V3 = [gx, YS, gz + 0.12];
  const shaft = add("shaft", [moved(screw(0, dist(sa, sb), 0.085, 1), RY(-Math.PI / 2))], "lever", "committee"); box0.put([bare(box(gx - 0.2, gx + 0.2, 0, YS - 0.2, gz - 0.12, gz + 0.12, "moss")), bare(box(sa[0] - 0.22, sa[0] + 0.22, 0, 0.2, sa[2] - 0.2, sa[2] + 0.2, "navy"))]); const cog = box0.joint("cog", { how: "grow", base: [gx, YS, gz] }); cog.put(card(gearShape(0.42, 11), "apricot", [gearP], undefined, 0.1)); k.place(box0, { to: AN }); k.tie("works", box0.node, "assembly", "senate", "committee", "lever");
  const ring0 = k.part("crown"), crown = ring0.joint("crown", { how: "grow", base: [gx - 0.36, YS, ZS] }); crown.put(moved(card(gearShape(0.4, 11), "wood", [gearP], undefined, 0.1), RY(Math.PI / 2))); k.place(ring0, { to: AN }); k.tie("works", ring0.node, "assembly", "senate", "committee", "lever");
  /* 绕在长轴上的线，拉着同意条往右走 */
  const pull = [0, 1].map(() => { const n = add("line", [strut(0.035, "ink")], "committee"); return n; }), peg = k.part("peg"); peg.put(ball([WX + 0.1, lerp(OT, WT, 0.47), WZ1 + 0.09], 0.1, "apricot", 10, 6), { how: "grow" }); k.place(peg, { to: AN }); k.tie("line", peg.node, "committee");
  const st = { v: -1, ch: "", t: 0, page: 0, org: "", hit: false, down: false };

  const update = (s: Show) => {
    const v = s.p("vote"), g = s.gate(0), meet = s.p("meet"), pr = s.p("prevail"), le = s.p("letter"), th = s.p("thread"), jig = s.jam === 0 && s.jamT < 0.6 && !s.reduced ? Math.sin(s.jamT * 54) * 0.03 * Math.exp(-6 * s.jamT) : 0;
    /* 螺杆转多少，滑座就走多少。圆桌斜了、插销挑起来以后，参议院的滑座脱开螺杆，被推回去 */
    const tip = easeInOut(inv(0, 0.2, pr)), push = easeInOut(inv(0.26, 0.94, pr)), xa = pr > 0 ? lerp(-XJ, 0, push) : lerp(-X0, -XJ, v) + jig, xb = pr > 0 ? lerp(XJ, 2 * XJ, push) : lerp(X0, XJ, v) - jig, turn = ((xa + X0) / PITCH) * Math.PI * 2;
    W.L.m = mul(T(0, YS, ZS), RX(turn)); W.R.m = W.L.m; crown.m = mul(T(gx - 0.36, YS, ZS), RX(turn)); cog.m = mul(T(gx, YS, gz), RZ(-(s.lever * 34))); shaft.m = mul(aim(sa, sb, 1), RZ(s.lever * 34));
    W.slots[0].m = T(xa, 0, 0); W.slots[1].m = T(xb, 0, 0); W.pin.m = T(0, XJ * Math.sin(TIP * D2R * tip), 0); W.B1.m = T(xb, YR, ZR);
    /* 席位一片片亮 */
    if (v !== st.v) { st.v = v; for (const { C } of [HR, HC]) { const n = C.list.length; for (let i = 0; i < n; i++) { const a = clamp((v * 1.06 - i / n) / 0.06); C.set(i, a * 0.55, a > 0.4 ? 1 : 0); } } } HR.glow.a = HC.glow.a = lerp(0.05, 0.2, v);
    /* 协议会 */
    const pulled = Math.hypot(...s.drag(0)), open = Math.max(easeBack(inv(0, 0.7, g), 1.1), g > 0 ? 0 : clamp(pulled / 2.2) * 0.8), walk = clamp(g * 0.42 + inv(0, 0.62, meet) * 0.58), agree = easeInOut(inv(0.5, 1, meet)) * REACH; Q.set(open, walk, agree, tip); Q.glow.a = 0.05 + 0.2 * walk;
    const w1 = Q.up.m[10], gy = lerp(OT, WT, 0.47) + w1, sx = -Q.gw / 2 + Q.gw * agree; pull[0].m = aim([sx, gy, WZ1 + 0.12], [WX + 0.1, gy, WZ1 + 0.12]); pull[1].m = aim([WX + 0.1, gy, WZ1 + 0.12], [gx, YS + 0.1, gz - 0.1]); pull.forEach((n) => { n.hidden = s.enter < 1; });
    /* 线：平时松着垂下来，对不上时绷紧、发亮，门开了就跟着门走 */
    const dr = Q.doors[1], h: V3 = [dr.x, 0.82, dr.z], da = (dr.base + 105 * open) * D2R, hand: V3 = [h[0] + Math.cos(da) * 1.15 + Math.sin(da) * 0.08, 0.82, h[2] - Math.sin(da) * 1.15 + Math.cos(da) * 0.08], from: V3 = [CR[0] - 0.6, 1.72, CR[1] + 2.94], tight = s.jam === 0 ? smooth(inv(0, 0.35, s.jamT)) : g > 0 ? 1 - smooth(inv(0.2, 1, g)) : 0, sag = lerp(0.75, 0.02, tight), pt = (u: number): V3 => { const q = lerp3(from, hand, u); q[1] = Math.max(0.12, q[1] - Math.sin(u * Math.PI) * sag); return q; }; cord.forEach((n, i) => { n.hidden = s.enter < 1; n.m = aim(pt(i / 9), pt((i + 1) / 9)); n.lit = tight * 0.9; });
    if (s.jam === 0 && !s.reduced) s.awake();
    /* 过口子：众议院的名牌穿过去，指名书沿斜道进长屋；名牌先到首相楼门口等着 */
    const thru = easeInOut(inv(0, 0.24, le)), go = easeInOut(inv(0.3, 0.86, le)), wait: V3 = [HOOK[0] - 0.1, 0.52, HOOK[2] + 0.42], hang = easeInOut(inv(0.8, 0.95, th)); let a: V3 = [xa, YR, ZR], z = 1; if (s.latched) { const m: V3 = [0, YR, -2.7]; a = lerp3([0, YR, ZR], m, thru); z = lerp(1, 0.8, thru); if (go > 0) { a = lerp3(m, wait, go); a[1] += Math.sin(go * Math.PI) * 1.1; } if (hang > 0) { a = lerp3(wait, HOOK, hang); a[1] += Math.sin(hang * Math.PI) * 0.35; } }
    W.A1.m = mul(T(...a), S(z)); if (s.latched && !st.hit) { st.hit = true; s.kick(0.8); } if (!s.latched) st.hit = false;
    const up = easeBack(inv(0.2, 0.34, le), 1.6), run = easeInOut(inv(0.36, 0.9, le)), into = inv(0.9, 1, le); letter.hidden = !s.latched || le <= 0.2 || le >= 1 || th > 0; if (!letter.hidden) { const c = climb(lerp(0.16, 0.985, run)); letter.m = mul(T(0, c[1] + lerp(2.5, 0.02, smooth(inv(0.3, 0.5, le))), c[2] - into * 0.5), S(Math.max(0.01, up) * lerp(1.12, 0.9, run))); }
    /* 内阁的附页先到，任命状出来，夹上，盖印，滑到首相楼 */
    const out = easeInOut(inv(0.06, 0.24, th)), fly = easeInOut(inv(0.08, 0.36, th)), press = th < 0.4 || th > 0.6 ? 0 : th < 0.48 ? easeIn(inv(0.4, 0.48, th)) : th < 0.52 ? 1 : 1 - easeInOut(inv(0.52, 0.6, th)), move = easeInOut(inv(0.62, 0.84, th)), desk: V3 = [OUT[0], OUT[1] - 0.09, OUT[2] + 0.2], at1: V3 = [HOOK[0] + 1.38, 2.15, HOOK[2] - 0.02], tilt = lerp(-1.12, 0, smooth(inv(0.62, 0.72, th)));
    deed.hidden = !s.latched || out <= 0; if (!deed.hidden) { const c = lerp3([desk[0], desk[1], desk[2] - (1 - out) * 0.75], at1, move); c[1] += Math.sin(move * Math.PI) * 1.2; deed.skin = th >= 0.48 ? 1 : 0; deed.m = mul(T(...c), RX(tilt), S(lerp(1.05, 0.8, move))); }
    note.hidden = !s.latched || fly <= 0; if (!note.hidden) { const c0: V3 = [CAB[0] - 0.4, 2.1, CAB[1] + 0.4], c1 = lerp3([desk[0] + 0.2, desk[1] + 0.06, desk[2] + 0.02], [at1[0] + 0.38, at1[1] + 0.42, at1[2] + 0.03], move), c = lerp3(c0, c1, fly); c[1] += Math.sin(fly * Math.PI) * 2.1 + Math.sin(move * Math.PI) * 1.2; note.m = mul(T(...c), RX(tilt * smooth(inv(0.6, 1, fly))), RZ(-0.1), S(lerp(1, 0.8, move))); }
    const near = smooth(inv(0.3, 0.38, th)) - smooth(inv(0.58, 0.66, th)); E.seal.m = T(E.ox + lerp(0.82, 0.32, near), lerp(OUT[1] - 0.12 + near * 0.62, OUT[1] + 0.02, press), E.d2 + 0.36); if (press >= 1 && !st.down) { st.down = true; s.kick(0.35); } if (press < 1) st.down = false;
    const home = s.latched ? inv(0.88, 1, th) : 0; P.lit.hidden = home < 0.4; P.dark.hidden = !P.lit.hidden; P.glow.a = 0.3 * home;
    /* 点进某一章，或点参议院时，动一小会儿 */
    const ch = s.chapter || "", org = s.org || ""; if (st.ch !== ch || st.org !== org) { st.ch = ch; st.org = org; st.t = 0; } const on = (ch || org) && !s.reduced && st.t < 7.5; if (on) { st.t += s.dt; s.awake(); } const t = on ? st.t : 0;
    days.set(org === "senate" && on ? clamp((t - 0.6) / 5.4) * (d.figures.days - 0.01) : 0); days.node.lit = pr > 0 && pr < 1 ? 0.35 * Math.sin(Math.PI * pr) : 0;
    for (const q of V.slips) { const u = (t * 0.3 + q.i / 6) % 1; q.n.hidden = ch !== "elec" || !on || u < 0.03; if (q.n.hidden) { if (q.i < 2 && !on) { q.n.hidden = false; const c = lerp3(q.e[0], q.e[1], 0.42); q.n.m = mul(T(c[0], c[1] + 0.05, c[2]), RY(-0.5), RX(-1.15)); } continue; } const c = lerp3(q.e[0], q.e[1], u); q.n.m = mul(T(c[0], c[1] + 0.05, c[2]), RY(-0.5), RX(-1.15), S(1 - inv(0.93, 1, u) * 0.9)); }
    const pt2 = ch === "party" && on ? t : 0, back = smooth(inv(5.6, 6.8, pt2)), k1 = smooth(inv(0.5, 1.4, pt2)) - back, k2 = smooth(inv(1.9, 2.8, pt2)) - back; bolt(k1, k2, 62 * (smooth(inv(3, 4, pt2)) - smooth(inv(4.8, 5.6, pt2))));
  };
  const D = Q.doors[1];
  return {
    lever: L, update, grips: [{ gate: 0, name: { zh: "推开协议会的门", en: "Push open the committee doors" }, from: { node: AN, p: [around(D.base + 10, RP)[0], 0.85, around(D.base + 10, RP)[1]] }, to: { node: AN, p: [0.3, YT, TZ + 0.3] } }],
    lens: (s) => (s.jam === 0 || (s.gate(0) > 0 && s.gate(0) < 0.5) ? { at: { node: AN, p: [0, YR + TY[1], ZR] }, zoom: 2.2 } : s.p("prevail") > 0 && s.p("prevail") < 0.62 && !s.latched ? { at: { node: AN, p: [XJ, YT + 0.1, ZS + 0.3] }, zoom: 2.4 } : null),
  };
};
const step = (id: string, a: number, b: number, focus: string[]) => ({ id, at: [a, b] as [number, number], focus });
export const model: PaperModel = {
  id: "JP", scene, page: { ink: "#4F6076", tint: ["#9DB0A0", "#A9A2BC", "#9FB0C2"] }, accent: { night: "#EABD80", day: "#4F6076" },
  palette: palette({
    navy: ["#64768D", "#4F6076", "#3B495C", "#2A3546", "#CBD4DE"], moss: ["#9BAB92", "#7F9076", "#62715B", "#475343", "#E6ECE1"], apricot: ["#EABD80", "#D9A25C", "#B38144", "#856036", "#FAEBD2"], wisteria: ["#A9A2BC", "#8F88A3", "#6E6782", "#504B62", "#EAE6F0"],
    wood: ["#E8D6B8", "#D9C29D", "#B79F7B", "#8A775F", "#F9F1E2"], /* 公用的树干是铁锈红，这里换成木色 */ rust: ["#CDB791", "#B79F7B", "#95805F", "#6F5F48", "#EFE2CB"], mat: ["#E4DFD3", "#D8D2C5", "#B8B2A6", "#8E8A83", "#F7F3EA"],
  }, { day: "#EADFC8" }),
  lever: { dur: 9, ready: ["assembly", "senate", "committee"], runs: { main: {
    /* 末尾比顶住和到底的地方早一点点：减少动态效果时，每一步都能停下来讲完 */
    steps: [step("vote", 0.04, 0.285, ["assembly", "senate"]), step("meet", 0.3, 0.64, ["committee", "senate", "assembly"]), step("prevail", 0.64, 0.965, ["committee", "assembly", "senate"])],
    gates: [{ at: 0.3, name: { zh: "推开门", en: "Open the doors" }, then: "meet", dur: 1.3, focus: ["committee", "senate", "assembly"] }],
    after: [{ id: "letter", from: 0.1, to: 3.5, focus: ["president", "committee", "pm"] }, { id: "thread", from: 3.5, to: 7.6, focus: ["president", "pm", "cabinet"] }],
  } } },
  chapters: {
    exec: { turn: -20, lift: { roof: 0.3 }, nodes: ["president", "pm", "cabinet"] }, parl: { lift: { frame: 0.8, lintel: 0.4 }, nodes: ["assembly", "senate", "committee"] }, elec: { turn: 14 }, jud: { turn: 24, lift: { side: 0.8 } }, local: { turn: 38, lift: { roof: 0.4 } }, party: { turn: -12 },
  },
};
