/* 星空：每国一颗星，按一个属性聚成簇，簇心是这个取值的“概念星”。 */
import { Container } from 'pixi.js';
import { facetKeys } from '../data/query';
import type { CountryRow, Pick, State } from '../types';
import { C, clamp, damp, DIM, easeInOut, hash, hex, mix, nameOf, regionColor, say, smooth, type Box, type RGB } from './base';
import { Camera } from './camera';
import { Dots, Lines, S, type View } from './gl';
import { Labels, measure, wrap, type Label } from './labels';
import { nearest, type Near } from './near';
import { packDiscs } from './pack';
import type { Env, Scene, Spot } from './scene';
import { word } from './words';

interface Star { row: CountryRow; x: number; y: number; vx: number; vy: number; ox: number; oy: number; hubs: number[]; col: RGB; r: number; ph: number; x0: number; y0: number; late: number; a: number; look: number; big: number; dx: number; dy: number }
interface Hub { key: string; kind: 'region' | 'concept' | 'value' | 'state'; text: string; size: number; members: number[]; x: number; y: number; hx: number; hy: number; vx: number; vy: number; r: number; col: RGB; faint: boolean; a: number; look: number; hw: number; th: number; /** 不许别的星进来的半径 */ core: number; moved?: boolean }

export class Sky implements Scene {
  readonly root = new Container(); readonly cam = new Camera(); readonly labels = new Labels(); vis = 0;
  private blobs = new Dots(64, true); private lines = new Lines(420, 10); private arcs = new Lines(8, 48); private dots = new Dots(256);
  private stars: Star[]; private at = new Map<string, number>(); private hubs: Hub[] = []; private gone: { hubs: Hub[]; stars: { x: number; y: number }[]; a: number } | null = null;
  private small = false; /** 星挤的时候画小一点 */ private crowd = 1; private by = ''; private lit: Set<string> | null = null; private flight = -1; private shape = ''; private saved: { x: number; y: number; k: number; touched: boolean } | null = null;
  private sel: Pick = null; private near: Near[] = []; private hot: string | null = null; private drag: { id: string; x: number; y: number } | null = null; private stirred = false; private relabel = 0;
  /** 飞进某国时，那颗星由一国图谱来画 */
  lent: string | null = null;

  constructor(private env: Env) {
    this.stars = env.index.countries.map((row, i) => { this.at.set(row.id, i); return { row, x: 0, y: 0, vx: 0, vy: 0, ox: 0, oy: 0, hubs: [], col: hex(regionColor(row.region)), r: 1.9 + Math.sqrt(Math.max(0, row.claims - 17)) * 0.6, ph: hash(row.id), x0: 0, y0: 0, late: 0, a: 0, look: 1, big: 1, dx: 0, dy: 0 }; });
    this.root.addChild(this.blobs.mesh, this.lines.mesh, this.arcs.mesh, this.dots.mesh, this.labels.root);
  }

  /* ── 分簇 ── */
  private groups(): Hub[] {
    const { index, model, lang } = this.env, map = new Map<string, Hub>(), concept = new Map(model.concepts.map((c) => [c.id, c]));
    const add = (key: string, kind: Hub['kind'], name: string, col: RGB, i: number) => { let h = map.get(key); if (!h) { h = { key, kind, text: name, size: 17, members: [], x: 0, y: 0, hx: 0, hy: 0, vx: 0, vy: 0, r: 0, col, faint: kind === 'state', a: 0, look: 1, hw: 0, th: 0, core: 0 }; map.set(key, h); } h.members.push(i); };
    index.countries.forEach((row, i) => {
      if (this.by === 'region') { const g = index.regions.find((x) => x.id === row.region); return add(row.region, 'region', g ? say(g, lang) : row.region, hex(regionColor(row.region)), i); }
      /* 簇的编号和面板、筛选用同一套，见 data/query.ts */
      const f = row.facets[this.by]; for (const key of new Set(facetKeys(f))) {
        const c = concept.get(key), state = key[0] === '~' ? model.states.find((x) => x.id === (key.slice(1) as State)) : undefined;
        if (key[0] === '~') add(key, 'state', state ? say(state, lang) : key.slice(1), C.dim, i); else add(key, c ? 'concept' : 'value', c ? nameOf(c, lang) : f?.n ? say(f.n, lang) : key, C.moon, i);
      }
    });
    return [...map.values()].sort((a, b) => Number(a.faint) - Number(b.faint) || b.members.length - a.members.length || (a.key < b.key ? -1 : 1));
  }

  private layout() {
    const room = this.cam.room, area = room.w * room.h, aspect = clamp(room.w / room.h, 0.42, 2.6), hubs = this.groups(), n = this.stars.length, small = Math.min(room.w, room.h) < 520, old = new Map(this.hubs.map((h) => [h.key, h])), em = this.env.em;
    this.stars.forEach((s) => (s.hubs = [])); hubs.forEach((h, k) => h.members.forEach((i) => this.stars[i].hubs.push(k)));
    for (const h of hubs) { h.size = small ? (h.members.length > 12 ? 16 : h.members.length > 3 ? 14 : 12.5) : (h.members.length > 24 ? 21 : h.members.length > 6 ? 18 : 16) * em; h.text = wrap(h.text, small ? (h.members.length > 3 ? 104 : 88) : 148 * em, h.size); h.hw = Math.max(measure(h.text, h.size, true), measure(word('countries', this.env.lang, h.members.length), 12.5 * em), 44) / 2 + (small ? 5 : 9); h.th = h.text.split('\n').length * h.size * 1.24 + 17; }
    this.small = small; const edge = small ? 30 : 46, cell = hubs.reduce((s, h) => s + (h.hw * 2 + 10) * (h.th + edge - 6), 0); let s = clamp(Math.sqrt(Math.max(area * 0.06, area * (small ? 0.62 : 0.5) - cell) / n), 15, 66); const X = this.stars.map(() => 0), Y = this.stars.map(() => 0);
    /* 同一类下面的、有共同成员的簇挨着放 */
    const near: number[][] = hubs.map(() => []); if (this.by !== 'region') {
      const up = new Map(this.env.model.concepts.map((c) => [c.id, c.parent])), both = new Set<number>(), H = hubs.length; for (const st of this.stars) if (st.hubs.length > 1) for (const i of st.hubs) for (const j of st.hubs) both.add(i * H + j);
      hubs.forEach((a, i) => hubs.forEach((b, j) => { if (i !== j && a.kind === 'concept' && b.kind === 'concept' && (up.get(a.key) === b.key || up.get(b.key) === a.key || (up.get(a.key) && up.get(a.key) === up.get(b.key)) || both.has(i * H + j))) near[i].push(j); }));
    }
    let tries = Array.from({ length: hubs.length > 18 ? 8 : 14 }, (_, i) => i);
    for (let round = 0; round < 3; round++) {
      const discs = hubs.map((h, i) => { const alone = h.members.filter((i) => this.stars[i].hubs.length === 1).length, share = h.members.reduce((q, i) => q + 1 / this.stars[i].hubs.length, 0), gap = h.faint ? s * (small ? 0.85 : 0.72) : s, need = (n: number) => Math.max(h.hw * 0.86, Math.sqrt((n * gap * gap * 1.02 + (h.hw * 2 + 16) * (h.th + edge)) / Math.PI)) + 4; h.r = need(share); h.core = need(alone); return { x: 0, y: 0, r: h.r, near: near[i], pull: h.faint ? 0.5 : 0 }; });
      tries = [packDiscs(discs, aspect, small ? 10 : 20 + s * 0.35, tries), 20 + round]; discs.forEach((d, i) => { hubs[i].hx = d.x; hubs[i].hy = d.y; });
      this.settle(hubs, s, X, Y); const b = this.bounds(hubs, X, Y), fit = Math.min(room.w / b.w, room.h / b.h); this.cam.bounds = b;
      if (fit > 0.94 && (fit < 1.2 || s >= 66)) break; if (round < 2) s = clamp(s * Math.pow(fit, 1.15), 11, 66);
    }
    this.crowd = clamp((s * Math.min(1, this.cam.fitting(this.cam.bounds))) / 21, 0.6, 1);
    this.stars.forEach((st, i) => { let mx = 0, my = 0; for (const h of st.hubs) { mx += hubs[h].hx; my += hubs[h].hy; } st.ox = X[i] - mx / st.hubs.length; st.oy = Y[i] - my / st.hubs.length; });
    for (const h of hubs) { h.x = h.hx; h.y = h.hy; const o = old.get(h.key); if (o) h.a = o.a * 0.4; }
    return hubs;
  }
  /** 一簇里的星围着簇心散开，让出簇名；几簇都有份的停在它们中间 */
  private settle(hubs: Hub[], s: number, X: number[], Y: number[]) {
    const st = this.stars, n = st.length, tx: number[] = [], ty: number[] = [], pad: number[] = [];
    hubs.forEach((h) => { const own = h.members.filter((i) => st[i].hubs.length === 1).sort((a, b) => st[b].r * (0.5 + hash(st[b].row.id + 'o')) - st[a].r * (0.5 + hash(st[a].row.id + 'o'))); own.forEach((i, m) => { const a = m * 2.39996 + hash(h.key) * 6.28, r = Math.sqrt((m + 1.4) / (own.length + 1)) * h.r * 0.96; tx[i] = h.hx; ty[i] = h.hy + 4; X[i] = h.hx + Math.cos(a) * r; Y[i] = h.hy + Math.sin(a) * r; pad[i] = (h.faint ? 0.72 : 1) * s * (0.84 + hash(st[i].row.id + 'g') * 0.22); }); });
    st.forEach((q, i) => { if (q.hubs.length < 2) return; const hs = q.hubs.map((k) => hubs[k]); let x = 0, y = 0; if (hs.length === 2) { const [a, b] = hs, l = Math.hypot(b.hx - a.hx, b.hy - a.hy) || 1, t = clamp((a.r + (l - a.r - b.r) / 2) / l, 0.2, 0.8); x = a.hx + (b.hx - a.hx) * t; y = a.hy + (b.hy - a.hy) * t; } else for (const h of hs) { x += h.hx / hs.length; y += h.hy / hs.length; } tx[i] = x; ty[i] = y; X[i] = x + (hash(q.row.id) - 0.5) * 30; Y[i] = y + (hash(q.row.id + 'y') - 0.5) * 30; pad[i] = s * 0.8; });
    const H = hubs.length, x = Float64Array.from(X), y = Float64Array.from(Y), P = Float64Array.from(pad), G = Float64Array.from(st, (q) => (q.hubs.length > 1 ? 0.06 : 0.018)), up = this.small ? 22 : 27, want = new Float64Array(n * H);
    /* 自己这一簇：只让开簇名；几簇都有份的不进别人的核心；别的簇的星离远一点 */
    st.forEach((q, i) => hubs.forEach((h, k) => { const mine = q.hubs.includes(k); want[i * H + k] = !mine ? h.core + (this.small ? 7 : 16) : q.hubs.length > 1 ? Math.min(h.core, h.r) + 2 : 0; }));
    const box = hubs.map((h) => { const down = h.th + (this.small ? 13 : 20), ax = h.hw + (this.small ? 6 : 9), ay = (down + up) / 2, cy = (down - up) / 2; return { x: h.hx, y: h.hy, ax, ay, cy, far: Math.max(ax, down, up) }; });
    for (let t = 0; t < 130; t++) {
      const cool = 1 - t / 130;
      for (let i = 0; i < n; i++) { const g = G[i] * cool; x[i] += (tx[i] - x[i]) * g; y[i] += (ty[i] - y[i]) * g; }
      for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) { const dx = x[j] - x[i], m = (P[i] + P[j]) / 2; if (dx > m || dx < -m) continue; const dy = y[j] - y[i], q = dx * dx + dy * dy; if (q >= m * m) continue; const l = Math.sqrt(q) || 0.01, p = ((m - l) / l) * 0.42; x[i] -= dx * p; y[i] -= dy * p; x[j] += dx * p; y[j] += dy * p; }
      for (let k = 0; k < H; k++) {
        /* 簇心的圆环和簇名占一块圆角方，星星不进来 */
        const b = box[k]; for (let i = 0; i < n; i++) {
          const dx = x[i] - b.x, dy = y[i] - b.y, w = want[i * H + k], far = w > b.far ? w : b.far; if (dx > far || dx < -far || dy > far || dy < -far) continue;
          const ex = (dx * dx) / (b.ax * b.ax), ey = ((dy - b.cy) * (dy - b.cy)) / (b.ay * b.ay), e4 = ex * ex + ey * ey;
          if (e4 < 1 && e4 > 1e-12) { const e = Math.sqrt(Math.sqrt(e4)); x[i] = b.x + dx / e; y[i] = b.y + b.cy + (dy - b.cy) / e; }
          else if (w > 0) { const l = Math.sqrt(dx * dx + dy * dy) || 1; if (l < w) { const f = ((w - l) / l) * 0.3; x[i] += dx * f; y[i] += dy * f; } }
        }
      }
    }
    for (let i = 0; i < n; i++) { X[i] = x[i]; Y[i] = y[i]; }
  }
  private bounds(hubs: Hub[], X: number[], Y: number[]): Box { let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; const f = (x: number, y: number, a: number, b: number) => { x0 = Math.min(x0, x - a); x1 = Math.max(x1, x + a); y0 = Math.min(y0, y - b); y1 = Math.max(y1, y + b); }; X.forEach((x, i) => f(x, Y[i], 26, 22)); hubs.forEach((h) => { f(h.hx, h.hy + h.th / 2, h.hw, h.th / 2 + 14); }); return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 }; }

  set(by: string, lit: Set<string> | null) { const same = by === this.by && this.hubs.length > 0; this.by = by; this.lit = lit; if (!same) this.regroup(); this.stale(); }
  /** 换分簇：老连线先淡掉，星星飞过去，新的簇心等星星快到了再亮 */
  private regroup() {
    const first = !this.hubs.length, r = this.cam.room; this.shape = `${this.by}|${Math.round(Math.log(r.w / r.h) * 5)}|${Math.round(Math.log(r.w * r.h) * 2.5)}`;
    if (!first && !(this.gone && this.flight >= 0 && this.flight < 0.03)) this.gone = { hubs: this.hubs, stars: this.stars.map((s) => ({ x: s.x, y: s.y })), a: 1 }; const olds = this.stars.map((s) => [s.x, s.y]); this.hubs = this.layout();
    this.stars.forEach((s, i) => { const [ax, ay] = this.anchor(s); if (first) { const a = s.ph * 6.283; s.x0 = ax * 0.25 + Math.cos(a) * 60; s.y0 = ay * 0.25 + Math.sin(a) * 60; } else { s.x0 = olds[i][0]; s.y0 = olds[i][1]; } s.late = hash(s.row.id + 'l') * 0.16; s.vx = s.vy = 0; if (!this.env.motion) { s.x = ax; s.y = ay; } else { s.x = s.x0; s.y = s.y0; } });
    this.flight = this.env.motion ? 0 : -1; if (!this.env.motion) this.gone = null; if (!this.saved) this.cam.home(first || !this.env.motion, 900); else this.saved = null; this.stirred = false; this.framed = false; if (this.cramped) this.reveal(); this.stale();
  }
  /** 画面形状变了才重排，只变一点点不动。选着东西时不重排：多半是面板刚打开，挪镜头就够了 */
  refit() { const r = this.cam.room, shape = `${this.by}|${Math.round(Math.log(r.w / r.h) * 5)}|${Math.round(Math.log(r.w * r.h) * 2.5)}`; if (this.by && shape !== this.shape && (!this.sel || this.flight >= 0 && this.flight < 0.03)) this.regroup(); else if (!this.cam.touched && !this.saved && !(this.cramped && this.sel?.kind === 'country')) this.cam.home(!this.env.motion, 420); else this.reveal(); this.stale(); }
  relang() { this.shape = ''; this.labels.reset(); if (this.by) this.regroup(); }

  /* ── 选中与悬停 ── */
  select(p: Pick) {
    this.sel = p; this.near = p?.kind === 'country' ? nearest(this.env.index, p.id) : []; this.stale();
    if (this.framed && p?.kind !== 'country') { this.framed = false; if (!this.saved) this.cam.home(!this.env.motion, 520); } else this.reveal();
  }
  private framed = false;
  /** 手机上抽屉一开，图只剩一条：只留最要紧的 */
  private get cramped() { const r = this.cam.room; return Math.min(r.w, r.h) < 340; }
  private get close() { return this.cramped ? this.near.slice(0, 3) : this.near; }
  /** 把选中的国家、它的簇心和最接近的几国一起框进来 */
  private frame() {
    const me = this.stars[this.at.get((this.sel as { id: string }).id) ?? -1]; if (!me) return; const c = this.cam, r = c.room; let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; const add = (x: number, y: number) => { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); };
    for (const s of [me, ...this.close.map((n) => this.stars[this.at.get(n.id) ?? -1])]) if (s) add(...this.anchor(s)); for (const k of me.hubs) add(this.hubs[k].hx, this.hubs[k].hy);
    /* 四周留出名字的地方，单位是屏幕像素 */
    const px = 62, py = 40, k = clamp(Math.min((r.w - px * 2) / Math.max(1, x1 - x0), (r.h - py * 2) / Math.max(1, y1 - y0)), c.fitting(this.cam.bounds) * 0.9, c.fitting(this.cam.bounds) * 3.2); c.to((x0 + x1) / 2, (y0 + y1) / 2, k, this.env.motion ? 620 : 0); c.touched = true; this.framed = true;
  }
  /** 选中的国家在画面外或被面板挡住时挪过去。镜头没被人动过就不用，全图本来就都在画面里 */
  private reveal() {
    const p = this.sel; if (p?.kind !== 'country' || this.vis < 0.5 || this.saved) return; if (this.cramped) { this.frame(); return; } if (!this.cam.touched) return; const s = this.stars[this.at.get(p.id) ?? -1]; if (!s) return; const c = this.cam, g = c.aim, r = c.room, x = g.x + (s.x - c.x) * c.k, y = g.y + (s.y - c.y) * c.k;
    if (Math.abs(x - g.x) > r.w / 2 - 40 || Math.abs(y - g.y) > r.h / 2 - 40) { c.to(s.x, s.y, c.k, this.env.motion ? 520 : 0); c.touched = true; }
  }
  hover(id: string | null) { if (id !== this.hot) { this.hot = id; this.stale(); } }
  private stale() { this.relabel = 0; }
  /** 要点亮哪几簇：选中上级概念时，它下面的几簇一起亮 */
  private ring(): Set<string> | null {
    if (this.hot?.startsWith('h:')) return new Set([this.hot.slice(2)]); const p = this.sel; if (p?.kind !== 'concept') return null; const keys = new Set(this.hubs.map((h) => h.key)), hit = keys.has(p.id) ? [p.id] : [];
    const up = new Map(this.env.model.concepts.map((c) => [c.id, c.parent])); for (const k of keys) for (let c = up.get(k); c; c = up.get(c)) if (c === p.id) { hit.push(k); break; } return hit.length ? new Set(hit) : null;
  }
  pick(id: string): Pick | undefined {
    if (id.startsWith('c:')) return { kind: 'country', id: id.slice(2) }; const h = this.hubs.find((x) => 'h:' + x.key === id); if (!h) return undefined;
    return { kind: 'concept', id: h.key };
  }
  tell(id: string): string {
    const l = this.env.lang, h = this.hubs.find((x) => 'h:' + x.key === id); if (h) return word('group', l, h.text.replace(/\n/g, l === 'en' ? ' ' : ''), h.members.length);
    const s = this.stars[this.at.get(id.slice(2)) ?? -1]; if (!s) return ''; const sep = l === 'en' ? ', ' : '，', near = nearest(this.env.index, s.row.id, 3).map((n) => say(this.env.index.countries.find((c) => c.id === n.id)!, l));
    return [say(s.row, l), ...s.hubs.map((k) => this.hubs[k].text.replace(/\n/g, l === 'en' ? ' ' : '')), word('claims', l, s.row.claims), ...(near.length ? [word('near', l, near.join(l === 'en' ? ', ' : '、'))] : [])].join(sep);
  }
  about() { const l = this.env.lang, d = this.env.index.dims.find((x) => x.id === this.by); return word('sky', l, this.stars.length, d ? nameOf(d, l) : word('region', l)) + word('keys', l); }
  text() { const l = this.env.lang; return this.stars.map((s) => say(s.row, l)).join('') + this.hubs.map((h) => h.text).join('') + word('countries', l, 1234567890) + word('same', l, 0, 0); }
  spots(): Spot[] { const c = this.cam; return [...this.hubs.map((h) => ({ id: 'h:' + h.key, x: c.sx(h.x), y: c.sy(h.y), r: 13 })), ...this.stars.map((s) => ({ id: 'c:' + s.row.id, x: c.sx(s.x), y: c.sy(s.y), r: s.r * this.size() }))]; }
  hit(px: number, py: number, touch: boolean): string | null {
    let best: string | null = null, m = touch ? 24 : 13; const c = this.cam, size = this.size();
    for (const s of this.stars) { const d = Math.hypot(c.sx(s.x) - px, c.sy(s.y) - py) - s.r * size * 0.8; if (d < m && (s.look > 0.2 || !this.lit)) { m = d; best = 'c:' + s.row.id; } }
    for (const h of this.hubs) { const x = px - c.sx(h.x), y = py - c.sy(h.y), over = Math.abs(x) < h.hw - 6 && y > -12 && y < h.th + 8, d = Math.hypot(x, y) - 10; if (d < m || over) { m = Math.min(m, Math.max(0, d)); best = 'h:' + h.key; } }
    return best;
  }
  private size() { const base = clamp(Math.sqrt(Math.min(this.cam.w, this.cam.h) / 860), 0.82, 1.3); return base * (this.crowd + (1 - this.crowd) * smooth(1, 2.5, this.cam.zoom)) * clamp(Math.pow(this.cam.zoom, 0.42), 0.75, 2.3); }

  /* ── 拖动 ── */
  grab(id: string, x: number, y: number) { this.drag = { id, x, y }; this.stirred = true; }
  move(x: number, y: number) { if (this.drag) { this.drag.x = x; this.drag.y = y; } }
  drop() { const d = this.drag; this.drag = null; if (d?.id.startsWith('h:')) for (const h of this.hubs) { h.hx = h.x; h.hy = h.y; } this.stale(); }
  /** 双击空白处：镜头和拖乱的簇都回原样 */
  reset() { const moved = this.hubs.some((h) => h.moved); if (moved) { this.shape = ''; this.saved = null; this.regroup(); } else this.cam.home(!this.env.motion); }
  private anchor(s: Star): [number, number] { let x = 0, y = 0; for (const k of s.hubs) { x += this.hubs[k].x; y += this.hubs[k].y; } const n = s.hubs.length || 1; return [x / n + s.ox, y / n + s.oy]; }

  private physics(dt: number): boolean {
    const d = this.drag, held = d?.id.startsWith('h:') ? this.hubs.find((h) => 'h:' + h.key === d.id) : undefined, star = d?.id.startsWith('c:') ? this.stars[this.at.get(d.id.slice(2)) ?? -1] : undefined; let busy = !!d;
    if (held && d) { const f = damp(22, dt); held.x += (d.x - held.x) * f; held.y += (d.y - held.y) * f; held.moved = true; }
    for (const h of this.hubs) {
      if (h === held) continue; let gx = h.hx, gy = h.hy;
      if (held) { const dx = gx - held.x, dy = gy - held.y, l = Math.hypot(dx, dy) || 1, m = h.r + held.r + 14; if (l < m) { gx = held.x + (dx / l) * m; gy = held.y + (dy / l) * m; h.moved = true; } }
      const f = damp(7, dt); if (Math.abs(gx - h.x) + Math.abs(gy - h.y) > 0.05) { h.x += (gx - h.x) * f; h.y += (gy - h.y) * f; busy = true; }
    }
    const A = star ? this.anchor(star) : null;
    for (const s of this.stars) {
      if (s === star && d) { const f = damp(30, dt); s.vx = s.vy = 0; s.x += (d.x - s.x) * f; s.y += (d.y - s.y) * f; continue; }
      let [gx, gy] = this.anchor(s);
      if (star && A) { const rx = gx - A[0], ry = gy - A[1], kin = s.hubs.some((k) => star.hubs.includes(k)), pull = Math.exp(-(rx * rx + ry * ry) / 9800) * (kin ? 0.42 : 0.14); gx += (star.x - A[0]) * pull; gy += (star.y - A[1]) * pull; const dx = gx - star.x, dy = gy - star.y, l = Math.hypot(dx, dy) || 1; if (l < 30) { gx = star.x + (dx / l) * 30; gy = star.y + (dy / l) * 30; } }
      const stiff = 62 + s.ph * 46; s.vx += ((gx - s.x) * stiff - s.vx * 10.5) * dt; s.vy += ((gy - s.y) * stiff - s.vy * 10.5) * dt; s.x += s.vx * dt; s.y += s.vy * dt; if (Math.abs(s.vx) + Math.abs(s.vy) > 0.6 || Math.abs(gx - s.x) + Math.abs(gy - s.y) > 0.25) busy = true;
    }
    return busy;
  }

  step(dt: number): boolean {
    let busy = this.cam.moving; this.cam.step(dt);
    if (this.flight >= 0) {
      this.flight += dt / 0.9; let live = false;
      for (const s of this.stars) { const t = clamp((this.flight - s.late) / 0.9, 0, 1), e = easeInOut(t), [gx, gy] = this.anchor(s), dx = gx - s.x0, dy = gy - s.y0, bow = Math.sin(e * Math.PI) * (s.ph - 0.5) * 0.34; s.x = s.x0 + dx * e - dy * bow; s.y = s.y0 + dy * e + dx * bow; if (t < 1) live = true; }
      if (!live) { this.flight = -1; this.stale(); } busy = true;
    } else if (this.stirred) { const h = Math.min(dt, 0.032); this.stirred = this.physics(h) || !!this.drag; busy ||= this.stirred; }
    if (this.gone) { this.gone.a -= dt * 3.6; if (this.gone.a <= 0) this.gone = null; busy = true; }
    const p = this.sel, ring = this.ring(), near = new Set(this.close.map((n) => n.id)), f = this.env.motion ? damp(9, dt) : 1, hotHubs = this.hot?.startsWith('c:') ? this.stars[this.at.get(this.hot.slice(2)) ?? -1]?.hubs ?? [] : [];
    const fade = (v: number, g: number) => { if (Math.abs(g - v) < 0.004) return g; busy = true; return v + (g - v) * f; };
    for (const s of this.stars) {
      const id = s.row.id, on = !this.lit || this.lit.has(id), me = p?.kind === 'country' && p.id === id, hot = this.hot === 'c:' + id, mine = ring !== null && s.hubs.some((k) => ring.has(this.hubs[k].key));
      let look = on ? 1 : 0.13; if (ring !== null) look *= mine ? 1.05 : 0.3; else if (p?.kind === 'country' && this.near.length) look *= me || near.has(id) ? 1.1 : 0.36; if (hot || me) look = Math.max(look, 1.1);
      s.look = fade(s.look, look); s.big = fade(s.big, me ? 1.5 : hot ? 1.4 : near.has(id) ? 1.18 : on && this.lit && this.lit.size < 60 ? 1.15 : 1); s.a = fade(s.a, this.lent === id ? 0 : 1);
    }
    const land = this.flight < 0 ? 1 : smooth(0.5, 0.95, this.flight);
    this.hubs.forEach((h, k) => { h.a = fade(h.a, land); const own = p?.kind === 'country' && (this.stars[this.at.get(p.id) ?? -1]?.hubs.includes(k) ?? false); h.look = fade(h.look, ring !== null ? (ring.has(h.key) ? 1.25 : 0.4) : hotHubs.includes(k) || own ? 1.2 : p?.kind === 'country' && this.near.length ? 0.55 : 1); });
    return busy;
  }

  draw(v: View, time: number) {
    const m = this.env.motion ? 1.5 / v.k : 0, { blobs, lines, dots } = this; blobs.clear(); lines.clear(); dots.clear(); this.arcs.clear(); const zoomIn = smooth(1.2, 4, this.cam.zoom);
    for (const s of this.stars) { s.dx = s.x + Math.sin(time * (0.42 + s.ph * 0.3) + s.ph * 40) * m; s.dy = s.y + Math.cos(time * (0.36 + s.ph * 0.28) + s.ph * 70) * m; }
    for (const h of this.hubs) blobs.add(h.x, h.y + 4, h.r * 1.75 + 30, S.Blob, h.kind === 'region' ? mix(h.col, C.violet, 0.45) : h.faint ? C.dim : C.violet, (h.faint ? 0.05 : 0.15) * h.a * Math.min(1, h.look), 0, hash(h.key));
    const link = (h: Hub, x: number, y: number, s: Star, a: number, lift: number) => {
      const dx = x - h.x, dy = y - h.y, l = Math.hypot(dx, dy) || 1, bow = (s.ph - 0.5) * 0.22, px = v.k * l, t0 = Math.min(0.45, (12 * v.size + 2) / px), t1 = 1 - Math.min(0.45, (s.r * v.size + 2) / px), far = s.hubs.length > 2 ? Math.max(lift > 0.6 ? 0.9 : 0.42, 2.1 / s.hubs.length) : s.hubs.length > 1 ? 1.35 : 1;
      lines.add(h.x, h.y, x, y, (h.x + x) / 2 - dy * bow, (h.y + y) / 2 + dx * bow, t0, t1, mix(s.col, C.moon, 0.6), a * 0.16 * far, s.col, a * 0.46 * far, 0.8 + lift * 0.7, h.faint ? 6 : 0, s.ph, lift > 0.6 ? 0.5 : 0);
    };
    const ring = this.ring(), p = this.sel; if (this.gone) { const g = this.gone; g.hubs.forEach((h) => { const a = g.a * h.a; if (a < 0.02) return; h.members.forEach((i) => link(h, this.stars[i].dx, this.stars[i].dy, this.stars[i], a * a * this.stars[i].look * 0.8, 0)); dots.add(h.x, h.y, 9 + (1 - g.a) * 8, h.faint ? S.Dashed : S.Ring, h.col, a * 0.8, 0.5); }); }
    for (const h of this.hubs) if (h.a > 0.01) for (const i of h.members) { const s = this.stars[i], hot = this.hot === 'c:' + s.row.id || (p?.kind === 'country' && p.id === s.row.id) || !!ring?.has(h.key); link(h, s.dx, s.dy, s, h.a * Math.min(1, s.look) * s.a * (h.faint ? 0.6 : 1) * (hot ? 1.6 : 1), hot ? 1 : 0); }
    const me = p?.kind === 'country' ? this.stars[this.at.get(p.id) ?? -1] : undefined;
    if (me && this.flight < 0) for (const n of this.close) { const s = this.stars[this.at.get(n.id)!], dx = s.dx - me.dx, dy = s.dy - me.dy, px = Math.hypot(dx, dy) * v.k + 1; this.arcs.add(me.dx, me.dy, s.dx, s.dy, (me.dx + s.dx) / 2 - dy * 0.16, (me.dy + s.dy) / 2 + dx * 0.16, Math.min(0.4, 13 / px), 1 - Math.min(0.4, 10 / px), C.gold, 0.85, C.gold, 0.5, 1.5, 0, s.ph, 0.9); }
    for (const h of this.hubs) dots.add(h.x, h.y, (h.kind === 'region' ? 8 : 9) * (0.6 + 0.4 * h.a), h.faint ? S.Dashed : S.Ring, h.col, h.a * Math.min(1, h.look), h.faint ? 0.3 : 0.75 * h.look, hash(h.key), 0.1);
    for (const s of this.stars) { const quiet = this.hubs[s.hubs[0]]?.faint && s.hubs.length === 1 ? 0.62 : 1; dots.add(s.dx, s.dy, s.r * s.big * (quiet < 1 ? 0.86 : 1), S.Star, s.col, Math.min(1, s.look) * s.a * (s.look > 0.95 ? Math.max(quiet, s.big - 0.4) : quiet), (0.5 + s.r * 0.055) * (s.big > 1.05 ? 1.35 : 1) * (1 - zoomIn * 0.25), s.ph, s.r > 5.2 || s.big > 1.3 ? 0.85 : 0); }
    if (me) dots.add(me.dx, me.dy, me.r * me.big + 7, S.Focus, C.gold, me.a, 0);
    blobs.flush({ ...v, size: v.k, motion: 0 }); lines.flush(v); this.arcs.flush(v); dots.flush(v);
  }
  view() { return { size: this.size() }; }

  /* ── 名字 ── */
  private label(id: string): Label | undefined {
    const c = this.cam, size = this.size();
    if (id[0] === 'h' || id[0] === 'n') { const h = this.hubs.find((x) => x.key === id.slice(2)); if (!h) return undefined; const sub = id[0] === 'n', a = h.a * Math.min(1, h.look + 0.15), rows = h.text.split('\n').length, pick = this.sel?.kind === 'country' ? this.sel.id : '', own = !!pick && h.members.some((i) => this.stars[i].row.id === pick), idle = !!pick && !own && this.cramped && this.hot !== 'h:' + h.key; return { id, text: sub ? word('countries', this.env.lang, h.members.length) : h.text, size: sub ? 12.5 * this.env.em : h.size, title: !sub, color: sub ? DIM : undefined, prio: idle ? -1 : own ? (sub ? 890 : 996) : (sub ? 480 : 500) + h.members.length, needs: sub ? 'h:' + h.key : undefined, alpha: a > 0.5 ? (h.look < 0.7 ? 0.5 : 1) : 0, x: c.sx(h.x), y: c.sy(h.y), r: sub ? 9 * size + rows * h.size * 1.24 + 1 : 9 * size, sides: 'b', force: h.look > 0.7 }; }
    const s = this.stars[this.at.get(id.slice(2)) ?? -1]; if (!s) return undefined; const cc = s.row.id, me = this.sel?.kind === 'country' && this.sel.id === cc, hot = this.hot === id, n = this.close.find((x) => x.id === cc), on = !this.lit || this.lit.has(cc);
    const gap = this.gap * c.k, need = 106 - gap * 1.36 - (this.lit && on ? clamp(80 - this.lit.size, 0, 60) : 0), shown = me || hot || !!n || (on && s.row.claims > need && s.look > 0.5), ring = this.ring();
    return { id, text: n && !hot ? `${say(s.row, this.env.lang)}\n${word('same', this.env.lang, n.same, n.of)}` : say(s.row, this.env.lang), size: (me ? 16 : hot || n ? 14 : s.row.claims >= 34 ? 13.5 : 12.5) * this.env.em, color: me || n ? '#ffe2b0' : '#ece4f2', prio: !shown || (this.flight >= 0 && !hot && !me) || this.lent === cc ? -1 : me ? 990 : hot ? 995 : n ? 960 : s.row.claims + (ring && s.look > 0.9 ? 200 : 0), alpha: me || hot || n ? 1 : s.look > 0.8 ? (s.row.claims >= 34 ? 0.95 : 0.66) : 0.35, x: c.sx(s.x), y: c.sy(s.y), r: s.r * size * s.big + (me ? 8 : 1), force: me || hot };
  }
  private gap = 40;
  name(dt: number, view: Box, alpha: number): boolean {
    this.relabel -= dt; const ids = () => [...this.hubs.flatMap((h) => ['h:' + h.key, 'n:' + h.key]), ...this.stars.map((s) => 'c:' + s.row.id)];
    if (this.relabel <= 0) {
      this.relabel = 0.12; let q = 0; for (const h of this.hubs) q += h.r * h.r * Math.PI; this.gap = Math.sqrt(q / Math.max(1, this.stars.length)) * 0.94; const size = this.size(), c = this.cam, solid = this.stars.filter((s) => s.look > 0.5).map((s) => { const r = Math.min(7, s.r * size * 0.6); return { x: c.sx(s.x) - r, y: c.sy(s.y) - r, w: r * 2, h: r * 2 }; }); if (this.sel?.kind === 'country') { const s = this.stars[this.at.get(this.sel.id) ?? -1], r = s ? s.r * size * s.big + 8 : 0; if (s) solid.push({ x: c.sx(s.x) - r, y: c.sy(s.y) - r, w: r * 2, h: r * 2 }); } for (const h of this.hubs) solid.push({ x: c.sx(h.x) - 10 * size, y: c.sy(h.y) - 10 * size, w: 20 * size, h: 20 * size });
      this.labels.place(ids().map((i) => this.label(i)!).filter(Boolean), view, solid);
    }
    return this.labels.follow((i) => this.label(i), dt, alpha, !this.env.motion);
  }

  /* ── 和一国图谱交接 ── */
  /** 朝一颗星飞过去，记住来的时候镜头在哪 */
  leave(id: string, ms: number) { const s = this.stars[this.at.get(id) ?? -1]; this.lent = id; if (!s) return; if (!this.saved) this.saved = { x: this.cam.x, y: this.cam.y, k: this.cam.k, touched: this.cam.touched }; this.cam.to(s.x, s.y, Math.max(this.cam.k, this.cam.fitK) * 4.2, ms); }
  back(ms: number) { this.lent = null; const s = this.saved; this.saved = null; if (s) { this.cam.to(s.x, s.y, s.k, ms); this.cam.touched = s.touched; } this.stale(); }
  where(id: string): { x: number; y: number; r: number } | null { const s = this.stars[this.at.get(id) ?? -1]; return s ? { x: this.cam.sx(s.x), y: this.cam.sy(s.y), r: s.r * this.size() } : null; }
  destroy() { this.blobs.destroy(); this.lines.destroy(); this.arcs.destroy(); this.dots.destroy(); this.labels.destroy(); this.root.destroy({ children: true }); }
}
