/* 每国的样子：台面图样、主色、楼的样式。全按国家代号算出来，同一国每次一样。
   只管好看，不表示制度：不照搬国旗、宗教符号或名胜，各国的楼一样高。 */
import { type RoofKind, INK, arcP, circ, paint } from "../kit";
import { type V2, hash, rng } from "../engine/math";
import { type PaperName, PAPERS } from "../engine/tone";

const { dot, fillP, ln, ring } = paint;
type Ctx = CanvasRenderingContext2D;
/** 三种主色：a 议会和底座，b 元首和政府，c 点缀 */
const SETS: [PaperName, PaperName, PaperName][] = [
  ["slate", "mauve", "ochre"], ["teal", "sand", "clay"], ["moss", "ochre", "blue"], ["plum", "rose", "sage"], ["rust", "sand", "teal"], ["blue", "ochre", "plum"], ["sage", "clay", "slate"], ["clay", "blue", "moss"],
  ["ochre", "teal", "plum"], ["mauve", "sage", "rust"], ["rose", "slate", "ochre"], ["sand", "rust", "blue"], ["teal", "mauve", "ochre"], ["moss", "rose", "slate"], ["plum", "sand", "teal"], ["blue", "rust", "sage"], ["mauve", "ochre", "moss"], ["ochre", "sage", "mauve"], ["slate", "plum", "sand"], ["mauve", "blue", "plum"], ["plum", "mauve", "sand"], ["mauve", "rose", "blue"],
];
/* 国旗用到哪几种颜色（白和黑不算）：r 红 o 橙 y 黄 g 绿 b 蓝 m 深红 v 紫，徽章里看得清的颜色也算。只用来避开，挑主色时不和自己国旗凑成一套。写法是“颜色:国家代号连写” */
const FLAGS = "b:BWEEFIFMGRHNIL bg:GTLSSL bgo:IN bgr:AZDJGMUZ bgry:BZDOECFJGQKMMUNAPYSCZA bgy:BRGANIRWSBSMSVTZVC bo:MH bor:AM br:AUCLCRCUCZISKHKRLALRLUNLNONPNZPARUSKTHWS bry:ADAGCDCOCVHRKILIMDMEMNMYPHRORSSISZTDTVVE by:ARBABBBSKZLCNRSEUAUY g:NGPKSA gmory:LK go:CIIE gor:ZM goy:CY gr:AEBDBGBIBYDZHUIQITJOKELBMAMVMWOM grvy:DM gry:BJBOCGCMGDGHGNGYKNLTMRMXMZPTSNSRSTTJTMVU gy:JM mr:LVQA oy:BT r:ALATBHCADKGEIDMCMTPEPLSGTNTOTRTT ry:AOBEBNEGESKGMKPGTLUGVN";
const HUE: Partial<Record<PaperName, string>> = { slate: "b", blue: "b", mauve: "v", clay: "ro", sage: "g", ochre: "yo", teal: "gb", plum: "m", moss: "g", rust: "ro", sand: "y", rose: "r" };
const coloursOf = (id: string, n: number) => {
  const flag = FLAGS.split(" ").find((q) => ((q.split(":")[1].match(/../g) as string[] | null) || []).includes(id))?.split(":")[0] || "", near = (q: PaperName) => [...HUE[q]!].some((c) => flag.includes(c)), score = SETS.map((s) => new Set(s.filter(near).map((q) => HUE[q]![0])).size * 2 + (near(s[0]) ? 1 : 0)), low = Math.max(2, Math.min(...score)), L = SETS.filter((_, i) => score[i] <= low);
  return L[n % L.length];
};
const HALLS = ["gable", "dome", "columns", "office", "hip", "rotunda", "fold", "court", "arcade"] as const, HEADS = ["platform", "pyramid", "flat", "lantern", "house", "arched"] as const, GOVS = ["office", "hip", "gable", "shed", "pyramid", "stack"] as const;
export type HallKind = (typeof HALLS)[number]; export type HeadKind = (typeof HEADS)[number]; export type GovKind = (typeof GOVS)[number];
export interface Look { a: PaperName; b: PaperName; c: PaperName; disc: PaperName; wall: PaperName; hall: HallKind; head: HeadKind; gov: GovKind; court: RoofKind; tree: "cone" | "round" | "leaf"; back: number; seed: number; ground(x: Ctx): void; page: { ink: string; tint: [string, string, string] } }

/* 台面图样。原点在圆心，画满半径 11 的圆 */
const R = 11.2;
type Ground = (x: Ctx, c: [string, string, string], r: () => number) => void;
const inside = (x: Ctx, f: () => void) => { x.save(); x.beginPath(); x.arc(0, 0, R, 0, 7); x.clip(); f(); x.restore(); };
const GROUNDS: Ground[] = [
  /* 三个叠着的圆 */
  (x, c, r) => { const t = r() * 6.28; c.forEach((q, i) => fillP(x, circ(Math.cos(t + i * 2.1) * 5, Math.sin(t + i * 2.1) * 5, 4.6 - i * 0.7, 60), q, 0.42)); },
  /* 风车一样的三角 */
  (x, c, r) => { const t = r(); for (let i = 0; i < 12; i += 2) { const a = ((i + t) / 12) * 6.283, b = ((i + 1 + t) / 12) * 6.283; fillP(x, [[0, 0], [Math.cos(a) * 14, Math.sin(a) * 14], [Math.cos(b) * 14, Math.sin(b) * 14]], c[(i / 2) % 3], 0.34); } },
  /* 斜着的宽条 */
  (x, c, r) => { x.rotate(r() * 3); for (let i = -4; i < 4; i++) { fillP(x, [[-12, i * 3], [12, i * 3], [12, i * 3 + 1.35], [-12, i * 3 + 1.35]], c[(i + 6) % 3], 0.36); ln(x, [-12, i * 3 + 1.7], [12, i * 3 + 1.7], 0.03, 0.3); } },
  /* 大方格 */
  (x, c, r) => { x.rotate(r() * 1.5); for (let i = -4; i < 4; i++) for (let j = -4; j < 4; j++) if ((i + j) % 2 === 0) fillP(x, [[i * 3, j * 3], [i * 3 + 3, j * 3], [i * 3 + 3, j * 3 + 3], [i * 3, j * 3 + 3]], c[(i * i + j + 9) % 3], 0.28); },
  /* 从边上一圈圈荡开 */
  (x, c, r) => { const t = r() * 6.28, X = Math.cos(t) * 9, Y = Math.sin(t) * 9; for (let i = 9; i > 0; i--) { dot(x, X, Y, i * 2.2, i % 2 ? c[i % 3] : "#F4EFE4", i % 2 ? 0.3 : 0.4); ring(x, X, Y, i * 2.2, 0.03, INK, 0.25); } },
  /* 从一角射出来 */
  (x, c, r) => { const t = r() * 6.28, X = Math.cos(t) * 11, Y = Math.sin(t) * 11; for (let i = 0; i < 18; i++) { const a = t + Math.PI - 1.4 + i * 0.156, b = a + 0.078; fillP(x, [[X, Y], [X + Math.cos(a) * 24, Y + Math.sin(a) * 24], [X + Math.cos(b) * 24, Y + Math.sin(b) * 24]], c[i % 3], 0.34); } },
  /* 波浪 */
  (x, c, r) => { x.rotate(r() * 3); for (let i = -5; i < 6; i++) { const P: V2[] = []; for (let j = -24; j <= 24; j++) P.push([j / 2, i * 2.3 + Math.sin(j * 0.32 + i) * 0.6]); for (let j = 24; j >= -24; j--) P.push([j / 2, i * 2.3 + 1.05 + Math.sin(j * 0.32 + i) * 0.6]); fillP(x, P, c[(i + 6) % 3], 0.34); } },
  /* 菱形格 */
  (x, c, r) => { const q = r() < 0.5 ? 2.2 : 2.8; for (let i = -6; i < 7; i++) for (let j = -6; j < 7; j++) { const X = i * q, Y = j * q * 1.3 + (i % 2 ? q * 0.65 : 0); fillP(x, [[X, Y - q * 0.5], [X + q * 0.38, Y], [X, Y + q * 0.5], [X - q * 0.38, Y]], c[(i + j * 2 + 30) % 3], 0.36); } },
  /* 半圆瓦片 */
  (x, c, r) => { const q = 2.6; x.rotate(r() < 0.5 ? 0.6 : -0.5); for (let j = -5; j < 6; j++) for (let i = -5; i < 6; i++) { const X = i * q + (j % 2 ? q / 2 : 0); fillP(x, arcP(X, j * q * 0.75, q * 0.5, q * 0.5, 0, 180, 14), c[(i + j + 20) % 3], 0.32); ring(x, X, j * q * 0.75, q * 0.28, 0.024, INK, 0.16); } },
  /* 等高线一样的圈 */
  (x, c, r) => { const t = r() * 6.28; for (let i = 7; i > 0; i--) { const P: V2[] = Array.from({ length: 60 }, (_, j) => { const a = (j / 60) * 6.283, q = i * 1.75 * (1 + 0.16 * Math.sin(a * 3 + t) + 0.08 * Math.sin(a * 5 - t)); return [Math.cos(a) * q + 1.5 * Math.cos(t), Math.sin(a) * q + 1.5 * Math.sin(t)]; }); fillP(x, P, i % 2 ? c[i % 3] : "#F4EFE4", 0.34); } },
];

export const lookOf = (id: string): Look => {
  const at = (salt: string, n: number) => hash(id + salt) % n, [a, b, c] = coloursOf(id, hash(id + "colour")), g = GROUNDS[at("ground", GROUNDS.length)], seed = hash(id), tint = (q: PaperName) => PAPERS[q][0];
  return {
    a, b, c, seed, disc: (["card", "cream", "white", "card", "sand"] as const)[at("disc", 5)], wall: (["white", "white", "cream", "card"] as const)[at("wall", 4)], hall: HALLS[at("hall", HALLS.length)], head: HEADS[at("head", HEADS.length)], gov: GOVS[at("gov", GOVS.length)],
    court: (["hip", "flat", "gable", "pyramid"] as const)[at("court", 4)], tree: (["cone", "round", "leaf"] as const)[at("tree", 3)], back: at("back", 6), ground: (x) => inside(x, () => g(x, [tint(a), tint(b), tint(c)], rng(seed))), page: { ink: PAPERS[a][3], tint: [tint(a), tint(b), tint(c)] },
  };
};
