/* 节点树：每个节点一个矩阵，带着几块纸。动画只改矩阵和几个数，形状不动。 */
import { type Mat, type V3, I, ap, mul2, R } from "./math";
import { type Solid, net } from "./geom";

export interface Piece { M: Solid; /** 只要其中一面（刀版图里每面各有一个节点） */ only?: number }

export class Node {
  id = -1;
  parent: Node | null = null;
  kids: Node[] = [];
  /** 相对父节点 */
  m: Mat = I();
  /** 相对桌面。每帧由 Scene.update 算好 */
  w: Mat = I();
  /** 退到后面几成：0 正常，1 最淡（白天）或最暗（夜里） */
  dim = 0;
  /** 额外发亮几成 */
  lit = 0;
  /** 摊开几成。大于 0.25 时露出糊口，大于 0.3 时露出折线 */
  open = 0;
  /** 用第几张花纹 */
  skin = 0;
  /** 半透明的纸再淡几成 */
  alpha = 1;
  hidden = false;
  /** 点到它算点到谁 */
  pick?: string;
  pieces: Piece[] = [];
  name: string;
  constructor(name = "") { this.name = name; }
  add<K extends Node>(kid: K): K { kid.parent = this; this.kids.push(kid); return kid; }
  put(...Ms: Solid[]) { for (const M of Ms) this.pieces.push({ M }); return this; }
  /** 新开一个子节点放这几块纸 */
  sub(name: string, ...Ms: Solid[]) { return this.add(new Node(name)).put(...Ms); }
  walk(fn: (n: Node) => void) { fn(this); for (const k of this.kids) k.walk(fn); }
  /** 节点自己坐标里的一点 → 桌面坐标 */
  at(p: V3): V3 { return ap(this.w, p); }
}

/** 能摊平成刀版图的一件：每面一个节点，铰链转到位就是立体 */
export class Fold extends Node {
  M: Solid;
  private faces: Node[] = [];
  private u = 0;
  constructor(M: Solid, name = "") {
    super(name); this.M = net(M); const by: Node[] = [];
    for (const h of M.net!) { const n = new Node(name); n.pieces.push({ M, only: h.i }); by[h.i] = n; this.faces.push(n); (h.par < 0 ? this : by[h.par]).add(n); }
  }
  /** u：0 立好，1 摊平 */
  unfold(u: number) {
    if (Math.abs(u) < 1e-4) u = 0; if (u === this.u) return; this.u = u; const H = this.M.net!;
    H.forEach((h, i) => { const n = this.faces[i]; n.open = u; if (h.par >= 0) n.m = u ? R(h.k, h.phi * u, h.a) : I(); });
  }
  get flat() { return this.u; }
}

export class Scene {
  root = new Node("root");
  nodes: Node[] = [];
  /** 编好号。之后不能再加节点 */
  seal() { this.nodes = []; this.root.walk((n) => { n.id = this.nodes.length; this.nodes.push(n); }); return this; }
  /** 算出每个节点的位置，写进 out（每个节点 20 个数） */
  update(out: Float32Array) {
    const L = this.nodes, hid = new Uint8Array(L.length);
    for (let i = 0; i < L.length; i++) {
      const n = L[i], p = n.parent, k = i * 20; if (p) mul2(p.w, n.m, n.w); else n.w = n.m;
      hid[i] = n.hidden || (p && hid[p.id]) ? 1 : 0; const w = n.w, v = hid[i] ? 0 : 1;
      out[k] = w[0] * v; out[k + 1] = w[1] * v; out[k + 2] = w[2] * v; out[k + 3] = w[9] * v; out[k + 4] = w[3] * v; out[k + 5] = w[4] * v; out[k + 6] = w[5] * v; out[k + 7] = v ? w[10] : -900; out[k + 8] = w[6] * v; out[k + 9] = w[7] * v; out[k + 10] = w[8] * v; out[k + 11] = w[11] * v;
      out[k + 12] = n.dim; out[k + 13] = n.lit; out[k + 14] = n.open; out[k + 15] = n.skin; out[k + 16] = n.alpha; out[k + 17] = v;
    }
  }
  get size() { return this.nodes.length; }
}

/** 一条屏幕上的线：关系丝线、名签的引线、提示虚线。坐标是 CSS 像素 */
export interface Stroke { P: [number, number][]; w: number; c: string; a?: number; dash?: [number, number]; off?: number }
export interface Glow { x: number; y: number; r: number; a: number }
