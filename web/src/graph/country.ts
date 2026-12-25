/* 一国图谱：中间是这一国，外面按类型聚成几簇，最外圈是它的属性取值。 */
import { Container } from 'pixi.js';
import type { Bi, Country, Facet, Pick, State } from '../types';
import { C, clamp, damp, DIM, easeOut, hash, hex, mix, nameOf, regionColor, say, smooth, type Box, type RGB } from './base';
import { Camera } from './camera';
import { Dots, Lines, S, type View } from './gl';
import { Labels, measure, wrap, type Label } from './labels';
import { relaxBoxes, type Item } from './pack';
import type { Env, Scene, Spot } from './scene';
import { TYPES, word } from './words';

/* 先靠形状认类型，颜色只是帮忙 */
const LOOK: Record<string, { s: S; c: string }> = { Office: { s: S.Office, c: '#ff9f70' }, Body: { s: S.Body, c: '#7db1ff' }, Chamber: { s: S.Chamber, c: '#5cdcc6' }, Group: { s: S.Group, c: '#ffcd66' }, Procedure: { s: S.Procedure, c: '#b5a3ff' }, Function: { s: S.Diamond, c: '#f78fc6' }, Other: { s: S.Hex, c: '#cfc8dc' } };
const kindOf = (t: string) => (LOOK[t] ? t : 'Other');

interface Node { id: string; type: string; text: string; full: string; x: number; y: number; hx: number; hy: number; vx: number; vy: number; r: number; col: RGB; look: number; big: number; deg: number; ph: number; hw: number; rows: number; dx: number; dy: number }
interface Edge { s: number; o: number; verbs: Bi[]; bow: number; look: number; t: number }
interface Attr { id: string; name: string; value: string; state: State; x: number; y: number; side: string; on: number; look: number; ph: number; /** 名字、取值的字号和占多高；rank 越大越先露 */ zn: number; zv: number; nh: number; vh: number; rank: number; show: boolean; /** 在弧上的位置，-0.5 到 0.5 */ t: number; x0?: number; y0?: number }
interface Title { type: string; text: string; x: number; y: number; bx: number; by: number; br: number }

export class CountryMap implements Scene {
  readonly root = new Container(); readonly cam = new Camera(); readonly labels = new Labels(); vis = 0; data: Country | null = null;
  private blobs = new Dots(16, true); private lines = new Lines(200, 22); private dots = new Dots(256);
  private nodes: Node[] = []; private edges: Edge[] = []; private ring: Attr[] = []; private titles: Title[] = []; private at = new Map<string, number>(); private star: RGB = C.moon; private oval = { a: 0, b: 0 }; private side = 186; private tall = false; private left = 0;
  private sel: string | null = null; private hot: string | null = null; private drag: { i: number; x: number; y: number } | null = null; private stirred = false; private relabel = 0; private shape = '';
  constructor(private env: Env) { this.root.addChild(this.blobs.mesh, this.lines.mesh, this.dots.mesh, this.labels.root); }

  load(c: Country) { if (this.data !== c) { this.sel = this.hot = null; } this.data = c; this.build(); this.cam.home(true); this.relabel = 0; }

  private build() {
    const c = this.data!, l = this.env.lang, row = this.env.index.countries.find((x) => x.id === c.id), room = this.cam.room, small = Math.min(room.w, room.h) < 520; this.shape = this.form(); this.star = hex(regionColor(row?.region ?? '')); this.at.clear();
    const size = this.font, wide = (l === 'en' ? 112 : 104) * this.env.em;
    /* 代表国家本身的就是中间那颗星；给制度贴的类名和具体的人不上图 */
    this.nodes = c.entities.filter((e) => !['State', 'Category', 'Person'].includes(e.type)).map((e, i) => { this.at.set(e.id, i); const type = kindOf(e.type), full = say(e, l), text = wrap(full, wide, size); return { id: e.id, type, text, full, x: 0, y: 0, hx: 0, hy: 0, vx: 0, vy: 0, r: 0, col: hex(LOOK[type].c), look: 1, big: 1, deg: 0, ph: hash(c.id + e.id), hw: measure(text, size) / 2 + 7, rows: text.split('\n').length, dx: 0, dy: 0 }; });
    const pair = new Map<string, Edge>(); for (const q of c.claims) { const s = this.at.get(q.s), o = q.o ? this.at.get(q.o) : undefined; if (s === undefined) continue; if (o === undefined || o === s) { this.nodes[s].deg += 0.35; continue; } const k = s + '>' + o; let e = pair.get(k); if (!e) { e = { s, o, verbs: [], bow: 0, look: 1, t: 0.5 }; pair.set(k, e); this.nodes[s].deg++; this.nodes[o].deg++; } if (!e.verbs.some((v) => v.zh === q.verb.zh)) e.verbs.push(q.verb); }
    this.edges = [...pair.values()]; for (const n of this.nodes) n.r = 6 + Math.min(6, Math.sqrt(n.deg) * 1.7);
    this.side = room.w > 1700 ? 236 : room.w > 860 ? 178 : room.w > 620 ? 138 : 44; this.facets(row?.facets ?? {}); this.arrange(room, small);
    for (const n of this.nodes) { n.x = n.hx; n.y = n.hy; } this.stirred = false;
  }
  private get font() { return (this.env.lang === 'en' ? 13 : 13.5) * this.env.em; }

  /** 外圈：条文写明的写取值，查过没有的写状态，没核实的只报个数 */
  private facets(f: Record<string, Facet>) {
    const { model, index, lang } = this.env, con = new Map(model.concepts.map((x) => [x.id, x])), c = this.data!, obj = new Map(c.objects.map((o) => [o.id, o])); this.ring = []; this.left = 0;
    for (const a of index.dims) {
      const x = f[a.id]; if (!x || x.s === 'open') { this.left++; continue; } if (x.s === 'na') continue;
      const v = x.s === 'stated' ? (x.v?.length ? x.v.map((i) => { const k = con.get(i); return k ? nameOf(k, lang) : i; }).join(lang === 'en' ? ', ' : '、') : x.n ? say(x.n, lang) : '') : say(model.states.find((s) => s.id === x.s) ?? { zh: x.s, en: x.s }, lang);
      const role = a.role && c.objects.find((o) => o.id === a.role || o.class === a.role)?.id, owner = role || (c.values.find((q) => q.attr === a.attr) ?? c.derived.find((q) => q.attr === a.attr && q.status === 'derived'))?.obj, ent = owner ? obj.get(owner)?.entity : undefined;
      const em = this.env.em, wide = this.side > 100, zn = (wide ? 13 : 11.5) * em, zv = (wide ? 15 : 13) * em, name = this.fold(nameOf(a, lang), zn, wide), value = this.fold(v, zv, wide), line = (t: string, z: number) => t.split('\n').length * z * 1.24;
      this.ring.push({ id: a.id, name, value, zn, zv, nh: line(name, zn), vh: line(value, zv), rank: (index.common.includes(a.id) ? 40 : 0) + (a.tier === 'front' ? 20 : 0) + (x.s === 'stated' ? 30 : 0) + hash(a.id), show: false, t: 0, state: x.s, x: 0, y: 0, side: 'r', on: ent ? this.at.get(ent) ?? -1 : -1, look: 1, ph: hash(a.id) });
    }
    /* 左右两道弧各排各的：按要紧的程度挑出放得下的，照字的高度分座位；其余只占一个点的地方，夹在中间 */
    const half = Math.ceil(this.ring.length / 2), tight = this.side > 100, high = this.cam.room.h * 0.95 - 44, dot = 13;
    this.ring = [this.ring.slice(0, half), this.ring.slice(half)].flatMap((part) => {
      const need = (q: Attr) => q.nh + q.vh + 9, top = new Set<Attr>(); let used = part.length * dot; for (const q of [...part].sort((p, q) => q.rank - p.rank)) if (used + need(q) - dot <= high) { used += need(q) - dot; top.add(q); }
      const main = part.filter((q) => top.has(q)), rest = part.filter((q) => !top.has(q)), m = main.length, r = rest.length, row = tight && m ? main.flatMap((q, i) => [q, ...rest.slice(Math.floor((i * r) / m), Math.floor(((i + 1) * r) / m))]) : part;
      const size = (q: Attr) => (!tight ? 1 : top.has(q) ? need(q) : dot), all = row.reduce((s, q) => s + size(q), 0); let at = 0; for (const q of row) { q.t = (at + size(q) / 2) / all - 0.5; at += size(q); } return row;
    });
  }
  /** 外圈的字最多两行，再长才截断 */
  private fold(s: string, size: number, two: boolean): string {
    const most = two ? this.side - 22 : 130, cut = (t: string) => { const all = t; while (t.length > 4 && measure(t + '…', size) > most) t = t.slice(0, -1); /* 英文别断在词中间 */ if (this.env.lang === 'en' && t !== all && all[t.length] !== ' ' && t.lastIndexOf(' ') > 4) t = t.slice(0, t.lastIndexOf(' ')); return t.replace(/[\s,、]+$/, '') + '…'; };
    if (measure(s, size) <= most) return s; if (!two) return cut(s); const rows = wrap(s, most, size).split('\n'); if (rows.length < 3) return rows.join('\n');
    /* 折三行才放得下的，第一行排满，第二行截断 */
    let i = s.length; while (measure(s.slice(0, i), size) > most) i--; if (this.env.lang === 'en') i = s.lastIndexOf(' ', i) + 1 || i; return s.slice(0, i).trimEnd() + '\n' + cut(s.slice(i));
  }
  /** 外圈这会儿露哪几个：和选中的有关的先来，然后按要紧的程度，上下不挤着才露 */
  private seen() {
    const c = this.cam, busy: Record<string, [number, number][]> = { l: [], r: [] };
    for (const q of [...this.ring].sort((a, b) => Number(b.look > 1.1) - Number(a.look > 1.1) || b.rank - a.rank)) { const y = c.sy(q.y), h = (q.nh + q.vh) / 2 + 3, on = busy[q.side]; q.show = !!on && !on.some(([a, b]) => y + h > a && y - h < b); if (q.show) on.push([y - h, y + h]); }
  }

  private arrange(room: { w: number; h: number }, small: boolean) {
    const N = this.nodes, fs = this.font * 1.24, side = this.ring.length ? this.side : 24, tall = room.h > room.w * 1.15; let W = Math.max(260, room.w - side * 2), H = Math.max(260, room.h - (small ? 60 : 74));
    const need = N.reduce((s, n) => s + n.hw * 2 * (n.r * 2 + 10 + n.rows * fs), 0) * 2.15 + 26000, grow = Math.max(1, Math.sqrt(need / (W * H))); W *= grow; H *= grow; /* 屏幕很大时不摊得太开，线太长反而难看 */ const loose = Math.sqrt((W * H) / (need * 1.75)); if (loose > 1) { const f = Math.min(loose, W / H > 1.9 ? 9 : loose); W /= Math.pow(f, 1.25); H /= Math.pow(f, 0.75); } const hole = 66;
    const kinds = Object.keys(LOOK).filter((k) => N.some((n) => n.type === k)), R = new Map(kinds.map((k) => [k, Math.sqrt(N.filter((n) => n.type === k).reduce((s, n) => s + n.hw * 2 * (n.r * 2 + 10 + n.rows * fs), 0))])), total = [...R.values()].reduce((a, b) => a + b, 0);
    /* 来往多的两类挨着放：类型最多七种，把次序全试一遍就行 */
    const flow: Record<string, number> = {}; for (const e of this.edges) { const a = N[e.s].type, b = N[e.o].type; if (a !== b) flow[a + b] = (flow[a + b] ?? 0) + 1; }
    const angles = (o: string[]) => { let a = -Math.PI / 2 - (R.get(o[0])! / total) * Math.PI; return o.map((k) => { const w = (R.get(k)! / total) * Math.PI * 2; a += w; return a - w / 2; }); };
    let best: string[] = kinds, low = Infinity; const go = (done: string[], rest: string[]) => { if (!rest.length) { const an = angles(done); let c = 0; for (let i = 0; i < done.length; i++) for (let j = 0; j < done.length; j++) { const f = flow[done[i] + done[j]]; if (f) c += f * Math.hypot((Math.cos(an[i]) - Math.cos(an[j])) * W, (Math.sin(an[i]) - Math.sin(an[j])) * H); } if (c < low) { low = c; best = done; } return; } for (const k of rest) go([...done, k], rest.filter((x) => x !== k)); };
    if (kinds.length) go([kinds[0]], kinds.slice(1)); const an = angles(best);
    const items: Item[] = [], center = new Map<string, [number, number]>();
    best.forEach((k, i) => center.set(k, [Math.cos(an[i]) * W * 0.32, Math.sin(an[i]) * H * 0.32]));
    N.forEach((n) => { const [cx, cy] = center.get(n.type)!, a = n.ph * 6.283, r = 20 + hash(n.id) * 90; items.push({ x: cx + Math.cos(a) * r, y: cy + Math.sin(a) * r, hw: n.hw, up: n.r + 7, down: n.r + 6 + n.rows * fs, tx: cx, ty: cy, pull: 0.028 }); });
    const tt = best.map((k) => ({ type: k, text: say(TYPES[k], this.env.lang), x: 0, y: 0, bx: 0, by: 0, br: 0 }));
    tt.forEach((t) => { const [cx, cy] = center.get(t.type)!, h = Math.sqrt(N.filter((n) => n.type === t.type).length) * 32; items.push({ x: cx, y: cy - h, hw: measure(t.text, 16, true) / 2 + 12, up: 12, down: 14, tx: cx, ty: cy - h - 8, pull: 0.09 }); });
    const name = measure(say(this.data!, this.env.lang), 25, true) / 2 + 14; items.push({ x: 0, y: 0, hw: Math.max(hole, name), up: hole * 0.8, down: hole + 8, fixed: true, tx: 0, ty: 0, pull: 0 });
    const keep = (p: Item) => { const ax = W / 2 - p.hw, ay = H / 2 - 6, y = p.y + (p.down - p.up) / 2, e = Math.pow(Math.abs(p.x / ax), 3) + Math.pow(Math.abs(y / ay), 3); if (e > 1) { const f = Math.pow(e, -1 / 3); p.x *= 1 - (1 - f) * 0.6; p.y = p.y * (1 - (1 - f) * 0.6); } };
    const links = this.edges.map((e) => [e.s, e.o, 120] as [number, number, number]); relaxBoxes(items, 240, links, keep);
    this.untangle(items); relaxBoxes(items, 90, undefined, keep);
    /* 类名放到这一类最靠上的那个点头顶 */
    tt.forEach((t, j) => { let top = items[0], y = Infinity; N.forEach((n, i) => { if (n.type === t.type && items[i].y < y) { y = items[i].y; top = items[i]; } }); const p = items[N.length + j]; p.x = p.tx = top.x; p.y = p.ty = top.y - top.up - 18; }); for (let i = 0; i < items.length; i++) { items[i].tx = items[i].x; items[i].ty = items[i].y; } relaxBoxes(items, 60, undefined, undefined);
    N.forEach((n, i) => { n.hx = items[i].x; n.hy = items[i].y; }); this.titles = tt.map((t, j) => { const m = N.filter((n) => n.type === t.type), p = items[N.length + j]; t.x = p.x; t.y = p.y; t.bx = m.reduce((s, n) => s + n.hx, 0) / m.length; t.by = m.reduce((s, n) => s + n.hy, 0) / m.length; t.br = Math.sqrt(m.reduce((s, n) => s + (n.hx - t.bx) ** 2 + (n.hy - t.by) ** 2, 0) / m.length) * 1.5 + 90; return t; });
    this.bend(); let bx = 0, by = 0; for (const p of items) { bx = Math.max(bx, Math.abs(p.x) + p.hw); by = Math.max(by, Math.abs(p.y) + (p.y > 0 ? p.down : p.up)); }
    /* 外圈的星：横屏放成左右两道弧，竖屏绕一整圈 */
    const m = this.ring.length; let b = Math.max(by, 120) + (tall ? 34 : 0), a = bx + 30; this.tall = tall;
    const seat = () => { this.oval = { a, b: tall ? b : b * 1.3 }; this.ring.forEach((q, i) => { if (tall) { const t = -Math.PI / 2 + ((i + 0.5) / m) * Math.PI * 2; q.x = Math.cos(t) * a; q.y = Math.sin(t) * b; q.side = Math.abs(Math.cos(t)) > 0.5 ? (Math.cos(t) > 0 ? 'lr' : 'rl') : Math.sin(t) > 0 ? 'b' : 't'; return; } const half = Math.ceil(m / 2), right = i < half, n = right ? half : m - half, y = q.t * Math.min(58 * n, Math.max(36 * n, b * 1.94)) * (right ? 1 : -1); q.y = y; q.x = (right ? 1 : -1) * a * Math.sqrt(Math.max(0, 1 - (y / this.oval.b) ** 2)) + (right ? 1 : -1) * a * 0.06; q.side = right ? 'r' : 'l'; }); };
    /* 弧往外退，直到不压任何一个点 */
    seat(); for (let t = 0; t < 14 && !tall && this.ring.some((q) => items.some((p) => Math.abs(p.x - q.x) < p.hw + 16 && q.y > p.y - p.up - 14 && q.y < p.y + p.down + 14)); t++) { a += 14; seat(); }
    /* 宽度先顶满、上下还空着的时候，把两道弧拉长，行距松一点 */
    if (!tall && m) { const k = side > 100 ? (room.w / 2 - side) / Math.max(bx, a * 1.06) : room.w / ((Math.max(bx, a * 1.06) + side) * 2); if (k < room.h / (b * 2 + 32)) { b = Math.min(room.h / k / 2 - 24, by * 1.6); seat(); } }
    let ex = bx, ey = by; for (const q of this.ring) { ex = Math.max(ex, Math.abs(q.x) + (tall ? 12 : side > 100 ? 0 : 14)); ey = Math.max(ey, Math.abs(q.y) + 16); } /* 字不随镜头缩放，弧外要按屏幕上的宽度留 */ if (!tall && side > 100) ex *= room.w / (room.w - side * 2); this.cam.bounds = { x: -ex - 6, y: -ey - 8, w: ex * 2 + 12, h: ey * 2 + 16 };
  }
  /** 同一类里两两试着换位置，连线更短、交叉更少就换 */
  private untangle(p: Item[]) {
    const E = this.edges, mine: number[][] = this.nodes.map(() => []); E.forEach((e, i) => { mine[e.s].push(i); mine[e.o].push(i); });
    const cross = (a: Edge, b: Edge) => { if (a.s === b.s || a.o === b.o || a.s === b.o || a.o === b.s) return 0; const A = p[a.s], B = p[a.o], P = p[b.s], Q = p[b.o], o = (u: Item, v: Item, w: Item) => (v.x - u.x) * (w.y - u.y) - (v.y - u.y) * (w.x - u.x); return o(A, B, P) * o(A, B, Q) < 0 && o(P, Q, A) * o(P, Q, B) < 0 ? 1 : 0; };
    const cost = (set: number[]) => { let c = 0; for (const i of set) { const e = E[i]; c += Math.hypot(p[e.s].x - p[e.o].x, p[e.s].y - p[e.o].y); for (let j = 0; j < E.length; j++) if (j !== i) c += cross(e, E[j]) * 70; } return c; };
    for (let round = 0; round < 4; round++) { let won = false; for (let i = 0; i < this.nodes.length; i++) for (let j = i + 1; j < this.nodes.length; j++) { if (this.nodes[i].type !== this.nodes[j].type) continue; const set = [...new Set([...mine[i], ...mine[j]])]; if (!set.length) continue; const before = cost(set), flip = () => { const { x, y } = p[i]; p[i].x = p[j].x; p[i].y = p[j].y; p[j].x = x; p[j].y = y; }; flip(); if (cost(set) < before - 4) won = true; else flip(); } if (!won) break; }
  }
  /** 每条线挑一个弯度：绕开别的点和名字，来回两条各走一边 */
  private bend() {
    const N = this.nodes, fs = this.font * 1.24, used = new Map<string, number>();
    for (const e of [...this.edges].sort((a, b) => this.span(a) - this.span(b))) {
      const a = N[e.s], b = N[e.o], dx = b.hx - a.hx, dy = b.hy - a.hy, back = used.get(e.o + '>' + e.s); let best = 0.1, low = Infinity;
      for (const bow of [0.09, -0.09, 0.2, -0.2, 0.33, -0.33, 0.48, -0.48]) {
        if (Math.abs(bow) > 0.1 && Math.abs(bow) * Math.hypot(dx, dy) > 230) continue; let c = Math.abs(bow) * 3.2; if (back !== undefined && Math.sign(back) !== Math.sign(bow)) c += 6; const mx = (a.hx + b.hx) / 2 - dy * bow, my = (a.hy + b.hy) / 2 + dx * bow;
        for (let k = 1; k < 14; k++) { const t = k / 14, u = 1 - t, x = u * u * a.hx + 2 * u * t * mx + t * t * b.hx, y = u * u * a.hy + 2 * u * t * my + t * t * b.hy; if (x * x + (y - 14) ** 2 < 62 * 62) c += 0.9; for (let i = 0; i < N.length; i++) { if (i === e.s || i === e.o) continue; const n = N[i]; if (Math.abs(x - n.hx) < n.hw && y > n.hy - n.r - 5 && y < n.hy + n.r + 5 + n.rows * fs) c += Math.abs(x - n.hx) < n.r + 5 && y < n.hy + n.r + 4 ? 1.7 : 1; } }
        if (c < low) { low = c; best = bow; }
      }
      e.bow = best; used.set(e.s + '>' + e.o, best);
    }
  }
  private span(e: Edge) { const a = this.nodes[e.s], b = this.nodes[e.o]; return Math.hypot(a.hx - b.hx, a.hy - b.hy); }
  private form() { const r = this.cam.room; return `${this.data?.id}|${Math.round(Math.log(r.w / r.h) * 5)}|${Math.round(Math.log(r.w * r.h) * 3)}`; }
  refit() { if (!this.data) return; if (this.form() !== this.shape) { this.build(); this.cam.home(!this.env.motion, 420); } else if (!this.cam.touched) this.cam.home(!this.env.motion, 420); if (this.sel) this.frame(); this.relabel = 0; }
  relang() { this.labels.reset(); if (this.data) { this.build(); this.cam.home(true); } }

  /* ── 选中 ── */
  private framed = false;
  /** 手机上抽屉一开，图只剩一条：只留和选中的有关的 */
  private get cramped() { const r = this.cam.room; return Math.min(r.w, r.h) < 340; }
  /** 地方小的时候，把选中的机构和跟它有来往的一起框进来 */
  private frame() {
    const i = this.sel?.[0] === 'e' ? this.at.get(this.sel.slice(2)) ?? -1 : -1; if (i < 0 || !this.cramped) { if (this.framed) { this.framed = false; this.cam.home(!this.env.motion, 520); } return; }
    let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; const kin = new Set([i]); for (const e of this.edges) { if (e.s === i) kin.add(e.o); if (e.o === i) kin.add(e.s); } for (const k of kin) { const n = this.nodes[k]; x0 = Math.min(x0, n.hx); x1 = Math.max(x1, n.hx); y0 = Math.min(y0, n.hy); y1 = Math.max(y1, n.hy); }
    const c = this.cam, r = c.room, k = clamp(Math.min((r.w - 110) / Math.max(1, x1 - x0), (r.h - 84) / Math.max(1, y1 - y0)), c.fitK, Math.min(1.25, c.fitK * 3.4)); c.to((x0 + x1) / 2, (y0 + y1) / 2 + 8 / k, k, this.env.motion ? 520 : 0); c.touched = true; this.framed = true;
  }
  select(p: Pick) { this.sel = p?.kind === 'entity' && p.country === this.data?.id ? 'e:' + p.id : p?.kind === 'attribute' && this.ring.some((r) => r.id === p.id) ? 'a:' + p.id : null; this.relabel = 0; if (this.data) this.frame(); }
  hover(id: string | null) { if (this.hot !== id) { this.hot = id; this.relabel = 0; } }
  pick(id: string): Pick | undefined { const k = id.slice(2); return id === 'me' ? { kind: 'country', id: this.data!.id } : id[0] === 'e' ? { kind: 'entity', country: this.data!.id, id: k } : id[0] === 'a' ? { kind: 'attribute', id: k } : undefined; }
  tell(id: string): string {
    const l = this.env.lang, j = l === 'en' ? ', ' : '，'; if (id === 'me') return say(this.data!, l); if (id[0] === 'a') { const a = this.ring.find((r) => 'a:' + r.id === id); return a ? a.name + (l === 'en' ? ': ' : '：') + a.value : ''; }
    const i = this.at.get(id.slice(2)) ?? -1, n = this.nodes[i]; if (!n) return ''; const rel = this.edges.filter((e) => e.s === i || e.o === i);
    return [n.full, say(TYPES[n.type], l), word('links', l, rel.length), ...rel.slice(0, 6).map((e) => `${this.nodes[e.s].full} ${this.verb(e, 2)} ${this.nodes[e.o].full}`)].join(j);
  }
  text() { return this.data ? say(this.data, this.env.lang) + this.nodes.map((n) => n.full).join('') + this.ring.map((r) => r.name + r.value).join('') + this.edges.map((e) => this.verb(e, 9)).join('') + Object.values(TYPES).map((t) => say(t, this.env.lang)).join('') + word('notYet', this.env.lang, 1234567890) : ''; }
  about() { return this.data ? word('country', this.env.lang, say(this.data, this.env.lang), this.nodes.length, this.edges.length) + word('keys', this.env.lang) : ''; }
  spots(): Spot[] { const c = this.cam; return [{ id: 'me', x: c.sx(0), y: c.sy(0), r: 16 }, ...this.nodes.map((n) => ({ id: 'e:' + n.id, x: c.sx(n.x), y: c.sy(n.y), r: n.r * this.size() })), ...this.ring.map((a) => ({ id: 'a:' + a.id, x: c.sx(a.x), y: c.sy(a.y), r: 6 }))]; }
  hit(px: number, py: number, touch: boolean): string | null {
    const c = this.cam, z = this.size(), fs = this.font * 1.24; let best: string | null = null, m = touch ? 22 : 12;
    for (const n of this.nodes) { const x = px - c.sx(n.x), y = py - c.sy(n.y), d = Math.hypot(x, y) - n.r * z; if (d < m) { m = d; best = 'e:' + n.id; } else if (c.zoom > 0.75 && Math.abs(x) < n.hw - 5 && y > 0 && y < n.r * z + 5 + n.rows * fs && m > 3) { m = 3; best = 'e:' + n.id; } }
    for (const a of this.ring) { const x = px - c.sx(a.x), y = py - c.sy(a.y), d = Math.hypot(x, y) - 5, out = a.side === 'r' ? x : a.side === 'l' ? -x : -1; if (d < m || (a.show && out > 0 && out < this.side - 30 && Math.abs(y) < (a.nh + a.vh) / 2 && m > 4)) { m = Math.min(m, Math.max(d, 0)); best = 'a:' + a.id; } }
    if (Math.hypot(px - c.sx(0), py - c.sy(0)) < 20) return 'me'; return best;
  }
  private size() { return clamp(Math.pow(this.cam.zoom, 0.5), 0.66, 1.9) * clamp(Math.sqrt(this.cam.fitK / 0.85), 0.52, 1); }
  view() { return { size: this.size() }; }
  grab(id: string, x: number, y: number) { const i = id[0] === 'e' ? this.at.get(id.slice(2)) : undefined; if (i !== undefined) { this.drag = { i, x, y }; this.stirred = true; } }
  move(x: number, y: number) { if (this.drag) { this.drag.x = x; this.drag.y = y; } }
  drop() { this.drag = null; }
  reset() { this.cam.home(!this.env.motion); }

  step(dt: number): boolean {
    let busy = this.cam.moving; this.cam.step(dt); const f = this.env.motion ? damp(9, dt) : 1, fade = (v: number, g: number) => { if (Math.abs(g - v) < 0.004) return g; busy = true; return v + (g - v) * f; };
    if (this.stirred) {
      const h = Math.min(dt, 0.032), d = this.drag, held = d && this.nodes[d.i]; let live = !!d; const kin = new Set<number>(); if (d) for (const e of this.edges) { if (e.s === d.i) kin.add(e.o); if (e.o === d.i) kin.add(e.s); }
      this.nodes.forEach((n, i) => {
        if (d && i === d.i) { const q = damp(30, h); n.vx = n.vy = 0; n.x += (d.x - n.x) * q; n.y += (d.y - n.y) * q; return; }
        let gx = n.hx, gy = n.hy; if (held) { const pull = kin.has(i) ? 0.3 : 0.1 * Math.exp(-((n.hx - held.hx) ** 2 + (n.hy - held.hy) ** 2) / 26000); gx += (held.x - held.hx) * pull; gy += (held.y - held.hy) * pull; const dx = gx - held.x, dy = gy - held.y, l = Math.hypot(dx, dy) || 1; if (l < 46) { gx = held.x + (dx / l) * 46; gy = held.y + (dy / l) * 46; } }
        n.vx += ((gx - n.x) * 78 - n.vx * 10.5) * h; n.vy += ((gy - n.y) * 78 - n.vy * 10.5) * h; n.x += n.vx * h; n.y += n.vy * h; if (Math.abs(n.vx) + Math.abs(n.vy) > 0.6 || Math.abs(gx - n.x) + Math.abs(gy - n.y) > 0.25) live = true;
      }); this.stirred = live; busy ||= live;
    }
    const main = this.sel ?? (this.hot && this.hot !== 'me' ? this.hot : null), soft = !this.sel, E = new Set<Edge>(), on = new Set<number>(), i = main?.[0] === 'e' ? this.at.get(main.slice(2)) ?? -1 : -1, a = main?.[0] === 'a' ? this.ring.find((r) => 'a:' + r.id === main) : undefined;
    if (i >= 0) { on.add(i); for (const e of this.edges) if (e.s === i || e.o === i) { E.add(e); on.add(e.s); on.add(e.o); } } if (a && a.on >= 0) on.add(a.on); const back = soft ? 0.42 : 0.17;
    const extra = this.sel && this.hot?.[0] === 'e' ? this.at.get(this.hot.slice(2)) ?? -1 : -1;
    this.nodes.forEach((n, k) => { n.look = fade(n.look, !main || on.has(k) || k === extra ? 1 : back); n.big = fade(n.big, k === i ? 1.3 : k === extra || this.hot === 'e:' + n.id ? 1.15 : 1); });
    for (const e of this.edges) e.look = fade(e.look, E.has(e) ? 1.8 : main ? (soft ? 0.32 : 0.1) : 1);
    for (const r of this.ring) r.look = fade(r.look, !main ? 1 : r === a || (i >= 0 && r.on === i) ? 1.25 : soft ? 0.5 : 0.28);
    return busy;
  }
  private point(e: Edge, t: number): [number, number, number] { const a = this.nodes[e.s], b = this.nodes[e.o], dx = b.dx - a.dx, dy = b.dy - a.dy, mx = (a.dx + b.dx) / 2 - dy * e.bow, my = (a.dy + b.dy) / 2 + dx * e.bow, u = 1 - t; return [u * u * a.dx + 2 * u * t * mx + t * t * b.dx, u * u * a.dy + 2 * u * t * my + t * t * b.dy, Math.atan2(u * (my - a.dy) + t * (b.dy - my), u * (mx - a.dx) + t * (b.dx - mx))]; }

  draw(v: View, time: number) {
    const { blobs, lines, dots } = this, p = this.vis, m = this.env.motion ? 1.2 / v.k : 0; blobs.clear(); lines.clear(); dots.clear();
    /* 展开时从中间那颗星里甩出来，带一点旋转 */
    const open = (ph: number) => easeOut(clamp((p - ph * 0.22) / 0.78, 0, 1)), put = (x: number, y: number, ph: number): [number, number] => { const e = open(ph), t = (1 - e) * 0.7, c = Math.cos(t), s = Math.sin(t); return [(x * c - y * s) * e, (x * s + y * c) * e]; }, late = smooth(0.45, 1, p);
    for (const n of this.nodes) { const [x, y] = put(n.x, n.y, n.ph); n.dx = x + Math.sin(time * 0.5 + n.ph * 40) * m; n.dy = y + Math.cos(time * 0.43 + n.ph * 70) * m; }
    for (const t of this.titles) { const [x, y] = put(t.bx, t.by, 0.3); blobs.add(x, y, t.br * (0.5 + 0.5 * p), S.Blob, hex(LOOK[t.type].c), 0.15 * p, 0); } blobs.add(0, 0, 210, S.Blob, this.star, 0.16, 0);
    if (this.ring.length) { const { a, b } = this.oval, n = 24, w = a * 1.06; for (let k = 0; k < n; k++) { const t0 = (k / n) * 6.28319, t1 = ((k + 1) / n) * 6.28319, tm = (t0 + t1) / 2, q = 1 / Math.cos((t1 - t0) / 2), e = open(0.4), y = Math.abs(Math.sin(tm) * b) > this.cam.bounds.h / 2 ? 0 : 0.17; if (y) lines.add(Math.cos(t0) * w * e, Math.sin(t0) * b * e, Math.cos(t1) * w * e, Math.sin(t1) * b * e, Math.cos(tm) * w * q * e, Math.sin(tm) * b * q * e, 0, 1, C.violet, y * late, C.violet, y * late, 0.8); } }
    const size = v.size;
    for (const e of this.edges) {
      const a = this.nodes[e.s], b = this.nodes[e.o], dx = b.dx - a.dx, dy = b.dy - a.dy, px = Math.hypot(dx, dy) * v.k * (1 + e.bow * e.bow) + 1, t0 = Math.min(0.4, (a.r * a.big * size + 3) / px), t1 = 1 - Math.min(0.4, (b.r * b.big * size + 7) / px), on = e.look > 1.2, al = Math.min(1, e.look) * late;
      lines.add(a.dx, a.dy, b.dx, b.dy, (a.dx + b.dx) / 2 - dy * e.bow, (a.dy + b.dy) / 2 + dx * e.bow, t0, t1, a.col, al * (on ? 0.95 : 0.5), mix(a.col, b.col, 0.6), al * (on ? 0.95 : 0.34), on ? 1.7 : 1.05, 0, a.ph, on ? 0.95 : 0);
      const [x, y, r] = this.point(e, t1); dots.add(x, y, on ? 6 : 4.6, S.Arrow, mix(mix(a.col, b.col, 0.6), C.ink, 0.25), al * (on ? 1 : 0.72), 0, 0, 0, r);
    }
    for (const r of this.ring) { const [x, y] = put(r.x, r.y, 0.2 + r.ph * 0.6), n = this.nodes[r.on]; r.x0 = x; r.y0 = y; if (n && r.look > 0.9) { const lit = r.look > 1.1, bx = (x + n.dx) / 2, by = (y + n.dy) / 2; lines.add(x, y, n.dx, n.dy, bx, by + (n.dy - y) * 0.14, 0.02, 0.97, C.gold, late * (lit ? (this.sel?.[0] === 'a' ? 0.8 : 0.34) : 0.05), C.gold, late * (lit ? (this.sel?.[0] === 'a' ? 0.6 : 0.16) : 0.02), lit ? 1.2 : 0.8, 5, r.ph, 0); } dots.add(x, y, 5 * (r.look > 1.1 ? 1.25 : r.show || this.side < 100 ? 1 : 0.72), r.state === 'stated' ? S.Ring : S.Dashed, r.state === 'stated' ? C.gold : C.dim, Math.min(1, r.look) * late, 0.6 * r.look, r.ph, 0.5); }
    for (const n of this.nodes) dots.add(n.dx, n.dy, n.r * n.big, LOOK[n.type].s, n.col, n.look * clamp(p * 2 - n.ph * 0.5, 0, 1), (n.big > 1.2 ? 0.95 : 0.5) + n.deg * 0.012, n.ph, 0.34);
    if (this.sel?.[0] === 'e') { const n = this.nodes[this.at.get(this.sel.slice(2)) ?? -1]; if (n) dots.add(n.dx, n.dy, n.r * n.big + 7, S.Focus, C.gold, late, 0); }
    dots.add(0, 0, 11 / Math.max(0.6, size) * Math.max(0.8, size), S.Star, this.star, 1, 1.15, 0.3, 1);
    blobs.flush({ ...v, size: v.k, motion: 0 }); lines.flush(v); dots.flush(v);
  }

  /* ── 名字 ── */
  private verb(e: Edge, most: number) { const l = this.env.lang, v = e.verbs.slice(0, most).map((x) => say(x, l)).join(l === 'en' ? ', ' : '、'); return e.verbs.length > most ? v + (l === 'en' ? ` +${e.verbs.length - most}` : ` 等 ${e.verbs.length} 种`) : v; }
  private label(id: string): Label | undefined {
    const c = this.cam, z = this.size(), k = id.slice(2), l = this.env.lang, base = { size: this.font, alpha: 1, r: 0, sides: 'b' };
    if (id === 'me') return { ...base, id, text: say(this.data!, l), size: 25, title: true, prio: 999, x: c.sx(0), y: c.sy(0), r: 18 };
    if (id[0] === 'e') { const n = this.nodes[this.at.get(k) ?? -1]; if (!n) return undefined; const main = this.sel === id || this.hot === id, r = n.r * z * n.big; return { ...base, id, text: n.text, size: this.font, color: main ? '#ffe2b0' : undefined, prio: main ? 990 : n.look > 0.9 ? (this.sel ? 850 : 500) + n.deg : this.cramped ? -1 : 100 + n.deg, alpha: n.look > 0.9 ? 0.95 : this.sel ? 0.22 : 0.45, x: c.sx(n.x), y: c.sy(n.y), r: r + 1, sides: 'btrl', force: main }; }
    if (id[0] === 't') { const t = this.titles.find((x) => x.type === k); return t && { ...base, id, text: t.text, size: this.cramped ? 14 : 16, title: true, color: LOOK[k].c, prio: !this.sel ? 700 : this.cramped ? -1 : 50, force: this.cramped, alpha: this.sel ? 0.4 : 0.85, x: c.sx(t.x), y: c.sy(t.y), sides: 'c' }; }
    if (id[0] === 'l') { const e = this.edges[+k]; if (!e) return undefined; const on = e.look > 1.2; if (!on && (this.sel || c.zoom < 1.5)) return { ...base, id, text: '', prio: -1, x: 0, y: 0 }; const [x, y] = this.point(e, e.t); return { ...base, id, text: wrap(this.verb(e, on ? 2 : 1), this.cramped ? 118 : 190, 12.5 * this.env.em), size: 12.5 * this.env.em, color: on ? '#ffe9c4' : '#bdb4d6', prio: on ? 800 : 60, alpha: on ? 1 : 0.8, x: c.sx(x), y: c.sy(y), sides: 'c' }; }
    if (id === 'x:left') return { ...base, id, text: word('notYet', l, this.left), size: 12.5, color: DIM, prio: this.left && this.ring.length ? 40 : -1, x: c.sx(0), y: c.sy(this.cam.bounds.y + this.cam.bounds.h) - 14, sides: 'c' };
    const r = this.ring.find((q) => q.id === k); if (!r) return undefined; const val = id[0] === 'v', lit = r.look > 1.1;
    /* 竖屏地方小：名字和取值写成一条，要么都露，要么都不露 */
    if (this.tall || this.side < 100) return { ...base, id, text: val ? `${r.name}\n${r.value}` : '', size: 12, color: r.state === 'stated' ? '#ffe8c2' : DIM, prio: !val || ((this.sel || this.cramped) && !lit) ? -1 : lit ? 760 : 200 + r.ph, alpha: 0.95, x: c.sx(r.x), y: c.sy(r.y), r: 7, sides: r.side + 'bt' };
    return { ...base, id, text: val ? r.value : r.name, size: val ? r.zv : r.zn, align: r.side === 'l' ? 'right' : 'left', color: val ? (r.state === 'stated' ? '#ffe8c2' : DIM) : '#b9b2d2', prio: !r.show ? -1 : (lit ? 880 : 740) + +val, needs: val ? undefined : 'v:' + k, force: true, alpha: r.look < 0.6 ? 0.3 : 1, x: c.sx(r.x), y: c.sy(r.y) + (val ? r.nh + 1 : -r.vh - 1) / 2, r: 7, sides: r.side };
  }
  name(dt: number, view: Box, alpha: number): boolean {
    this.relabel -= dt; const c = this.cam;
    if (this.relabel <= 0) {
      this.relabel = 0.12; this.seen(); const z = this.size(), i = this.sel?.[0] === 'e' ? this.at.get(this.sel.slice(2)) ?? -1 : this.hot?.[0] === 'e' ? this.at.get(this.hot.slice(2)) ?? -1 : -1; let turn = 0; for (const e of this.edges) if (i >= 0 && (e.s === i || e.o === i)) { const far = [0.56, 0.68, 0.46][turn++ % 3]; e.t = e.s === i ? far : 1 - far; } else e.t = 0.5;
      const solid = this.nodes.filter((n) => n.look > 0.5).map((n) => { const r = n.r * z; return { x: c.sx(n.x) - r, y: c.sy(n.y) - r, w: r * 2, h: r * 2 }; }).concat(this.ring.map((q) => ({ x: c.sx(q.x) - 5, y: c.sy(q.y) - 5, w: 10, h: 10 })), { x: c.sx(0) - 16, y: c.sy(0) - 16, w: 32, h: 32 });
      const ids = ['me', 'x:left', ...this.titles.map((t) => 't:' + t.type), ...this.nodes.map((n) => 'e:' + n.id), ...this.edges.map((_, k) => 'l:' + k), ...this.ring.flatMap((r) => ['v:' + r.id, 'n:' + r.id])];
      this.labels.place(ids.map((q) => this.label(q)!).filter((q) => q?.text), view, solid);
    }
    return this.labels.follow((q) => this.label(q), dt, alpha * smooth(0.55, 1, this.vis), !this.env.motion);
  }
  destroy() { this.blobs.destroy(); this.lines.destroy(); this.dots.destroy(); this.labels.destroy(); this.root.destroy({ children: true }); }
}
