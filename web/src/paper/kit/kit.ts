/* 搭场景的工具箱。国家文件拿到一个 Kit，用它摆零件、登记机构、登记可以拆开的层。
   坐标：转盘中心是原点，x 向右，z 朝看的人，y 向上；转盘半径 11，桌面 y=0，一个纸人高 1.5 左右。 */
import { type Mat, type V2, type V3, D2R, I, RY, S, T, mul } from "../engine/math";
import { type Solid } from "../engine/geom";
import { Fold, Node, Scene } from "../engine/scene";
import { type Lang } from "../../types";

/** 转盘半径；书页的高度；拍全景时转盘的转角 */
export const TR = 11, PAGE_Y = -1.7, HOME = -27 * D2R;
/** 全景时正对看的人要转的度数：立着的纸片、纸人用它 */
export const FACE = 27;

/** 怎么出场：fold 从刀版图折起来；pop 从台面长出来；grow 整件由小变大；drop 从上面落下；none 一开始就在 */
export type How = "fold" | "pop" | "grow" | "drop" | "none";
export interface Rise { node: Node; fold?: Fold; how: How; at: number; dur: number; /** 长出来时以哪一点为底 */ base: V3; order: number }
export interface Lift { name: string; up: number; node: Node }
export interface Spot { node: Node; p: V3 }
export interface Org { id: string; nodes: Set<Node>; label: Spot; line: Spot; /** 落点是定好的，还是先凑合着用的 */ set?: boolean }

export interface PieceOpt { how?: How; /** 放进哪个节点（默认是零件自己） */ to?: Node; /** 0…1，整个翻开过程的第几成开始出场。不写就自动排 */ at?: number; dur?: number; name?: string; base?: V3 }

/** 一个零件。node 是摆放用的节点，里面的东西以地面中心为原点 */
export class Part {
  node: Node;
  k: Kit;
  /** 名签的线指到哪、关系线落在哪（零件自己的坐标） */
  label: V3 = [0, 1, 0];
  line: V3 = [0, 1, 0];
  /** 起了名字的活动件 */
  on: Record<string, Node> = {};
  rises: Rise[] = [];
  /** 名签和关系线跟着哪个节点走（比如跟着抬起来的屋顶） */
  top: Node;
  constructor(k: Kit, name: string) { this.k = k; this.node = new Node(name); this.top = this.node; }

  /** 加一件能摊平的（刀版图上会印出它的样子） */
  fold(M: Solid, o: PieceOpt = {}) { const f = new Fold(M, o.name || this.node.name); return this.reg(f, { how: "fold", ...o }, f, [M]); }
  /** 加一件或几件不参加折纸的，默认从台面长出来 */
  put(M: Solid | Solid[], o: PieceOpt = {}) { const L = Array.isArray(M) ? M : [M], n = new Node(o.name || this.node.name); n.put(...L); return this.reg(n, { how: "pop", ...o }, undefined, L); }
  /** 只要一个空节点，自己往里放东西、自己动它 */
  joint(name: string, o: PieceOpt = {}) { const n = new Node(name); this.on[name] = n; if (o.how && o.how !== "none") return this.reg(n, o, undefined, []); (o.to || this.node).add(n); return n; }
  /** 会随“拆开”抬高的一层。返回的节点里放这一层的东西。up 是完全拆开时抬多高 */
  lift(name: string, up: number, to?: Node) { const n = new Node(name); (to || this.node).add(n); this.k.lifts.push({ name, up, node: n }); this.on[name] ||= n; return n; }

  private reg(n: Node, o: PieceOpt, fold: Fold | undefined, Ms: Solid[]) {
    const wrap = new Node(n.name + "·"); (o.to || this.node).add(wrap); wrap.add(n); if (o.name) this.on[o.name] = n;
    let base = o.base; if (!base) { const P = Ms.flatMap((M) => M.v); if (P.length) { const y = Math.min(...P.map((p) => p[1])), c: V2 = [(Math.min(...P.map((p) => p[0])) + Math.max(...P.map((p) => p[0]))) / 2, (Math.min(...P.map((p) => p[2])) + Math.max(...P.map((p) => p[2]))) / 2]; base = [c[0], y, c[1]]; } else base = [0, 0, 0]; }
    const r: Rise = { node: wrap, fold, how: o.how || "pop", at: o.at ?? -1, dur: o.dur ?? -1, base, order: this.k.count++ }; this.rises.push(r); this.k.rises.push(r); return n;
  }
}

export interface PlaceOpt {
  /** 机构编号（和 data/paper 里 nodes 的键一样）。点选、退后、名签都按它 */
  org?: string;
  at?: V2; y?: number; /** 转多少度，0 是正面朝前 */ turn?: number; scale?: number;
  /** 直接给矩阵，前面几项就不看了 */
  m?: Mat;
  /** 放进别的节点里（默认放在转盘上） */
  to?: Node;
  /** 0…1，翻开过程的第几成开始。不写按摆放次序自动排 */
  rise?: number;
  label?: V3; line?: V3;
}

export class Kit {
  scene = new Scene();
  /** 不转的：桌子、书 */
  desk = new Node("desk");
  /** 转盘和上面的一切 */
  table = new Node("table");
  lifts: Lift[] = [];
  rises: Rise[] = [];
  orgs = new Map<string, Org>();
  /** 夜里的灯晕：p 是节点自己坐标里的一点，r 多大，a 多亮 */
  glows: { node: Node; p: V3; r: number; a: number }[] = [];
  /** 不是机构、但要跟着某几个机构一起亮的东西 */
  ties = new Map<string, string[]>();
  /** 按摆放次序，每个零件的出场件 */
  groups: Rise[][] = [];
  count = 0;
  lang: Lang;
  constructor(lang: Lang) { this.lang = lang; this.scene.root.add(this.desk); this.scene.root.add(this.table); }
  /** 印在纸上的字：按语言取一个 */
  t(zh: string, en: string) { const s = this.lang === "en" ? en : zh; this.words += s; return s; }
  /** 同上，直接给数据里的一对 */
  say(b: { zh: string; en: string } | undefined) { return b ? this.t(b.zh, b.en) : ""; }
  /** 会印到纸上的字，画之前要等这些字的字体到齐 */
  words = "";
  part(name: string) { return new Part(this, name); }

  /** 把零件摆上转盘 */
  place<P extends Part>(p: P, o: PlaceOpt = {}): P {
    p.node.m = o.m || mul(T(o.at?.[0] || 0, o.y || 0, o.at?.[1] || 0), o.turn ? RY(o.turn * D2R) : I(), o.scale ? S(o.scale) : I());
    (o.to || this.table).add(p.node); if (o.label) p.label = o.label; if (o.line) p.line = o.line;
    this.groups.push(p.rises); if (o.rise !== undefined) p.rises.forEach((r, i) => { if (r.at < 0) r.at = o.rise! + (i / Math.max(8, p.rises.length)) * 0.2; });
    if (o.org) this.belong(o.org, p.node, { label: { node: p.top, p: p.label }, line: { node: p.top, p: p.line } });
    return p;
  }
  /** 这个节点（连同里面的）算哪个机构的。第一次登记时要给名签和关系线的落点 */
  belong(org: string, node: Node, spot?: { label: Spot; line?: Spot }) {
    let q = this.orgs.get(org); if (!q) { const s = spot?.label || { node, p: [0, 1, 0] as V3 }; q = { id: org, nodes: new Set(), label: s, line: spot?.line || s, set: !!spot }; this.orgs.set(org, q); } else if (spot && !q.set) { q.label = spot.label; q.line = spot.line || spot.label; q.set = true; }
    q.nodes.add(node); node.pick = org; return q;
  }
  /** 机关本身不算哪个机构的：with 里有一个亮着，它就亮着 */
  tie(id: string, node: Node, ...by: string[]) { this.belong(id, node); this.ties.set(id, by); }
  /** 只登记名签和关系线落在哪，不管纸片 */
  spot(org: string, label: Spot, line = label) { const q = this.orgs.get(org); if (q) { q.label = label; q.line = line; q.set = true; } else this.orgs.set(org, { id: org, nodes: new Set(), label, line, set: true }); }
}

/** 从转盘中心看，deg 度方向（0 朝前，90 朝右）、离中心 r 的地方 */
export const at = (deg: number, r: number): V2 => [Math.sin(deg * D2R) * r, Math.cos(deg * D2R) * r];
/** 按全景视角的“右、前”定位置，换成转盘坐标 */
export const seen = (x: number, z: number): V2 => [x * Math.cos(HOME) - z * Math.sin(HOME), x * Math.sin(HOME) + z * Math.cos(HOME)];
