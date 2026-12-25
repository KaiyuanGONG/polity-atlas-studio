/* 人和名牌。没有五官，没有性别特征，只有外形、头发的色块和衣服颜色。 */
import { type Paint, type Solid, R4, arcP, card, ink, ngon, prism } from "../engine/geom";
import { type V2, D2R, RY, S, T, mul } from "../engine/math";
import { COAT, HAIR, INK, PT, brush, dot, fillP, head, lightOf, ln, pl, rf, shadeOf, speck } from "./paint";
import { type Kit, type Part, FACE } from "./kit";
import { fit, line } from "./type";

const arcUp = (cx: number, cy: number, rx: number, ry: number, a0: number, a1: number, n: number): V2[] => arcP(cx, cy, rx, ry, a0, a1, n);
const SIL: V2[] = [...arcUp(0, 2.16, 0.27, 0.27, -68, 248, 18), ...arcUp(-0.31, 1.66, 0.25, 0.24, 90, 180, 5), [-0.56, 1.0], [-0.45, 0.93], [-0.4, 0.74], [-0.32, 0.74], [-0.34, 0], [0.34, 0], [0.32, 0.74], [0.4, 0.74], [0.45, 0.93], [0.56, 1.0], ...arcUp(0.31, 1.66, 0.25, 0.24, 0, 90, 5)];
const figP: Paint = (x, w, h, P, _r, o) => {
  const c = w / 2, Y = (v: number) => h - v, q = (a: V2[]) => a.map(([p, v]): V2 => [c + p, Y(v)]), f = (a: V2[], col: string, al = 1) => fillP(x, q(a), col, al), coat = o.c as string, k = o.k as number;
  fillP(x, P, coat); f([[-0.6, 1.95], [-0.36, 1.95], [-0.4, 0.7], [-0.6, 0.7]], lightOf(coat)); f([[0, 1.95], [0.6, 1.95], [0.6, 0.7], [0, 0.7]], shadeOf(coat), 0.72);
  f([[-0.42, 0.745], [-0.015, 0.745], [-0.03, 0], [-0.42, 0]], "#535D70"); f([[0.015, 0.745], [0.42, 0.745], [0.42, 0], [0.03, 0]], "#3B4454"); f([[-0.018, 0.75], [0.018, 0.75], [0.03, 0], [-0.03, 0]], "#ECE8DD");
  for (const s of [-1, 1]) { x.beginPath(); x.arc(c + s * 0.19, Y(0), 0.13, Math.PI, 0); x.fillStyle = "#232A38"; x.fill(); ln(x, [c + s * 0.37, Y(1.62)], [c + s * 0.4, Y(0.96)], 0.026, 0.6); dot(x, c + s * 0.485, Y(0.97), 0.075, "#E3D3C2"); }
  if (o.b) { ln(x, [c, Y(1.88)], [c, Y(0.75)], 0.024, 0.55); ln(x, [c - 0.3, Y(1.2)], [c + 0.3, Y(1.2)], 0.024, 0.45); }
  else { f([[-0.18, 1.92], [0.18, 1.92], [0, 1.32]], "#FAF7EF"); f([[0, 1.92], [0.18, 1.92], [0, 1.32]], "#CFCAC4", 0.8); ln(x, [c - 0.18, Y(1.92)], [c, Y(1.32)], 0.024, 0.6); ln(x, [c + 0.18, Y(1.92)], [c, Y(1.32)], 0.024, 0.6); ln(x, [c, Y(1.32)], [c, Y(0.75)], 0.024, 0.6); if (k % 2) f([[0.14, 1.36], [0.27, 1.36], [0.27, 1.25], [0.14, 1.25]], "#FAF7EF", 0.9); else dot(x, c - 0.2, Y(1.32), 0.055, "#FAF7EF"); for (const v of [1.12, 0.94]) dot(x, c - 0.055, Y(v), 0.022, INK, 0.7); }
  head(x, c, Y(2.16), 0.27, k, !!o.b); pl(x, P, 0.028, 0.5);
};
/** 立着的人形纸片，脚底在原点，高 2.43（通常再缩到 0.6 倍） */
export const figure = (coat = COAT[0], hair = 0): Solid => { const o = { c: coat, k: hair }; return card(SIL, "white", [figP, o, { den: 1.4 }], [figP, { ...o, b: 1 }, { den: 1.1 }]); };

export interface PersonOpt { coat?: string; hair?: number; s?: number; /** 手里拿的纸片 */ holds?: Solid; base?: string }
/** 一个纸人。on.body 是人（可以挪、可以斜），on.hand 是手里的东西 */
export const person = (k: Kit, o: PersonOpt = {}): Part => {
  const p = k.part("person"), s = o.s ?? 0.62, foot = prism(ngon(0, 0, 0.42 * s, 14), 0, 0.05, "card"); foot.f.forEach((f, i) => i > 14 && ink(f, PT.bare));
  p.put(foot, { how: "grow" }); const b = p.joint("body", { how: "drop" }); b.sub("fig", figure(o.coat ?? COAT[0], o.hair ?? 0)).m = mul(T(0, 0.04, 0.02), S(s)); if (o.holds) { const h = b.sub("hand", o.holds); h.m = T(0, 1.05 * s, 0.1); p.on.hand = h; }
  p.label = [0, 2.5 * s, 0]; p.line = [0, 2.9 * s, 0]; return p;
};
/** 一群人。at 是每个人的位置；on.p0、on.p1… 是每个人 */
export const crowd = (k: Kit, at: V2[], o: { s?: number; coats?: string[]; seed?: number; turn?: number } = {}): Part => {
  const p = k.part("crowd"), s = o.s ?? 0.6, C = o.coats || COAT; at.forEach(([x, z], i) => { const j = i + (o.seed || 0), n = p.joint("p" + i, { how: "pop" }); n.m = mul(T(x, 0, z), RY(((o.turn ?? FACE) + ((j % 3) - 1) * 11) * D2R), S(s)); n.put(prism(ngon(0, 0, 0.42, 12), 0, 0.03, "card")); n.sub("fig", figure(C[j % C.length], j % HAIR.length)); });
  const c = at[Math.floor(at.length / 2)] || [0, 0]; p.label = [c[0], 2.5 * s, c[1]]; p.line = [c[0], 2.9 * s, c[1]]; return p;
};

/* ───────── 名牌 ───────── */
export const PLATE_H = 2.44;
const PLATE: V2[] = [[-0.95, 0], [0.95, 0], [0.95, 0.92], [0.8, 0.92], ...arcUp(0, 0.92, 0.8, 0.74, 0, 74, 8), ...arcUp(0, 2.02, 0.42, 0.42, -58, 238, 22), ...arcUp(0, 0.92, 0.8, 0.74, 106, 180, 8), [-0.95, 0.92]];
const plateP: Paint = (x, w, h, P, r, o) => {
  const c = w / 2, Y = (v: number) => h - v, q = (a: V2[]) => a.map(([p, v]): V2 => [c + p, Y(v)]), f = (a: V2[], col: string, al = 1) => fillP(x, q(a), col, al), coat = o.c as string, t = o.t as string;
  fillP(x, P, coat); f([[0, 1.72], [0.95, 1.72], [0.95, 0.9], [0, 0.9]], shadeOf(coat, 0.34), 0.7);
  if (!o.b) { f([[-0.24, 1.72], [0.24, 1.72], [0, 0.98]], "#FAF7EF"); f([[0, 1.72], [0.24, 1.72], [0, 0.98]], "#CFCAC4", 0.8); ln(x, [c - 0.24, Y(1.72)], [c, Y(0.98)], 0.03, 0.6); ln(x, [c + 0.24, Y(1.72)], [c, Y(0.98)], 0.03, 0.6); }
  head(x, c, Y(2.02), 0.42, o.k as number, !!o.b); f([[-0.96, 0.92], [0.96, 0.92], [0.96, -0.02], [-0.96, -0.02]], "#FBF8F0"); speck(x, r, w, h, 0.5); ln(x, [0, Y(0.92)], [w, Y(0.92)], 0.05, 0.85);
  if (o.b) for (let i = 0; i < 3; i++) ln(x, [c - 0.7, Y(0.7 - i * 0.22)], [c + 0.7, Y(0.7 - i * 0.22)], 0.026, 0.4);
  else if (o.blank) brush(x, [[c - 0.6, Y(0.42)], [c - 0.1, Y(0.4)], [c + 0.6, Y(0.42)]], 0.05, { a: 0.35 });
  else { ln(x, [c - 0.82, Y(0.1)], [c + 0.82, Y(0.1)], 0.026, 0.6); const n = [...t].length, z = fit(x, t, n > 2 && !/^[\x20-\x7e]+$/.test(t) ? 0.55 : 0.6, 1.6); line(x, t, c, Y(0.5) + z * 0.36, z, { align: "center", c: INK, ls: /^[\x20-\x7e]+$/.test(t) ? 0 : n > 2 ? 0.02 : 0.12 }); }
  pl(x, P, 0.036, 0.75);
};
/** 名牌：上面是人的外形，下面一条写名字。底边在原点，宽 1.9，高 2.44。text 留空就是还没写名字的 */
export const nameplate = (text: string, coat = COAT[2], hair = 1): Solid => { const o = { c: coat, k: hair, t: text, blank: !text }; return card(PLATE, "white", [plateP, o, { den: 1.3 }], [plateP, { ...o, b: 1 }]); };
/** 名牌做成的零件：立在一个小座上。on.plate 是牌子 */
export const plate = (k: Kit, o: { text?: string; coat?: string; hair?: number; s?: number } = {}): Part => {
  const p = k.part("plate"), s = o.s ?? 0.7, foot = prism(R4(-0.8 * s, -0.3 * s, 1.6 * s, 0.6 * s), 0, 0.16 * s, "steel"); foot.f.forEach((f) => ink(f, PT.bare)); p.put(foot); const n = p.joint("plate", { how: "drop" }); n.sub("card", nameplate(o.text || "", o.coat, o.hair)).m = mul(T(0, 0.14 * s, 0.03), S(s)); p.label = [0, 2.5 * s, 0]; p.line = [0, 2.9 * s, 0]; return p;
};
/** 小纸人：半身，手里可以举票。议席用它。四张花纹：0 空手，1 拿着签过名的纸，2 投出这一票（暖色），3 投出这一票（冷色） */
export const MINI: V2[] = [[-0.28, 0], [0.28, 0], [0.21, 0.48], [0.12, 0.5], ...arcUp(0, 0.66, 0.17, 0.17, -40, 220, 12), [-0.12, 0.5], [-0.21, 0.48]];
const miniP: Paint = (x, w, h, P, _r, o) => {
  const c = w / 2, m = o.m as number, coat = m === 2 ? "#F6E2B8" : m === 3 ? "#B9CBDD" : (o.c as string), Y = (v: number) => h - v; fillP(x, P, coat); fillP(x, [[c, Y(0.5)], [c + 0.21, Y(0.48)], [c + 0.28, h], [c, h]], shadeOf(coat, m > 1 ? 0.22 : 0.4), 0.7);
  dot(x, c, Y(0.66), 0.17, m > 1 ? "#F3DFC0" : "#D8C7B6"); x.save(); x.beginPath(); x.arc(c, Y(0.66), 0.17, 0, 7); x.clip(); rf(x, m > 1 ? "#6A4B34" : (HAIR[(o.k as number) % 6]), 1, c - 0.2, Y(0.86), 0.4, 0.16); rf(x, "#1E1A1E", 0.24, c, Y(0.9), 0.2, 0.5); x.restore();
  if (m && !o.b) { rf(x, "#FFFDF6", 1, c - 0.15, Y(0.38), 0.3, 0.24); pl(x, R4(c - 0.15, Y(0.38), 0.3, 0.24), 0.02, 0.7); if (m === 1) pl(x, [[c - 0.11, Y(0.22)], [c - 0.02, Y(0.3)], [c + 0.02, Y(0.22)], [c + 0.11, Y(0.28)]], 0.028, 0.9, INK, false); else if (m === 2) pl(x, [[c - 0.07, Y(0.26)], [c - 0.01, Y(0.2)], [c + 0.09, Y(0.33)]], 0.045, 1, "#C5452B", false); else ln(x, [c - 0.09, Y(0.26)], [c + 0.09, Y(0.26)], 0.045, 0.9); } pl(x, P, 0.026, 0.55);
};
export const mini = (coat: string, hair = 0): Solid => {
  const io = { den: 1.2, grain: 0.4 }, o = (m: number, b = 0) => ({ c: coat, k: hair, m, b }), M = card(MINI, "white", [miniP, o(0), io], [miniP, o(0, 1), io], 0.05); M.f.length = 2; /* 太小，侧边省掉 */
  [0, 1].forEach((b) => { const f = M.f[b], base = f.ink!; f.skins = [1, 2, 3].map((m) => { ink(f, miniP, o(m, b), io); return f.ink!; }); f.ink = base; }); M.line = false; return M;
};
