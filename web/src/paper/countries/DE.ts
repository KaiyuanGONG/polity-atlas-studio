/* 德国。一眼要看出的一点：先选出下一位，才能换掉这一位。
   前面那条矮楼是一把锁：滑块、四根弹子、计时盘都露在外面。没插“下一位”的名牌，推板顶在弹子上，拉不动；
   插对了，弹子的缝对齐，推板才能带着名牌走，走到头把旧名牌顶出去。新旧名牌是同一下换的位。 */
import {
  type Kit, type Mat, type Paint, type Solid, type V2, type V3, COAT, D2R, FACE, I, Node, PT, R4, RX, RY, RZ, S, S3, T, aim, arcP, at, ball, ballot, ballotBox, bellows, box, card, circ, clamp, crowd, curtain, dialP,
  doc, easeBack, easeIn, easeInOut, figure, glazing, hamlet, hemicycle, ink, inv, lawBook, lerp, lerp3, lever, mul, nameplate, ngon, paint, palette, poster, prism, riser, rng, rod, screen, seen, skin, smooth, strut, thin, trees, turntable, words, zigEnds, zigzag,
} from "../kit";
import { type Built, type PaperData, type PaperModel, type Show } from "../play/types";

/* ───────── 尺寸 ─────────
   锁在前面那一条（z 从 ZM 到 ZF），顶面 YL 上开一条直槽，名牌插在槽里横着走。
   KX 锁孔；CXS 签完名停住的地方；CXV 刚好碰到旧名牌；PX 总理的位置；PX-CW 旧名牌退下来站的地方。
   YS 是分界线：弹子上半截和下半截的缝对齐到这条线，推板才过得去。 */
const X0 = -3.9, X1 = 4.7, ZB = -4.3, ZM = 4.3, ZF = 6.5, ZS = 6.05, ZW = 5.62, ZK = 6.42, YL = 3.5, YP = 4.2, YH = 4.5, YE = 8.6, HX = 0.4;
const PX = -2.95, CW = 1.9, KX = 2, CXS = 1.26, CXV = PX + CW, WX0 = -1.85, WX1 = 4.42, YS = 2.35, YC = 3.44, XA = 4.36, YT = 5;
const TH = [0.35, 0.75, 0.5, 0.9], TXX = [-0.54, -0.18, 0.18, 0.54], TW = 0.125, PIN = TH.map((h) => YL - h - YS);
const DC: V2 = [-0.5, 1.5], DR = 1.2, CUT = 0.72, XREST = 3.66, XTOUCH = KX + 0.98;
const PRC = seen(-8.2, 0.1), SE = seen(7.75, -5.7), CO = seen(8.95, -1.2), RACK: V2 = [6.1, 7.7], BX: V2 = [1, 9.15], TURN = -14;
const HOUSES = [87, 94.5, 102, 109.5, 178, 187, 196, 205, 214, 223, 246, 254, 262, 270, 278, 286];
/* 各州在联邦参议院有几票，合计 69 */
const VOTES = [6, 4, 3, 5, 4, 6, 3, 4, 4, 3, 6, 4, 4, 3, 4, 6];
const { ln, pl, rf, fillP, speck, rule, hatch } = paint;
const bare = (M: Solid) => skin(M, PT.bare);

/* 台面：制图纸，淡淡的一个圆、一个三角、一个歪方块 */
const ground = (k: Kit) => turntable(k, { draw: (x) => { fillP(x, circ(-6.2, 5.4, 3.3, 48), "#BFB3CE", 0.5); fillP(x, [[2.2, 10.2], [9.6, 5], [8.4, 9]], "#DFAD9D", 0.45); fillP(x, [[-9.6, -5.6], [-4.6, -8.6], [-2.6, -5.2], [-7.6, -2.2]], "#A3B5C3", 0.42); for (let i = 0; i < 24; i++) { const a = (i / 24) * Math.PI * 2; ln(x, [Math.sin(a) * 7.2, Math.cos(a) * 7.2], [Math.sin(a) * 10.3, Math.cos(a) * 10.3], 0.014, 0.2); } } });

/* ───────── 联邦议院 ───────── */
const assembly = (k: Kit) => {
  const p = k.part("bundestag"), base = box(X0, X1, 0, YP, ZB, ZM, "white", { cap: "card" }); for (const i of [2, 3, 4]) curtain(base.f[i], 9, 3, { a: 0.22, b: 0.55, t: 0.34, k: 0.35 }); p.put(skin(base, PT.wall, PT.floor), { at: 0.1 });
  const up = p.lift("hall", 2.2); p.put(skin(box(X0 - 0.3, X1 + 0.3, YP, YH, ZB - 0.3, ZM + 0.1, "white", { cap: "blue" }), PT.bare, PT.floor), { to: up, at: 0.3 });
  /* 席位：一整圈，每个小纸人算 5 席。从左边那道矮墙数起，过半正好到对面那道 */
  const C = hemicycle(k, { seats: 630, limit: 126, rows: 5, r0: 1.12, r1: 3.12, arc: 360, tilt: 0, s: 0.62 }); C.node.m = T(HX, YH, 0); up.add(C.node); k.tie("assembly/seats", C.node, "assembly"); C.rises.forEach((r, i) => { r.at = 0.62 + (i / 128) * 0.2; });
  const walls = [0, 1].map((i) => { const n = p.joint("half" + i, { to: up, how: "pop", at: 0.8 }); n.m = mul(T(HX, YH, 0), RY(-63 * D2R)); for (const s of [1, -1]) n.put(bare(box(-0.045, 0.045, 0.02, 0.42, s > 0 ? 0.75 : -3.5, s > 0 ? 3.5 : -0.75, i ? "ball" : "slate")), rod([0, 0, s * 3.5], [0, 0.95, s * 3.5], 0.06, "steel")); return n; });
  const cx = Array.from({ length: 5 }, (_, i) => lerp(X0 + 0.12, X1 - 0.12, i / 4)), cz = Array.from({ length: 4 }, (_, i) => lerp(ZB + 0.12, ZM - 0.14, i / 3)), P: V2[] = [...cx.flatMap((a): V2[] => [[a, cz[0]], [a, cz[3]]]), ...[cz[1], cz[2]].flatMap((b): V2[] => [[cx[0], b], [cx[4], b]])];
  p.put(P.map(([a, b]) => prism(ngon(a, b, 0.085, 6), YH, YE, "steel")), { to: up, at: 0.44, base: [HX, YH, 0] }); p.put(glazing(cx[0], cx[4], YH, YE, cz[0], cz[3], 4, 3), { to: up, at: 0.44 });
  const top = p.lift("roof", 2.7, up), Z = zigzag(X0 - 0.35, X1 + 0.35, YE + 0.2, 0.62, ZB - 0.35, ZM + 0.35, "blue", 9, "white"); p.put(bare(box(X0 - 0.35, X1 + 0.35, YE, YE + 0.2, ZB - 0.35, ZM + 0.35, "white", { cap: "card" })), { to: top, at: 0.5 }); p.fold(Z, { to: top, at: 0.5 }); p.put(zigEnds(X0 - 0.35, X1 + 0.35, YE + 0.2, 0.62, [ZM + 0.35, ZB - 0.35], 9), { to: top, at: 0.8 });
  p.top = top; p.label = [-3.6, 8.75, ZM + 0.35]; p.line = [HX, YE + 1, 0]; k.place(p, { org: "assembly" }); k.glows.push({ node: up, p: [HX, 6.3, 1.2], r: 5.2, a: 0.13 });
  return { C, walls, up, top };
};

/* ───────── 锁 ───────── */
const lidP: Paint = (x, w, h, P, r) => { speck(x, r, w, h); const Y = ZS - ZM; fillP(x, R4(0.04, Y - 0.4, w - 0.08, 0.8), "#A3B5C3", 0.6); pl(x, R4(0.04, Y - 0.4, w - 0.08, 0.8), 0.04, 0.8); rf(x, "#20283A", 0.92, 0, Y - 0.07, w, 0.14); rule(x, P, 0.1, 0.03, 0.5); };
const ledgeP: Paint = (x, w, h, P, r) => { speck(x, r, w, h); for (let i = 0; i <= 20; i++) { const v = lerp(CXV - 0.95, CXS - 0.95, i / 20) - WX0; ln(x, [v, 0], [v, i % 5 ? 0.12 : 0.2], i % 5 ? 0.026 : 0.05, 0.75); } rule(x, P, 0.03, 0.026, 0.5); };
const backP: Paint = (x, w, h, _P, r) => { speck(x, r, w, h); hatch(x, w, h, 0.22, 0.2); };
const wordP: Paint = (x, w, h, P, r, o) => { PT.plain(x, w, h, P, r, {}); words(x, o.t as string, w / 2, h - 2, 0.84, w * 0.84); };
/* 滑块和底座的正面：四条深色的竖槽，弹子在里面上下 */
const slotsP: Paint = (x, w, h, P, r) => { speck(x, r, w, h); for (const v of TXX) rf(x, "#1A212E", 1, w / 2 + v - TW - 0.03, 0.03, TW * 2 + 0.06, h - 0.06); pl(x, P, 0.04, 0.7); };
const springP: Paint = (x, w, h) => { const Q: V2[] = Array.from({ length: 10 }, (_, i) => [w / 2 + (i === 0 || i === 9 ? 0 : i % 2 ? 0.1 : -0.1), (h * i) / 9]); rf(x, "#1A212E", 1, 0, 0, w, h); pl(x, Q, 0.04, 1, "#C9D1DA", false); };

const lock = (k: Kit, name: string) => {
  const p = k.part("lock"), YB = YL - 0.22, M = box(WX0, X1, 0, YB, ZM, ZW, "white"), L = box(X0, WX0, 0, YB, ZM, ZF, "white"); M.f[1].m = "slate"; ink(M.f[1], backP); ink(L.f[1], wordP, { t: name }, { den: 1.3 });
  p.fold(skin(M, PT.wall, PT.bare), { at: 0.24 }); p.fold(skin(L, PT.wall, PT.bare), { at: 0.32 }); const F = box(WX0, X1, 0, 0.3, ZW, ZF, "white"); ink(F.f[1], ledgeP); p.put([bare(F), bare(box(WX1, X1, 0.3, YB, ZW, ZF, "white"))], { at: 0.6 });
  const lid = p.lift("lid", 1.35); p.put([skin(box(WX0, X1, YB, YL, ZM, ZW, "white"), PT.bare, PT.plain), skin(box(X0, WX0, YB, YL, ZM, ZF, "white"), PT.bare, lidP)], { to: lid, at: 0.66 });
  const g = p.joint("works", { how: "pop", at: 0.68, base: [KX, 0, ZK] }), zb = ZW + 0.1, zf = ZK - 0.08, front = (M0: Solid) => { ink(M0.f[1], slotsP); return bare(M0); };
  g.put(front(box(KX - 0.98, KX + 0.98, 0.32, YS - 0.04, zb, zf, "card")));
  const slide = g.sub("slide", front(box(-0.95, 0.95, YS + 0.03, YC, zb, zf, "white")), box(-0.72, 0.72, YC, YC + 0.012, ZS - 0.06, ZS + 0.06, "ink")), pin = (w: number, h: number, m: string) => { const c = box(-w, w, 0, h, zf - 0.02, ZK, m); return bare(c); };
  const spring = TXX.map((v) => { const n = g.sub("spring", card(R4(-TW - 0.02, 0, TW * 2 + 0.04, 1), "ink", [springP], undefined, 0)); n.m = T(KX + v, 0.46, zf + 0.012); return n; });
  const low = TXX.map(() => g.sub("low", pin(TW, 0.98, "blue"))), upper = PIN.map((h) => slide.sub("up", pin(TW, h, "clay"))), teeth = TXX.map(() => slide.sub("tooth", pin(TW, 1, "ochre")));
  const N = 8, bars = Array.from({ length: N * 2 }, (_, i) => g.sub("bar", box(-0.44, 0.44, -0.035, 0.035, -0.03, 0.03, i % 2 ? "steel" : "blue"))), plate = g.sub("push", bare(box(0, 0.18, YS + 0.07, YC - 0.05, zb + 0.1, ZK, "slate")), ball([0.09, 2.9, ZK], 0.09, "ball", 10, 6));
  /* 分界线：缝没对齐时是虚线，对齐了连成一条 */
  const dash = g.sub("dash", ...Array.from({ length: 31 }, (_, i) => thin(box(WX0 + 0.08 + i * 0.2, WX0 + 0.2 + i * 0.2, YS - 0.018, YS + 0.018, ZK, ZK + 0.012, "ball")))), full = g.sub("full", thin(box(WX0 + 0.06, WX1 - 0.06, YS - 0.022, YS + 0.022, ZK, ZK + 0.012, "ball")));
  /* 计时盘：四十八格，缺口朝上时滑块才过得去 */
  const a0 = Math.acos(CUT) / D2R, dial = g.sub("dial", card(arcP(0, 0, DR, DR, 90 + a0, 450 - a0, 60), "white", [dialP, { n: 48, e: 12, a0 }, { den: 1.3 }], [PT.bare])); const ha = (90 - a0) * D2R; g.put(thin(rod([DC[0], DC[1], ZK + 0.03], [DC[0] + Math.cos(ha) * 1.08, DC[1] + Math.sin(ha) * 1.08, ZK + 0.03], 0.07, "ball")), ball([DC[0], DC[1], ZK + 0.02], 0.11, "ball", 10, 6));
  /* 压在名牌底下的滑块开在哪，弹子就在哪：旧名牌退下来站的手风琴台 */
  const out = bellows(k, { w: 1.86, d: 1.72, h: YL - 0.02 }); k.place(out, { at: [PX - CW, ZS], rise: 0.7 }); k.place(p); k.tie("lock", p.node, "assembly", "pm", "lever"); k.tie("lock", out.node, "assembly", "pm", "lever");
  k.glows.push({ node: p.node, p: [1.6, 1.8, ZK], r: 3.6, a: 0.2 }, { node: p.node, p: [-1.4, 1.8, ZK], r: 2.6, a: 0.13 });
  const wave = (a: number) => a * (2 * Math.PI - 2 * Math.acos(CUT));
  return {
    lid, out, node: g,
    /** cx 滑块在哪；xp 推板在哪；tip 名牌底边高多少（没插时给 99）；ok 缝对齐没有；turn 计时盘转了几成 */
    set(cx: number, xp: number, tip: number, ok: boolean, turn: number) {
      slide.m = T(cx, 0, 0); plate.m = T(xp, 0, 0); dash.hidden = ok; full.hidden = !ok; dial.m = mul(T(DC[0], DC[1], ZK - 0.02), RZ(wave(turn)));
      TXX.forEach((v, i) => { const t = Math.min(3.24, tip - TH[i]), u = Math.max(YS + 0.03, t - PIN[i]), l = cx < KX - 0.02 ? YS - 0.01 : Math.max(YS - 0.01, t - PIN[i] - 0.03), h = Math.min(YC, tip) - (tip - TH[i]); upper[i].m = T(v, u, 0); low[i].m = T(KX + v, l - 0.98, 0); spring[i].m = mul(T(KX + v, 0.46, zf + 0.012), S3(1, Math.max(0.02, l - 0.98 - 0.46), 1)); teeth[i].hidden = h <= 0.01; teeth[i].m = mul(T(v, tip - TH[i], 0.004), S3(1, Math.max(0.01, h), 1)); });
      const a = xp + 0.18, w = (XA - a) / N, h = Math.sqrt(Math.max(0.02, 0.88 * 0.88 - w * w)) / 2; bars.forEach((b, i) => { const s = i % 2 ? 1 : -1; b.m = mul(T(a + ((i >> 1) + 0.5) * w, 2.9, zf - 0.12 + s * 0.035), RZ(s * Math.atan2(2 * h, w))); });
    },
  };
};
/* 名牌：底下带四根长短不一的齿 */
const plateWith = (to: Node, text: string, coat: string, hair: number, tooth: boolean) => { const n = to.add(new Node("plate")); n.put(nameplate(text, coat, hair)); if (tooth) TXX.forEach((v, i) => n.put(card(R4(v - TW, -TH[i], TW * 2, TH[i] + 0.02), "white", [PT.plain]))); return n; };

/* 总统站的位置：压印机的左前方，全景里两样都看得全 */
const MAN: V2 = [-1.08, 0.5];
/* ───────── 联邦总统：一座塔，挑出来的平台，一台只会上下走的压印机 ───────── */
const president = (k: Kit) => {
  const p = k.part("president"), B = box(-0.85, 0.85, 0, YT - 0.28, -0.85, 0.85, "white"); for (const i of [1, 2, 3, 4]) curtain(B.f[i], i % 2 ? 1 : 3, 9, { a: i % 2 ? 0.58 : 0.3, b: 0.3, t: 0.3 }); p.fold(skin(B, PT.wall, PT.plain), { at: 0.2 });
  const up = p.lift("side", 1.2); p.fold(skin(box(-1.6, 1.6, YT - 0.28, YT, -1.25, 1.35, "card", { cap: "white" }), PT.bare, PT.floor), { to: up, at: 0.34 }); p.put([bare(box(0.02, 1.22, YT, YT + 0.62, 0.2, 0.8, "blue", { cap: "white" })), bare(box(-0.08, 1.32, YT + 0.62, YT + 0.74, 0.1, 0.9, "white"))], { to: up, at: 0.72 });
  const man = p.joint("man", { to: up, how: "drop", at: 0.84 }), fig = man.sub("fig", figure(COAT[7], 3)); man.put(prism(ngon(MAN[0], MAN[1], 0.42, 14), YT, YT + 0.03, "card"));
  const press = p.joint("press", { to: up, how: "pop", at: 0.78, base: [0.62, YT, 0] }), h = YT + 2.55; press.put(rod([0.62, YT, -0.12], [0.62, h, -0.12], 0.12, "steel"), rod([0.62, h, -0.17], [0.62, h, 0.55], 0.1, "steel"), ball([0.62, h + 0.1, 0.5], 0.15, "ochre", 10, 6));
  const head = press.sub("head", bare(box(-0.72, 0.72, 0.07, 0.3, -0.34, 0.34, "slate")), box(-0.7, -0.04, 0, 0.07, -0.32, 0.32, "ball"), box(0.04, 0.7, 0, 0.07, -0.32, 0.32, "ball")), arm = press.sub("arm", rod([0, 0, 0], [0, 1, 0], 0.07, "steel"));
  p.top = up; p.label = [MAN[0], YT + 2.45, MAN[1]]; p.line = [MAN[0], YT + 2.9, MAN[1]]; k.place(p, { org: "president", at: PRC, turn: TURN }); k.glows.push({ node: p.node, p: [0, 2.4, 0.86], r: 2.5, a: 0.26 }); const seal = { node: up, p: [0.62, YT + 1.2, 0.6] as V3, r: 3.4, a: 0 }; k.glows.push(seal);
  return { up, seal, node: p.node, set(u: number, lean: number) { const y = lerp(YT + 1.95, YT + 0.76, u); head.m = T(0.62, y, 0.5); arm.m = mul(T(0.62, y + 0.3, 0.5), S3(1, h - y - 0.3, 1)); fig.m = mul(T(MAN[0], YT + 0.03, MAN[1]), RY((FACE - TURN) * D2R), RZ(lean - u * 0.07)); } };
};

/* ───────── 周围 ───────── */
const court = (k: Kit) => { const p = k.part("bverfg"), a = p.lift("side", 1.05), b = p.lift("side", 1.8), A = box(-1.5, -0.15, 0.35, 3, -0.75, 0.75, "white"), C = box(0.15, 1.4, 0.35, 2.3, -0.65, 0.7, "blue"); for (const i of [1, 2, 3, 4]) { curtain(A.f[i], i % 2 ? 8 : 6, 1, { a: 0.12, b: 0.2, t: 0.3 }); curtain(C.f[i], i % 2 ? 8 : 6, 1, { a: 0.12, b: 0.2, t: 0.26 }); } p.fold(skin(box(-1.75, 1.6, 0, 0.35, -1.15, 1.15, "card"), PT.bare, PT.floor)); p.fold(skin(A, PT.bare, PT.plain), { to: a }); p.fold(skin(C, PT.bare, PT.plain), { to: b }); p.top = a; p.label = [-0.82, 3.05, 0]; p.line = [-0.4, 3.4, 0]; k.place(p, { org: "council", at: CO, turn: -20 }); k.glows.push({ node: p.node, p: [0, 1.6, 0.75], r: 2.7, a: 0.26 }); };
const voteP: Paint = (x, w, h, P, r, o) => { speck(x, r, w, h); for (let i = 0; i < (o.n as number); i++) rf(x, "#2B3341", 0.85, w / 2 - 0.085, 0.16 + i * 0.36, 0.17, 0.2); pl(x, P, 0.03, 0.6); };
/* 联邦参议院：一州一块板，板上的方孔是这个州的票数 */
const senate = (k: Kit) => { const p = k.part("bundesrat"); p.put(bare(prism(ngon(0, 0, 1.75, 28), 0, 0.42, "card", { cap: "white" })), { how: "grow" }); const L = VOTES.map((n, i) => { const a = (207 + lerp(-118, 118, i / 15)) * D2R, h = 0.5 + n * 0.42, j = p.joint("b" + i, { how: "pop", base: [0, 0.42, 0] }), m = mul(T(Math.sin(a) * 1.4, 0.42, Math.cos(a) * 1.4), RY(a + Math.PI)); j.m = m; j.put(card(R4(-0.2, 0, 0.4, h), ["white", "blue", "white", "mauve"][i % 4], [voteP, { n }])); return { j, m }; }); p.label = [0, 2.9, 0]; p.line = [0, 3, 0]; k.place(p, { org: "senate", at: SE }); k.glows.push({ node: p.node, p: [0, 1.5, 0], r: 2.2, a: 0.16 }); return L; };
/* 选民和两只箱：一人两张票，圆的一张，方的一张 */
const voters = (k: Kit) => { const P = [[-34, 10.3], [-28.5, 10], [-23.5, 10.35], [-18.5, 9.9], [-13, 10.3], [-8, 9.85], [-3.2, 10.3]].map(([d, r]) => at(d, r)), c = crowd(k, P, { s: 0.6, turn: 21 }); c.label = [P[2][0], 1.45, P[2][1]]; c.line = [P[2][0], 1.7, P[2][1]]; k.place(c, { org: "voters" }); const b = k.part("boxes"); [-0.68, 0.68].forEach((d, i) => { const q = ballotBox(k, { m: i ? "blue" : "clay", mark: i ? "square" : "round" }); q.node.m = T(d, 0, 0); b.node.add(q.node); b.rises.push(...q.rises); }); b.label = [0, 1.05, 0.3]; b.line = [0, 1.3, 0]; k.place(b, { org: "funnel", at: BX });
  const fly = Array.from({ length: 4 }, (_, i) => { const n = b.joint("fly" + i); n.put(ballot({ shape: i % 2 ? "square" : "round", s: 0.34 })); return { n, from: [P[4 + (i >> 1)][0] - BX[0], 1, P[4 + (i >> 1)][1] - BX[1]] as V3, to: [i % 2 ? 0.68 : -0.68, 1.02, 0] as V3 }; }); return { c, P, fly }; };
/* 政党：几块形状不同、都空着的牌子 */
const parties = (k: Kit) => { const p = k.part("parties"), SH: V2[][] = [circ(0, 0.44, 0.44, 28), R4(-0.4, 0.02, 0.8, 0.8), [[-0.5, 0], [0.5, 0], [0, 0.86]], circ(0, 0.44, 0.44, 6), [[0, 0], [0.44, 0.44], [0, 0.88], [-0.44, 0.44]]]; SH.forEach((P, i) => { const [x, z] = at(48.5 + i * 3.7, 9.8 + (i % 2) * 0.62), h = 1.35 + (i % 2) * 0.42, n = p.joint("p" + i, { how: "grow", base: [x, 0, z] }); n.m = mul(T(x, 0, z), RY(FACE * D2R)); n.put(prism(ngon(0, 0, 0.24, 10), 0, 0.04, "ochre"), rod([0, 0, -0.08], [0, h + 0.1, -0.08], 0.075, "steel")); n.sub("card", card(P, i % 2 ? "card" : "white", [PT.plain])).m = T(0, h, 0); }); const [x, z] = at(56, 10.2); p.label = [x, 2.2, z]; p.line = [x, 2.4, z]; k.place(p, { org: "parties" }); };
/* 后面立着的几何纸片 */
const roundP: Paint = (x, w, h, P, r) => { speck(x, r, w, h); const c = w / 2; x.save(); x.beginPath(); x.arc(c, c, c, 0, Math.PI); x.clip(); for (let i = 0; i < 4; i++) rf(x, "#F4EFE4", 1, 0, c * (1.12 + i * 0.22), w, c * 0.11); x.restore(); ln(x, [0, c], [w, c], 0.03, 0.6); pl(x, P, 0.05, 0.6); };
const nestP: Paint = (x, w, h, P, r) => { speck(x, r, w, h); for (const [c, q] of [["#A3B5C3", 0.16], ["#F8F5ED", 0.3], ["#BFB3CE", 0.46]] as [string, number][]) { const a = (w * q) / 2, s = w - 2 * a; fillP(x, R4(a, a * 1.35, s, s * 0.985), c); pl(x, R4(a, a * 1.35, s, s * 0.985), 0.026, 0.5); } pl(x, P, 0.05, 0.6); };
const backdrop = (k: Kit) => {
  k.place(poster(k, circ(0, 0, 1.45, 48), { y: 8.3, m: "mauve", paint: roundP }), { at: seen(6, -7.9), turn: FACE - 17 }); k.place(poster(k, R4(-1.15, -1.15, 2.3, 2.3), { y: 5.2, m: "slate", paint: nestP }), { at: seen(9.2, -4.6), turn: FACE - 3 }); k.place(screen(k, { w: 6.6, n: 11, h0: 5.4, h1: 10.6, m2: "blue" }), { at: seen(0.9, -8.1), turn: FACE - 7 });
  /* 一张对折的三角 */
  const p = k.part("tri"), j = p.joint("fan", { how: "pop" }), W: V3[] = [[-1.7, 0, 0.4], [0, 0, 0.9], [1.7, 0, 0.5]], X: V3 = [0.04, 7.9, -0.2];
  for (const i of [0, 1]) { const a = W[i], b = W[i + 1], dx = b[0] - a[0], dz = b[2] - a[2], L = Math.hypot(dx, dz), t = ((X[0] - a[0]) * dx + (X[2] - a[2]) * dz) / L, back = Math.hypot(X[0] - a[0] - (dx / L) * t, X[2] - a[2] - (dz / L) * t); j.sub("side", card([[0, 0], [L, 0], [t, Math.hypot(X[1], back)]], "mauve", [PT.hatch, { d: i ? -1 : 1, g: 0.3, a: 0.26 }], undefined, 0.04)).m = mul(T(...a), RY(-Math.atan2(dz, dx)), RX(-Math.atan2(back, X[1]))); }
  k.place(p, { at: seen(-3.1, -8.8), turn: FACE });
  trees(k, [[116.5, 10.2, 0.46, 1.7], [138, 10.2, 0.5, 1.5], [240, 9.6, 0.42, 1.5], [-66, 10.4, 0.42, 1.5], [-82, 10.3, 0.4, 1.4], [168, 10.2, 0.5, 1.9], [79.5, 10.3, 0.34, 1.1], [234, 10.2, 0.55, 2.2]]);
};
/* 过半的那一下飘起来的几何纸屑 */
const confetti = (k: Kit) => { const r = rng(31), root = k.table.sub("confetti"), L = Array.from({ length: 46 }, () => { const s = 0.13 + r() * 0.12, q = Math.floor(r() * 3), n = root.sub("bit", card(q === 0 ? circ(0, 0, s, 12) : q === 1 ? R4(-s, -s, 2 * s, 2 * s) : [[-s, -s], [s, -s], [0, s * 1.1]], ["white", "mauve", "clay", "blue", "white", "sage"][Math.floor(r() * 6)], [PT.bare], undefined, 0.015)); return { n, a: r() * 6.283, v: 2 + r() * 5.6, y: 8 + r() * 9, w: r() * 9, k: 3 + r() * 6 }; }); root.hidden = true;
  return (t: number) => { root.hidden = t <= 0 || t > 3.4; if (root.hidden) return; for (const q of L) { const g = 1 - Math.exp(-1.6 * t), d = (q.v * g) / 1.6 + Math.sin(t * 2 + q.w) * 0.3 * t, y = 6.2 + ((q.y + 4) * g) / 1.6 - 4 * t; q.n.hidden = y < 0.1; q.n.m = mul(T(PX + 0.4 + Math.sin(q.a) * d, y, ZS + 0.5 + Math.cos(q.a) * d * 0.6), RY(q.w + t * q.k), RX(q.w * 2 + t * q.k * 1.4), S(1 - inv(2.4, 3.3, t) * 0.98)); } }; };

const scene = (k: Kit, d: PaperData): Built => {
  ground(k); const A = assembly(k), K = lock(k, k.t("总理", "Chancellor")), P = president(k); court(k); const boards = senate(k); k.place(hamlet(k, { list: HOUSES, r: 10 }), { org: "local" }); const V = voters(k); parties(k); const law = k.place(lawBook(k, { text: k.t("基本法", "Basic Law") }), { org: "revision", at: at(-51, 9.75), turn: -6, label: [0, 1.3, 0] }); backdrop(k); const bits = confetti(k);
  /* 名牌架和两块名牌 */
  const rack = k.part("rack"); rack.put([box(-1.1, 1.1, 0, 0.24, -0.42, 0.42, "blue"), box(-1.06, -0.88, 0.24, 1.34, -0.15, 0.15, "slate"), box(0.88, 1.06, 0.24, 1.34, -0.15, 0.15, "slate")].map(bare)); k.place(rack, { at: RACK, turn: FACE, rise: 0.74 }); k.tie("lock", rack.node, "assembly", "pm", "lever");
  const pl0 = k.part("plates"), now = pl0.joint("now", { how: "drop", at: 0.86 }), next = pl0.joint("next", { how: "drop", at: 0.88 }), nowC = plateWith(now, k.t("现任", "Current"), COAT[2], 1, false), nextC = plateWith(next, k.t("下一位", "Next"), COAT[1], 2, true); k.place(pl0); k.belong("pm", now, { label: { node: K.lid, p: [PX, YL + 2.4, ZS] }, line: { node: K.lid, p: [PX, YL + 2.7, ZS] } }); k.tie("lock", next, "assembly", "pm", "lever");
  /* 文书两联：免职、任命。走在管子里，盖一枚章，各自贴到名牌上 */
  const loc = (x: number, y: number, z: number): V3 => { const c = Math.cos(TURN * D2R), s = Math.sin(TURN * D2R); return [PRC[0] + x * c + z * s, y, PRC[1] - x * s + z * c]; };
  const pipe = riser(k, [HX, YH + 0.7, 0], loc(1.22, YT + 1, -0.62), 10.75); k.place(pipe, { rise: 0.84 }); k.belong("president", pipe.node);
  const slips = [doc(k.t("免职", "Dismissal"), { band: "#93A7B7", tilt: 0.1 }), doc(k.t("任命", "Appointment"), { band: "#D9A494", tilt: -0.12 })].map((M) => { const n = k.table.sub("slip", M); n.hidden = true; k.belong("pm", n); return n; });
  const L = k.place(lever(k, { side: "blue" }), { at: at(71, 9.7), turn: 71, rise: 0.8 }), link = k.table.sub("link", strut(0.18, "blue")), pivot = k.table.sub("pivot", ball([0, 0, 0], 0.16, "ochre", 10, 6)); k.belong("lever", link); k.belong("lever", pivot);
  const goal = (d.goal || 316) / 630, sign = (d.signTo || 158) / 630, order = A.C.list, st = { sg: 0, v: 0, ch: "", t: 0, landed: false }, glowHall = k.glows[0];

  const update = (s: Show) => {
    const g = s.gate(0), sg = s.p("sign"), wait = s.p("wait"), vote = s.p("vote"), fall = s.p("fall"), let_ = s.p("letter"), th = s.p("thread"), L1 = K.lid.m[10], push = easeInOut(inv(0, 0.5, fall)), jig = s.jam === 0 && s.jamT < 0.5 && !s.reduced ? Math.sin(s.jamT * 58) * 0.022 * Math.exp(-6 * s.jamT) : 0;
    /* 滑块走到哪，全由拉杆的行程决定 */
    const cx = s.latched ? lerp(CXV, PX, push) : g < 1 ? KX + jig : vote > 0 ? lerp(CXS, CXV, vote) : lerp(KX, CXS, sg), xp = g >= 1 && (s.latched || sg > 0) ? cx + 0.98 : lerp(XREST, XTOUCH, inv(0, d.motion.jamAt || 0.12, s.pull)) + jig;
    /* 新名牌：架子上 → 提起来 → 对准锁孔 → 插下去 */
    const q = s.drag(0), from: V3 = [RACK[0] + q[0], 1.28 + q[1], RACK[1] + q[2]], hang: V3 = [KX, YL + 1.3 + L1, ZS]; let p: V3, a = FACE, tip = 99;
    if (g >= 1) { p = [cx, YL + L1, ZS]; a = 0; tip = YL; } else if (g <= 0) { p = from; if (s.jam === 0 && !q[0] && !s.reduced) { p[1] += Math.abs(Math.sin(s.jamT * 2.6)) * 0.16; s.awake(); } } else if (g < 0.6) { const v = easeInOut(g / 0.6); p = lerp3(from, hang, v); p[1] += Math.sin(v * Math.PI) * 0.7; a = FACE * (1 - v); } else { p = [KX, lerp(hang[1], YL + L1, easeIn(inv(0.62, 0.94, g))), ZS]; a = 0; tip = p[1] - L1; }
    nextC.m = mul(T(...p), RY(a * D2R)); const cut = wait * 48, step = Math.floor(cut); K.set(cx, xp, tip, g >= 1, s.latched ? 0 : 1 - Math.min(48, step + (s.reduced ? cut - step : easeInOut(clamp((cut - step) * 1.5)))) / 48);
    /* 旧名牌：被顶出去，站到手风琴台上，台子慢慢放平 */
    const off = s.latched && fall >= 0.5, py = lerp(YL, 0.18, easeInOut(inv(0.78, 1, th))); nowC.m = T(s.latched ? cx - CW : PX, off ? py : YL + L1, ZS); K.out.set(Math.max(0.16, (off ? py : YL) - 0.02));
    /* 议席：先四分之一签名，再过半站起来 */
    if (sg !== st.sg || vote !== st.v) { st.sg = sg; st.v = vote; const n = order.length, u = vote * goal * 1.03; order.forEach((_, i) => { const v = clamp((u - i / n) / 0.03), w = clamp((sg * sign * 1.03 - i / n) / 0.03); A.C.set(i, v || w * 0.4 * (vote > 0 ? 1 - Math.min(1, vote * 8) : 1), v > 0.4 ? 2 : w > 0.5 ? 1 : 0); }); }
    const over = s.latched || vote > 0.985; A.walls[0].hidden = over; A.walls[1].hidden = !over; glowHall.a = 0.13 + 0.15 * vote;
    /* 管子、压印机、两联文书 */
    pipe.set(A.up.m[10], A.up.m[10] + A.top.m[10], P.up.m[10]); pipe.run(s.latched ? easeInOut(inv(0.06, 0.96, let_)) : 0); const y0 = P.up.m[10], u = th <= 0.14 || th >= 0.46 ? 0 : th < 0.3 ? easeIn(inv(0.14, 0.3, th)) : th < 0.35 ? 1 : 1 - easeInOut(inv(0.35, 0.46, th)); P.set(u, 0); P.seal.a = 0.34 * u; if (th >= 0.3 && !st.landed) { st.landed = true; s.kick(0.6); } if (th < 0.3) st.landed = false;
    slips.forEach((n, i) => {
      n.hidden = !s.latched || let_ < 1; if (n.hidden) return; const un = easeBack(inv(0, 0.12, th), 1.3), c = loc(lerp(0.62, i ? 0.96 : 0.28, un), YT + 0.775 + y0, 0.5), e = easeInOut(inv(0.47 + i * 0.02, 0.7 + i * 0.02, th)), px = i ? PX : PX - CW, py2 = i ? YL + L1 : nowC.m[10], to: V3 = [px, py2 + 0.96, ZS + 0.12]; n.skin = th >= 0.3 ? 1 : 0;
      const w = lerp3(c, to, e), o = seen(0, 1.2 * Math.sin(e * Math.PI)), f = 1 - smooth(inv(0, 0.22, e)), z = lerp(0.6 * Math.min(1, inv(0, 0.06, th) + 0.05), 0.86, smooth(inv(0, 0.3, e))) * (1 + 0.55 * Math.sin(e * Math.PI)); n.m = mul(T(w[0] + o[0], w[1] + Math.sin(e * Math.PI) * 2.6, w[2] + o[1]), RY(lerp(FACE * D2R * (1 - smooth(inv(0.7, 1, e))), TURN * D2R, f)), RX((-Math.PI / 2) * f), S(z), T(0, -0.36 * f, 0));
    });
    bits(s.latched && !s.reduced ? s.T - 0.83 : 0);
    /* 连杆：一头在拉杆上，一头进锁 */
    const r = lerp(-7, 95, s.lever) * D2R, m: Mat = mul(T(at(71, 9.7)[0], 0.95, at(71, 9.7)[1]), RY(71 * D2R)), ap = (x: number, y: number, z: number): V3 => [m[0] * x + m[2] * z + m[9], y + m[10], m[6] * x + m[8] * z + m[11]], a0 = ap(0, Math.cos(r) * 1.9, Math.sin(r) * 1.9); link.hidden = pivot.hidden = s.enter < 1; link.m = aim(a0, [X1 - 0.12, 2.78, ZS]); pivot.m = T(...a0);
    /* 点进某一章时动一小会儿 */
    if (st.ch !== (s.chapter || "")) { st.ch = s.chapter || ""; st.t = 0; } const on = st.ch && !s.reduced && st.t < 6; if (on) { st.t += s.dt; s.awake(); } const fade = on ? Math.min(1, (6 - st.t) * 1.5) : 0;
    boards.forEach((b, i) => { const v = st.ch === "parl" ? Math.max(0, Math.sin(st.t * 3 - i * 0.4)) ** 4 * 0.22 * fade : 0; b.j.m = v ? mul(T(0, v, 0), b.m) : b.m; }); law.on.pen.m = st.ch === "party" && fade ? T(Math.sin(st.t * 4) * 0.22 * fade, 0, 0) : I();
    V.fly.forEach((q2, i) => { const t = (st.t * 0.32 + i / 4) % 1, f = inv(0.05, 0.8, t); if (st.ch !== "elec" || !fade) { const k = i % 2, h = i < 2; q2.n.hidden = false; q2.n.m = mul(T(...(h ? [q2.from[0] + 0.3, 0.72, q2.from[2] + 0.12] as V3 : [q2.to[0], 0.86, 0] as V3)), RY(FACE * D2R), RZ(h ? 0.2 - k * 0.35 : 0.14 - k * 0.3)); return; } q2.n.hidden = t < 0.05 || t > 0.92; if (q2.n.hidden) return; const w = lerp3(q2.from, q2.to, f); w[1] += Math.sin(f * Math.PI) * 0.75 - inv(0.8, 0.92, t) * 0.35; q2.n.m = mul(T(...w), RY(FACE * D2R), RZ(Math.sin(t * 16 + i) * 0.5), S(1 - inv(0.8, 0.92, t) * 0.7)); });
  };
  return {
    lever: L, update, grips: [{ gate: 0, name: { zh: "插进下一位的名牌", en: "Slot in the next Chancellor’s plate" }, label: { zh: "继任者的名牌", en: "Successor’s name plate" }, foot: { node: rack.node, p: [0, 0, 0.5] }, from: { node: rack.node, p: [0, 2.6, 0] }, to: { node: k.table, p: [KX, YL + 0.25, ZS] } }],
    lens: (s) => (s.jam === 0 || (s.gate(0) > 0 && !s.latched && s.pull <= 0.16) ? { at: { node: k.table, p: [KX, YS + 0.12, ZK] }, zoom: 2.3 } : null),
  };
};
const step = (d: string, a: number, b: number, focus: string[], count?: string) => ({ id: d, at: [a, b] as [number, number], focus, count, hot: d === "vote" });
export const model: PaperModel = {
  id: "DE", palette: palette(), scene,
  lever: { meet: 0, ready: ["assembly", "pm"], runs: { main: {
    steps: [step("sign", 0.14, 0.34, ["assembly", "pm"], "signTo"), step("wait", 0.34, 0.46, ["assembly", "pm"]), step("vote", 0.46, 1, ["assembly", "pm"], "goal")],
    gates: [{ at: 0.12, name: { zh: "插进名牌", en: "Slot in the nameplate" }, focus: ["pm", "assembly/seats"] }],
    after: [{ id: "fall", from: 0.15, to: 1.5, focus: ["pm", "assembly"] }, { id: "letter", from: 1.3, to: 2.9, focus: ["president", "pm", "assembly/seats"] }, { id: "thread", from: 2.9, to: 5.3, focus: ["president", "pm"] }],
  } } },
  chapters: { exec: { turn: 12, lift: { lid: 0.7, side: 0.45 } }, parl: { lift: { hall: 0.35, roof: 0.9 } }, elec: { turn: 4 }, jud: { turn: -26, lift: { side: 0.9 } }, local: { turn: 46, lift: { side: 0.6 } }, party: { turn: -6 } },
};
