/* 纸模页的总装：建场景、管镜头和拉杆、摆名签、画图。国家文件只管搭东西和动自己的活动件。
   没有东西在动就不画下一帧。 */
import { type V3, D2R, RY, apN, clamp, damp, easeInOut, inv, invM, lerp, smooth } from "../engine/math";
import { Renderer } from "../engine/gl";
import { type Glow, type Node, type Stroke } from "../engine/scene";
import { HOME, Kit, type Rise, type Spot, TR } from "../kit/kit";
import { type Palette } from "../engine/tone";
import { loadFonts } from "../kit/type";
import { type Bi, type Lang } from "../../types";
import { h, swap } from "../../ui/dom";
import { BOOK, type Slots, flatCam, makeDesk } from "./desk";
import { type TagItem, Tags } from "./labels";
import { Panel, type PanelHost, type PanelState } from "./panel";
import { RISE, batches, rise, schedule } from "./rise";
import { Play } from "./steps";
import { type Built, type PaperData, type PaperModel, type Show } from "./types";
import { View, liftAll, ownerOf } from "./view";
import { pick, words } from "./words";

/** 嵌在别的页面里的小纸模：只有画、名签和拉杆，讲解由 side 画在外面。upTo 是先翻开几成就停。
   有 batch 的分几批立起来，of 按“机构/零件”说它在第几批（从 0 数）；这时 upTo 是先立几批，from 是一打开就已经立好的几批 */
export interface Small { side(host: PanelHost, lang: Lang): { head: HTMLElement; render(): void }; upTo?: number; from?: number; batch?: Batch }
export interface Batch { n: number; of(key: string): number; /** 刚立好第几批时，要指给人看的那块牌子写着什么；这时别的名签只留 keep 里的 */ note?(i: number): Bi | undefined; keep?: string[] }
/** 讲解画在哪里：平时是左边那一栏，小纸模里只有左上角的国名 */
interface Side { el: HTMLElement; head: HTMLElement; render(s: PanelState): void }
const SPLIT_TIME = 1.2, DISC = new Set(["disc", "desk", "page", "book", "cloth"]);
const svg = (d: string) => h("svg", { viewBox: "0 0 24 24", class: "icon", "aria-hidden": "true" }, h("path", { d }));

export class Player implements PaperMounted {
  private el: HTMLElement; private root: HTMLElement; private cv: HTMLCanvasElement; private tagBox = h("div", { class: "pm-tags" }); private tags = new Tags(this.tagBox); private tools!: HTMLElement; private wait = h("p", { class: "pm-wait", role: "status" }); private panel!: Side; private knob!: HTMLButtonElement; private gripEls: HTMLButtonElement[] = [];
  private model: PaperModel; private data: PaperData; private lang: Lang; private r: Renderer; private pal: Palette;
  private kit!: Kit; private built!: Built; private slots!: Slots; private disc: Node | null = null; private owners: (string | undefined)[] = [];
  play: Play; view = new View(); state: PanelState = { chapter: null, org: null, art: null };
  private day = { x: 0, to: 0 }; private t = 0; private splitTo = 0; private dims = new Map<string, number>(); private hover: string | null = null; private thread = 0; private lampAt: [number, number, number, number] | null = null; private lensA = 0;
  private raf = 0; private last = 0; private live = true; private up = false; private busyNote = false; private time = 0; private gen = 0; private density = 0; private dpr = 1; private slow = { L: [] as number[], skip: 3, k: 1, now: 1 };
  private drags: { x: number; y: number; on: boolean }[] = []; private kicks: { t: number; a: number }[] = []; private ptr = new Map<number, { x: number; y: number }>(); private press: { x: number; y: number; t: number; moved: boolean; d: number } | null = null; private lastTap = 0;
  private mq = matchMedia("(prefers-reduced-motion: reduce)"); private ro: ResizeObserver; private off: (() => void)[] = []; private show: Show; private W = 1; private H = 1; private edge = 0; private headW = 0;
  private small: Small | null; /** 翻开几成；分批的是立几批 */ private want = 1; /** 每一批立完的时刻，平时只有一批 */ private ends = [RISE]; /** 分批的时候，每个机构什么时候算立好了 */ private when = new Map<string, number>(); /** 每一批里第一个零件，牌子就指着它 */ private firsts: Rise[] = []; /** 拉杆演到的几个机构。小纸模太窄时只写它们的名签 */ private cast = new Set<string>();

  constructor(el: HTMLElement, model: PaperModel, data: PaperData, lang: Lang, small: Small | null = null) {
    this.small = small; this.tags.quiet = !!small; this.want = small?.upTo ?? small?.batch?.n ?? 1; this.el = el; this.model = model; this.data = data; this.lang = lang; this.pal = model.palette; this.play = new Play(model.lever, data); for (const r of Object.values(model.lever.runs)) for (const q of [...r.steps, ...(r.gates || []), ...(r.after || [])]) q.focus?.forEach((i) => this.cast.add(i));
    this.cv = h("canvas", { class: "pm-cv", role: "img" }) as HTMLCanvasElement; this.r = new Renderer(this.cv); this.root = h("div", { class: small ? "pm small" : "pm", "data-light": "night" }); el.append(this.root); for (const [k, c] of Object.entries(this.model.accent || {})) this.root.style.setProperty("--a-" + k, c);
    const me = this; this.show = { dt: 0, time: 0, reduced: false, day: 0, enter: 0, lever: 0, pull: 0, run: "", latched: false, done: false, T: 0, jam: -1, jamT: 0, say: "", chapter: null, org: null, rot: 0, gate: (i) => me.play.opened[i] || 0, p: (id) => me.play.p(id), drag: (i) => me.dragOf(i), kick: (a) => { if (!me.mq.matches) me.kicks.push({ t: 0, a }); }, awake: () => { me.busyNote = true; } };
    this.ro = new ResizeObserver(() => { this.slow.k = 1; this.resize(); }); this.listen(); this.listenBeat();
  }
  private on<K extends keyof HTMLElementEventMap>(t: EventTarget, k: K | string, fn: (e: never) => void, o?: AddEventListenerOptions) { t.addEventListener(k, fn as EventListener, o); this.off.push(() => t.removeEventListener(k, fn as EventListener, o)); }
  private get reduced() { return this.mq.matches; }
  /** 全部立好的时刻 */
  private get full() { return this.ends[this.ends.length - 1]; }
  /** 翻到这里就停 */
  private get cap() { return this.small?.batch ? this.upto(this.want) : RISE * this.want; }
  private upto(n: number) { return n > 0 ? this.ends[Math.min(n, this.ends.length) - 1] : 0; }
  /** 减少动态效果时跳过翻开 */
  async start() { await this.build(); return this; }

  /* ───────── 搭 ───────── */
  private async build(keep = false) {
    const g = ++this.gen, lang = this.lang, t = words(lang), n = pick(this.data.name, lang); this.up = false; this.frame0();
    this.tools = this.small ? h("div", { hidden: true }) : this.toolbar(); this.panel = this.side(lang); this.knob = this.knobEl(); this.cv.setAttribute("aria-label", t(this.small ? "modelSmall" : "model", { x: n })); this.root.lang = lang === "zh" ? "zh-CN" : "en"; this.tags.clear(); swap(this.root, this.cv, this.tagBox, this.panel.head, this.panel.el, this.tools, this.wait); this.wait.textContent = t("wait"); this.wait.hidden = false; this.root.classList.remove("up"); this.panel.render(this.state);
    this.ro.disconnect(); this.ro.observe(this.cv); this.resize(true);
    const k = (this.kit = new Kit(lang)); this.built = this.model.scene(k, this.data); this.slots = makeDesk(k, { title: n, sub: this.data.native, seed: 7 + this.data.id.charCodeAt(0) * 31 + this.data.id.charCodeAt(1), ink: this.model.page?.ink, tint: this.model.page?.tint }); schedule(k);
    if (this.built.lever) k.belong("lever", this.built.lever.node, { label: { node: this.built.lever.node, p: this.built.lever.label } }); this.grips(); this.sort(); this.disc = null; k.table.walk((q) => { if (q.name === "disc") this.disc = q; });
    await loadFonts(k.words + n + this.data.native + "0123456789"); if (g !== this.gen) return; this.density = this.wantDensity();
    const ok = await this.r.load(k.scene, this.pal, this.density, { tick: (v) => { this.wait.textContent = `${t("wait")} ${Math.round(v * 100)}%`; } }); if (!ok || g !== this.gen) return;
    this.owners = k.scene.nodes.map((q) => { const o = ownerOf(q); if (o) return o; for (let p: Node | null = q; p; p = p.parent) if (DISC.has(p.name)) return ""; return undefined; }); this.dims.clear();
    if (import.meta.env.DEV) (window as unknown as { __paper: Player }).__paper = this;
    this.tags.remeasure(); this.wait.hidden = true; this.t = keep || this.reduced ? this.cap : this.upto(this.small?.from ?? 0); if (!keep) this.view.rot = this.turned(); this.last = 0; this.up = true; this.wake();
  }
  private side(lang: Lang): Side { if (!this.small) return new Panel(this.data, lang, this); const { head, render } = this.small.side(this, lang); return { el: h("div", { hidden: true }), head, render }; }
  /** 翻开的时候转盘跟着转到正面 */
  private turned() { return HOME * easeInOut(inv(0.25, RISE - 0.25, this.t)); }
  private sort() {
    const B = this.small?.batch; this.when.clear(); if (!B) return; const key = (r: Rise) => `${ownerOf(r.node) || ""}/${r.node.name}`; this.ends = batches(this.kit, B.n, (r) => B.of(key(r)));
    this.firsts = []; for (const L of this.kit.groups) if (L.length) { const i = B.of(key(L[0])), o = ownerOf(L[0].node), t = this.ends[i]; this.firsts[i] ||= L[L.length - 1]; if (o && t < (this.when.get(o) ?? 1e9)) this.when.set(o, t); }
  }
  /** 这个机构立好了没有。不分批的，全部立好才画名签，不用问 */
  private stands(id: string | undefined) { return this.t >= this.full || this.t >= (this.when.get(id || "") ?? 0); }
  /** 再翻开一些，只往前翻：k 是几成；分批的是第几批 */
  unfold(k: number) { this.want = Math.max(this.want, Math.min(this.small?.batch?.n ?? 1, k)); if (this.reduced && this.t < this.cap) { this.t = this.cap; this.view.rot = this.turned(); } this.wake(); }
  private frame0() { if (this.raf) cancelAnimationFrame(this.raf); this.raf = 0; }
  private wantDensity() { return clamp(this.view.home().s * this.dpr * 1.2, 22, 64); }
  setLang(l: Lang) { if (l === this.lang) return; this.lang = l; void this.build(true); }
  destroy() { this.live = false; this.gen++; this.frame0(); this.ro.disconnect(); this.off.forEach((f) => f()); this.off = []; this.r.dispose(); this.root.remove(); const w = window as unknown as { __paper?: Player }; if (w.__paper === this) delete w.__paper; }

  private resize(quiet = false) {
    const w = this.cv.clientWidth, H = this.cv.clientHeight; if (!w || !H) return; const small = !!this.small, compact = small || this.el.clientWidth < 1000 || this.el.clientHeight < 520; if (!small && compact !== this.root.classList.contains("compact")) { this.root.classList.toggle("compact", compact); if (this.cv.clientWidth !== w || this.cv.clientHeight !== H) { this.resize(quiet); return; } }
    this.W = w; this.H = H; const c = this.root.classList; c.toggle("side", !small && compact && this.el.clientWidth > this.el.clientHeight * 1.15); if (this.cv.clientWidth !== w) { this.resize(quiet); return; }
    this.edge = compact ? 0 : this.panel?.el.offsetWidth || 0; this.headW = (this.panel?.head.offsetWidth || 0) + 14; this.view.size(w, H, compact); this.fit(); this.tags.remeasure(); if (quiet || !this.r.ready) return;
    const d = this.wantDensity(); if (d > this.density * 1.5 || d < this.density * 0.5) void this.build(true); else { this.draw(0); this.wake(); }
  }
  /** 清晰度：最多 2 倍；画得慢的显卡，动的时候降一点，停下来再补清楚 */
  private fit() { const d = Math.min(2, devicePixelRatio || 1) * this.slow.now, w = Math.round(this.W * d), H = Math.round(this.H * d); this.dpr = d; if (this.cv.width !== w || this.cv.height !== H) { this.cv.width = w; this.cv.height = H; } }

  /* ───────── 一帧 ───────── */
  wake() { if (!this.raf && this.live && this.up) this.raf = requestAnimationFrame(this.tick); }
  private tick = (now: number) => {
    this.raf = 0; if (!this.live || !this.up || !this.r.ready) return; const gap = this.last ? now - this.last : 16, dt = Math.min(0.05, gap / 1000); this.last = now;
    if (this.draw(dt)) this.wake(); else this.last = 0;
  };
  private draw(dt: number): boolean {
    const V = this.view, P = this.play, s = this.show, red = this.reduced; let busy = false; this.time += dt; this.busyNote = false;
    if (this.t < this.cap) { const was = this.t; this.t = Math.min(this.cap, was + dt); busy = true; if (V.to === null && was < RISE) V.rot = this.turned(); if (this.t >= this.full) this.land(); } else if (this.t >= this.full && !this.root.classList.contains("up")) this.land();
    const risen = this.t >= this.full, named = risen || (!!this.small?.batch && this.t >= RISE); if (this.busyRise !== risen) { this.busyRise = risen; } if (this.small?.batch) this.root.classList.toggle("part", named && !risen);
    if (risen !== this.risenDone || !risen) { rise(this.kit, this.slots, this.disc, risen ? 99 : this.t, this.full); this.risenDone = risen; }
    if (this.day.x !== this.day.to) { const d = Math.sign(this.day.to - this.day.x) * (dt / SPLIT_TIME); this.day.x = red ? this.day.to : clamp(this.day.x + d); busy = true; }
    if (!this.state.art && !this.state.why && P.tick(dt, red)) busy = true;
    this.drags.forEach((d, i) => { if (!d.on && (d.x || d.y)) { d.x = damp(d.x, 0, 9, dt); d.y = damp(d.y, 0, 9, dt); if (red || Math.hypot(d.x, d.y) < 0.01) d.x = d.y = 0; busy = true; } void i; });
    const ch = this.state.chapter && !this.state.org ? this.model.chapters?.[this.state.chapter] : undefined; if (V.tick(dt, { reduced: red, hold: !!this.press && this.press.moved, targets: this.kit.lifts.map((l) => Math.max(this.splitTo, ch?.lift?.[l.name] ?? 0)) })) busy = true; liftAll(this.kit, V.lifts);
    this.kit.table.m = RY(V.rot); this.built.lever?.set(P.arm.x);
    Object.assign(s, { dt, time: this.time, reduced: red, day: smooth(this.day.x), enter: Math.min(1, this.t / this.full), lever: P.arm.x, pull: P.pull, run: P.run, latched: P.latched, done: P.done, T: P.T, jam: P.jam, jamT: P.jamT, say: P.now().say, chapter: this.state.chapter, org: this.state.org, rot: V.rot }); this.built.update?.(s); if (this.busyNote) busy = true;
    let hop = 0; this.kicks = this.kicks.filter((k) => { k.t += dt; hop += Math.exp(-9 * k.t) * Math.sin(k.t * 46) * 7 * k.a; return k.t < 0.6; }); if (this.kicks.length) busy = true;
    if (this.dim(dt)) busy = true; V.frame(risen ? 1 : easeInOut(inv(0.2, RISE - 0.2, this.t)), hop); this.r.sync();
    const strokes: Stroke[] = [], glows: Glow[] = [], D = s.day, night = 1 - D; if (night > 0.02 && named) for (const g of this.kit.glows) { const q = V.px(g.node.at(g.p)), o = ownerOf(g.node); if (g.a > 0.01 && this.stands(o)) glows.push({ x: q[0], y: q[1], r: g.r * V.cam.s, a: g.a * night * (1 - 0.65 * (this.dims.get(o || "") || 0)) }); }
    if (named && this.over(dt, strokes, D, risen)) busy = true; const lamp = this.lamp(dt); if (lamp.busy) busy = true; const L = this.lens(dt, strokes); if (L.busy) busy = true;
    if (dt) this.pace(dt, busy); this.fit();
    this.r.draw({ w: this.W, h: this.H, dpr: this.dpr, cam: V.cam, day: D, lamp, sun: V.sun(D), strokes, glows, lens: L.lens }); this.panel.render(this.state); this.lever(); return busy;
  }
  private risenDone = false; private busyRise = false;
  /** 显示器多久刷新一次（毫秒），趁载入时量 */
  private beat = 16.7;
  private listenBeat() { let last = 0, n = 0, m = 99; const f = (t: number) => { if (last && t - last > 3) m = Math.min(m, t - last); last = t; if (++n < 40 && this.live && !this.up) requestAnimationFrame(f); else if (m < 40) this.beat = m; }; requestAnimationFrame(f); }
  /** 动的时候跟不上，就把清晰度降一点，停下来再补清楚。降到哪里记住，下次动就直接用 */
  private pace(dt: number, busy: boolean) {
    const q = this.slow, top = Math.min(2, devicePixelRatio || 1); if (!busy) { q.L.length = 0; q.skip = 3; q.now = 1; return; } q.now = q.k; if (q.skip-- > 0 || dt > 0.045) return;
    q.L.push(dt * 1000); if (q.L.length < 12) return; const m = q.L.sort((x, y) => x - y)[6]; q.L.length = 0; this.beat = Math.min(this.beat, Math.max(4, m));
    if (m > Math.max(9.2, this.beat * 1.3)) { const lo = Math.min(1, (top > 1 ? 1 : 0.8) / top), to = Math.max(lo, q.k * Math.max(0.75, Math.sqrt(Math.max(8, this.beat * 1.05) / m))); if (q.k - to > 0.02) { q.k = q.now = to; q.skip = 3; } }
  }
  private land() { this.root.classList.add("up"); this.t = 99; }

  /** 哪些机构亮着，null 是全亮 */
  private focus(): Set<string> | null { const f = this.pickFocus(); if (f) for (const [id, by] of this.kit.ties) if (by.some((i) => f.has(i))) f.add(id); return f; }
  private soft = false;
  private pickFocus(): Set<string> | null { this.soft = false;
    const s = this.state, P = this.play; if (s.org) { const L = new Set([s.org]); for (const r of this.data.relations) { if (r.from === s.org) L.add(r.to); if (r.to === s.org) L.add(r.from); } return L; }
    if (s.chapter) { const L = this.model.chapters?.[s.chapter]?.nodes || this.data.chapters.find((c) => c.id === s.chapter)?.nodes || []; return L.length ? new Set(L) : null; }
    if (P.pull > 0.02 || P.jam >= 0 || (P.latched && !P.done)) { const f = P.now().focus; return f ? new Set([...f, "lever"]) : null; }
    /* 夜里还没动手：灯先照着机关，别处淡一点 */
    const r = this.model.lever.ready; if (r && !P.latched && this.day.to === 0) { this.soft = true; return new Set([...r, "lever"]); } return null;
  }
  private dim(dt: number) {
    const f = this.focus(), ids = [...this.kit.orgs.keys(), ""]; let busy = false, top = 0; if (!this.dims.size) ids.forEach((i) => this.dims.set(i, 0));
    for (const id of ids) { const to = !f ? 0 : id === "" ? 0.55 : f.has(id) ? 0 : this.soft ? 0.72 : 1, v = this.dims.get(id) || 0; if (v === to) continue; const q = this.reduced || dt === 0 ? to : damp(v, to, 7, dt); this.dims.set(id, Math.abs(q - to) < 0.004 ? to : q); busy = true; } top = this.dims.get("") || 0;
    const N = this.kit.scene.nodes; for (let i = 0; i < N.length; i++) { const o = this.owners[i]; N[i].dim = o === "" ? 0 : o === undefined ? top : this.dims.get(o) || 0; } return busy;
  }
  /** 夜里的灯照向正在讲的地方 */
  private lamp(dt: number) {
    const V = this.view, f = this.focus(), on = f ? [...f].filter((i) => i !== "lever" || f.size < 3).map((i) => this.kit.orgs.get(i)).filter((q) => q) : [], to: [number, number, number, number] = [0, 4, 0.8, 13.6]; if (f && on.length) { to[0] = to[1] = to[2] = 0; for (const q of on) { const p = q!.line.node.at(q!.line.p); for (let i = 0; i < 3; i++) to[i] += p[i] / on.length; } to[1] *= 0.6; to[3] = lerp(10.2, 13, clamp((on.length - 1) / 4)); if (this.soft) { const p = this.built.lever?.node.at([0, 3, 0]); if (p) for (let i = 0; i < 3; i++) to[i] = lerp(to[i], p[i], 0.3); to[3] = 12; } }
    const L = (this.lampAt ||= to.slice() as [number, number, number, number]); let busy = false; for (let i = 0; i < 4; i++) { const v = this.reduced || !dt ? to[i] : damp(L[i], to[i], 3.2, dt); if (Math.abs(v - to[i]) > 0.02) busy = true; else { L[i] = to[i]; continue; } L[i] = v; }
    const p = V.px([L[0], L[1], L[2]]), u = this.t >= RISE ? 1 : smooth(inv(0.1, 2.2, this.t)); let x = p[0], y = p[1], r = L[3] * V.home().s * Math.max(1, V.zoom * 0.9); if (u < 1) { const c = flatCam(this.W, this.H), q = this.W / 2; x = lerp(q, x, u); y = lerp(this.H / 2, y, u); r = lerp(c.s * 27, r, u); void BOOK; } return { x, y, r, busy };
  }
  private lens(dt: number, strokes: Stroke[]) {
    const V = this.view, want = !this.small && this.t >= RISE && !this.state.art && !this.state.org && !this.state.chapter ? this.built.lens?.(this.show) || null : null; if (want) this.lensTo = want; this.lensA = this.reduced || !dt ? (want ? 1 : 0) : damp(this.lensA, want ? 1 : 0, 9, dt); if (Math.abs(this.lensA - (want ? 1 : 0)) < 0.01) this.lensA = want ? 1 : 0;
    const a = this.lensA, L = this.lensTo; if (a < 0.02 || !L) { this.lensBox = null; return { lens: null, busy: false }; } const c = V.compact, R0 = c ? Math.min(58, this.H * 0.2) : Math.min(108, this.H * 0.12), R = R0 * a, x = c ? R0 + 12 : this.edge - R0 * 0.2, y = c ? this.H - R0 - 12 : this.H * 0.755, p = L.at.node.at(L.at.p), o = V.px(p), s = V.cam.s * L.zoom, late = !this.lensBox, C = Math.cos(V.cam.el), S = Math.sin(V.cam.el);
    const dx = o[0] - x, dy = o[1] - y, d = Math.hypot(dx, dy) || 1, r0 = (R / L.zoom) * 1.02, n = [-dy / d, dx / d]; for (const q of [1, -1]) strokes.push({ P: [[x + n[0] * R * 0.97 * q, y + n[1] * R * 0.97 * q], [o[0] + n[0] * r0 * q, o[1] + n[1] * r0 * q]], w: 1.2, c: "#FFF0D6", a: 0.45 * a });
    this.lensBox = { x: x - R0, y: y - R0, w: 2 * R0, h: 2 * R0 };
    strokes.push({ P: Array.from({ length: 41 }, (_, i): [number, number] => [o[0] + Math.cos((i / 40) * 6.2832) * r0, o[1] + Math.sin((i / 40) * 6.2832) * r0]), w: 1.6, c: "#FFF0D6", a: 0.8 * a }); return { lens: { x, y, r: R, cam: { el: V.cam.el, s, cx: x - s * p[0], cy: y + s * (p[1] * C - p[2] * S) } }, busy: a !== 1 || late };
  }
  private lensTo: { at: Spot; zoom: number } | null = null; private lensBox: { x: number; y: number; w: number; h: number } | null = null;

  /* ───────── 名签、关系线、提示 ───────── */
  private over(dt: number, strokes: Stroke[], D: number, risen: boolean): boolean {
    const V = this.view, s = this.state, P = this.play, d = this.data, short = V.compact, L: TagItem[] = [], f = this.focus(), mid = V.px([0, 2, 0]), ink = D > 0.5 ? "#2B2932" : "#EFE4CF", px = (q: Spot) => V.px(q.node.at(q.p)); let busy = false;
    const away = (p: [number, number]): [number, number] => { const x = p[0] - mid[0], y = p[1] - mid[1] - V.cam.s * 2, l = Math.hypot(x, y) || 1; return [x / l, y / l]; };
    const playing = P.pull > 0.02 || P.jam >= 0 || (P.latched && !P.done);
    const B = this.small?.batch, i = risen || !B ? -1 : this.ends.filter((e) => e <= this.t + 1e-6).length - 1, note = i >= 0 ? B!.note?.(i) : undefined; if (note) { const r = this.firsts[i]; L.push({ id: "new", kind: "new", text: note[this.lang], to: px({ node: r.node, p: r.base }), away: [-0.4, 1] }); }
    for (const [id, o] of this.kit.orgs) { const n = d.nodes[id]; if (!n || !this.stands(id) || (note && !B!.keep?.includes(id)) || (this.small && this.W < 480 && this.cast.size && !this.cast.has(id))) continue; if (f && !this.soft && !f.has(id)) continue; const to = px(o.label); L.push({ id, text: ((short || this.W < 1700) && n.tag?.[this.lang]) || pick(n.name, this.lang), to, on: id === s.org, away: away(to) }); }
    if (!s.org && !s.chapter && !P.latched && this.built.lever && risen) { const o = this.kit.orgs.get("lever")!; const to = px(o.label); L.push({ id: "lever", kind: "lever", text: pick(d.lever.name, this.lang), to, away: [0.3, 1] }); }
    if (s.org) { this.thread = this.reduced ? 1 : Math.min(1, this.thread + dt / 0.6); if (this.thread < 1) busy = true; this.threads(strokes, L, D); }
    if (this.built.grips && risen && !s.org && !s.chapter) this.built.grips.forEach((g, i) => { const el = this.gripEls[i], open = P.opened[g.gate] > 0 || P.opening[g.gate] || P.latched || P.gates[g.gate] === undefined; el.hidden = open; if (open) return; const a = px(g.from), b = px(g.to), q = this.drags[g.gate]; el.style.transform = `translate(${a[0] + (q?.x || 0) * V.cam.s - 32}px,${a[1] - (q?.y || 0) * V.cam.s - 32}px)`; if (P.jam === g.gate && !q?.on) this.hint(strokes, a, b, dt); if (P.jam === g.gate) busy = busy || !this.reduced; if (g.label && !q?.on && (!short || P.jam === g.gate)) L.push({ id: "take:" + i, kind: "take", text: pick(g.label, this.lang), to: g.foot ? px(g.foot) : a, away: [-1, 1] }); }); else this.gripEls.forEach((e) => (e.hidden = true));
    const keep = this.small ? [] : [{ x: this.W - 58, y: this.H / 2 - 190, w: 58, h: 380 }]; if (short) { if (!this.small) keep[0] = { x: this.W - 56, y: 0, w: 56, h: 240 }; keep.push({ x: 0, y: 0, w: this.headW, h: 48 }); if (this.lensBox) keep.push(this.lensBox); } if (this.built.lever && risen) { const k = px({ node: this.built.lever.node, p: this.built.lever.knob() }), r = V.cam.s * 1.15; keep.push({ x: k[0] - r, y: k[1] - r, w: 2 * r, h: 2 * r }); }
    const r = this.tags.lay(L, { W: this.W, H: this.H, x0: this.edge, keep, dt, ink, snap: this.reduced || !dt, gap: short ? 20 : 34 }); strokes.push(...r.strokes); void playing; return busy || r.busy;
  }
  /** 关系丝线：从一头弯到另一头，箭头在收的那边。model.cut 里的断在中间，露出两个线头 */
  private threads(strokes: Stroke[], L: TagItem[], D: number) {
    const V = this.view, id = this.state.org!, rs = this.data.relations.filter((q) => q.from === id || q.to === id), c = D > 0.5 ? this.model.accent?.day || "#C2391F" : this.model.accent?.night || "#FF8A5C";
    rs.forEach((q, i) => {
      const A = this.kit.orgs.get(q.from), B = this.kit.orgs.get(q.to); if (!A || !B || A === B) return; const p0 = A.line.node.at(A.line.p), p1 = B.line.node.at(B.line.p), d = Math.hypot(p0[0] - p1[0], p0[2] - p1[2]), n = rs.filter((o, j) => j < i && ((o.from === q.to && o.to === q.from) || (o.from === q.from && o.to === q.to))).length, rise = 1.6 + d * 0.2 + n * 1.3, bow = [1.4, -3.4, 5.2, -6][n] ?? 1.4, sx = p1[2] - p0[2], sz = p0[0] - p1[0], sl = Math.hypot(sx, sz) || 1;
      const at = (t: number) => { const w = Math.sin(t * Math.PI); return V.px([lerp(p0[0], p1[0], t) + (sx / sl) * bow * w, lerp(p0[1], p1[1], t) + rise * w, lerp(p0[2], p1[2], t) + (sz / sl) * bow * w]); }, u = smooth(this.thread), cut = !!this.model.cut?.includes(q.id);
      const run = (a: number, b: number) => { const m = Math.max(2, Math.round(28 * (b - a))), P: [number, number][] = Array.from({ length: m + 1 }, (_, k) => at(a + (k / m) * (b - a))); strokes.push({ P: P.map(([x, y]) => [x, y + 2]), w: 4, c: "#0B0A12", a: 0.28 }, { P, w: 2.2, c }); };
      const mid = at(0.5), gap = cut ? clamp(30 / (Math.hypot(at(0.6)[0] - at(0.4)[0], at(0.6)[1] - at(0.4)[1]) * 5 || 1), 0.05, 0.16) : 0;
      if (cut) { run(0, Math.min(u, 0.5 - gap)); if (u > 0.5 + gap + 0.02) run(0.5 + gap, u); /* 线头：往下耷拉一点，散成两根 */ for (const s of [-1, 1]) if (u > 0.5 + s * gap) { const o = at(0.5 + s * gap), i = at(0.5 + s * (gap + 0.03)), l = Math.hypot(o[0] - i[0], o[1] - i[1]) || 1, x = (o[0] - i[0]) / l, y = (o[1] - i[1]) / l; for (const [f, g] of [[8, 14], [16, 6]]) strokes.push({ P: [o, [o[0] + x * f * 0.6, o[1] + y * f * 0.6 + g * 0.3], [o[0] + x * f, o[1] + y * f + g]], w: 1.8, c }); } } else run(0, u);
      const e = at(u), b = at(Math.max(0, u - 0.05)), a = Math.atan2(e[1] - b[1], e[0] - b[0]); if (!cut || u > 0.6 + gap) for (const s of [2.55, -2.55]) strokes.push({ P: [e, [e[0] + Math.cos(a + s) * 11, e[1] + Math.sin(a + s) * 11]], w: 2.2, c });
      if (u > 0.55) L.push({ id: "r:" + q.id, kind: "verb", text: pick(q.verb, this.lang), to: cut ? [mid[0], mid[1] - 32] : mid, near: true });
    });
  }
  /** 顶住时的提示：一条虚线从要拖的东西弯到该去的地方 */
  private hint(S: Stroke[], a: [number, number], b: [number, number], dt: number) {
    const k = this.view.cam.s, c = [(a[0] + b[0]) / 2 + k * 0.2, Math.min(a[1], b[1]) - k * 2.6], at = (t: number): [number, number] => { const m = 1 - t; return [m * m * a[0] + 2 * m * t * c[0] + t * t * b[0], m * m * a[1] + 2 * m * t * c[1] + t * t * b[1]]; }, P = Array.from({ length: 22 }, (_, i) => at(0.12 + (0.86 * i) / 21)), e = P[21], g = P[19], d = Math.atan2(e[1] - g[1], e[0] - g[0]); this.dash += dt * k * 0.8;
    S.push({ P, w: Math.max(1.8, k * 0.08), c: "#FFE9C2", dash: [k * 0.26, k * 0.17], off: -this.dash }); for (const s of [2.5, -2.5]) S.push({ P: [e, [e[0] + Math.cos(d + s) * k * 0.5, e[1] + Math.sin(d + s) * k * 0.5]], w: 2.4, c: "#FFE9C2" });
  }
  private dash = 0;

  /* ───────── 拉杆和能拖的东西 ───────── */
  private knobEl() {
    const el = h("button", { type: "button", class: "pm-knob", role: "slider", "aria-valuemin": 0, "aria-valuemax": 100, "aria-orientation": "vertical", "aria-label": words(this.lang)("lever", { x: pick(this.data.lever.name, this.lang) }), title: words(this.lang)("leverHelp"), hidden: true }) as HTMLButtonElement; let go: { y: number; x: number; v: number; moved: boolean } | null = null;
    const val = (x: number, y: number) => { const L = this.built.lever!; let b = 0, best = 1e9; for (let i = 0; i <= 50; i++) { const p = this.view.px(L.node.at(L.knob(i / 50))), d = Math.hypot(p[0] - x, p[1] - y); if (d < best) { best = d; b = i / 50; } } return b; }, box = () => this.cv.getBoundingClientRect(), off = { x: 0, y: 0 };
    el.onpointerdown = (e) => { if (e.button) return; el.setPointerCapture(e.pointerId); const L = this.built.lever!, p = this.view.px(L.node.at(L.knob())), r = box(); off.x = p[0] - (e.clientX - r.left); off.y = p[1] - (e.clientY - r.top); go = { x: e.clientX, y: e.clientY, v: this.play.pull, moved: false }; };
    el.onpointermove = (e) => { if (!go) return; if (!go.moved && Math.hypot(e.clientX - go.x, e.clientY - go.y) < 5) return; go.moved = true; const r = box(); this.play.drag(val(e.clientX - r.left + off.x, e.clientY - r.top + off.y)); this.wake(); };
    const up = () => { if (!go) return; const m = go.moved; go = null; if (m) this.play.drop(); else if (this.play.jam < 0) this.go(); this.wake(); }; el.onpointerup = up; el.onpointercancel = up;
    el.onkeydown = (e) => { const s = { ArrowDown: 0.08, ArrowRight: 0.08, PageDown: 0.24, ArrowUp: -0.08, ArrowLeft: -0.08, PageUp: -0.24 }[e.key]; if (s) { e.preventDefault(); e.stopPropagation(); this.play.drag(clamp(this.play.pull + s)); this.wake(); } else if (e.key === "Enter" || e.key === " ") { e.preventDefault(); this.reduced ? this.next() : this.go(); } };
    el.onkeyup = (e) => { if (/Arrow|Page/.test(e.key) && this.play.gates[this.play.jam]?.by === "release") this.play.drop(), this.wake(); }; el.onblur = () => { if (this.play.held && !go) { this.play.drop(); this.wake(); } }; return el;
  }
  private lever() {
    const L = this.built.lever, P = this.play, el = this.knob, on = !!L && this.t >= this.full && !P.latched && !this.state.chapter && !this.state.org; if (el.hidden === on) el.hidden = !on; if (!on) return; const p = this.view.px(L!.node.at(L!.knob())), r = Math.max(23, this.view.cam.s * 1.1); el.style.width = el.style.height = r * 2 + "px"; el.style.transform = `translate(${p[0] - r}px,${p[1] - r}px)`; const v = Math.round(P.pull * 100); if (el.ariaValueNow !== String(v)) { el.ariaValueNow = String(v); el.setAttribute("aria-valuetext", `${v}%`); }
  }
  private grips() {
    this.gripEls = (this.built.grips || []).map((g) => {
      this.drags[g.gate] = { x: 0, y: 0, on: false }; const q = this.drags[g.gate], el = h("button", { type: "button", class: "pm-grip", "aria-label": pick(g.name, this.lang), title: pick(g.name, this.lang), hidden: true }) as HTMLButtonElement; let at: { x: number; y: number; moved: boolean } | null = null;
      el.onpointerdown = (e) => { if (e.button) return; el.setPointerCapture(e.pointerId); at = { x: e.clientX, y: e.clientY, moved: false }; };
      el.onpointermove = (e) => { if (!at) return; const dx = e.clientX - at.x, dy = e.clientY - at.y; if (!at.moved && Math.hypot(dx, dy) < 5) return; at.moved = q.on = true; q.x = dx / this.view.cam.s; q.y = -dy / this.view.cam.s; this.wake(); };
      const up = () => { if (!at) return; const m = at.moved; at = null; q.on = false; if (m) { const a = this.view.px(g.from.node.at(g.from.p)), b = this.view.px(g.to.node.at(g.to.p)), s = this.view.cam.s, d = Math.hypot(a[0] + q.x * s - b[0], a[1] - q.y * s - b[1]); if (d < Math.max(60, s * 2.6)) this.play.open(g.gate); this.click = performance.now(); } this.wake(); };
      el.onpointerup = up; el.onpointercancel = up; el.onclick = () => { if (performance.now() - this.click < 80) return; this.openGate(); }; this.root.insertBefore(el, this.tools); return el;
    }); this.root.insertBefore(this.knob, this.tools);
  }
  private click = 0;
  /** 拖着的东西走了多远，换成转盘坐标 */
  private dragOf(i: number): V3 { const q = this.drags[i]; if (!q || (!q.x && !q.y)) return [0, 0, 0]; return apN(invM(RY(this.view.rot)), [q.x, q.y / Math.cos(30 * D2R), 0]); }

  /* ───────── 讲解栏要用的 ───────── */
  get spec() { return this.model.lever; }
  still() { return this.mq.matches; }
  go() { this.skip(); if (this.reduced) this.play.next(); else this.play.go(); this.wake(); }
  next() { this.play.next(); this.wake(); }
  reset(run?: string, go = false) { this.play.reset(run); this.drags.forEach((d) => { d.x = d.y = 0; }); if (go) this.go(); this.wake(); }
  openGate(run?: string) { const P = this.play, i = P.jam >= 0 ? P.jam : undefined; P.open(i, run); if (P.held === false && P.jam < 0) this.wake(); this.wake(); }
  setChapter(id: string | null) { this.skip(); const s = this.state; s.chapter = s.chapter === id && !s.org ? null : id; s.org = null; this.shut(); const c = s.chapter ? this.model.chapters?.[s.chapter] : null; if (this.play.auto || this.play.held) this.play.reset(); this.view.turnTo(c?.turn || 0); this.panel.render(s); this.wake(); }
  setOrg(id: string | null) { this.skip(); const s = this.state; s.org = s.org === id ? null : id; this.shut(); this.thread = 0; if (s.org && (this.play.auto || this.play.held)) this.play.reset(); this.panel.render(s); this.wake(); }
  setArt(list: string[], i = 0) { this.state.art = { list, i }; this.root.classList.add("reading"); this.panel.render(this.state); this.wake(); }
  closeArt() { this.state.art = null; this.root.classList.toggle("reading", !!this.state.why); this.panel.render(this.state); this.wake(); }
  /** 打开或收起拉杆的说明。开着的时候拉杆停在原处 */
  setWhy(on: boolean) { this.skip(); const s = this.state; s.chapter = s.org = null; this.shut(); s.why = on; this.root.classList.toggle("reading", on); this.panel.render(s); this.wake(); }
  private shut() { this.state.art = null; this.state.why = false; this.root.classList.remove("reading"); }
  private skip() { if (this.t < this.cap) { this.t = this.cap; this.view.rot = this.turned(); this.wake(); } }
  setDay(v: boolean, now = false) { this.day.to = v ? 1 : 0; if (now) this.day.x = this.day.to; this.root.dataset.light = v ? "day" : "night"; this.marks(); this.wake(); }
  setSplit(v: number) { this.splitTo = clamp(v); this.marks(); this.wake(); }
  private marks() { if (this.small) return; const t = words(this.lang), q = <E extends HTMLElement>(s: string) => this.tools.querySelector<E>(s)!; const d = q("[data-t=day]"), on = this.day.to === 1; d.setAttribute("aria-label", t(on ? "night" : "day")); d.title = t(on ? "night" : "day"); swap(d, on ? svg("M19 14.5A7.5 7.5 0 0 1 9.5 5a7.5 7.5 0 1 0 9.5 9.5z") : svg("M12 7.5a4.5 4.5 0 1 1 0 9 4.5 4.5 0 0 1 0-9zM12 2.5v2M12 19.500v2M2.500 12h2M19.500 12h2M5.300 5.300l1.400 1.400M17.300 17.300l1.400 1.400M5.300 18.700l1.400-1.400M17.300 6.700l1.400-1.400")); q<HTMLInputElement>("[data-t=range]").value = String(this.splitTo); q("[data-t=split]").setAttribute("aria-pressed", String(this.splitTo > 0.05)); }

  private toolbar() {
    const t = words(this.lang), b = (k: string, label: string, d: string, fn: () => void) => h("button", { type: "button", class: "ico", "data-t": k, "aria-label": label, title: label, onclick: () => { fn(); this.wake(); } }, d ? svg(d) : null), turn = (s: number) => { const q = this.view, a = q.to ?? q.rot; q.to = HOME + Math.round((a - HOME) / (45 * D2R) + s) * 45 * D2R; };
    const el = h("div", { class: "pm-tools", role: "group", "aria-label": t("tools") }, h("label", { class: "pm-split" }, h("span", null, t("split")), h("input", { type: "range", min: 0, max: 1, step: 0.01, value: this.splitTo, "data-t": "range", "aria-label": t("split"), oninput: (e: Event) => { this.splitTo = +(e.target as HTMLInputElement).value; this.wake(); }, onchange: () => this.marks() })),
      b("split", t("split"), "M5 17l7 3.500 7-3.500M5 12.500l7 3.500 7-3.500M12 3.500l7 3.500-7 3.500-7-3.500z", () => this.setSplit(this.splitTo > 0.05 ? 0 : 1)), b("left", t("left"), "M5 9.500h9a5 5 0 0 1 0 10h-3M8.500 5.500l-4 4 4 4", () => turn(1)), b("right", t("right"), "M19 9.500h-9a5 5 0 0 0 0 10h3M15.500 5.500l4 4-4 4", () => turn(-1)), b("home", t("home"), "M5 11l7-6 7 6v8h-5v-5h-4v5H5z", () => { this.view.zoomTo = 1; this.setSplit(0); this.view.turnTo(0); }), b("day", t("day"), "", () => this.setDay(this.day.to === 0)));
    this.tools = el; this.marks(); return el;
  }

  /* ───────── 手和键盘 ───────── */
  private listen() {
    const cv = this.cv, V = this.view, pos = (e: PointerEvent | WheelEvent | MouseEvent) => { const r = cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top] as const; }, gap = () => { const [a, b] = [...this.ptr.values()]; return Math.hypot(a.x - b.x, a.y - b.y); };
    this.on(cv, "pointerdown", (e: PointerEvent) => { if (e.button) return; if (this.t < RISE) { this.skip(); return; } cv.setPointerCapture(e.pointerId); this.ptr.set(e.pointerId, { x: e.clientX, y: e.clientY }); this.press = { x: e.clientX, y: e.clientY, t: e.timeStamp, moved: this.ptr.size > 1, d: this.ptr.size > 1 ? gap() : 0 }; V.v = 0; });
    this.on(cv, "pointermove", (e: PointerEvent) => {
      const p = this.ptr.get(e.pointerId), q = this.press; if (!p || !q) return; const dx = e.clientX - p.x, dt = (e.timeStamp - q.t) / 1000; p.x = e.clientX; p.y = e.clientY;
      if (this.ptr.size > 1) { const d = gap(), [a, b] = [...this.ptr.values()], r = cv.getBoundingClientRect(); if (q.d) V.zoomAt(d / q.d, (a.x + b.x) / 2 - r.left, (a.y + b.y) / 2 - r.top); q.d = d; this.wake(); return; }
      if (!q.moved && Math.hypot(e.clientX - q.x, e.clientY - q.y) < 5) return; q.moved = true; cv.classList.add("drag"); V.spin(dx, dt); q.t = e.timeStamp; this.wake();
    });
    const up = (e: PointerEvent) => { const q = this.press; this.ptr.delete(e.pointerId); if (!q) return; if (this.ptr.size) return; this.press = null; cv.classList.remove("drag"); if (q.moved && e.timeStamp - q.t > 90) V.v = 0; if (!q.moved && e.type === "pointerup") this.tap(...pos(e), e.timeStamp); this.wake(); };
    this.on(cv, "pointerup", up); this.on(cv, "pointercancel", up);
    /* 嵌在页面里的，滚轮和按键都留给页面 */
    if (!this.small) this.on(cv, "wheel", (e: WheelEvent) => { e.preventDefault(); if (this.t < RISE) return; V.zoomAt(Math.exp(-clamp(e.deltaY, -120, 120) * 0.0016), ...pos(e)); this.wake(); }, { passive: false });
    this.on(cv, "webglcontextlost", (e: Event) => { e.preventDefault(); this.up = false; this.r.lost(); }); this.on(cv, "webglcontextrestored", () => { if (this.live) void this.build(true); });
    this.on(this.mq, "change", () => this.wake()); this.on(document, "visibilitychange", () => { this.last = 0; this.wake(); });
    if (!this.small) this.on(window, "keydown", (e: KeyboardEvent) => {
      const el = e.target as HTMLElement; if (e.ctrlKey || e.metaKey || e.altKey || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName) || el.isContentEditable) return; const s = this.state, k = e.key;
      if (k === "Escape") { if (s.art) this.closeArt(); else if (s.why) this.setWhy(false); else if (s.org) this.setOrg(null); else if (s.chapter) this.setChapter(null); else if (this.splitTo) this.setSplit(0); else if (this.t < RISE) this.skip(); else return; e.stopPropagation(); }
      else if (s.art && (k === "ArrowLeft" || k === "ArrowRight")) { const i = s.art.i + (k === "ArrowLeft" ? -1 : 1); if (i >= 0 && i < s.art.list.length) this.setArt(s.art.list, i); }
      else if (k === "d" || k === "D") this.setDay(this.day.to === 0); else if (k === "r" || k === "R") { this.setChapter(null); this.reset(); }
    });
    this.tags.onpick = (id, kind) => { if (kind === "lever" || kind === "take") this.play.jam >= 0 ? this.openGate() : this.go(); else if (kind === "verb") { const r = this.data.relations.find((q) => "r:" + q.id === id); if (r?.art) this.setArt([r.art]); } else if (!this.small) this.setOrg(id); };
    this.tags.onhover = (id) => { if (this.hover === id) return; const set = (o: string | null, v: number) => { if (o) this.kit.orgs.get(o)?.nodes.forEach((n) => n.walk((q) => { q.lit = v; })); }; set(this.hover, 0); this.hover = id && this.kit.orgs.has(id) ? id : null; set(this.hover, 0.16); this.wake(); };
  }
  private tap(x: number, y: number, t: number) {
    if (this.t < this.full) return; const q = this.view.hit(this.kit.scene, x, y), id = ownerOf(q?.node || null)?.split("/")[0], s = this.state; if (id && id !== "lever" && this.data.nodes[id] && !this.small) { this.setOrg(id); return; } if (id === "lever") { if (this.play.jam < 0) this.go(); return; } if (this.small) return;
    if (t - this.lastTap < 320) { this.lastTap = 0; this.setSplit(this.splitTo > 0.05 ? 0 : 1); return; } this.lastTap = t; if (s.art) this.closeArt(); else if (s.why) this.setWhy(false); else if (s.org) this.setOrg(null); else if (s.chapter) this.setChapter(null);
  }
  /** 量帧率、对照旧版时用 */
  get info() { return { nodes: this.kit.scene.size, pages: this.r.atlas?.pages, mb: Math.round(this.r.memory), t: this.t, dpr: this.dpr, disc: TR * this.view.cam.s }; }
}
export interface PaperMounted { destroy(): void; setLang(l: Lang): void }
