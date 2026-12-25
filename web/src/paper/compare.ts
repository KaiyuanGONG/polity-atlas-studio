/* 法德对比页：一根拉杆同时带动两座纸模，拉同一张不信任案。
   宽屏左法右德，手机上法下德。没有东西在动就不画下一帧。 */
import "./compare/compare.css";
import { json } from "../data/load";
import { type Lang } from "../types";
import { h, icon, swap } from "../ui/dom";
import { type Cam, Renderer } from "./engine/gl";
import { D2R, clamp, damp, smooth } from "./engine/math";
import { type Glow, type Node, type Stroke } from "./engine/scene";
import { type Palette } from "./engine/tone";
import { type Spot, HOME } from "./kit/kit";
import { loadFonts } from "./kit/type";
import { type CompareData, Ledger } from "./compare/ledger";
import { type CC, LAND_T, Pull } from "./compare/pull";
import { type Half, type Plan, type Stage, plan, stage } from "./compare/scene";
import { type TagItem, Tags } from "./play/labels";
import { Panel, type PanelState } from "./play/panel";
import { RISE, rise } from "./play/rise";
import { type PaperData, type PaperModel, type Show } from "./play/types";
import { type PaperMounted } from "./play/player";
import { View, ownerOf } from "./play/view";
import { pick, words } from "./play/words";

const EL = 30 * D2R, BOTH = ["FR", "DE"] as const, NONE = new Map(), STILL = new Set(["disc", "desk", "page", "book", "cloth", "rule"]);
/** 空着的座位：一个虚线的人形；空着的名牌架：一块虚线的名牌 */
const MAN: [number, number][] = [[-0.34, 0], [-0.32, 0.74], [-0.45, 0.93], [-0.56, 1], [-0.56, 1.66], [-0.31, 1.9], [-0.12, 1.92], [-0.27, 2.1], [-0.2, 2.36], [0, 2.43], [0.2, 2.36], [0.27, 2.1], [0.12, 1.92], [0.31, 1.9], [0.56, 1.66], [0.56, 1], [0.45, 0.93], [0.32, 0.74], [0.34, 0], [-0.34, 0]];
const PLATE: [number, number][] = [[-0.95, 0], [-0.95, 0.92], [-0.8, 0.92], [-0.7, 1.4], [-0.24, 1.66], [-0.42, 2.02], [-0.3, 2.32], [0, 2.44], [0.3, 2.32], [0.42, 2.02], [0.24, 1.66], [0.7, 1.4], [0.8, 0.92], [0.95, 0.92], [0.95, 0], [-0.95, 0]];

interface Got { d: CompareData; data: Record<CC, PaperData>; models: Record<CC, PaperModel> }
/** 两国的条文合在一起，借讲解栏的条文页来显示 */
const merged = ({ d, data: { FR, DE } }: Got): PaperData => ({ ...FR, id: "compare", name: d.name, native: "", nodes: {}, relations: [], chapters: [], practice: [], script: {}, articles: { ...FR.articles, ...DE.articles }, sources: { ...FR.sources, ...DE.sources } });
const sheet = (got: Got, lang: Lang, closed: () => void) => {
  const el = h("aside", { class: "cp-leaf", hidden: true }); let from: HTMLElement | null = null;
  const show = (s: PanelState["art"]) => { p.render({ chapter: null, org: null, art: s }); p.el.querySelector<HTMLElement>("h2")?.focus({ preventScroll: true }); };
  const close = () => { if (el.hidden) return; el.hidden = true; closed(); (from?.isConnected ? from : null)?.focus({ preventScroll: true }); };
  const p = new Panel(merged(got), lang, { play: null, spec: null, still: () => true, go() {}, next() {}, reset() {}, openGate() {}, setChapter() {}, setOrg() {}, setArt: (list, i = 0) => show({ list, i }), closeArt: close }); el.append(p.el); el.onkeydown = (e) => { if (e.key === "Escape") { e.stopPropagation(); close(); } };
  return { el, close, open(list: string[], cc: CC | null, by: HTMLElement | null) { if (!list.length) return; from = by; el.dataset.cc = cc || "DE"; el.hidden = false; show({ list, i: 0 }); } };
};

class Compare implements PaperMounted {
  private el: HTMLElement; private got: Got; private lang: Lang; private root = h("div", { class: "pm cp", "data-light": "night" }); private cv = h("canvas", { class: "pm-cv", role: "img" }) as HTMLCanvasElement; private r: Renderer; private tagBox = h("div", { class: "pm-tags" }); private tags = new Tags(this.tagBox);
  private say = h("div", { class: "cp-say", "aria-live": "polite" }); private act = h("div", { class: "cp-act" }); private room = h("div", { class: "cp-room" }); private names!: HTMLElement; private wait = h("p", { class: "pm-wait", role: "status" }); private led!: Ledger; private leaf!: ReturnType<typeof sheet>; private knob!: HTMLButtonElement;
  P: Pull; view = new View(); private plan: Plan = plan(false); private st!: Stage; private pal: Palette; private owners: (string | undefined)[] = []; private dims = new Map<string, number>(); private glows: Record<CC, { node: Node; p: [number, number, number]; r: number; a: number }[]> = { FR: [], DE: [] };
  private W = 1; private H = 1; private dpr = 1; private density = 0; private t = 0; private time = 0; private raf = 0; private last = 0; private up = false; private live = true; private gen = 0; private note = false; private kicks: { t: number; a: number }[] = []; private out = 0; private soon = -1; private sayKey = ""; private actKey = ""; private keys: Record<CC, string> = { FR: "", DE: "" }; private ps: Pull["part"] extends (c: CC) => infer R ? Record<CC, R> : never;
  private slow = { L: [] as number[], skip: 3, k: 1, now: 1 }; private mq = matchMedia("(prefers-reduced-motion: reduce)"); private ro: ResizeObserver; private off: (() => void)[] = []; private shows: Record<CC, Show>;

  constructor(el: HTMLElement, got: Got, lang: Lang) {
    this.el = el; this.got = got; this.lang = lang; this.r = new Renderer(this.cv); el.append(this.root); this.pal = { ...got.models.FR.palette, colors: { ...got.models.DE.palette.colors, ...got.models.FR.palette.colors } };
    const need = (cc: CC) => { const n = (id: string) => got.d.steps.find((s) => s.id === id)![cc].n || 1; return { sign: n("sign"), vote: n("vote") }; }; this.P = new Pull({ FR: need("FR"), DE: need("DE") }); this.ps = { FR: this.P.part("FR"), DE: this.P.part("DE") };
    const show = (cc: CC): Show => ({ dt: 0, time: 0, reduced: false, day: 0, enter: 0, lever: 0, pull: 0, run: "main", latched: false, done: false, T: 0, jam: -1, jamT: 0, say: "", chapter: null, org: null, rot: HOME, gate: () => (cc === "FR" ? this.P.wait : this.P.noNext ? 0 : this.P.plate), p: (id) => (this.ps[cc] as unknown as Record<string, number>)[id] || 0, drag: () => [0, 0, 0], kick: (a) => { if (!this.mq.matches) this.kicks.push({ t: 0, a: a * 0.6 }); }, awake: () => { this.note = true; } }); this.shows = { FR: show("FR"), DE: show("DE") };
    this.ro = new ResizeObserver(() => { if (this.el.clientWidth !== this.W || this.el.clientHeight !== this.H) { this.slow.k = 1; this.resize(); } else if (this.up) { this.shift = true; this.wake(); } }); this.tags.onpick = (id) => this.picked(id);
    this.on(this.cv, "webglcontextlost", (e) => { e.preventDefault(); this.up = false; this.r.lost(); }); this.on(this.cv, "webglcontextrestored", () => { if (this.live) void this.build(true); }); this.on(this.mq, "change", () => { this.actKey = ""; this.wake(); }); this.on(document, "visibilitychange", () => { this.last = 0; this.wake(); });
    this.on(window, "keydown", (e) => { if ((e as KeyboardEvent).key === "Escape") this.leaf?.close(); });
  }
  private on(t: EventTarget, k: string, fn: (e: Event) => void) { t.addEventListener(k, fn); this.off.push(() => t.removeEventListener(k, fn)); }
  private b(x: { zh: string; en: string } | null | undefined) { return pick(x || undefined, this.lang); }
  private get reduced() { return this.mq.matches; }

  /* ───────── 搭 ───────── */
  async build(keep = false) {
    const g = ++this.gen, { d, data } = this.got, lang = this.lang, w = words(lang), name = { FR: this.b(data.FR.name), DE: this.b(data.DE.name) }; this.up = false; cancelAnimationFrame(this.raf); this.raf = 0; this.root.classList.remove("up"); this.root.lang = lang === "zh" ? "zh-CN" : "en"; this.cv.setAttribute("aria-label", this.b(d.name)); this.tags.clear(); this.sayKey = this.actKey = ""; this.keys = { FR: "", DE: "" };
    this.leaf = sheet(this.got, lang, () => this.wake()); this.led = new Ledger(d, name, lang, (a, cc, by) => this.leaf.open(a, cc, by)); this.knob = this.ball();
    this.names = h("div", { class: "cp-names" }, BOTH.map((cc) => h("h2", { "data-cc": cc }, h("a", { href: `#/c/${cc}/paper` }, name[cc]))));
    swap(this.root, this.cv, this.tagBox, h("header", { class: "pm-head" }, h("a", { class: "pm-back", href: "#/compare", "aria-label": w("back") }, icon("back")), h("h1", null, this.b(d.name)), h("small", { class: "cp-draft" }, this.b(d.labels.draft))), h("div", { class: "cp-col" }, this.say, this.act, this.room, this.led.el), this.names, this.knob, this.wait, this.leaf.el);
    this.wait.textContent = w("wait"); this.wait.hidden = false; this.talk(); this.led.set(this.P); this.ro.disconnect(); this.ro.observe(this.el); this.ro.observe(this.room); this.resize(true);
    this.st = stage(this.plan, this.got.models, data, lang, this.shows); const st = this.st; await loadFonts(st.words + "0123456789"); if (g !== this.gen) return; this.density = this.want();
    const ok = await this.r.load(st.scene, this.pal, this.density, { tick: (v) => { this.wait.textContent = `${w("wait")} ${Math.round(v * 100)}%`; } }); if (!ok || g !== this.gen) return;
    const side = new Map<Node, CC>(st.halves.map((q) => [q.at, q.cc])); this.owners = st.scene.nodes.map((q) => { let cc: CC | undefined, still = false; for (let p: Node | null = q; p; p = p.parent) { cc ||= side.get(p); still ||= STILL.has(p.name); } const o = ownerOf(q); return o && cc ? `${cc}:${o}` : still || !cc ? "" : `${cc}:`; }); this.dims.clear();
    for (const q of st.halves) this.glows[q.cc] = q.kit.glows.filter((v) => v.node.id >= 0) as never;
    if (import.meta.env.DEV) (window as unknown as { __compare: Compare }).__compare = this;
    this.tags.remeasure(); this.wait.hidden = true; this.t = keep || this.reduced ? RISE : 0; this.last = 0; this.up = true; this.wake();
  }
  setLang(l: Lang) { if (l === this.lang) return; this.lang = l; void this.build(true); }
  destroy() { this.live = false; this.gen++; cancelAnimationFrame(this.raf); this.ro.disconnect(); this.off.forEach((f) => f()); this.r.dispose(); this.root.remove(); const w = window as unknown as { __compare?: Compare }; if (w.__compare === this) delete w.__compare; }
  private want() { return clamp(this.view.cam.s * this.dpr * 1.2, 18, 56); }

  private resize(quiet = false) {
    const W = this.el.clientWidth, H = this.el.clientHeight; if (!W || !H) return; this.W = W; this.H = H; const stack = W < 640 && H > W, c = this.root.classList; c.toggle("compact", W < 1200 || H < 520); c.toggle("stack", stack); c.toggle("tabbed", stack || H < 740); c.toggle("low", H < 520); c.toggle("wide", W >= 1280 && H >= 640); this.fit(); this.camera(); this.tags.remeasure();
    if (stack !== this.plan.stack) { this.plan = plan(stack); this.camera(); if (!quiet) void this.build(true); return; } if (quiet || !this.r.ready) return; const d = this.want(); if (d > this.density * 1.5 || d < this.density * 0.5) void this.build(true); else { this.draw(0); this.wake(); }
  }
  private fit() { const d = Math.min(2, devicePixelRatio || 1) * this.slow.now, w = Math.round(this.W * d), H = Math.round(this.H * d); this.dpr = d; if (this.cv.width !== w || this.cv.height !== H) { this.cv.width = w; this.cv.height = H; } }
  /** 两座正好放进字中间空出来的地方。slide 是按钮多了一行这类小变化，慢慢挪过去 */
  private camera(slide = false) {
    const a = this.root.getBoundingClientRect(), q = this.room.getBoundingClientRect(), k = this.plan.stack, top = k ? 20.2 : 12, low = k ? 15.6 : 7.3, x0 = k ? -11.4 : -25.6, x1 = k ? 12 : 25.6, s = Math.max(4, Math.min(q.width / (x1 - x0), q.height / (top + low))), x = q.left - a.left + (q.width - s * (x1 + x0)) / 2, y = q.top - a.top + s * top + (q.height - s * (top + low)) / 2;
    this.view.size(this.W, this.H, true); this.goal = { el: EL, s, cx: x, cy: y }; if (!slide || this.reduced) { this.view.cam = { ...this.goal }; this.home = y; } this.names?.style.setProperty("--y", `${q.top - a.top}px`); if (k) this.names?.style.setProperty("--y2", `${y + s * 6.4}px`);
    /* 名签要躲开的地方：上面的字、下面的账、两个国名 */
    const t = q.top - a.top, e = q.bottom - a.top; this.keep = [{ x: 0, y: 0, w: this.W, h: t }, { x: 0, y: e, w: this.W, h: this.H - e }, ...[...(this.names?.children || [])].map((n) => { const b = n.getBoundingClientRect(); return { x: b.left - a.left, y: b.top - a.top, w: b.width, h: b.height }; })];
  }
  /** 镜头要去的地方；home 是不算震动时的高低 */
  private goal: Cam = { el: EL, s: 1, cx: 0, cy: 0 }; private home = 0; /** 空地变了，等手松开再挪，免得拖的时候球自己跑 */ private shift = false; private keep: { x: number; y: number; w: number; h: number }[] = [];

  /* ───────── 一帧 ───────── */
  wake() { if (!this.raf && this.live && this.up) this.raf = requestAnimationFrame(this.tick); }
  private tick = (now: number) => { this.raf = 0; if (!this.live || !this.up || !this.r.ready) return; const dt = this.last ? Math.min(0.05, (now - this.last) / 1000) : 0.016; this.last = now; if (this.draw(dt)) this.wake(); else this.last = 0; };
  private draw(dt: number): boolean {
    const P = this.P, st = this.st, red = this.reduced, V = this.view; let busy = false; this.time += dt; this.note = false; if (this.shift && !P.held) { this.shift = false; this.camera(true); }
    if (this.t < RISE) { this.t += dt; busy = true; } const risen = this.t >= RISE; if (!risen || !this.root.classList.contains("up")) { for (const q of st.halves) rise(q.kit, NONE, q.disc, risen ? 99 : this.t); rise(st.mid, NONE, null, risen ? 99 : this.t); if (risen) this.root.classList.add("up"); }
    if (this.leaf.el.hidden) { if (this.soon >= 0 && (this.soon -= dt) < 0) P.go(); if (this.soon >= 0) busy = true; if (P.tick(dt, red)) busy = true; }
    const gone = P.noNext ? 1 : 0; if (this.out !== gone) { this.out = red ? gone : clamp(this.out + Math.sign(gone - this.out) * dt * 2.2); busy = true; } st.take(this.out);
    this.ps = { FR: P.part("FR"), DE: P.part("DE") }; for (const q of st.halves) if (this.half(q, dt, red)) busy = true;
    st.lever.set(P.arm.x); st.ropes(P.arm.x, P.noNext ? Math.min(P.arm.x, 0.04) : P.arm.x);
    let hop = 0; this.kicks = this.kicks.filter((k) => { k.t += dt; hop += Math.exp(-9 * k.t) * Math.sin(k.t * 46) * 6 * k.a; return k.t < 0.6; }); if (this.kicks.length) busy = true;
    const c = V.cam, g = this.goal; if (c.s !== g.s || c.cx !== g.cx || this.home !== g.cy) { const near = red || !dt || Math.abs(c.s - g.s) * 30 + Math.abs(c.cx - g.cx) + Math.abs(this.home - g.cy) < 0.3; c.s = near ? g.s : damp(c.s, g.s, 9, dt); c.cx = near ? g.cx : damp(c.cx, g.cx, 9, dt); this.home = near ? g.cy : damp(this.home, g.cy, 9, dt); busy = true; }
    c.cy = this.home + hop;
    if (this.dim(dt)) busy = true; this.r.sync();
    const strokes: Stroke[] = [], glows: Glow[] = []; if (risen) { for (const q of st.halves) for (const g of this.glows[q.cc]) { if (g.a < 0.01) continue; const p = V.px(g.node.at(g.p)); glows.push({ x: p[0], y: p[1], r: g.r * V.cam.s, a: g.a * (1 - 0.75 * (this.dims.get(`${q.cc}:${ownerOf(g.node) || ""}`) || 0)) }); } if (this.over(dt, strokes, glows)) busy = true; }
    const m = V.px([0, 2, 0]); this.pace(dt, busy); this.fit(); this.r.draw({ w: this.W, h: this.H, dpr: this.dpr, cam: V.cam, day: 0, lamp: { x: m[0], y: m[1], r: V.cam.s * (this.plan.stack ? 21 : 27) * (risen ? 1 : 0.6 + 0.4 * smooth(this.t / RISE)) }, sun: V.sun(0), strokes, glows, lens: null });
    this.led.set(P); this.talk(); this.place(risen); return busy;
  }
  /** 一国的状态没变，就不重算它的活动件 */
  private half(q: Half, dt: number, red: boolean) {
    const P = this.P, s = this.shows[q.cc], fr = q.cc === "FR", latched = P.latched && (fr || !P.noNext), T = latched ? (fr ? P.T : Math.min(P.T, LAND_T)) : 0, jt = fr ? P.hitT : P.jamT, jam = jt < 0.6 && !P.latched ? 0 : -1, enter = Math.min(1, this.t / RISE), p = this.ps[q.cc];
    const key = [fr ? P.arm.x : 0, fr ? 0 : P.noNext ? Math.min(0.04, P.pull) : P.pull < 0.04 ? P.pull : 1, latched, T, jam < 0 ? 0 : jt, enter, s.gate(0), p.sign, p.wait, p.vote, p.fall, p.letter, p.thread, red].join(); if (key === this.keys[q.cc]) return false; this.keys[q.cc] = key; this.note = false;
    Object.assign(s, { dt, time: this.time, reduced: red, enter, lever: P.arm.x, pull: fr ? P.pull : P.noNext || P.plate < 1 ? Math.min(0.12, P.pull * 3) : P.pull, latched, done: P.done, T, jam, jamT: jt }); q.built.update?.(s); if (this.note) this.keys[q.cc] = ""; return this.note;
  }
  /** 动的时候跟不上，就把清晰度降一点，停下来再补清楚 */
  private pace(dt: number, busy: boolean) {
    const q = this.slow; if (!busy) { q.L.length = 0; q.skip = 3; q.now = 1; return; } q.now = q.k; if (!dt || q.skip-- > 0 || dt > 0.045) return; q.L.push(dt * 1000); if (q.L.length < 12) return; const m = q.L.sort((a, b) => a - b)[6]; q.L.length = 0;
    if (m > 18.5) { const top = Math.min(2, devicePixelRatio || 1), to = Math.max(Math.min(1, (top > 1 ? 1 : 0.8) / top), q.k * Math.max(0.75, Math.sqrt(16.7 / m))); if (q.k - to > 0.02) { q.k = q.now = to; q.skip = 3; } }
  }
  /** 演完以后别处暗下去，只留两边的总理；德国停住时，德国那边暗一点 */
  private dim(dt: number) {
    const P = this.P, end = P.done, halt = P.noNext && P.pull > 0.04, on = (k: string) => { const [cc, o] = k.split(":"); if (!k) return 0; if (end) return o === "pm" || (cc === "FR" && o === "trap") || (P.noNext && cc === "DE" && o === "lock") ? 0 : 0.86; return halt && cc === "DE" ? (o === "lock" || o === "pm" ? 0.12 : 0.6) : 0; }; let busy = false; if (!this.dims.size) for (const k of new Set(this.owners)) if (k !== undefined) this.dims.set(k, 0);
    for (const [k, v] of this.dims) { const to = on(k); if (v === to) continue; const q = this.reduced || !dt ? to : damp(v, to, 5, dt); this.dims.set(k, Math.abs(q - to) < 0.004 ? to : q); busy = true; }
    const N = this.st.scene.nodes; for (let i = 0; i < N.length; i++) N[i].dim = this.dims.get(this.owners[i] || "") || 0; return busy;
  }

  /* ───────── 名签、虚线 ───────── */
  private over(dt: number, S: Stroke[], G: Glow[]): boolean {
    const V = this.view, P = this.P, L: TagItem[] = [], d = this.got.d, px = (q: Spot) => V.px(q.node.at(q.p)), end = P.done, k = V.cam.s, dash = (P0: [number, number][], at: [number, number], s: number) => S.push({ P: P0.map(([x, y]) => [at[0] + x * k * s, at[1] - y * k * s * 0.87]), w: Math.max(1.6, k * 0.07), c: "#FFE9C2", dash: [k * 0.24, k * 0.16] });
    for (const q of this.st.halves) {
      const { cc, kit } = q, n = this.got.data[cc].nodes, left = cc === "FR" ? -1 : 1, away: Record<string, [number, number]> = { president: [-1, -0.6], pm: [left, -0.6], assembly: [left, cc === "FR" ? 0.5 : -0.5] }, pm = kit.orgs.get("pm")!;
      if (!end) for (const id of ["president", "pm", "assembly"]) { const o = kit.orgs.get(id); if (o && !(id === "pm" && P.latched)) L.push({ id: `${cc}:${id}`, text: this.b((this.plan.stack && n[id].tag) || n[id].name), to: px(o.label), away: away[id] }); }
      const p = px(pm.line), empty = cc === "FR" && this.ps.FR.fall >= 1 && this.ps.FR.thread <= 0; if (end) { const key = cc === "FR" ? (P.appointed ? "FRdone" : P.noNext ? "FRstuck" : "FR") : P.noNext ? "DEstuck" : "DE", to: [number, number] = key === "DEstuck" ? this.rack() : empty ? [p[0] - k * 0.42, p[1] - k * 1.1] : p; L.push({ id: `seat:${key}`, kind: "take", text: this.b(d.seat[key]), to, away: [left, -0.7] }); G.push({ x: to[0], y: to[1], r: k * 4.4, a: 0.3 }); }
      if (empty) dash(MAN, [p[0], p[1] - k * 0.05], 0.9);
    }
    if (P.noNext && this.out >= 1) { const a = this.rack(); dash(PLATE, a, 1); if (!end) L.push({ id: "seat:DEstuck", kind: "take", text: this.b(d.seat.DEstuck), to: [a[0], a[1] - k * 0.9], away: [1, 0.6] }); } else if (!P.noNext && P.plate <= 0 && !P.latched) { const a = this.rack(); L.push({ id: "next", kind: "take", text: this.b(d.labels.wallNext), to: [a[0], a[1] - k * 0.4], away: [1, 0.6] }); }
    const c = V.px(this.st.lever.node.at(this.st.lever.knob())), r = Math.max(25, k * 1.2); if (!P.latched && P.pull < 0.02) L.push({ id: "lever", kind: "lever", text: this.b(d.labels.lever), to: px({ node: this.st.lever.node, p: this.st.lever.label }), away: [0, 1] });
    const g = this.tags.lay(L, { W: this.W, H: this.H, x0: 0, keep: [{ x: c[0] - r, y: c[1] - r, w: 2 * r, h: 2 * r }, ...this.keep], dt, ink: "#EFE4CF", snap: this.reduced || !dt, gap: this.plan.stack ? 14 : 24 }); S.push(...g.strokes); return g.busy;
  }
  private rack() { return this.view.px(this.st.rack.node.at(this.st.rack.p)); }
  private picked(id: string) {
    const [a, k] = id.split(":"), d = this.got.d, by = document.activeElement as HTMLElement; if (id === "lever") return this.go(); if (id === "next") return this.leaf.open(d.steps[0].DE.arts, "DE", by);
    if (a === "seat") { if (k.startsWith("FR") && this.P.asked < 0) return this.ask(); const s = d.seat[k as keyof CompareData["seat"]]; return this.leaf.open(s.arts || [], k.slice(0, 2) as CC, by); } this.leaf.open(this.got.data[a as CC].nodes[k].arts, a as CC, by);
  }

  /* ───────── 拉杆、按钮、讲解 ───────── */
  private ball() {
    const el = h("button", { type: "button", class: "pm-knob", role: "slider", "aria-valuemin": 0, "aria-valuemax": 100, "aria-orientation": "vertical", "aria-label": words(this.lang)("lever", { x: this.b(this.got.d.labels.lever) }), title: this.b(this.got.d.labels.pull), hidden: true }) as HTMLButtonElement; let at: { x: number; y: number; moved: boolean; ox: number; oy: number } | null = null; const P = this.P;
    const val = (x: number, y: number) => { const L = this.st.lever; let b = 0, best = 1e9; for (let i = 0; i <= 60; i++) { const p = this.view.px(L.node.at(L.knob(i / 60))), q = Math.hypot(p[0] - x, p[1] - y); if (q < best) { best = q; b = i / 60; } } return b; };
    el.onpointerdown = (e) => { if (e.button) return; el.setPointerCapture(e.pointerId); const L = this.st.lever, p = this.view.px(L.node.at(L.knob())), r = this.root.getBoundingClientRect(); at = { x: e.clientX, y: e.clientY, moved: false, ox: p[0] - e.clientX + r.left, oy: p[1] - e.clientY + r.top }; P.grab(); };
    el.onpointermove = (e) => { if (!at || (!at.moved && Math.hypot(e.clientX - at.x, e.clientY - at.y) < 5)) return; at.moved = true; const r = this.root.getBoundingClientRect(); this.soon = -1; P.drag(val(e.clientX - r.left + at.ox, e.clientY - r.top + at.oy)); this.wake(); };
    const end = () => { if (!at) return; const m = at.moved; at = null; if (m) P.drop(); else this.go(); this.wake(); }; el.onpointerup = end; el.onpointercancel = end;
    el.onkeydown = (e) => { const s = { ArrowDown: 0.06, ArrowRight: 0.06, PageDown: 0.24, ArrowUp: -0.06, ArrowLeft: -0.06, PageUp: -0.24 }[e.key]; if (s) { e.preventDefault(); P.grab(); this.soon = -1; P.drag(clamp(P.pull + s)); this.wake(); } else if (e.key === "Enter" || e.key === " ") { e.preventDefault(); this.go(); } }; el.onblur = () => { if (P.held && !at) { P.drop(); this.wake(); } }; return el;
  }
  private place(risen: boolean) { const el = this.knob, on = risen && !this.P.latched; if (el.hidden === on) { const had = document.activeElement === el; el.hidden = !on; if (had && !on) this.act.querySelector<HTMLElement>("button")?.focus({ preventScroll: true }); } if (!on) return; const L = this.st.lever, p = this.view.px(L.node.at(L.knob())), r = Math.max(23, this.view.cam.s * 1.15), v = Math.round(this.P.pull * 100); el.style.width = el.style.height = r * 2 + "px"; el.style.transform = `translate(${p[0] - r}px,${p[1] - r}px)`; if (el.ariaValueNow !== String(v)) { el.ariaValueNow = String(v); el.setAttribute("aria-valuetext", `${v}%`); } }
  go() { this.soon = -1; if (this.reduced) this.P.next(true); else { this.t = RISE; this.P.go(); } this.wake(); }
  next() { this.soon = -1; if (this.P.playing && !this.reduced) return; this.P.next(this.reduced); this.wake(); }
  /** 从头来；run 是重来以后自己再拉一次 */
  reset(run = false, noNext = this.P.noNext) { const turn = noNext !== this.P.noNext; this.P.reset(noNext); this.soon = run && !this.reduced ? (turn ? 1.9 : 0.5) : -1; this.wake(); }
  ask() { this.P.appoint(this.reduced); this.wake(); }
  private talk() {
    const P = this.P, d = this.got.d, w = words(this.lang), k = P.say, q = (P.noNext && d.scriptStuck[k]) || d.script[k], keep = P.rest && !this.reduced && !this.plan.stack ? this.b(this.got.data.FR.ui?.keep) : "", sk = `${P.noNext && !!d.scriptStuck[k]}${k}`;
    if (sk !== this.sayKey) { this.sayKey = sk; swap(this.say, h("h2", { tabindex: "-1" }, this.b(q.t)), h("p", null, this.b(q.s))); }
    const key = [P.playing, P.latched, P.done, P.asked >= 0, P.noNext, this.soon >= 0, this.reduced, P.row >= 0, keep].join(); if (key === this.actKey) return; this.actKey = key;
    const short = this.plan.stack || this.H < 520, was = this.act.contains(document.activeElement) ? (document.activeElement as HTMLElement).dataset.k || "" : null, L = d.labels, btn = (id: string, text: string, fn: (e: HTMLElement) => void, main = false) => { const el = h("button", { type: "button", class: "btn" + (main ? " main" : ""), "data-k": id }, text) as HTMLButtonElement; el.onclick = () => fn(el); return el; }, A: HTMLElement[] = [];
    if (P.done) { if (P.noNext) A.push(btn("put", this.b(L.putback), () => this.reset(true, false), true)); if (P.asked < 0) A.push(btn("ask", this.b(short ? L.appointS : L.appoint), () => this.ask(), !P.noNext)); if (!P.noNext) A.push(btn("take", this.b(short ? L.removeS : L.remove), () => this.reset(true, true), P.asked >= 0)); }
    else if (this.reduced) A.push(btn("next", w("next"), () => this.next(), true)); else if (!P.latched) A.push(btn("pull", w("pull"), () => this.go(), true), btn("next", w("next"), () => this.next()));
    A.push(btn("arts", this.b(L.articles), (e) => { const s = P.say, z = (P.noNext && d.scriptStuck[s]) || d.script[s]; this.leaf.open(z.arts.length ? z.arts : d.story, null, e); })); if (P.done) A.push(btn("again", w("again"), () => this.reset(true))); else if (P.row >= 0) A.push(btn("reset", w("reset"), () => this.reset()));
    /* 手机上长短搭配着排，两行放得下 */ if (short && A.length === 4 && P.done) A.splice(1, 0, ...A.splice(2, 1));
    swap(this.act, A, keep ? h("p", { class: "cp-hint" }, keep) : null); if (was !== null) (A.find((e) => e.dataset.k === was) || A[0]).focus({ preventScroll: true });
  }
}

/** 画不出立体纸模的设备：同样的内容排成字，每一格仍然点得开条文 */
const plain = (el: HTMLElement, got: Got, lang: Lang) => {
  const { d, data } = got, b = (x: { zh: string; en: string } | null | undefined) => pick(x || undefined, lang), leaf = sheet(got, lang, () => {}), P = new Pull({ FR: { sign: 1, vote: 1 }, DE: { sign: 1, vote: 1 } }); for (let i = 0; i < 40 && !P.done; i++) P.next(true); P.appoint(true);
  const led = new Ledger(d, { FR: b(data.FR.name), DE: b(data.DE.name) }, lang, (a, cc, by) => leaf.open(a, cc, by)); led.set(P); const talk = (s: CompareData["script"], ks: string[]) => h("ol", null, ks.filter((k) => s[k]).map((k) => h("li", null, h("b", null, b(s[k].t)), " ", b(s[k].s))));
  swap(el, h("div", { class: "pm cp plain", "data-light": "day", lang: lang === "zh" ? "zh-CN" : "en" }, h("div", { class: "cp-text" }, h("h1", null, b(d.name)), h("p", null, words(lang)("noGl")), led.el, talk(d.script, ["sign", "wait", "vote", "fall", "letter", "done", "appointed"]), h("h2", null, b(d.labels.remove)), talk(d.scriptStuck, ["sign", "wait", "vote", "fall", "letter", "done"])), leaf.el));
};

export async function openCompare(el: HTMLElement, lang: Lang): Promise<PaperMounted> {
  swap(el, h("p", { class: "pm-first", role: "status" }, words(lang)("wait")));
  const [d, FR, DE, a, b] = await Promise.all([json<CompareData>("../paper/compare.json"), json<PaperData>("../paper/FR.json"), json<PaperData>("../paper/DE.json"), import("./countries/FR"), import("./countries/DE")]), got: Got = { d, data: { FR, DE }, models: { FR: a.model, DE: b.model } }; el.replaceChildren();
  try { const p = new Compare(el, got, lang); p.build().catch((e) => { console.error(e); }); return p; }
  catch (e) { if ((e as Error).message !== "webgl2") throw e; plain(el, got, lang); return { destroy: () => el.replaceChildren(), setLang: (l) => plain(el, got, l) }; }
}
