/* 自动拼用的零件：每一项制度一种，取值不同样子就不同。都由公用零件拼成，不写任何一国的名字。 */
import {
  type Chamber, type Kit, type Paint, type Part, type Solid, type V2, type V3, COAT, D2R, FACE, PT, R4, RX, RY, S, T, at, ballotBox, bench, blankBoard, board, box, card, circ, colonnade, court, dome, envelope, folder, hall, hemicycle, house, ink, lawBook, lawcourt, mini, mul, nameplate, ngon,
  office, paint, plinth, prism, rod, roundTable, scroll, seen, skin, stamp, tower, treeP, wheel,
} from "../kit";
import { type Look } from "./look";
import { type Auto, type House } from "./types";

const { dot, ln, pl, rf, ring, rule, speck } = paint;
export const bare = (M: Solid) => skin(M, PT.bare);
/** 全景里的“右、前、高” → 转盘坐标 */
export const spot = (x: number, z: number, y = 0): V3 => { const [a, b] = seen(x, z); return [a, y, b]; };
/** 从正对看的人那个方向起，向右转多少度 */
export const rim = (deg: number, r: number): V2 => at(deg + FACE, r);
type Where = [number, number];
/** 牌子往后仰、偏向灯那一边，夜里字才看得清 */
export const SIGN = 12, LEAN = (y = 0) => mul(T(0, y, 0), RX(-32 * D2R));

/* ───────── 小牌子：写明这一处是什么办法 ───────── */
export const signpost = (k: Kit, text: string, where: Where, o: { w?: number; m?: string; h?: number; rise?: number; to?: string } = {}) => {
  const p = k.part("sign"), w = o.w ?? 2, y = o.h ?? 0.5; p.put([rod([-w * 0.3, 0, -0.12], [-w * 0.3, y + 0.12, -0.12], 0.09, "slate"), rod([w * 0.3, 0, -0.12], [w * 0.3, y + 0.12, -0.12], 0.09, "slate")], { how: "grow" }); const n = p.joint("board", { how: "grow" }); n.sub("b", board(text, { w, h: 0.74, m: o.m || "cream" })).m = LEAN(y);
  k.place(p, { at: seen(...where), turn: SIGN, rise: o.rise ?? 0.8, org: undefined }); if (o.to) k.belong(o.to, p.node); return p;
};
/** 放大镜：谁手里有它，谁就能审查法律 */
const lensP: Paint = (x, w, h) => { const c = w / 2; dot(x, c, h / 2, c, "#DCE6EA"); ln(x, [c * 0.5, h * 0.36], [c * 0.86, h * 0.2], 0.06, 0.5, "#FFFFFF"); for (let i = 0; i < 3; i++) ln(x, [c * 0.5, h * (0.42 + i * 0.13)], [c * (1.5 - i * 0.12), h * (0.42 + i * 0.13)], 0.034, 0.6); ring(x, c, h / 2, c * 0.9, c * 0.2, "#525F73", 1); };
export const glass = (s = 1): Solid[] => [card(circ(0, 0.92 * s, 0.42 * s, 24), "white", [lensP], undefined, 0.06), rod([0, 0, -0.03], [0, 0.5 * s, -0.03], 0.12 * s, "ochre")];

/* ───────── 议会 ───────── */
const LOW: Record<Look["hall"], (k: Kit, L: Look) => Part> = {
  gable: (k, L) => hall(k, { w: 6.4, d: 2.2, h: 3, base: 0.3, kind: "gable", roof: L.a, wall: L.wall, trim: L.c, lift: "back", roofH: 1.2, open: 1.6 }),
  hip: (k, L) => house(k, { w: 6.4, d: 2.2, h: 3.5, floors: 2, bays: 7, kind: "hip", roof: L.a, wall: L.wall, trim: L.c, lift: "back", roofH: 1, door: false }),
  dome: (k, L) => dome(k, { w: 5.8, d: 2.4, h: 2.3, r: 1.15, roof: L.a, wall: L.wall, trim: L.c, lift: "back", open: 1.6 }),
  columns: (k, L) => { const p = colonnade(k, { w: 6.4, d: 1.4, h: 3.2, n: 8, pediment: true, top: L.wall, m: L.wall, base: 0.3 }); p.put(bare(box(-2.9, 2.9, 0.3, 3.2, -0.62, -0.5, L.a))); return p; },
  rotunda: (k, L) => { const p = colonnade(k, { w: 5, h: 3.2, n: 12, round: true, top: L.a, m: L.wall, base: 0.3 }); p.put(bare(prism(ngon(0, 0, 1.7, 24), 0.3, 3.2, L.b))); return p; },
  office: (k, L) => office(k, { w: 6.2, d: 1.9, h: 3.9, floors: 4, bays: 10, roof: L.a, wall: L.wall, trim: L.c, lift: "back" }),
  fold: (k, L) => hall(k, { w: 6.4, d: 2.2, h: 3, base: 0.3, kind: "fold", roof: L.a, wall: L.wall, trim: L.c, lift: "back", arch: false, open: 1.6 }),
  court: (k, L) => court(k, { w: 6.6, d: 3.4, h: 2.9, roof: L.a, wall: L.wall, trim: L.c, lift: "back", roofH: 0.8 }),
  arcade: (k, L) => hall(k, { w: 6.4, d: 2.2, h: 3.2, base: 0.3, kind: "flat", roof: L.a, wall: L.wall, trim: L.c, lift: "back", floors: 1, open: 1.6 }),
};
export interface Seats { C: Chamber; known: boolean; root: Part; /** 台上一点 → 转盘坐标 */ to(x: number, y: number, z: number): V3 }
/* 按来路分颜色：选出来的几种衣服混着坐，任命的、别的机构选的各一种 */
const wayCoat = (way: string) => (/vote|Ballot|voteBy|lists|districts/.test(way) && !/body|localRep|sector|chosenBy/i.test(way) ? undefined : /appoint|named|byOffice|heir/i.test(way) ? "#D3BE9A" : "#66748A");
export const assembly = (k: Kit, L: Look, h: House, o: { org: string; at: Where; scale: number; limit: number; turn: number; back: boolean; sign: string }): Seats => {
  const g = k.part(o.org), s = o.scale, [x, z] = seen(...o.at); g.label = o.back ? [0, 5.6, -4.2] : [0, 1.6, -3.2]; g.line = [0, 2.4, 0];
  const n = h.seats, blocs = n && h.groups.length > 1 && h.groups.every((q) => q.n) && h.groups.reduce((a, q) => a + (q.n || 0), 0) === n ? h.groups.map((q) => ({ n: q.n!, coat: wayCoat(q.way) })) : null, mixed = blocs && new Set(blocs.map((b) => b.coat || "")).size > 1;
  k.place(g, { org: o.org, at: [x, z], turn: o.turn, scale: s });
  k.place(plinth(k, { w: 7.8, round: true, tiers: 1, h: 0.42, m: L.a, cap: "white" }), { to: g.node });
  const C = hemicycle(k, { seats: n ? (mixed ? blocs!.map((b, i) => ({ n: b.n, coat: b.coat || COAT[i % 4] })) : n) : 1, limit: o.limit, rows: n ? undefined : 5, r0: 1.35, r1: 3.35, mat: "card", tilt: 0.2, lift: o.org === "house" ? "hall" : "hall2", open: 1.1 }); if (!n) C.list[0].node.hidden = true;
  k.place(C, { to: g.node, m: T(0, 0.42, 0) });
  if (o.back) k.place(LOW[L.hall](k, L), { to: g.node, m: T(0, 0, L.hall === "rotunda" ? -5.4 : L.hall === "court" ? -5.7 : -5) });
  /* 席数写在台前的白地上 */
  const b = k.part("count"), j = b.joint("board", { how: "grow" }), big = 1 / Math.sqrt(s); j.sub("b", board(o.sign, { w: 2.5 * big, h: 0.74 * big, m: "cream" })).m = LEAN(); k.place(b, { to: g.node, m: mul(T(o.org === "house" ? -0.9 : 0, 0.43, o.org === "house" ? 2.75 : 2.2), RY((SIGN - o.turn) * D2R)) });
  const c = Math.cos(o.turn * D2R), q = Math.sin(o.turn * D2R); return { C, known: !!n, root: g, to: (X, Y, Z) => [x + (X * c + Z * q) * s, Y * s, z + (-X * q + Z * c) * s] };
};

/* ───────── 元首和政府的楼。全国一样高 ───────── */
export const headHouse = (k: Kit, L: Look): Part => {
  const o = { wall: L.wall, roof: L.b, trim: L.c, lift: "side" }; switch (L.head) {
    case "pyramid": return tower(k, { ...o, top: "pyramid", w: 1.9, h: 3.7, roofH: 1.6 }); case "flat": return tower(k, { ...o, top: "flat", w: 2, h: 5.1 }); case "lantern": return tower(k, { ...o, top: "lantern", w: 1.8, h: 3.4, roofH: 0.95 });
    case "house": return house(k, { ...o, w: 2.7, d: 2, h: 4.1, floors: 3, kind: "hip", roofH: 1.2 }); case "arched": return tower(k, { ...o, top: "pyramid", w: 2.2, h: 4.2, arch: true, roofH: 1.1 }); default: return tower(k, { ...o, top: "platform", w: 1.7, h: 5 });
  }
};
export const govHouse = (k: Kit, L: Look): Part => {
  const o = { wall: L.wall, roof: L.b, trim: L.c, lift: "side", w: 3.4, d: 2.2 }; switch (L.gov) {
    case "hip": return house(k, { ...o, h: 2.1, floors: 2, kind: "hip", roofH: 0.8 }); case "gable": return house(k, { ...o, h: 2.1, floors: 2, kind: "gable", roofH: 0.9 }); case "shed": return house(k, { ...o, h: 2.1, floors: 2, kind: "shed", roofH: 0.8 }); case "pyramid": return house(k, { ...o, w: 2.8, d: 2.5, h: 1.9, floors: 2, kind: "pyramid", roofH: 1, arch: true });
    case "stack": { const p = office(k, { ...o, h: 1.4, floors: 2, bays: 7 }), q = office(k, { ...o, w: 2.2, d: 1.6, h: 1, floors: 1, bays: 4, trim: L.a }); k.place(q, { to: p.top, m: T(0.3, 1.6, 0) }); p.label = [0, 3, 0]; p.line = [0, 3.2, 0]; return p; } default: return office(k, { ...o, h: 2.4, floors: 3, bays: 7 });
  }
};
/** 门牌槽：名牌插在里面就是在任 */
export const gate = (k: Kit, L: Look): Part => {
  const p = k.part("gate"); p.put(skin(box(-1.5, 1.5, 0, 0.36, -0.75, 0.75, L.b, { cap: "white" }), PT.bare, PT.plain)); p.put([box(-1.15, -0.95, 0.36, 2.75, -0.2, 0.2, L.a), box(0.95, 1.15, 0.36, 2.75, -0.2, 0.2, L.a), box(-1.35, 1.35, 2.75, 3, -0.28, 0.28, L.c)].map(bare));
  p.label = [0, 3, 0]; p.line = [0, 3.3, 0]; return p;
};

/* ───────── 元首怎么产生 ───────── */
export interface Origin { part: Part; kind: "box" | "scroll" | "table" | "none"; table?: Chamber; scroll?: { open(u: number): void } }
export const origin = (k: Kit, L: Look, A: Auto, where: Where): Origin => {
  const p = k.part("origin"), w = A.head.way, put = (q: Part, x = 0, z = 0, s = 1, turn = 0) => { k.place(q, { to: p.node, m: mul(T(x, 0, z), RY(turn * D2R), S(s)) }); return q; }, place = () => k.place(p, { at: seen(...where), turn: FACE });
  if (/heir|heredity/.test(w)) {
    const s = scroll(k, { w: 1.9, h: 2, paint: treeP }); put(s, 0, 0, 0.9); if (w === "heirNamed") { const n = p.joint("env", { how: "pop" }); n.m = T(1.75, 0.02, 0.3); n.put(envelope({ w: 1.1, h: 0.72 })); } if (w === "heirByCouncil") put(roundTable(k, { seats: 5, r: 0.55, s: 0.95 }), 2.1, 0.5); place(); return { part: p, kind: "scroll", scroll: s };
  }
  if (/Assembly|specialBody|specialElectors|peerVote|cooption/.test(w)) { const t = roundTable(k, { seats: w === "peerVote" ? 7 : 9, r: 1.05, mat: L.b }); put(t); if (w === "peerVote") { const n = p.joint("one", { how: "drop" }); n.m = mul(T(0, 0.7, 0), S(0.42)); n.put(nameplate("", COAT[2], 1)); } place(); return { part: p, kind: "table", table: t }; }
  if (w === "byOffice") { const q = wheel(k, { r: 1, teeth: 14, m: L.c }); put(q, 0, -0.3); [-1.2, 1.2].forEach((x, i) => { const n = p.joint("same" + i, { how: "drop" }); n.m = mul(T(x, 0.04, 0.3), S(0.6)); n.put(nameplate(k.say(A.words.both), COAT[2], 1)); }); place(); return { part: p, kind: "none" }; }
  if (w === "directBallot" || w === "voteByElectorate") { const q = ballotBox(k, { w: 1.35, h: 1.25, m: L.b, mark: "round" }); put(q); place(); return { part: p, kind: "box" }; }
  if (w === "withParliamentBallot") { const q = ballotBox(k, { w: 1.35, h: 1.25, m: L.a, mark: "sheet" }), n = p.joint("on", { how: "drop" }); put(q); n.m = mul(T(0, 1.26, -0.1), S(0.5)); n.put(nameplate("", COAT[2], 1)); place(); return { part: p, kind: "box" }; }
  if (w === "chosenByParliament") { /* 议席的一角，中间立一块名牌：从议会里选出来 */
    put(plinth(k, { w: 2.6, round: true, tiers: 1, h: 0.2, m: L.a })); for (let i = 0; i < 7; i++) { const a = (180 - 84 + i * 28) * D2R, n = p.joint("v" + i, { how: "pop" }); n.m = mul(T(Math.sin(a), 0.2, Math.cos(a)), S(0.85)); n.put(mini(COAT[(i + L.seed) % COAT.length], i % 6)); n.skin = 2; } const n = p.joint("one", { how: "drop" }); n.m = mul(T(0, 0.2, 0.2), S(0.56)); n.put(nameplate("", COAT[2], 1)); place(); return { part: p, kind: "none" };
  }
  if (/^(open|silent|deferred|excluded|na|noClass)$/.test(w)) { put(blankBoard(k, { w: 2, h: 1.5, text: k.say(A.signs.head) })); place(); return { part: p, kind: "none" }; }
  if (/appoint/i.test(w)) { const n = p.joint("env", { how: "pop" }); n.m = T(0, 0.02, 0); n.put(envelope({ w: 1.7, h: 1.1 })); place(); return { part: p, kind: "none" }; }
  put(folder(k, { m: L.b, text: k.say(A.words.how) })); place(); return { part: p, kind: "none" };
};

/* ───────── 第一院怎么选 ───────── */
/* 一条按得票分段的彩条：比例制每段宽窄不同，加席的第一段高出一截 */
const PARTS = [0.42, 0.27, 0.19, 0.12];
const share = (p: Part, L: Look, x0: number, w: number, y: number, bonus: boolean) => { let a = x0; const M = [L.b, L.c, L.a, "steel"]; PARTS.forEach((q, i) => { const b = a + q * w, h = bonus && i === 0 ? 0.92 : 0.5; p.put(bare(box(a + 0.03, b - 0.03, y, y + h, -0.22, 0.22, M[i], { cap: "white" }))); const n = Math.max(1, Math.round(q * 8)) + (bonus && i === 0 ? 1 : 0); for (let j = 0; j < n; j++) { const e = p.joint("m" + i + j, { how: "pop" }); e.m = mul(T(a + ((j + 0.5) / n) * (b - a), y + h, 0), S(0.62)); e.put(mini([COAT[i], COAT[i + 4]][j % 2], (i + j) % 6)); } a = b; }); };
const small = (k: Kit, p: Part, L: Look, xs: number[], z = 0, m = L.a) => xs.forEach((x, i) => { k.place(ballotBox(k, { w: 0.62, h: 0.66, m, mark: "square" }), { to: p.node, m: T(x, 0, z) }); const n = p.joint("w" + x, { how: "pop" }); n.m = mul(T(x, 0.67, z - 0.02), S(0.8)); n.put(mini(COAT[(i * 3 + 1) % 8], i % 6)); });
export const ballots = (k: Kit, L: Look, A: Auto, where: Where): Part => {
  const p = k.part("ballots"), s = A.house.system, big = (x: number, w = 1.2) => k.place(ballotBox(k, { w, h: 0.95, m: L.c, mark: "sheet" }), { to: p.node, m: T(x, 0, 0) }); p.label = [0.2, 0, 1.5]; p.line = [0, 1.9, 0];
  if (s === "chamberMajority") small(k, p, L, [-1.35, -0.45, 0.45, 1.35]);
  else if (s === "chamberProportional" || s === "chamberBonus") { big(-1.25); share(p, L, -0.45, 2.5, 0.02, s === "chamberBonus"); }
  else if (/Mixed$|mixedSystem/.test(s)) {
    small(k, p, L, [-1.7, -1]); big(1.3, 1.1); const y = 1.18;
    if (s === "parallelMixed") p.put([bare(box(-0.06, 0.06, 0, 1.5, -0.7, 0.7, "slate"))]); /* 中间一堵墙：各算各的 */
    else if (s === "partlyLinkedMixed" || s === "conditionalMixed") p.put(Array.from({ length: 6 }, (_, i) => rod([-0.62 + i * 0.24, y, 0], [-0.5 + i * 0.24, y, 0], 0.09, "ball"))); /* 断续的杆 */
    else if (s === "compensatoryMixed") { p.put([rod([-1.35, y, 0], [1.3, y, 0], 0.1, "ball"), rod([-1.35, 0.9, 0], [-1.35, y, 0], 0.1, "ball"), rod([1.3, 0.95, 0], [1.3, y, 0], 0.1, "ball")]); k.place(wheel(k, { r: 0.42, teeth: 10, m: L.c }), { to: p.node, m: T(0.05, 0.55, 0.1) }); } /* 连成一根，此多彼少 */
  } else if (s === "allAppointedSeats") { const q = stamp(k, { w: 1.1, h: 1 }), n = p.joint("env", { how: "pop" }); k.place(q, { to: p.node, m: T(-0.8, 0, 0) }); n.m = T(0.9, 0.02, 0.1); n.put(envelope({ w: 1.3, h: 0.85 })); }
  else if (s === "notDirectlyElected" || s === "allIndirectSeats") k.place(roundTable(k, { seats: 7, r: 0.8, mat: L.b, s: 1 }), { to: p.node });
  else if (s === "differentMethodsByArea") { p.put([bare(prism(ngon(-1.2, 0, 1, 24), 0, 0.12, L.a)), bare(box(0.35, 2.15, 0, 0.12, -0.85, 0.85, L.b))]); small(k, p, L, [-1.55, -0.85]); k.place(ballotBox(k, { w: 0.95, h: 0.8, m: L.c, mark: "round" }), { to: p.node, m: T(1.25, 0.12, 0) }); }
  else if (/^(open|silent|deferred|excluded|na|noClass)$/.test(s)) k.place(blankBoard(k, { w: 2.1, h: 1.3, text: k.say(A.signs.ballot) }), { to: p.node });
  else k.place(folder(k, { m: L.b, text: k.say(A.words.how) }), { to: p.node });
  k.place(p, { org: "ballot", at: seen(...where), turn: FACE }); return p;
};

/* ───────── 修宪 ───────── */
export const amendment = (k: Kit, L: Look, A: Auto, where: Where): Part => {
  const p = k.part("amend"), w = A.amend, book = lawBook(k, { text: k.say(A.words.law), m: L.a }), box1 = (x: number, z: number, s = 1) => k.place(ballotBox(k, { w: 0.95 * s, h: 0.95 * s, m: L.c, mark: "round" }), { to: p.node, m: T(x, 0, z) }); p.label = [0, 1.7, 0]; p.line = [0, 1.9, 0];
  if (/^(open|silent|deferred|excluded|na|noClass)$/.test(w)) k.place(blankBoard(k, { w: 2, h: 1.2, text: k.say(A.signs.amend) }), { to: p.node, m: T(1.3, 0, 0.3) });
  k.place(book, { to: p.node, m: T(-0.9, 0, 0) });
  if (w === "alwaysReferendum") { box1(0.95, 0.35, 1.25); p.put([rod([-0.02, 0.9, 0.3], [0.38, 0.9, 0.34], 0.14, "ball")]); } /* 法书只有一条路，通到票箱 */
  else if (w === "sometimesReferendum") { p.put([rod([0.1, 0.9, 0], [0.75, 0.9, 0], 0.12, "ball"), rod([0.75, 0.9, 0], [1.4, 0.9, 0.75], 0.12, "ball"), rod([0.75, 0.9, 0], [1.4, 0.9, -0.75], 0.12, "ball")]); box1(1.75, 0.85, 0.9); p.put(bare(box(1.4, 2.2, 0, 0.8, -1.15, -0.45, "card", { cap: "white" }))); const n = p.joint("dash", { how: "pop" }); n.m = mul(T(1.8, 0.8, -0.8), S(0.72)); n.put(mini(COAT[4], 2)); } /* 岔成两条：一条有票箱，一条没有 */
  else if (w === "neverReferendum") k.place(bench(k, { seats: 3, s: 0.9, mat: L.b, w: 1.9 }), { to: p.node, m: T(1.4, 0, 0.1) }); /* 只有议员一排 */
  k.place(p, { org: "amend", at: seen(...where), turn: FACE }); p.on.pen = book.on.pen; return p;
};

/* ───────── 谁审查法律：放大镜在谁手里 ───────── */
export const review = (k: Kit, L: Look, A: Auto, houseAt: V3): Part[] => {
  const R = A.review, has = (x: string) => R.includes(x), out: Part[] = [], sep = has("separateOrganReviews"), on = has("everyCourt") ? 0 : has("fromHigherCourts") ? 1 : has("topCourtOnly") ? 2 : has("courtsReview") ? -1 : 9, none = !sep && on === 9;
  const lens = (p: Part, m: V3, s = 1, lit = true) => { const n = p.joint("lens", { how: "drop" }); n.m = mul(T(...m), S(s)); n.put(...glass()); n.lit = lit ? 0.12 : 0; };
  if (sep) { const g = k.part("council"), c = lawcourt(k, { w: 3.2, d: 2.2, h: 2, wall: L.wall, roof: L.a, trim: L.c, lift: "side" }); k.place(c, { to: g.node, m: S(0.72) }); lens(g, [0, 3.05, 0.9], 1.25); g.label = [0, 3.1, 0.6]; g.line = [0, 3.4, 0]; k.place(g, { org: "court", at: seen(on === 9 ? 9.1 : 8.8, on === 9 ? -2.7 : -4), turn: 6 }); out.push(g); }
  if (on !== 9 || none) { /* 三级法院排成台阶。能审查的那几级有颜色的屋顶和放大镜 */
    const g = k.part("courts"), flatRow = on === -1; [0, 1, 2].forEach((i) => { const x = (i - 1) * 1.02, h = flatRow ? 0.9 : 0.55 + i * 0.62, act = flatRow || i >= on, M = box(x - 0.46, x + 0.46, 0, h, -0.5, 0.5, act ? L.wall : "card"); ink(M.f[1], doorP, { on: act ? 1 : 0 }); g.fold(skin(M, PT.bare)); g.put(bare(prism([[x - 0.54, 0.58], [x + 0.54, 0.58], [x + 0.54, -0.58], [x - 0.54, -0.58]], h, h + (act ? 0.42 : 0.12), act ? L.a : "card", { top: act ? [[x - 0.14, 0.14], [x + 0.14, 0.14], [x + 0.14, -0.14], [x - 0.14, -0.14]] : undefined }))); if (act) lens(g, [x, h + 0.34, 0.12], 0.8); });
    g.label = [0.9, 2.6, 0]; g.line = [0.9, 2.9, 0]; k.place(g, { org: "court", at: seen(9.1, sep ? -0.7 : -2.2), turn: FACE - 12 }); out.push(g);
  }
  if (has("legislatureReviews")) { const n = k.part("inspect"); lens(n, [0, 0, 0], 1.7); k.place(n, { m: mul(T(...houseAt), RY(FACE * D2R)) }); k.tie("inspect", n.node, "house", "court"); }
  return out;
};
const doorP: Paint = (x, w, h, P, r, o) => { speck(x, r, w, h); rf(x, o.on ? "#3D4859" : "#ADACAA", 0.9, w / 2 - 0.13, h - 0.42, 0.26, 0.42); rule(x, P, 0.06, 0.026, 0.5); };

/* ───────── 中央和地方 ───────── */
export const localUnits = (k: Kit, L: Look, A: Auto, list: number[]): Part => {
  const p = k.part("local"), v = A.local.levels, own = v === "divisionInConstitution" || v === "lawsAtSeveralLevels", one = v === "onlySpecialUnits", blank = /^(open|unitsNotWritten|silent|deferred|na|noClass|excluded)$/.test(v), W = [L.wall, "white", "card"], Q = [L.a, L.b, L.c, "slate"], up = p.lift("roof", 0.8);
  list.forEach((d, i) => {
    const [x, z] = rim(d, 9.75), land = own || (one && i === 1), y = land ? 0.42 : 0, w = 0.5, h = 0.8 + ((L.seed >> i) % 3) * 0.28, m = mul(T(x, y, z), RY(FACE * D2R));
    if (land) { const M = prism(ngon(x, z, 0.98, [5, 6, 8, 4, 7][(i + L.seed) % 5], i + FACE * D2R), 0, y, Q[i % 3], { cap: "white" }); p.put(bare(M)); }
    const B = box(-w, w, 0, h, -0.42, 0.42, blank ? "white" : W[i % 3]); if (blank) skin(B, PT.blank); else { ink(B.f[1], winP, { n: 1 + (h > 1 ? 1 : 0) }); skin(B, PT.bare); } const n = p.joint("h" + i, { how: "pop", base: [x, 0, z] }); n.m = m; n.put(B); const t = p.joint("t" + i, { to: up, how: "pop", base: [x, 0, z] }); t.m = m;
    t.put(skin(prism([[-w - 0.08, 0.5], [w + 0.08, 0.5], [w + 0.08, -0.5], [-w - 0.08, -0.5]], h, h + 0.4, blank ? "white" : Q[(i + 1) % 4], { top: i % 2 ? [[-w * 0.5, 0.05], [w * 0.5, 0.05], [w * 0.5, -0.05], [-w * 0.5, -0.05]] : [[-w, 0], [w, 0], [w, -0.02], [-w, -0.02]] }), blank ? PT.blank : PT.fold));
    if (land) { const b = p.joint("b" + i, { how: "drop" }); b.m = mul(T(x, y, z), RY(FACE * D2R), T(0.05, 0, 0.66), S(0.4)); b.put(bare(box(-0.86, 0.86, 0, 0.12, -0.58, 0.58, Q[i % 3])), skin(box(-0.8, 0.8, 0.12, 0.4, -0.53, 0.53, "white"), PT.sheets), bare(box(-0.86, 0.86, 0.4, 0.5, -0.58, 0.58, Q[i % 3]))); }
    if (i === Math.floor(list.length / 2)) { p.label = [x, y + h + 0.5, z]; p.line = [x, y + h + 0.9, z]; }
  });
  k.place(p, { org: "local" }); return p;
};
const winP: Paint = (x, w, h, P, r, o) => { speck(x, r, w, h); const n = o.n as number; for (let j = 0; j < n; j++) for (const u of [0.26, 0.74]) { rf(x, "#6F8496", 0.9, w * u - 0.11, 0.16 + j * 0.46, 0.22, 0.24); pl(x, R4(w * u - 0.11, 0.16 + j * 0.46, 0.22, 0.24), 0.026, 0.7); } rf(x, "#3D4859", 0.9, w / 2 - 0.09, h - 0.32, 0.18, 0.32); rule(x, P, 0.04, 0.022, 0.4); };
