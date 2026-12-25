/* 本体图谱：15 块各是一个星群，从块往外依次是类、属性、分类、概念。概念越多国家用到，星越大。 */
import { Container } from 'pixi.js';
import type { Pick } from '../types';
import { C, clamp, damp, DIM, easeInOut, hash, hex, mix, nameOf, regionColor, say, smooth, type Box, type RGB } from './base';
import { Camera } from './camera';
import { Dots, Lines, S, type View } from './gl';
import { Labels, measure, wrap, type Label } from './labels';
import { packDiscs } from './pack';
import type { Env, Scene, Spot } from './scene';
import { KINDS, word } from './words';

type Kind = 'block' | 'class' | 'attribute' | 'scheme' | 'concept';
interface Node { id: string; kind: Kind; name: string; rest: boolean; b: number; up: number; kids: number[]; x: number; y: number; used: number; r: number; col: RGB; look: number; big: number; ph: number; ex: number; ey: number; vx: number; vy: number; dx: number; dy: number; deep: number }
interface Sat { id: string; name: string; x: number; y: number; r: number; col: RGB; claims: number }
const SHAPE: Record<Kind, S> = { block: S.Double, class: S.Body, attribute: S.Diamond, scheme: S.Hex, concept: S.Star };

const pastel = (i: number): RGB => { const h = ((i * 137.5 + 212) % 360) / 60, s = 0.62, l = 0.75, c = (1 - Math.abs(2 * l - 1)) * s, x = c * (1 - Math.abs((h % 2) - 1)), m = l - c / 2, [r, g, b] = h < 1 ? [c, x, 0] : h < 2 ? [x, c, 0] : h < 3 ? [0, c, x] : h < 4 ? [0, x, c] : h < 5 ? [x, 0, c] : [c, 0, x]; return [r + m, g + m, b + m]; };

export class Onto implements Scene {
  readonly root = new Container(); readonly cam = new Camera(); readonly labels = new Labels(); vis = 0;
  private blobs = new Dots(16, true); private lines = new Lines(1400, 8); private dots = new Dots(1100);
  private nodes: Node[] = []; private cross: [number, number][] = []; private at = new Map<string, number>(); private byId = new Map<string, number>(); private users = new Map<string, string[]>(); private R: number[] = [];
  private focus = -1; private related = new Set<number>(); private sats: Sat[] = []; private spread = 0; private clear = 0; private hot: string | null = null; private picked: string | null = null; private drag: { i: number; x: number; y: number } | null = null; private stirred = false; private relabel = 0; private shape = '';
  constructor(private env: Env) {
    this.root.addChild(this.blobs.mesh, this.lines.mesh, this.dots.mesh, this.labels.root);
    /* 用到下级概念的也算用到上级，和说明面板里的国家数一致 */
    const up = new Map(env.model.concepts.map((c) => [c.id, c.parent])), all = new Map<string, Set<string>>(); for (const id in env.index.uses) for (let c: string | null | undefined = id; c; c = up.get(c)) { let s = all.get(c); if (!s) all.set(c, (s = new Set())); for (const r of env.index.uses[id]) s.add(r); }
    for (const [c, s] of all) this.users.set(c, [...s]);
  }

  private build() {
    const { model, lang } = this.env, N: Node[] = [], block = new Map(model.blocks.map((b, i) => [b.id, i])); this.at.clear(); this.byId.clear(); this.cross = [];
    const add = (id: string, kind: Kind, name: string, b: number, rest = false) => { const i = N.length, used = kind === 'concept' ? this.users.get(id)?.length ?? 0 : 0; N.push({ id, kind, name, rest, b, up: -1, kids: [], x: 0, y: 0, used, r: kind === 'block' ? 12 : kind === 'class' ? 5 : kind === 'scheme' ? 4.8 : kind === 'attribute' ? 4.4 : 1.7 + Math.sqrt(used) * 0.52, col: pastel(b), look: 1, big: 1, ph: hash(kind + id), ex: 0, ey: 0, vx: 0, vy: 0, dx: 0, dy: 0, deep: 0 }); this.at.set(kind + ':' + id, i); if (!this.byId.has(id)) this.byId.set(id, i); return i; };
    const scheme = new Map(model.schemes.map((s) => [s.id, s]));
    for (const b of model.blocks) add(b.id, 'block', say(b, lang), block.get(b.id)!); for (const c of model.classes) add(c.id, 'class', nameOf(c, lang), block.get(c.block) ?? 0); for (const a of model.attributes) add(a.id, 'attribute', nameOf(a, lang), block.get(a.block) ?? 0); for (const s of model.schemes) add(s.id, 'scheme', nameOf(s, lang), block.get(s.block) ?? 0); for (const c of model.concepts) add(c.id, 'concept', nameOf(c, lang), block.get(scheme.get(c.scheme)?.block ?? '') ?? 0, c.catchAll);
    const g = (k: Kind, id: string | null | undefined) => (id ? this.at.get(k + ':' + id) : undefined), hang = (i: number, p: number | undefined) => { const u = p !== undefined && N[p].b === N[i].b && p !== i ? p : N[i].b; N[i].up = u; N[u].kids.push(i); if (p !== undefined && u !== p && p !== i) this.cross.push([i, p]); };
    for (const c of model.classes) hang(g('class', c.id)!, g('class', c.parent)); for (const a of model.attributes) hang(g('attribute', a.id)!, g('class', a.of));
    for (const s of model.schemes) { const i = g('scheme', s.id)!, us = model.attributes.filter((a) => a.scheme === s.id).map((a) => g('attribute', a.id)!), home = us.find((u) => N[u].b === N[i].b); hang(i, home); for (const u of us) if (u !== home) this.cross.push([u, i]); }
    for (const c of model.concepts) hang(g('concept', c.id)!, g('concept', c.parent) ?? g('scheme', c.scheme)); this.nodes = N; this.job = this.arrange();
  }

  /** 排版一块一块来：看星空的空当里先排好，点进来就不用等 */
  private job: Generator<void> | null = null; private opened = false;
  warm() { if (!this.nodes.length) this.build(); else if (this.job?.next().done) this.job = null; }
  private forget() { this.nodes = []; this.job = null; }

  /** 块名在窄屏上折成两行，免得和旁边的撞 */
  private title(s: string) { const r = this.cam.room; return wrap(s, Math.min(r.w, r.h) < 520 ? 128 : 210, 18); }

  private *arrange(): Generator<void> {
    const N = this.nodes, B = this.env.model.blocks.length, room = this.cam.room, aspect = clamp(room.w / room.h, 0.42, 2.6); this.shape = `${Math.round(Math.log(room.w / room.h) * 4)}`; this.R = [];
    const leaves = (i: number): number => (N[i].kids.length ? N[i].kids.reduce((s, k) => s + leaves(k), 0) : 1);
    for (let b = 0; b < B; b++) {
      const own: number[] = [], lay = (i: number, a0: number, a1: number, d: number) => { const n = N[i], a = (a0 + a1) / 2; n.deep = d; own.push(i); const r = d * 36; n.x = Math.cos(a) * r; n.y = Math.sin(a) * r; const all = leaves(i); let t = a0; for (const k of n.kids) { const w = ((a1 - a0) * leaves(k)) / all; lay(k, t, t + w, d + 1); t += w; } }; lay(b, 0, 6.28319, 0);
      const title = this.title(N[b].name), hw = (measure(title, 18, true) / 2 + 9) * 1.22, ry = title.includes('\n') ? 54 : 41, by = ry - 30, m = own.length, steps = m > 120 ? 170 : 240, rad = own.map((i) => (N[i].kind === 'concept' ? 11.5 + N[i].r * 0.45 : 16.5)), fan = own.map((i) => 24 + Math.sqrt(N[i].kids.length) * 8);
      /* 循环里只碰定长数组，九百个点才算得快 */
      const pos = new Map(own.map((i, k) => [i, k])), X = Float64Array.from(own, (i) => N[i].x), Y = Float64Array.from(own, (i) => N[i].y), P = Int32Array.from(own, (i, k) => (k ? pos.get(N[i].up)! : -1)), Q = Float64Array.from(rad), widest = Math.max(...rad), long = Float64Array.from(own, (_, k) => (k && P[k] ? (fan[P[k]] + fan[k]) * 0.62 : Math.max(hw * 0.7, fan[k]) + 26)), bx = hw + 10;
      for (let s = 0; s < steps; s++) {
        const cool = 1 - s / steps, loose = 1.25 + cool * 0.9, fade = 1 - 0.006 * cool;
        for (let k = 1; k < m; k++) { const u = P[k], dx = X[k] - X[u], dy = Y[k] - Y[u], l = Math.sqrt(dx * dx + dy * dy) || 1, f = ((long[k] - l) / l) * 0.16 * (0.4 + cool * 0.6); X[k] += dx * f; Y[k] += dy * f; if (u) { X[u] -= dx * f * 0.3; Y[u] -= dy * f * 0.3; } X[k] *= fade; Y[k] *= fade; }
        for (let k = 1; k < m; k++) { const most = (Q[k] + widest) * loose, pk = P[k]; for (let j = k + 1; j < m; j++) { const dx = X[j] - X[k]; if (dx > most || dx < -most) continue; const dy = Y[j] - Y[k]; if (dy > most || dy < -most) continue; const far = (Q[k] + Q[j]) * (pk === P[j] || pk === j || P[j] === k ? 1 : loose), l2 = dx * dx + dy * dy; if (l2 >= far * far) continue; const l = Math.sqrt(l2) || 0.1, f = ((far - l) / l) * 0.3; X[k] -= dx * f; Y[k] -= dy * f; X[j] += dx * f; Y[j] += dy * f; } }
        for (let k = 1; k < m; k++) { const dy = Y[k] - by, ex = (X[k] * X[k]) / (bx * bx), ey = (dy * dy) / (ry * ry), e4 = ex * ex + ey * ey; if (e4 < 1 && e4 > 1e-12) { const e = Math.sqrt(Math.sqrt(e4)); X[k] /= e; Y[k] = by + dy / e; } }
      }
      own.forEach((i, k) => { N[i].x = X[k]; N[i].y = Y[k]; });
      let r = hw; for (const i of own) r = Math.max(r, Math.hypot(N[i].x, N[i].y)); this.R[b] = r + 16; yield;
    }
    const discs = this.R.map((r) => ({ x: 0, y: 0, r, near: [] as number[] })), tie: Record<string, number> = {}; for (const [i, j] of this.cross) { const a = N[i].b, b = N[j].b, k = Math.min(a, b) + ',' + Math.max(a, b); if (a !== b) tie[k] = (tie[k] ?? 0) + 1; } for (const k in tie) if (tie[k] > 5) { const [a, b] = k.split(',').map(Number); discs[a].near.push(b); discs[b].near.push(a); }
    packDiscs(discs, aspect, 10, Array.from({ length: 16 }, (_, i) => i)); for (const n of N) { n.x += discs[n.b].x; n.y += discs[n.b].y; n.deep = Math.max(n.deep, 0); }
    let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; for (const n of N) { x0 = Math.min(x0, n.x); x1 = Math.max(x1, n.x); y0 = Math.min(y0, n.y); y1 = Math.max(y1, n.y); } this.cam.bounds = { x: x0 - 26, y: y0 - 26, w: x1 - x0 + 52, h: y1 - y0 + 52 };
  }

  /** 看哪里：null 是全图；块取整块；概念把周围推开，让用到它的国家围上来 */
  open(focus: string | null, now = false) {
    if (!this.nodes.length) this.build(); while (this.job) this.warm(); this.opened = true; const f = focus ? this.byId.get(focus) ?? -1 : -1, N = this.nodes, was = this.focus; this.focus = f; this.related.clear(); this.relabel = 0; const quick = now || !this.env.motion, old = this.sats; this.sats = [];
    if (f < 0) { this.goalClear = 0; this.sats = old; if (was >= 0 || now || !this.cam.touched) this.cam.home(quick, 820); return; }
    const n = N[f], R = this.related; R.add(f); if (n.kind === 'block') N.forEach((m, i) => { if (m.b === n.b) R.add(i); }); else { for (let u = n.up; u >= 0; u = N[u].up) R.add(u); const down = (i: number, d: number) => { for (const k of N[i].kids) { R.add(k); if (d > 1) down(k, d - 1); } }; down(f, n.kind === 'concept' ? 3 : 2); for (const [a, b] of this.cross) { if (a === f) { R.add(b); if (n.kind === 'attribute') down(b, 1); } if (b === f) R.add(a); } if (n.kind === 'concept') { let u = n.up; while (u >= 0 && N[u].kind === 'concept') u = N[u].up; for (const [a, b] of this.cross) if (b === u) R.add(a); } }
    const room = this.cam.room, half = Math.min(room.w, room.h) / 2;
    if (n.kind === 'concept') {
      const rows = (this.users.get(n.id) ?? []).map((id) => this.env.index.countries.find((c) => c.id === id)!).sort((a, b) => (a.region < b.region ? -1 : a.region > b.region ? 1 : b.claims - a.claims)), m = rows.length, small = half < 230, k = small ? 1.7 : 2.5, inner = measure(wrap(n.name, 150, 19), 19, true) / 2 + 26, most = half - (small ? 26 : 78);
      let step = small ? 40 : 62; const outer = () => Math.sqrt((m * step * step * 0.78) / Math.PI + inner * inner); while (outer() > most && step > 15) step *= 0.95; const out = outer();
      /* 同一地区的排在一起，绕着概念一圈一圈坐 */
      const rings: number[] = []; for (let r = inner + step * 0.34; rings.length < 14 && (r < out + step || !rings.length); r += step * 0.8) rings.push(r); const load = rings.reduce((s, r) => s + r, 0); let left = m; const seats: [number, number][] = [];
      rings.forEach((r, j) => { const c = j === rings.length - 1 ? left : Math.min(left, Math.round((m * r) / load)); left -= c; for (let q = 0; q < c; q++) seats.push([r, ((q + (j % 2) * 0.5) / c) * 6.28319 - Math.PI / 2]); }); seats.sort((a, b) => a[1] - b[1]);
      this.sats = rows.map((c, i) => { const [r, a] = seats[i] ?? [inner, 0]; return { id: c.id, name: say(c, this.env.lang), x: (Math.cos(a) * r) / k, y: (Math.sin(a) * r) / k, r: 1.8 + Math.sqrt(Math.max(0, c.claims - 17)) * 0.42, col: hex(regionColor(c.region)), claims: c.claims }; });
      this.goalClear = (m ? (rings.at(-1) ?? out) + step * 0.55 : inner + 14) / k; this.clear = this.goalClear; this.spread = quick ? 1 : 0; this.cam.fitK = this.cam.fitting(this.cam.bounds); this.cam.max = Math.max(this.cam.fitK * 9, 4); this.cam.min = this.cam.fitK * 0.6; this.cam.to(n.x, n.y, k, quick ? 0 : 950); this.cam.touched = true; return;
    }
    this.goalClear = 0; if (!this.env.motion) this.spread = 0; let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; for (const i of R) { const m = N[i]; if (n.kind !== 'block' && i !== f && (m.kind === 'block' || m.b !== n.b)) continue; x0 = Math.min(x0, m.x); x1 = Math.max(x1, m.x); y0 = Math.min(y0, m.y); y1 = Math.max(y1, m.y); }
    this.cam.fitK = this.cam.fitting(this.cam.bounds); this.cam.max = Math.max(this.cam.fitK * 9, 4); this.cam.min = this.cam.fitK * 0.6; const k = this.cam.fitting({ x: x0, y: y0, w: x1 - x0 + 70, h: y1 - y0 + 50 }, 3); this.cam.to((x0 + x1) / 2, (y0 + y1) / 2, Math.max(k, this.cam.fitK), quick ? 0 : 950); this.cam.touched = true;
  }
  private goalClear = 0;
  refit() { if (!this.opened) { this.forget(); return; } const r = this.cam.room; if (`${Math.round(Math.log(r.w / r.h) * 4)}` !== this.shape) { const id = this.focus >= 0 ? this.nodes[this.focus].id : null; this.build(); this.open(id, true); } else if (!this.cam.touched) this.cam.home(!this.env.motion, 420); this.relabel = 0; }
  relang() { this.labels.reset(); if (!this.opened) { this.forget(); return; } const id = this.focus >= 0 ? this.nodes[this.focus].id : null; this.build(); this.open(id, true); }

  select(p: Pick) { this.picked = p && p.kind !== 'country' && p.kind !== 'entity' ? `${p.kind}:${p.id}` : p?.kind === 'country' ? 'c:' + p.id : null; this.relabel = 0; }
  hover(id: string | null) { if (this.hot !== id) { this.hot = id; this.relabel = 0; } }
  pick(id: string): Pick | undefined { const [k, ...r] = id.split(':'), v = r.join(':'); return k === 'c' ? { kind: 'country', id: v } : { kind: k as Kind, id: v }; }
  tell(id: string): string { const l = this.env.lang, s = l === 'en' ? ', ' : '，'; if (id.startsWith('c:')) return this.sats.find((x) => 'c:' + x.id === id)?.name ?? ''; const n = this.nodes[this.at.get(id) ?? -1]; if (!n) return ''; return [n.name, say(KINDS[n.kind], l), ...(n.kind === 'concept' ? [word('used', l, n.used)] : []), ...(n.up >= 0 ? [(l === 'en' ? 'under ' : '属于') + this.nodes[n.up].name] : [])].join(s); }
  text() { const l = this.env.lang; return this.nodes.map((n) => n.name).join('') + (this.sats.length ? this.env.index.countries.map((c) => say(c, l)).join('') : '') + word('used', l, 0) + word('used', l, 1234567890); }
  about() { const b = this.env.model.blocks.length; return word('onto', this.env.lang, this.nodes.length - b) + word('keys', this.env.lang); }
  private key(n: Node) { return n.kind + ':' + n.id; }
  spots(): Spot[] { const c = this.cam, near = c.zoom > 1.7, out: Spot[] = this.nodes.filter((n, i) => near || n.kind === 'block' || n.kind === 'class' || this.related.has(i)).map((n) => ({ id: this.key(n), x: c.sx(n.dx), y: c.sy(n.dy), r: n.r * this.size() })), f = this.nodes[this.focus]; if (f) for (const s of this.sats) out.push({ id: 'c:' + s.id, x: c.sx(f.x + s.x), y: c.sy(f.y + s.y), r: 6 }); return out; }
  hit(px: number, py: number, touch: boolean): string | null {
    const c = this.cam, z = this.size(); let best: string | null = null, m = touch ? 20 : 11; const f = this.nodes[this.focus]; if (f && this.goalClear) for (const s of this.sats) { const d = Math.hypot(c.sx(f.x + s.x) - px, c.sy(f.y + s.y) - py) - s.r * 1.3; if (d < m) { m = d; best = 'c:' + s.id; } }
    for (const n of this.nodes) { const d = Math.hypot(c.sx(n.dx) - px, c.sy(n.dy) - py) - n.r * z * 0.9; if (d < m) { m = d; best = this.key(n); } } return best;
  }
  private size() { return clamp(Math.pow(this.cam.zoom, 0.55), 0.8, 2.5) * clamp(Math.sqrt(this.cam.fitK / 0.8), 0.62, 1.25); }
  view() { return { size: this.size() }; }
  grab(id: string, x: number, y: number) { const i = this.at.get(id); if (i !== undefined) { this.drag = { i, x, y }; this.stirred = true; } }
  move(x: number, y: number) { if (this.drag) { this.drag.x = x; this.drag.y = y; } }
  drop() { this.drag = null; }
  reset() { this.open(null); this.cam.home(!this.env.motion, 820); }

  step(dt: number): boolean {
    let busy = this.cam.moving; this.cam.step(dt); const f = this.env.motion ? damp(8, dt) : 1, fade = (v: number, g: number) => { if (Math.abs(g - v) < 0.004) return g; busy = true; return v + (g - v) * f; };
    const goal = this.goalClear ? 1 : 0; if (this.spread !== goal) { this.spread = this.env.motion ? clamp(this.spread + Math.sign(goal - this.spread) * dt * 1.25, 0, 1) : goal; busy = true; if (this.spread === 0) { this.sats = []; } }
    const main = this.focus >= 0, hot = this.hot ? this.at.get(this.hot) ?? -1 : -1, pick = this.picked ? this.at.get(this.picked) ?? -1 : -1;
    this.nodes.forEach((n, i) => { n.look = fade(n.look, !main || this.related.has(i) || i === hot || i === pick ? 1 : 0.22); n.big = fade(n.big, i === this.focus || i === pick ? 1.5 : i === hot ? 1.35 : 1); });
    if (this.stirred) {
      const h = Math.min(dt, 0.032), d = this.drag; let live = !!d; const gx = new Map<number, number>(); if (d) { const down = (i: number, w: number) => { gx.set(i, w); for (const k of this.nodes[i].kids) down(k, w * 0.9); }; down(d.i, 1); let w = 0.32; for (let u = this.nodes[d.i].up; u >= 0; u = this.nodes[u].up) { gx.set(u, w); w *= 0.4; } }
      const D = d ? this.nodes[d.i] : null, mx = d ? d.x - D!.x : 0, my = d ? d.y - D!.y : 0;
      this.nodes.forEach((n, i) => { const w = gx.get(i) ?? 0; if (!w && !n.ex && !n.ey) return; if (d && i === d.i) { const q = damp(30, h); n.ex += (mx - n.ex) * q; n.ey += (my - n.ey) * q; n.vx = n.vy = 0; return; } const st = 70 + n.ph * 40; n.vx += ((mx * w - n.ex) * st - n.vx * 11) * h; n.vy += ((my * w - n.ey) * st - n.vy * 11) * h; n.ex += n.vx * h; n.ey += n.vy * h; if (Math.abs(n.vx) + Math.abs(n.vy) > 0.5 || Math.abs(mx * w - n.ex) + Math.abs(my * w - n.ey) > 0.2) live = true; else if (!w) n.ex = n.ey = n.vx = n.vy = 0; }); this.stirred = live; busy ||= live;
    }
    return busy;
  }

  draw(v: View, time: number) {
    const { blobs, lines, dots } = this, N = this.nodes, m = this.env.motion ? 1.1 / v.k : 0, F = N[this.focus] ?? null, e = easeInOut(this.spread), rf = this.clear * e; blobs.clear(); lines.clear(); dots.clear(); const near = smooth(1.3, 3, this.cam.zoom), B = this.env.model.blocks.length;
    for (const n of N) {
      let x = n.x, y = n.y; if (rf > 0 && this.at0) { const dx = x - this.at0.x, dy = y - this.at0.y, d = Math.hypot(dx, dy); if (d > 0.5) { const q = Math.sqrt(d * d + rf * rf) / d; x = this.at0.x + dx * q; y = this.at0.y + dy * q; } }
      n.dx = x + n.ex + Math.sin(time * 0.45 + n.ph * 40) * m; n.dy = y + n.ey + Math.cos(time * 0.4 + n.ph * 70) * m;
    }
    if (F && F.kind === 'concept') this.at0 = F; else if (!rf) this.at0 = null;
    for (let b = 0; b < B; b++) blobs.add(N[b].dx, N[b].dy, this.R[b] * 1.45, S.Blob, N[b].col, 0.15 * Math.max(0.35, N[b].look), 0);
    N.forEach((n, i) => { if (n.up < 0) return; const u = N[n.up], dx = n.dx - u.dx, dy = n.dy - u.dy, px = Math.hypot(dx, dy) * v.k + 1, bow = (n.ph - 0.5) * 0.2, lit = this.focus >= 0 && this.related.has(i) && this.related.has(n.up), a = Math.min(n.look, u.look) * (lit ? 0.62 : 0.3 + near * 0.12); lines.add(u.dx, u.dy, n.dx, n.dy, (u.dx + n.dx) / 2 - dy * bow, (u.dy + n.dy) / 2 + dx * bow, Math.min(0.45, (u.r * v.size + 2) / px), 1 - Math.min(0.45, (n.r * v.size + 1) / px), mix(u.col, C.moon, 0.3), a, n.col, a * 0.7, lit ? 1.2 : 0.85); });
    for (const [i, j] of this.cross) { const a = N[i], b = N[j], main = i === this.focus || j === this.focus || i === this.hotAt || j === this.hotAt, lit = main || (this.focus >= 0 && this.related.has(i) && this.related.has(j)), al = lit ? 0.6 : 0.055 * Math.min(a.look, b.look); if (al < 0.02) continue; const dx = b.dx - a.dx, dy = b.dy - a.dy; lines.add(a.dx, a.dy, b.dx, b.dy, (a.dx + b.dx) / 2 - dy * 0.13, (a.dy + b.dy) / 2 + dx * 0.13, 0.01, 0.99, a.col, al, b.col, al, lit ? 1.1 : 0.7, lit ? 7 : 0, a.ph, main ? 0.7 : 0); }
    if (F && this.sats.length) for (const s of this.sats) { const p = easeInOut(clamp(this.spread * 1.5 - hash(s.id) * 0.5, 0, 1)), x = F.dx + s.x * p, y = F.dy + s.y * p, px = Math.hypot(s.x, s.y) * p * v.k + 1, on = this.hot === 'c:' + s.id || this.picked === 'c:' + s.id; lines.add(F.dx, F.dy, x, y, (F.dx + x) / 2 - s.y * 0.06, (F.dy + y) / 2 + s.x * 0.06, Math.min(0.45, 17 / px), 1 - Math.min(0.4, 6 / px), F.col, p * 0.12, s.col, p * (on ? 0.9 : 0.42), on ? 1.6 : 0.9); dots.add(x, y, (s.r * 1.25 * (on ? 1.4 : 1)) / v.size * 1.15, S.Star, s.col, p, 0.6, hash(s.id), on ? 1 : 0); }
    /* 九百个点挤在小屏上，光晕叠起来会糊成一团，缩小时收一收 */
    const glow = clamp(this.cam.k / 0.8, 0.3, 1); for (const n of N) { const c = n.kind === 'concept', idle = c && !n.used ? 0.62 : 1; dots.add(n.dx, n.dy, n.r * n.big, SHAPE[n.kind], c ? mix(n.col, C.ink, 0.2) : n.col, n.look * idle, (c ? 0.55 + n.r * 0.03 : n.kind === 'block' ? 0.8 : 0.32) * glow, n.ph, c ? (n.r > 5.5 || n.big > 1.2 ? 0.8 : 0) : 0.3); }
    const p = this.picked ? N[this.at.get(this.picked) ?? -1] : F; if (p) dots.add(p.dx, p.dy, p.r * p.big + 6, S.Focus, C.gold, 1, 0);
    blobs.flush({ ...v, size: v.k, motion: 0 }); lines.flush(v); dots.flush(v);
  }
  private at0: Node | null = null; private get hotAt() { return this.hot ? this.at.get(this.hot) ?? -1 : -1; }

  private label(id: string): Label | undefined {
    const c = this.cam, z = this.size(), l = this.env.lang; if (id.startsWith('c:')) { const s = this.sats.find((x) => 'c:' + x.id === id), f = this.nodes[this.focus]; if (!s || !f) return undefined; const on = this.hot === id || this.picked === id, p = easeInOut(clamp(this.spread * 1.5 - hash(s.id) * 0.5, 0, 1)); return { id, text: s.name, size: 12.5, color: on ? '#ffe2b0' : '#e6deef', prio: this.spread < 0.7 ? -1 : on ? 990 : 420 + s.claims, alpha: 0.92, x: c.sx(f.dx + s.x * p), y: c.sy(f.dy + s.y * p), r: s.r * 1.3, force: on }; }
    const sub = id.startsWith('#'), i = this.at.get(sub ? id.slice(1) : id) ?? -1, n = this.nodes[i]; if (!n) return undefined; const zoom = c.zoom, main = i === this.focus, on = main || this.hot === id || this.picked === id, focused = this.focus >= 0, rel = focused && this.related.has(i) && n.kind !== 'block', kin = focused && n.up >= 0 && n.up === this.nodes[this.focus].up, gap = c.k * 26, em = this.env.em;
    const size = (n.kind === 'block' ? (Math.min(c.w, c.h) < 520 ? 14 : 18) : main ? 19 : n.kind === 'concept' ? 12.5 : 13.5) * em, title = n.kind === 'block' || main, fit = () => (main ? wrap(n.name, 150, 19) : n.kind === 'block' ? this.title(n.name) : wrap(n.name, 112, size));
    if (sub) return { id, text: word('used', l, n.used), size: 12.5, color: DIM, prio: main ? 985 : -1, alpha: 1, x: c.sx(n.dx), y: c.sy(n.dy), r: n.r * z * n.big + 4 + fit().split('\n').length * 19 * em * 1.24, sides: 'b', force: true };
    const show = focused && !rel && !kin && !on && n.kind !== 'block' && zoom < 6 ? false : n.kind === 'block' || on || kin || (rel && (this.related.size < 90 || gap > 34)) || (n.kind === 'class' && gap > 36) || ((n.kind === 'scheme' || n.kind === 'attribute') && gap > 46) || (n.kind === 'concept' && gap > (n.used > 20 ? 44 : n.used ? 54 : 62));
    const rank = { block: 900, class: 340, attribute: 300, scheme: 320, concept: 100 }[n.kind];
    return { id, text: show ? fit() : '', size, title, color: on ? '#ffe2b0' : n.kind === 'block' ? undefined : n.kind === 'concept' ? '#e9e2f4' : '#cfc6e4', prio: !show ? -1 : on ? 995 : rank + (rel ? 500 : 0) + Math.min(80, n.used) - (n.rest ? 90 : 0) - (zoom > 2 && n.kind === 'block' ? 300 : 0), alpha: n.look < 0.6 ? (kin ? 0.55 : 0.3) : n.kind === 'block' && !main ? clamp(1.35 - near2(zoom), 0.5, 1) : 0.93, x: c.sx(n.dx), y: c.sy(n.dy), r: n.r * z * n.big + 1, sides: n.kind === 'block' ? 'b' : main ? 'b' : 'btrl', force: on };
  }
  name(dt: number, view: Box, alpha: number): boolean {
    this.relabel -= dt; const c = this.cam;
    if (this.relabel <= 0) {
      this.relabel = 0.14; const z = this.size(), seen = this.nodes.filter((n) => { const x = c.sx(n.dx), y = c.sy(n.dy); return x > -80 && x < c.w + 80 && y > -60 && y < c.h + 60; }), solid = c.zoom > 1.4 ? seen.filter((n) => n.look > 0.5).map((n) => { const r = n.kind === 'block' ? n.r * z : Math.min(9, n.r * z * 0.8); return { x: c.sx(n.dx) - r, y: c.sy(n.dy) - r, w: r * 2, h: r * 2 }; }) : [];
      const ids = [...seen.map((n) => this.key(n)), ...this.sats.map((s) => 'c:' + s.id)]; if (this.focus >= 0 && this.nodes[this.focus].kind === 'concept') ids.push('#' + this.key(this.nodes[this.focus]));
      this.labels.place(ids.map((q) => this.label(q)!).filter(Boolean), view, solid, 170);
    }
    return this.labels.follow((q) => this.label(q), dt, alpha, !this.env.motion);
  }
  destroy() { this.blobs.destroy(); this.lines.destroy(); this.dots.destroy(); this.labels.destroy(); this.root.destroy({ children: true }); }
}
const near2 = (z: number) => smooth(1.6, 4, z) * 0.85;
