/* 会动的东西：拉杆、票箱、选票、信封、文书、印章、卷轴、文件夹、日历盘、计票条、推板、转轮、吊牌、管子。
   每个都带一个方法来动它，参数大多是 0…1，国家的 update 里直接调。 */
import { type Paint, type Solid, R4, arcP, ball, box, card, circ, ink, ngon, pipe, prism, rod, skin } from "../engine/geom";
import { type Mat, type V2, type V3, D2R, RX, RY, RZ, S, S3, T, clamp, inv, lerp, lerp3, mul } from "../engine/math";
import { type Node } from "../engine/scene";
import { INK, PT, dot, fillP, ln, pl, rf, ring, rule, speck, washV } from "./paint";
import { type Kit, Part } from "./kit";
import { fit, line } from "./type";

const latin = (s: string) => /^[\x20-\x7e]*$/.test(s);
/** 在纸上居中写一行，放不下就缩小；太长的中文分成两行 */
/** 在花纹里写一行字，自动缩到放得下 */
export const words = (x: CanvasRenderingContext2D, s: string, X: number, Y: number, size: number, w: number, o: { c?: string; f?: string } = {}) => {
  const L = !latin(s) && [...s].length > 6 ? [s.slice(0, Math.ceil(s.length / 2)), s.slice(Math.ceil(s.length / 2))] : latin(s) && s.length > 14 && s.includes(" ") ? split2(s) : [s], z = Math.min(...L.map((t) => fit(x, t, size, w, o.f))); L.forEach((t, i) => line(x, t, X, Y + z * 0.35 + (i - (L.length - 1) / 2) * z * 1.15, z, { align: "center", c: o.c || INK, f: o.f }));
};
const split2 = (s: string) => { const W = s.split(" "); let b = 1, best = 1e9; for (let i = 1; i < W.length; i++) { const d = Math.abs(W.slice(0, i).join(" ").length - W.slice(i).join(" ").length); if (d < best) { best = d; b = i; } } return [W.slice(0, b).join(" "), W.slice(b).join(" ")]; };

/* ───────── 拉杆：各国一样的尺寸，这样操作的手感一样 ───────── */
export const LEVER_R = 6.7;
export class Lever extends Part {
  v = 0;
  /** 0 竖着，1 拉到底 */
  set(v: number) { this.v = v; this.on.arm.m = mul(T(0, 0.95, 0), RX(lerp(-7, 95, v) * D2R)); }
  /** 球在哪（零件自己的坐标） */
  knob(v = this.v): V3 { const a = lerp(-7, 95, v) * D2R; return [0, 0.95 + Math.cos(a) * LEVER_R, Math.sin(a) * LEVER_R]; }
}
export const lever = (k: Kit, o: { base?: string; side?: string; bar?: string; /** 球的纸色，默认红 */ ball?: string } = {}): Lever => {
  const p = new Lever(k, "lever"), b = o.base || "slate", s = o.side || "steel";
  p.put([skin(box(-0.75, 0.75, 0, 0.3, -1.1, 1.1, b), PT.bare), skin(box(-0.62, -0.36, 0.3, 1.5, -0.55, 0.55, s), PT.bare), skin(box(0.36, 0.62, 0.3, 1.5, -0.55, 0.55, s), PT.bare), ball([0.64, 0.95, 0], 0.24, "ochre", 10, 6), ball([-0.64, 0.95, 0], 0.24, "ochre", 10, 6)], { how: "drop" });
  const a = p.joint("arm", { how: "drop" }); a.put(skin(box(-0.24, 0.24, -0.5, LEVER_R - 0.8, -0.24, 0.24, o.bar || "white"), PT.bare), skin(prism(ngon(0, 0, 0.38, 10), LEVER_R - 1.55, LEVER_R - 0.8, b), PT.bare), ball([0, LEVER_R, 0], 1.05, o.ball || "ball", 44, 26)); p.set(0); p.label = [0, 0.3, 1]; p.line = [0, 1.6, 0]; return p;
};

/* ───────── 投票 ───────── */
const slotMark: Record<string, Paint> = {
  round: (x, w, h, P, r) => { speck(x, r, w, h); dot(x, w / 2, h / 2, 0.27, "#F8F5ED"); ring(x, w / 2, h / 2, 0.27, 0.03, INK, 0.7); rule(x, P, 0.06, 0.03, 0.6); },
  square: (x, w, h, P, r) => { speck(x, r, w, h); rf(x, "#F8F5ED", 1, w / 2 - 0.25, h / 2 - 0.25, 0.5, 0.5); pl(x, R4(w / 2 - 0.25, h / 2 - 0.25, 0.5, 0.5), 0.03, 0.7); rule(x, P, 0.06, 0.03, 0.6); },
  sheet: (x, w, h, P, r) => { speck(x, r, w, h); rf(x, "#F8F5ED", 1, w / 2 - 0.2, h / 2 - 0.28, 0.4, 0.56); pl(x, R4(w / 2 - 0.2, h / 2 - 0.28, 0.4, 0.56), 0.03, 0.7); for (let i = 0; i < 3; i++) ln(x, [w / 2 - 0.12, h / 2 - 0.14 + i * 0.14], [w / 2 + 0.12, h / 2 - 0.14 + i * 0.14], 0.025, 0.6); rule(x, P, 0.06, 0.03, 0.6); },
};
/** 投票箱。mark 是正面的记号，和选票的形状对应 */
export const ballotBox = (k: Kit, o: { w?: number; h?: number; m?: string; mark?: "round" | "square" | "sheet"; text?: string } = {}): Part => {
  const w = o.w ?? 1.04, h = o.h ?? 1, p = k.part("box"), M = box(-w / 2, w / 2, 0, h, -w * 0.43, w * 0.43, o.m || "steel"); if (o.text) ink(M.f[1], label(o.text, "#FAF7EF"), { t: o.text }, { den: 1.4 }); else ink(M.f[1], slotMark[o.mark || "sheet"]); ink(M.f[5], PT.slot); p.fold(skin(M, PT.bare)); p.label = [0, h, 0]; p.line = [0, h + 0.3, 0]; return p;
};
/** 选票：一小片纸 */
export const ballot = (o: { s?: number; shape?: "round" | "square" | "sheet"; mark?: boolean } = {}): Solid => { const s = o.s ?? 0.34, P: V2[] = o.shape === "round" ? circ(0, s / 2, s / 2, 16) : o.shape === "square" ? R4(-s / 2, 0, s, s) : R4(-s * 0.4, 0, s * 0.8, s * 1.15); return card(P, "white", [ticket, { m: o.mark ? 1 : 0 }], undefined, 0.02); };
const ticket: Paint = (x, w, h, P, _r, o) => { for (const v of [0.3, 0.52, 0.74]) { ln(x, [w * 0.4, h * v], [w * 0.84, h * v], h * 0.05, 0.6); pl(x, R4(w * 0.16, h * v - h * 0.06, h * 0.12, h * 0.12), h * 0.03, 0.7); } if (o.m) pl(x, [[w * 0.15, h * 0.5], [w * 0.21, h * 0.57], [w * 0.34, h * 0.42]], h * 0.06, 1, "#C5452B", false); pl(x, P, 0.02, 0.6); };
const label = (t: string, bg?: string): Paint => LABELS[bg || "-"] ||= (x, w, h, P, r, o) => { speck(x, r, w, h); if (bg) { rf(x, bg, 0.95, w * 0.12, h * 0.26, w * 0.76, h * 0.48); pl(x, R4(w * 0.12, h * 0.26, w * 0.76, h * 0.48), 0.024, 0.7); } words(x, (o.t as string) || t, w / 2, h / 2, Math.min(0.6, h * 0.42), w * (bg ? 0.68 : 0.82)); rule(x, P, 0.05, 0.028, 0.6); };
const LABELS: Record<string, Paint> = {};
/** 印着字的面：直接 ink(face, textPaint, { t: "字" }) */
export const textPaint = label("");

/* ───────── 纸面的东西（返回一块立体，自己放进节点） ───────── */
/** 信封。底边在原点 */
export const envelope = (o: { w?: number; h?: number; m?: string; seal?: boolean } = {}): Solid => { const w = o.w ?? 0.9, h = o.h ?? 0.58; return card(R4(-w / 2, 0, w, h), o.m || "cream", [envP, { s: o.seal === false ? 0 : 1 }, { den: 1.2 }], [PT.plain], 0.05); };
const envP: Paint = (x, w, h, P, r, o) => { speck(x, r, w, h); fillP(x, [[0, 0], [w, 0], [w / 2, h * 0.6]], "#FFFFFF", 0.35); pl(x, [[0, 0], [w / 2, h * 0.6], [w, 0]], 0.024, 0.7, INK, false); ln(x, [0, h], [w * 0.38, h * 0.46], 0.018, 0.4); ln(x, [w, h], [w * 0.62, h * 0.46], 0.018, 0.4); if (o.s) { dot(x, w / 2, h * 0.56, Math.min(w, h) * 0.15, "#BE3A22"); ring(x, w / 2, h * 0.56, Math.min(w, h) * 0.1, 0.018, "#FFFFFF", 0.6); } pl(x, P, 0.024, 0.6); };
/** 文书：上沿一条色带，中间一个词。两张花纹：0 没盖章，1 盖了章。底边在原点，宽 1.06，高 .72 */
export const doc = (word: string, o: { w?: number; h?: number; band?: string; tilt?: number } = {}): Solid => { const w = o.w ?? 1.06, h = o.h ?? 0.72, io = { den: 1.6 }, q = (s: number) => ({ t: word, b: o.band || "#93A7B7", s, a: o.tilt ?? 0.1 }), M = card(R4(-w / 2, 0, w, h), "white", [docP, q(0), io], [PT.plain], 0.04), f = M.f[0], base = f.ink!; ink(f, docP, q(1), io); f.skins = [f.ink!]; f.ink = base; return M; };
const docP: Paint = (x, w, h, P, r, o) => {
  const t = o.t as string, z = fit(x, t, h * 0.53, w * 0.72); fillP(x, P, "#FCFAF3"); speck(x, r, w, h, 0.6); rf(x, o.b as string, 0.95, 0, 0, w, h * 0.14);
  if (o.s) { x.save(); x.translate(w / 2, h * 0.56); x.rotate(o.a as number); x.strokeStyle = "rgba(190,58,34,.92)"; x.lineWidth = 0.055; x.strokeRect(-w * 0.415, -h * 0.325, w * 0.83, h * 0.65); line(x, t, 0, z * 0.35, z, { align: "center", c: "#BE3A22" }); x.restore(); } else line(x, t, w / 2, h * 0.56 + z * 0.35, z, { align: "center", c: INK }); pl(x, P, 0.03, 0.6);
};
/** 立牌：一块写着字的板。底边在原点 */
export const board = (text: string, o: { w?: number; h?: number; m?: string } = {}): Solid => { const w = o.w ?? 1.8, h = o.h ?? 0.8; return card(R4(-w / 2, 0, w, h), o.m || "white", [textPaint, { t: text }, { den: 1.4 }], [PT.plain]); };

/* ───────── 带机关的零件 ───────── */
/** 印章：架子上一枚章，press(u) 往下压。under(…) 可以知道章面多高 */
export class Stamp extends Part { hi = 1.5; lo = 0.12; y = 1.5; press(u: number) { this.y = lerp(this.hi, this.lo, clamp(u)); this.on.head.m = T(0, this.y, 0); } }
export const stamp = (k: Kit, o: { w?: number; m?: string; faces?: number; h?: number; frame?: boolean } = {}): Stamp => {
  const p = new Stamp(k, "stamp"), w = o.w ?? 1.44, n = o.faces ?? 1; p.hi = o.h ?? 1.5;
  if (o.frame !== false) p.put([rod([0, 0, -0.7], [0, p.hi + 1.1, -0.7], 0.12, "blue"), rod([0, p.hi + 1.1, -0.7], [0, p.hi + 1.1, 0], 0.1, "blue"), box(-w / 2 - 0.2, w / 2 + 0.2, 0, 0.12, -0.9, 0.5, "card")]);
  const h = p.joint("head", { how: "drop" }), g = w / n; h.put(skin(box(-w / 2, w / 2, 0.07, 0.3, -0.34, 0.34, o.m || "slate"), PT.bare), ...Array.from({ length: n }, (_, i) => box(-w / 2 + g * i + 0.02, -w / 2 + g * (i + 1) - 0.02, 0, 0.07, -0.32, 0.32, "ball")), prism(ngon(0, 0, 0.14, 10), 0.3, 0.85, "ochre"), ball([0, 1, 0], 0.22, "ochre", 12, 8)); p.press(0); p.label = [0, p.hi + 1.2, 0]; p.line = p.label; return p;
};
/** 卷轴：open(u) 从上往下展开 */
export class Scroll extends Part { H = 2; open(u: number) { u = clamp(u, 0.02, 1); this.on.sheet.m = S3(1, u, 1, [0, this.H + 0.35, 0]); this.on.foot.m = T(0, this.H * (1 - u), 0); } }
export const scroll = (k: Kit, o: { w?: number; h?: number; text?: string; m?: string; paint?: Paint } = {}): Scroll => {
  const p = new Scroll(k, "scroll"), w = o.w ?? 1.5, h = (p.H = o.h ?? 2), M = card(R4(-w / 2, 0.35, w, h), o.m || "cream", [o.paint || scrollP, { t: o.text || "" }, { den: 1.2 }], [PT.bare], 0.03); p.put([rod([-w / 2 - 0.25, h + 0.38, 0], [w / 2 + 0.25, h + 0.38, 0], 0.17, "rust", 8), rod([-w / 2 - 0.1, 0, -0.1], [-w / 2 - 0.1, h + 0.4, -0.1], 0.08, "slate"), rod([w / 2 + 0.1, 0, -0.1], [w / 2 + 0.1, h + 0.4, -0.1], 0.08, "slate")]);
  p.joint("sheet", { how: "grow" }).put(M); p.joint("foot", { how: "grow" }).put(rod([-w / 2 - 0.2, 0.33, 0.02], [w / 2 + 0.2, 0.33, 0.02], 0.2, "rust", 8)); p.open(1); p.label = [0, h + 0.5, 0]; p.line = [0, h + 0.8, 0]; return p;
};
const scrollP: Paint = (x, w, h, P, r, o) => { speck(x, r, w, h); washV(x, w, h, "#6E4C24", 0.02, 0.1); const t = o.t as string; if (t) words(x, t, w / 2, h * 0.2, 0.34, w * 0.8); for (let i = 0; i < Math.floor((h * 0.6) / 0.17); i++) ln(x, [w * 0.14, h * 0.36 + i * 0.17], [w * (0.6 + r() * 0.26), h * 0.36 + i * 0.17], 0.024, 0.42); rule(x, P, 0.07, 0.024, 0.5); };
/** 族谱：卷轴上印一棵分叉的线图，没有名字 */
export const treeP: Paint = (x, w, h, P, r) => { speck(x, r, w, h); const lv = 4; for (let i = 0; i < lv; i++) { const n = 2 ** i, y = h * (0.14 + i * 0.22); for (let j = 0; j < n; j++) { const X = (w * (j + 0.5)) / n; if (i) { const q = (w * (Math.floor(j / 2) + 0.5)) / (n / 2), y0 = h * (0.14 + (i - 1) * 0.22); pl(x, [[X, y], [X, (y + y0) / 2], [q, (y + y0) / 2], [q, y0]], 0.024, 0.6, INK, false); } } } for (let i = 0; i < lv; i++) { const n = 2 ** i, y = h * (0.14 + i * 0.22); for (let j = 0; j < n; j++) { const X = (w * (j + 0.5)) / n; dot(x, X, y, 0.075, i % 2 ? "#CD9383" : "#8399AB"); ring(x, X, y, 0.075, 0.018, INK, 0.7); } } rule(x, P, 0.06, 0.024, 0.5); };
/** 文件夹：open(u) 掀开封面 */
export class Folder extends Part { open(u: number) { this.on.lid.m = mul(T(0, 0.16, -0.62), RX(-lerp(0, 1.95, clamp(u))), T(0, -0.16, 0.62)); } }
export const folder = (k: Kit, o: { text?: string; m?: string } = {}): Folder => { const p = new Folder(k, "folder"), m = o.m || "sand", B = box(-0.85, 0.85, 0, 0.05, -0.62, 0.62, m), Q = box(-0.76, 0.76, 0.05, 0.15, -0.55, 0.55, "white"), L = box(-0.85, 0.85, 0.16, 0.2, -0.62, 0.62, m); skin(B, PT.bare); skin(Q, PT.sheets, PT.band, { n: 7 }); ink(L.f[5], textPaint, { t: o.text || "" }, { den: 1.3 }); skin(L, PT.bare); p.put([B, Q]); p.joint("lid", { how: "grow" }).put(L); p.open(0); p.label = [0, 0.4, 0]; p.line = [0, 0.7, 0]; return p; };
/** 一本法：放在矮台上，封面写书名。on.pen 是笔（可以不要） */
export const lawBook = (k: Kit, o: { text: string; m?: string; pen?: boolean; base?: boolean } ): Part => {
  const p = k.part("law"), m = o.m || "mauve", y = o.base === false ? 0 : 0.7, L = box(-0.86, 0.86, y + 0.34, y + 0.4, -0.58, 0.58, m); ink(L.f[5], lawP, { t: o.text }, { den: 1.4 }); skin(L, PT.bare);
  if (y) p.put(skin(box(-1.05, 1.05, 0, y, -0.72, 0.72, "card"), PT.bare)); p.put([skin(box(-0.86, 0.86, y, y + 0.1, -0.58, 0.58, m), PT.bare), skin(box(-0.8, 0.8, y + 0.1, y + 0.34, -0.53, 0.53, "white"), PT.sheets), L]);
  if (o.pen !== false) { const n = p.joint("pen", { how: "drop" }); n.sub("nib", prism(ngon(0, 0, 0.012, 6), 0, 0.26, "ochre", { top: ngon(0, 0, 0.08, 6) }), prism(ngon(0, 0, 0.09, 6), 0.26, 1.7, "clay")).m = mul(T(0.42, y + 0.42, 0.12), RZ(-0.34), RX(-0.12)); } p.label = [0, y + 0.5, 0]; p.line = [0, y + 0.8, 0]; return p;
};
const lawP: Paint = (x, w, h, P, r, o) => { speck(x, r, w, h); words(x, o.t as string, w / 2, h / 2, 0.4, w * 0.8, { c: "#FAF7EF" }); rule(x, P, 0.08, 0.03, 0.6); };
/** 日历盘：立着的圆盘，n 格，上面切掉一块。turn(u) 转过几成。可以带一根不动的指针 */
export class Calendar extends Part { cut = 0; turn(u: number) { this.on.dial.m = RZ((2 * Math.PI - 2 * this.cut) * -clamp(u)); } }
export const calendar = (k: Kit, o: { n: number; r?: number; every?: number; m?: string; post?: number; text?: string } ): Calendar => {
  const p = new Calendar(k, "calendar"), r = o.r ?? 1.2, y = o.post ?? r + 0.35, a0 = Math.acos(0.72) / D2R; p.cut = a0 * D2R;
  p.put([rod([0, 0, -0.12], [0, y, -0.12], 0.12, "blue"), skin(box(-r * 0.6, r * 0.6, 0, 0.14, -0.4, 0.4, "card"), PT.bare)]); const g = p.joint("hang", { how: "grow" }); g.m = T(0, y, 0); const d = p.joint("dial", { to: g }); d.put(card(arcP(0, 0, r, r, 90 + a0, 450 - a0, 60), o.m || "white", [dialP, { n: o.n, e: o.every ?? 12, a0 }, { den: 1.2 }], [PT.bare]));
  g.put(rod([0, 0, 0.05], [0, r * 0.9, 0.05], 0.06, "ball"), ball([0, 0, 0.05], 0.11, "ball", 10, 6)); if (o.text) g.sub("text", card(R4(-r * 0.44, -r * 0.58, r * 0.88, r * 0.34), "white", [textPaint, { t: o.text }, { den: 1.5 }], [PT.plain], 0.03)).m = T(0, 0, 0.09); p.label = [0, y + r, 0]; p.line = [0, y + r + 0.3, 0]; return p;
};
export const dialP: Paint = (x, w, h, P, r, o) => {
  const R = w / 2, cy = R * 0.72, a0 = o.a0 as number, n = o.n as number, e = o.e as number; speck(x, r, w, h); dot(x, R, cy, R * 0.99, "#F3EFE6", 0.7); fillP(x, [[R, cy], ...arcP(R, cy, R * 0.7, R * 0.7, 180, 360, 24)], "#BFB3CE", 0.85); ring(x, R, cy, R * 0.7, 0.03, INK, 0.7);
  for (let i = 0; i <= n; i++) { const a = (90 + a0 + (i / n) * (360 - 2 * a0)) * D2R, q = (i % e === 0 ? 0.22 : 0.125) * R; ln(x, [R + Math.cos(a) * R, cy - Math.sin(a) * R], [R + Math.cos(a) * (R - q), cy - Math.sin(a) * (R - q)], i % e === 0 ? 0.05 : 0.026, 0.85); } dot(x, R, cy, 0.17 * R, "#525F73"); dot(x, R, cy, 0.07 * R, "#F8F5ED"); pl(x, P, 0.05, 0.85);
};
/** 很细的东西不描边，不然只看得见边 */
export const thin = (M: Solid) => { M.line = false; return M; };
/** 计票条：横着一条尺，红线是要达到的数，set(u) 推动滑块（u 按总数算） */
export class Tally extends Part { w = 6; set(u: number) { u = clamp(u, 0.001, 1); this.on.fill.m = S3(u, 1, 1, [-this.w / 2, 0, 0]); this.on.slide.m = T(-this.w / 2 + this.w * u, 0, 0); } }
export const tally = (k: Kit, o: { w?: number; mark?: number; marks?: number[]; ticks?: number; m?: string; y?: number; fill?: string } = {}): Tally => {
  const p = new Tally(k, "tally"), w = (p.w = o.w ?? 6), y = o.y ?? 0.5, M = box(-w / 2 - 0.15, w / 2 + 0.15, y, y + 0.7, -0.12, 0.05, o.m || "white"), mk = o.marks || (o.mark === undefined ? [] : [o.mark]); ink(M.f[1], rulerP, { n: o.ticks ?? 20, k: mk }, { den: 1.2 }); p.put(skin(M, PT.bare)); p.put([-0.42, 0.42].map((u) => box(w * u - 0.1, w * u + 0.1, 0, y, -0.25, 0.15, "slate")));
  p.joint("fill", { how: "grow" }).put(box(-w / 2, w / 2, y + 0.08, y + 0.3, 0.05, 0.1, o.fill || "ochre")); p.joint("slide", { how: "grow" }).put(skin(box(-0.13, 0.13, y - 0.1, y + 0.8, 0.05, 0.22, "clay"), PT.bare)); mk.forEach((v) => p.put(thin(box(-w / 2 + w * v - 0.035, -w / 2 + w * v + 0.035, y - 0.12, y + 1, 0.06, 0.12, "ball")), { name: "mark" })); p.set(0); p.label = [0, y + 0.8, 0]; p.line = [0, y + 1.1, 0]; return p;
};
const rulerP: Paint = (x, w, h, P, r, o) => { speck(x, r, w, h); const n = o.n as number, a = 0.15, W = w - 0.3; for (let i = 0; i <= n; i++) ln(x, [a + (W * i) / n, 0], [a + (W * i) / n, h * (i % 5 ? 0.18 : 0.34)], i % 5 ? 0.024 : 0.045, 0.75); (o.k as number[]).forEach((v) => ln(x, [a + W * v, 0], [a + W * v, h], 0.06, 0.95, "#C5452B")); rule(x, P, 0.04, 0.026, 0.5); };
/** 推板：剪刀一样伸缩的架子，前面一块板。set(u) 推出去几成，len 是全长 */
export class Pusher extends Part { len = 3; private bars: Node[] = []; bar(n: Node) { this.bars.push(n); }
  set(u: number) { const n = this.bars.length / 2, L = lerp(0.12, 1, clamp(u)) * this.len, w = L / n, B = Math.hypot(this.len / n, 0.3), a = Math.acos(clamp(w / B)); this.bars.forEach((b, i) => { const j = i >> 1, s = i % 2 ? 1 : -1; b.m = mul(T(-w * (j + 0.5), 0.75, i % 2 ? 0.05 : -0.05), RZ(a * s)); }); this.on.plate.m = T(-L, 0, 0); } }
export const pusher = (k: Kit, o: { len?: number; n?: number; m?: string } = {}): Pusher => {
  const p = new Pusher(k, "pusher"), n = o.n ?? 6; p.len = o.len ?? 3; const B = Math.hypot(p.len / n, 0.3); p.put(skin(box(0, 0.3, 0, 1.5, -0.4, 0.4, "slate"), PT.bare)); const j = p.joint("rack", { how: "grow" }); for (let i = 0; i < n * 2; i++) { const b = j.sub("bar", box(-B / 2, B / 2, -0.04, 0.04, -0.03, 0.03, i % 2 ? "blue" : "steel")); p.bar(b); } p.on.plate = j.sub("plate", skin(box(-0.18, 0, 0.1, 1.4, -0.45, 0.45, o.m || "clay"), PT.band)); p.set(0); p.label = [0, 1.5, 0]; p.line = [0, 1.8, 0]; return p;
};
/** 转轮：竖着的齿轮盘，flat 是平放的。turn(a) 转多少度 */
export class Wheel extends Part { y = 1.2; flat = false; turn(deg: number) { this.on.wheel.m = this.flat ? mul(T(0, this.y, 0), RX(-Math.PI / 2), RZ(-deg * D2R)) : mul(T(0, this.y, 0), RZ(-deg * D2R)); } }
export const wheel = (k: Kit, o: { r?: number; teeth?: number; m?: string; spokes?: number; flat?: boolean; paint?: Paint } = {}): Wheel => {
  const p = new Wheel(k, "wheel"), r = o.r ?? 1, n = o.teeth ?? 16, P: V2[] = Array.from({ length: n * 4 }, (_, i) => { const a = ((i + 0.5) / (n * 4)) * Math.PI * 2, q = i % 4 < 2 ? r : r * 0.88; return [Math.cos(a) * q, Math.sin(a) * q]; }); p.y = r + 0.25;
  if (o.flat) { p.flat = true; p.y = 0.34; p.put(prism(ngon(0, 0, r * 0.3, 16), 0, 0.26, "slate")); } else p.put([box(-0.14, 0.14, 0, r + 0.4, -0.4, -0.2, "slate"), skin(box(-r * 0.6, r * 0.6, 0, 0.14, -0.6, 0.3, "card"), PT.bare)]); p.joint("wheel", { how: "grow" }).put(card(P, o.m || "ochre", [o.paint || wheelP, { n: o.spokes ?? 6 }], undefined, 0.16), ball([0, 0, 0], 0.13, "ball", 10, 6)); p.turn(0); p.label = [0, o.flat ? 0.5 : r * 2 + 0.3, 0]; p.line = [0, o.flat ? 0.8 : r * 2 + 0.6, 0]; return p;
};
const wheelP: Paint = (x, w, h, P, r, o) => { const c = w / 2, n = o.n as number; speck(x, r, w, h); ring(x, c, h / 2, c * 0.72, 0.035, INK, 0.6); ring(x, c, h / 2, c * 0.24, 0.035, INK, 0.6); for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2; ln(x, [c + Math.cos(a) * c * 0.24, h / 2 + Math.sin(a) * c * 0.24], [c + Math.cos(a) * c * 0.72, h / 2 + Math.sin(a) * c * 0.72], 0.05, 0.6); } pl(x, P, 0.03, 0.5); };
/** 吊牌：绳子挂在横杆上，swing(a) 摆多少弧度。texts 给几个字就有几张花纹（用 on.tag.skin 换） */
export class Tag extends Part { h = 2.6; swing(a: number) { this.on.tag.m = mul(T(0, this.h, 0), RZ(a)); } }
export const tag = (k: Kit, o: { texts: string[]; w?: number; h?: number; m?: string; post?: boolean } ): Tag => {
  const p = new Tag(k, "tag"), w = o.w ?? 1.3, h = o.h ?? 0.72, L = 0.55; if (o.post !== false) p.put([rod([w / 2 + 0.3, 0, 0], [w / 2 + 0.3, p.h, 0], 0.1, "slate"), rod([w / 2 + 0.34, p.h, 0], [-0.1, p.h, 0], 0.08, "slate"), prism(ngon(w / 2 + 0.3, 0, 0.32, 12), 0, 0.1, "card")]);
  const n = p.joint("tag", { how: "grow" }), P: V2[] = [[-w / 2, -L - h], [w / 2, -L - h], [w / 2, -L - 0.16], [w / 2 - 0.16, -L], [-w / 2 + 0.16, -L], [-w / 2, -L - 0.16]], M = card(P, o.m || "cream", [tagP, { t: o.texts[0] }, { den: 1.4 }], [PT.plain], 0.04), f = M.f[0], base = f.ink!; f.skins = o.texts.slice(1).map((t) => { ink(f, tagP, { t }, { den: 1.4 }); return f.ink!; }); f.ink = base; n.put(M, rod([0, 0, 0], [0, -L - 0.06, 0], 0.03, "rust", 4)); p.swing(0); p.label = [0, p.h, 0]; p.line = [0, p.h + 0.3, 0]; return p;
};
const tagP: Paint = (x, w, h, P, r, o) => { speck(x, r, w, h); dot(x, w / 2, 0.11, 0.05, "#20283A", 0.85); words(x, o.t as string, w / 2, h * 0.58, 0.36, w * 0.84); rule(x, P, 0.05, 0.026, 0.55); };
/** 透明管子和里面走的小筒。path 是经过的点；run(u) 小筒走到几成，0 和 1 时看不见 */
export class Tube extends Part { path: V3[] = []; private L: number[] = [0];
  len(P: V3[]) { this.path = P; for (let i = 1; i < P.length; i++) this.L[i] = this.L[i - 1] + Math.hypot(...([0, 1, 2].map((k) => P[i][k] - P[i - 1][k]) as V3)); }
  at(u: number): V3 { const t = clamp(u) * this.L[this.L.length - 1]; let i = 1; while (i < this.path.length - 1 && this.L[i] < t) i++; return lerp3(this.path[i - 1], this.path[i], inv(this.L[i - 1], this.L[i], t)); }
  run(u: number) { const c = this.on.can; c.hidden = u <= 0 || u >= 1; if (c.hidden) return; const a = this.at(u), b = this.at(u + 0.01), d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], h = Math.hypot(d[0], d[2]); c.m = mul(T(...a), RY(Math.atan2(d[0], d[2])), RX(-Math.atan2(d[1], h))); } }
export const tube = (k: Kit, path: V3[], o: { r?: number; bend?: number; m?: string } = {}): Tube => {
  const p = new Tube(k, "tube"), r = o.r ?? 0.2, G = pipe(path, r, "glass", { bend: o.bend ?? 0.7, n: 10, alpha: 0.34 }); G.noCast = true; const Q: V3[] = []; for (let i = 0; i * 10 < G.v.length; i++) { const c: V3 = [0, 0, 0]; for (let j = 0; j < 10; j++) for (let e = 0; e < 3; e++) c[e] += G.v[i * 10 + j][e] / 10; Q.push(c); } p.len(Q);
  const total = Q.length, rings: Solid[] = []; for (let i = 0; i < 7; i++) { const u = (i + 0.5) / 7, a = p.at(u), b = p.at(u + 0.004); if (Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) > 1e-4) { const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = Math.hypot(...d); rings.push(rod(a, [a[0] + (d[0] / l) * 0.11, a[1] + (d[1] / l) * 0.11, a[2] + (d[2] / l) * 0.11], r * 2.3, "blue", 10)); } } void total;
  p.put([G, ...rings], { how: "grow", base: path[0] }); const c = p.joint("can"); c.put(rod([0, 0, -0.3], [0, 0, 0.3], r * 1.55, o.m || "clay", 10), rod([0, 0, -0.16], [0, 0, 0.16], r * 1.62, "white", 10)); c.hidden = true; p.label = path[0]; p.line = path[0]; return p;
};
/** 竖着上去、横着走、再竖着下来的管子，三段能分别跟着楼层抬高。a、b 是两头，top 是横着那段的高度。
    set(a, top, b) 三处各抬高多少；run(u) 小筒走到几成 */
export class Riser extends Part { a: V3 = [0, 0, 0]; b: V3 = [0, 0, 0]; top0 = 0; r = 0.7; private P: V3[] = []; private L: number[] = [];
  set(la = 0, lt = 0, lb = 0) {
    const { a, b, r } = this, y = this.top0 + lt, A: V3 = [a[0], a[1] + la, a[2]], B: V3 = [b[0], b[1] + lb, b[2]]; this.on.arch.m = T(0, lt, 0); this.on.legA.m = mul(T(...A), S3(1, y - r - A[1], 1)); this.on.legB.m = mul(T(...B), S3(1, y - r - B[1], 1));
    const d = Math.hypot(b[0] - a[0], b[2] - a[2]) || 1, ux = (b[0] - a[0]) / d, uz = (b[2] - a[2]) / d, turn = (x: number, z: number, s: number): V3[] => Array.from({ length: 7 }, (_, i) => { const t = (i / 6) * Math.PI * 0.5, h = s > 0 ? 1 - Math.cos(t) : 1 - Math.sin(t), v = s > 0 ? Math.sin(t) : Math.cos(t); return [x + s * ux * r * h, y - r + r * v, z + s * uz * r * h]; });
    this.P = [A, ...turn(a[0], a[2], 1), ...turn(b[0], b[2], -1), B]; this.L = [0]; for (let i = 1; i < this.P.length; i++) this.L[i] = this.L[i - 1] + Math.hypot(...([0, 1, 2].map((k) => this.P[i][k] - this.P[i - 1][k]) as V3));
  }
  at(u: number): V3 { const t = clamp(u) * this.L[this.L.length - 1]; let i = 1; while (i < this.P.length - 1 && this.L[i] < t) i++; return lerp3(this.P[i - 1], this.P[i], inv(this.L[i - 1], this.L[i], t)); }
  run(u: number) { const c = this.on.can; c.hidden = u <= 0 || u >= 1; if (!c.hidden) c.m = aim(this.at(u - 0.01), this.at(u + 0.01), 1); }
}
export const riser = (k: Kit, a: V3, b: V3, top: number, o: { r?: number; bend?: number; m?: string } = {}): Riser => {
  const p = new Riser(k, "riser"), r = o.r ?? 0.2, q = (p.r = o.bend ?? 0.7); p.a = a; p.b = b; p.top0 = top; const G = (M: Solid) => { M.noCast = true; return M; }, ring = (c: V3) => prism(ngon(c[0], c[2], r * 1.18, 12), c[1], c[1] + 0.12, "steel"), d = Math.hypot(b[0] - a[0], b[2] - a[2]) || 1, u = [(b[0] - a[0]) / d, (b[2] - a[2]) / d], n = Math.max(1, Math.round(d / 2.6));
  const h = p.joint("arch", { how: "grow", base: a }); h.put(G(pipe([[a[0], top - q - 0.01, a[2]], [a[0], top, a[2]], [b[0], top, b[2]], [b[0], top - q - 0.01, b[2]]], r, "glass", { bend: q, n: 12, alpha: 0.34 })), ring([a[0], top - q - 0.06, a[2]]), ring([b[0], top - q - 0.06, b[2]]));
  for (let i = 0; i < n; i++) { const t = q + 0.3 + ((d - 2 * q - 0.6) * (i + 0.5)) / n; h.put(rod([a[0] + u[0] * (t - 0.06), top, a[2] + u[1] * (t - 0.06)], [a[0] + u[0] * (t + 0.06), top, a[2] + u[1] * (t + 0.06)], r * 2.36, "steel", 12)); }
  for (const s of ["legA", "legB"]) p.joint(s, { how: "grow", base: a }).put(G(pipe([[0, 0, 0], [0, 1, 0]], r, "glass", { bend: 0, n: 12, alpha: 0.34 })));
  const c = p.joint("can"); c.put(rod([0, 0, -0.34], [0, 0, 0.34], r * 1.55, o.m || "clay", 10), rod([0, 0, -0.18], [0, 0, 0.18], r * 1.64, "white", 10)); c.hidden = true; p.set(); p.label = [a[0], top, a[2]]; p.line = p.label; return p;
};
/** 把一根沿 z 轴、长 1 的东西摆到 a、b 之间。len 不给就拉到刚好够长（连杆、绳子用） */
export const aim = (a: V3, b: V3, len?: number): Mat => { const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], h = Math.hypot(d[0], d[2]), L = Math.hypot(h, d[1]); return mul(T(...a), RY(Math.atan2(d[0], d[2])), RX(-Math.atan2(d[1], h)), S3(1, 1, len ?? Math.max(1e-3, L))); };
/** 两头会动的连杆：给 aim() 用，长 1 */
export const strut = (w = 0.13, m = "steel"): Solid => rod([0, 0, 0], [0, 0, 1], w, m);
/** 让一张立着的纸片平放：给它的矩阵乘上这个 */
export const flat = (at: V3, turn = 0, s = 1): Mat => mul(T(...at), RY(turn), RX(-Math.PI / 2), S(s));
/** 手风琴台：折叠的台子，set(h) 改高度 */
export class Bellows extends Part { H = 3; set(h: number) { const u = Math.max(0.02, (h - 0.14) / (this.H - 0.14)); this.on.folds.m = S3(1, u, 1); this.on.top.m = T(0, h, 0); } }
export const bellows = (k: Kit, o: { w?: number; d?: number; h?: number; n?: number; m?: string; m2?: string } = {}): Bellows => {
  const p = new Bellows(k, "bellows"), w = (o.w ?? 1.9) / 2, d = (o.d ?? 1.72) / 2, n = o.n ?? 8, H = (p.H = o.h ?? 3), st = (H - 0.14) / n, f = p.joint("folds", { how: "grow" });
  for (let i = 0; i < n; i++) { const a = i % 2 ? 0.16 : 0, b = i % 2 ? 0 : 0.16, r4 = (e: number): V2[] => [[-w + e, d - e], [w - e, d - e], [w - e, -d + e], [-w + e, -d + e]]; f.put(prism(r4(a), i * st, (i + 1) * st, i % 2 ? o.m2 || "mauve" : o.m || "white", { top: r4(b) })); } p.joint("top", { how: "grow" }).put(skin(box(-w - 0.03, w + 0.03, -0.14, 0, -d - 0.03, d + 0.03, "steel"), PT.bare)); p.set(H); p.label = [0, H, d]; p.line = [0, H + 0.4, 0]; return p;
};
