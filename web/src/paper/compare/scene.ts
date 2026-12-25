/* 对比页的场景：一本摊开的书，两座纸模，中间一根拉杆，两条绳子各带一边的机器。
   两座都是各国页面上的原件，只拿掉和不信任案无关的东西。 */
import { type Paint, ball, box, ink, ngon, prism, rod, skin } from "../engine/geom";
import { type V2, type V3, D2R, RY, T, lerp, lerp3 } from "../engine/math";
import { Node, Scene } from "../engine/scene";
import { type Lang } from "../../types";
import { HOME, Kit, PAGE_Y, TR } from "../kit/kit";
import { INK, PT, dot, ln, pl, ring, speck } from "../kit/paint";
import { type Lever, aim, lever, strut } from "../kit/things";
import { schedule } from "../play/rise";
import { type Built, type PaperData, type PaperModel, type Show } from "../play/types";
import { type CC, PLATE, SIGNED, VOTED } from "./pull";

/** 和不信任案无关的机构；拉杆换成中间那根，各自的也拿掉 */
const DROP = ["senate", "council", "voters", "funnel", "parties", "revision", "lever"];
/** 没有登记成机构的：背后的纸片、连到自家拉杆的杆子、只有一国有的彩纸屑 */
const LOOSE: Record<CC, string[]> = { FR: ["link", "peg", "lamp"], DE: ["poster", "screen", "tri", "confetti"] };
const cut = (n: Node) => { const p = n.parent; if (p) p.kids = p.kids.filter((q) => q !== n); };
const find = (n: Node, name: string): Node | null => { let hit: Node | null = null; n.walk((q) => { if (!hit && q.name === name) hit = q; }); return hit; };

export interface Half { cc: CC; kit: Kit; built: Built; data: PaperData; at: Node; disc: Node | null; show: Show }
/** 两座的圆心、拉杆站的地方（桌面坐标） */
export interface Plan { stack: boolean; FR: V2; DE: V2; lever: V2 }
export const plan = (stack: boolean): Plan => (stack ? { stack, FR: [0, -16.6], DE: [0, 16.6], lever: [10.6, 1.2] } : { stack, FR: [-14.2, 0], DE: [14.2, 0], lever: [0, 2.6] });

const half = (cc: CC, model: PaperModel, data: PaperData, lang: Lang, root: Node, at: V2, show: Show): Half => {
  const kit = new Kit(lang), built = model.scene(kit, data), G = root.add(new Node(cc)); schedule(kit); G.m = T(at[0], 0, at[1]); G.add(kit.table); kit.table.m = RY(HOME);
  for (const id of DROP) { kit.orgs.get(id)?.nodes.forEach(cut); kit.orgs.delete(id); } if (built.lever) cut(built.lever.node);
  const loose: Node[] = []; kit.table.walk((n) => { if (LOOSE[cc].includes(n.name)) loose.push(n); }); loose.forEach(cut);
  return { cc, kit, built, data, at: G, disc: find(kit.table, "disc"), show };
};

/* 书页：淡格子、两圈放转盘的印子 */
const pageP = (P: Plan, x0: number, z0: number, gut: number): Paint => (x, w, h, _p, r) => {
  for (let i = 0; i < 12; i++) { const a = r() * w, b = r() * h, q = 5 + r() * 9, n = x.createRadialGradient(a, b, 0, a, b, q); n.addColorStop(0, r() < 0.5 ? "rgba(140,112,78,.12)" : "rgba(255,252,240,.3)"); n.addColorStop(1, "rgba(200,190,170,0)"); x.fillStyle = n; x.fillRect(a - q, b - q, q * 2, q * 2); }
  x.beginPath(); for (let a = 0; a < w; a++) { x.moveTo(a, 0); x.lineTo(a, h); } for (let b = 0; b < h; b++) { x.moveTo(0, b); x.lineTo(w, b); } x.strokeStyle = "rgba(74,92,122,.1)"; x.lineWidth = 0.035; x.stroke();
  for (const [a, b] of [P.FR, P.DE]) { dot(x, a - x0, b - z0, TR + 1.6, "#C9B79A", 0.22); ring(x, a - x0, b - z0, TR + 0.25, 0.06, INK, 0.5); ring(x, a - x0, b - z0, TR + 0.55, 0.03, INK, 0.35); }
  speck(x, r, w, h, 0.012); pl(x, [[0.7, 0.7], [w - 0.7, 0.7], [w - 0.7, h - 0.7], [0.7, h - 0.7]], 0.07, 0.5); pl(x, [[1, 1], [w - 1, 1], [w - 1, h - 1], [1, h - 1]], 0.03, 0.45);
  if (gut) { const g = x.createLinearGradient(gut > 0 ? w : 0, 0, gut > 0 ? w - 5 : 5, 0); for (const [p, v] of [[0, 0.5], [0.05, 0.32], [0.2, 0.14], [0.5, 0.04], [1, 0]]) g.addColorStop(p, `rgba(52,36,34,${v})`); x.fillStyle = g; x.fillRect(gut > 0 ? w - 5 : 0, 0, 5, h); }
};
const clothP: Paint = (x, w, h) => { for (let i = 0; i < 18; i++) { const X = i * 11.8 + 2; x.fillStyle = "rgba(150,92,120,.16)"; x.fillRect(X, 0, 4, h); x.fillRect(X + 4.8, 0, 0.3, h); x.fillStyle = "rgba(20,8,24,.13)"; x.fillRect(0, X, w, 3); x.fillRect(0, X + 3.7, w, 0.3); } };
const desk = (root: Node, P: Plan) => {
  const n = root.add(new Node("desk")), [x0, x1, z0, z1] = P.stack ? [-13.4, 13.8, -33, 32] : [-29.6, 29.6, -16.5, 15.5], flat = (a: number, b: number, g: number) => { const M = box(a, b, PAGE_Y - 0.02, PAGE_Y, z0, z1, "page"); M.f = [ink(M.f[5], pageP(P, a, z0, g), {}, { grain: 0.9 })]; M.ground = true; return M; };
  n.sub("page", ...(P.stack ? [flat(x0, x1, 0)] : [flat(x0, 0, 1), flat(0, x1, -1)])); n.sub("book", skin(box(x0, x1, PAGE_Y - 1.2, PAGE_Y - 0.02, z0, z1, "block"), PT.bare), skin(box(x0 - 0.75, x1 + 0.75, PAGE_Y - 1.65, PAGE_Y - 1.2, z0 - 0.75, z1 + 0.75, "cover"), PT.bare));
  const t = box(-110, 110, PAGE_Y - 1.7, PAGE_Y - 1.68, -100, 100, "cloth"); t.f = [ink(t.f[5], clothP, {}, { grain: 0 })]; t.ground = true; n.sub("cloth", t);
};

/** 拉杆转到 v 时，球在前后方向上走到哪 */
const reach = (v: number) => Math.sin(lerp(-7, 95, v) * D2R) * 6.7;
/* 拉杆底下的标尺：几处停得住的地方画粗线，最后一道是红的 */
const ruleP: Paint = (x, w, h, P, r) => { const y = (v: number) => reach(v) + 1.4; speck(x, r, w, h); for (let i = 0; i <= 40; i++) { const q = i % 5 ? 0.28 : 0.5; ln(x, [0.1, y(i / 40)], [0.1 + q, y(i / 40)], 0.035, 0.6); ln(x, [w - 0.1 - q, y(i / 40)], [w - 0.1, y(i / 40)], 0.035, 0.6); } for (const v of [PLATE, SIGNED, VOTED]) ln(x, [0.1, y(v)], [w - 0.1, y(v)], 0.07, 0.8); ln(x, [0.1, y(1) + 0.16], [w - 0.1, y(1) + 0.16], 0.16, 1, "#C5452B"); pl(x, P, 0.05, 0.6); };

/** 一条绕过几个滑轮的绳子，绳上的珠子跟着走 */
class Rope {
  private seg: Node[]; private bead: Node[]; private N = 6;
  constructor(root: Node, n: number) { this.seg = Array.from({ length: n }, () => root.sub("rope", strut(0.13, "ball"))); this.bead = Array.from({ length: this.N }, () => root.sub("bead", ball([0, 0, 0], 0.2, "ochre", 8, 6))); }
  /** P 是经过的点，go 是绳子收了多长 */
  set(P: V3[], go: number) {
    this.seg.forEach((n, i) => (n.m = aim(P[i], P[i + 1]))); const L = P.slice(1).map((q, i) => Math.hypot(q[0] - P[i][0], q[1] - P[i][1], q[2] - P[i][2])), all = L.reduce((a, b) => a + b, 0);
    this.bead.forEach((n, i) => { let d = ((((i + 0.5) / this.N) * all - go) % all + all) % all, k = 0; while (k < L.length - 1 && d > L[k]) d -= L[k++]; n.m = T(...lerp3(P[k], P[k + 1], Math.min(1, d / L[k]))); });
  }
}

export interface Stage { scene: Scene; halves: [Half, Half]; lever: Lever; mid: Kit; words: string; /** 摆好绳子：v 拉杆走了几成，de 德国的机器跟着走了几成 */ ropes(v: number, de: number): void; /** 德国那块“下一位”的名牌，out 是拿走了几成 */ take(out: number): void; /** 名牌架上空出来的地方 */ rack: { node: Node; p: V3 } }
export const stage = (P: Plan, models: Record<CC, PaperModel>, data: Record<CC, PaperData>, lang: Lang, shows: Record<CC, Show>): Stage => {
  const scene = new Scene(); desk(scene.root, P); const a = half("FR", models.FR, data.FR, lang, scene.root, P.FR, shows.FR), b = half("DE", models.DE, data.DE, lang, scene.root, P.DE, shows.DE);
  const mid = new Kit(lang), [lx, lz] = P.lever; scene.root.add(mid.table); mid.table.m = T(lx, PAGE_Y, lz); const strip = box(-0.95, 0.95, 0.01, 0.05, -1.4, 8.1, "cream"); ink(strip.f[5], ruleP); mid.table.sub("rule", strip);
  const L = mid.place(lever(mid, { base: "slate", side: "ochre", bar: "cream" }), { rise: 0.7 }); schedule(mid);
  /* 德国的绳子从桌面走，绕过台面前沿的滑轮，再上到锁的右头；法国的直接拉齿条 */
  const seenAt = (x: number, y: number, z: number): V3 => [P.DE[0] + x * Math.cos(HOME) + z * Math.sin(HOME), y, P.DE[1] - x * Math.sin(HOME) + z * Math.cos(HOME)], lock = seenAt(4.62, 2.78, 6.05), front: V3 = [P.DE[0] - 0.2, 0.5, P.DE[1] + 8.95], side: V3 = P.stack ? [P.DE[0] + 8.7, 0.5, P.DE[1] + 5.6] : [P.DE[0] - 8.8, 0.5, P.DE[1] + 6.1];
  if (P.stack) front[0] = P.DE[0] + 4.6, front[2] = P.DE[1] + 8.4;
  for (const p of [front, side]) scene.root.sub("pulley", prism(ngon(p[0], p[2], 0.3, 10), 0, 0.3, "slate"), rod([p[0], 0.3, p[2]], [p[0], 0.62, p[2]], 0.12, "steel"), prism(ngon(p[0], p[2], 0.36, 14), 0.38, 0.6, "ochre"));
  const rack = find(a.kit.table, "rack")!, fr = new Rope(scene.root, 1), de = new Rope(scene.root, 3), from = (s: number): V3 => [lx + s * 0.75, PAGE_Y + 0.95, lz], next = find(b.kit.table, "next")!, shelf = find(b.kit.table, "rack")!;
  return {
    scene, halves: [a, b], lever: L, mid, words: a.kit.words + b.kit.words, rack: { node: shelf, p: [0, 0.3, 0] },
    ropes(v, g) { const m = rack.m; fr.set([from(P.stack ? 0 : -1), [P.FR[0] + m[9], m[10] + 0.14, P.FR[1] + m[11] + 0.1]], v * 6); de.set([from(P.stack ? 0 : 1), side, front, lock], g * 6); },
    take(out) { next.hidden = out >= 1; next.m = T(0, out * out * 5, 0); },
  };
};
