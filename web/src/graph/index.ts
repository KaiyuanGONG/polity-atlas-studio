/* 图谱的总管：一块画布，三张图轮流上场；管节奏、鼠标手指、键盘和读屏。 */
import 'pixi.js/unsafe-eval'; // 名字吓人，作用相反：换成不用动态代码的写法，网站的安全规则才放行
import { WebGLRenderer, Container } from 'pixi.js';
import type { Country, GraphHost, GraphView, Index, Lang, Model, Pick } from '../types';
import { C, clamp, damp, easeInOut, lerp, rng, smooth, type Insets } from './base';
import { CountryMap } from './country';
import { Backdrop, Dots, S, type View } from './gl';
import { forgetWidths, Labels } from './labels';
import { Onto } from './onto';
import type { Env, Scene, Spot } from './scene';
import { Sky } from './sky';

export { nearest, compare } from './near';

type Mode = 'sky' | 'country' | 'onto';
const IDLE = 5000;

class Graph implements GraphView {
  private env: Env; private el: HTMLElement | null = null; private r: WebGLRenderer | null = null; private stage = new Container(); private back: Backdrop | null = null; private dust: Dots | null = null; private mark: Dots | null = null;
  private sky_!: Sky; private map!: CountryMap; private onto!: Onto; private mode: Mode = 'sky'; private queue: Country | null = null; private ready = false; private dead = false; private lost = false; private paused = false;
  private raf = 0; private timer = 0; private last = 0; private time = 0; private active = 0; private w = 0; private h = 0; private drift = { x: 0, y: 0 };
  private say: HTMLElement | null = null; private hint: HTMLElement | null = null; private off: (() => void)[] = []; private calls: (() => void)[] = [];
  private mouse: { x: number; y: number } | null = null; private over: string | null = null; private key: string | null = null; private pads: Insets = { top: 0, right: 0, bottom: 0, left: 0 };

  constructor(model: Model, index: Index, private host: GraphHost, lang: Lang) { this.env = { model, index, lang, motion: true, em: 1 }; }

  async mount(el: HTMLElement) {
    this.el = el; const calm = matchMedia('(prefers-reduced-motion: reduce)'); this.env.motion = !calm.matches; const r = new WebGLRenderer(); await r.init({ width: Math.max(1, el.clientWidth), height: Math.max(1, el.clientHeight), resolution: Math.min(2, devicePixelRatio || 1), autoDensity: true, antialias: false, backgroundColor: 0x0a0a18, powerPreference: 'high-performance', eventFeatures: { move: false, globalMove: false, click: false, wheel: false }, accessibilityOptions: { activateOnTab: false } });
    if (this.dead) { r.destroy(true); return; }
    this.r = r; const cv = r.canvas; Object.assign(cv.style, { position: 'absolute', inset: '0', width: '100%', height: '100%', display: 'block', touchAction: 'none', outline: 'none' }); if (getComputedStyle(el).position === 'static') el.style.position = 'relative'; el.append(cv);
    this.w = el.clientWidth; this.h = el.clientHeight; this.scaleText(); this.sky_ = new Sky(this.env); this.map = new CountryMap(this.env); this.onto = new Onto(this.env); this.back = new Backdrop(); this.dust = new Dots(420); this.mark = new Dots(2); this.sprinkle();
    this.stage.addChild(this.back.mesh, this.dust.mesh, this.sky_.root, this.onto.root, this.map.root, this.mark.mesh);
    for (const s of this.scenes) { s.cam.resize(this.w, this.h); s.cam.inset(this.pads, true); s.labels.res = r.resolution; }
    this.voice(cv); this.listen(cv, el, calm); this.ready = true; const calls = this.calls; this.calls = []; for (const f of calls) f(); if (!calls.length) this.sky('region', null); this.wake();
  }
  private scaleText() { this.env.em = Math.round(clamp(Math.sqrt(Math.min(this.w, this.h * 1.5) / 1350), 1, 1.2) * 20) / 20; }
  private get scenes() { return [this.sky_, this.map, this.onto] as const; }
  private get now(): Scene { return this.mode === 'sky' ? this.sky_ : this.mode === 'country' ? this.map : this.onto; }
  private do(f: () => void) { if (this.ready) { f(); this.fonts(); this.wake(); } else if (!this.dead) this.calls.push(f); }
  /** 字体按字分片，用到哪些字就先请哪些；到了以后原地重画。没到之前用系统字体 */
  private fonts() {
    const text = [...new Set(this.now.text())].join(''); if (!document.fonts || !text) return; const want = ['16px "LXGW WenKai"', '16px "ZCOOL XiaoWei"'].filter((f) => !document.fonts.check(f, text)); if (!want.length || text === this.asked) return; this.asked = text;
    void Promise.all(want.map((f) => document.fonts.load(f, text).catch(() => []))).then((got) => { if (!this.ready || !got.some((g) => g.length)) return; forgetWidths(); for (const s of this.scenes) s.labels.redraw(); this.wake(); });
  }
  private asked = '';

  /* ── 壳调用的动作 ── */
  sky(by: string, lit: Set<string> | null) { this.do(() => { const from = this.mode; this.mode = 'sky'; this.queue = null; if (from === 'country') this.sky_.back(this.env.motion ? 950 : 0); this.sky_.set(by, lit); this.swap(from); }); }
  country(c: Country) {
    this.do(() => {
      const from = this.mode; if (!this.sky_.spots().some((s) => s.id[0] === 'h')) this.sky_.set('region', null); this.mode = 'country'; if (from === 'country' && this.map.data?.id === c.id) { if (this.map.data !== c) this.map.load(c); return; }
      if (this.map.vis > 0.05 && this.map.data?.id !== c.id && this.env.motion) this.queue = c; else this.enter(c); this.swap(from);
    });
  }
  private enter(c: Country) { this.queue = null; this.map.vis = this.env.motion ? 0 : 1; this.map.load(c); this.sky_.leave(c.id, this.env.motion ? 1050 : 0); this.about(); }
  ontology(focus: string | null) { this.do(() => { const from = this.mode; this.mode = 'onto'; this.queue = null; if (from === 'country') this.sky_.back(0); this.onto.open(focus, from !== 'onto'); this.swap(from); }); }
  private swap(from: Mode) { if (from !== this.mode) { this.over = this.key = null; for (const s of this.scenes) s.hover(null); } this.about(); }
  select(p: Pick) { this.do(() => { for (const s of this.scenes) s.select(p); }); }
  setLang(l: Lang) { if (l === this.env.lang) return; this.env.lang = l; this.do(() => { for (const s of this.scenes) s.relang(); this.about(); }); }
  inset(top: number, right: number, bottom: number, left: number) { this.pads = { top, right, bottom, left }; this.do(() => { for (const s of this.scenes) { s.cam.inset(this.pads, !this.env.motion || s !== this.now); s.refit(); } }); }
  /** 图被别的页面盖住时停下 */
  pause(on: boolean) { if (this.paused === on) return; this.paused = on; if (!on) this.do(() => undefined); }
  destroy() {
    if (this.dead) return; this.dead = true; this.ready = false; cancelAnimationFrame(this.raf); clearTimeout(this.timer); for (const f of this.off) f(); this.off = []; if (!this.r) return;
    for (const s of this.scenes) s.destroy(); this.back?.destroy(); this.dust?.destroy(); this.mark?.destroy(); this.stage.destroy({ children: true }); this.say?.remove(); this.hint?.remove(); this.r.destroy({ removeView: true }); this.r = null; this.el = null;
  }
  /** 走查脚本用：每个点现在在画面的哪里 */
  spots(): Spot[] { return this.ready ? this.now.spots() : []; }

  /* ── 节奏 ── */
  private wake() { this.active = performance.now(); if (!this.raf || this.timer) { clearTimeout(this.timer); this.timer = 0; if (!this.raf) { this.last = performance.now(); this.raf = requestAnimationFrame(this.frame); } } }
  private pace = { tick: 0, best: 99, slow: 0, half: false, until: 0, wait: 4000 };
  /** 屏幕刷新很快而显卡跟不上时，间隔会忽长忽短；这时隔一次画一次，稳在一百帧以上；过一阵再试满帧，还不行就多等一倍 */
  private skip(t: number): boolean {
    const p = this.pace, gap = t - p.tick; p.tick = t; if (gap > 100 || gap < 2) return false; p.best = Math.min(p.best, gap); if (p.half && t > p.until) { p.half = false; p.slow = 0; } if (p.half) return t - this.last < p.best * 1.5;
    p.slow += ((gap > p.best * 1.5 ? 1 : 0) - p.slow) * 0.04; if (p.slow > 0.25 && p.best < 5.2) { p.half = true; p.until = t + p.wait; p.wait *= 2; } return false;
  }
  private frame = (t: number) => {
    this.raf = 0; if (!this.ready || this.lost || this.paused || document.hidden || !this.w || !this.h) return; if (this.skip(t)) { this.raf = requestAnimationFrame(this.frame); return; } const dt = clamp((t - this.last) / 1000, 0, 0.05); this.last = t; const busy = this.update(dt); this.r!.render({ container: this.stage }); if (busy) this.active = Math.max(this.active, t - IDLE + 700); else if (this.mode === 'sky' && t - this.active > 900) this.onto.warm();
    /* 没人动的时候只剩呼吸和漂移，一秒二十几帧就够；要求减少动态的，画完就停 */
    if (t - this.active < IDLE) this.raf = requestAnimationFrame(this.frame); else if (this.env.motion) this.timer = window.setTimeout(() => { this.timer = 0; if (!this.raf) this.raf = requestAnimationFrame(this.frame); }, 34);
  };

  private update(dt: number): boolean {
    let busy = false; const { env, sky_, map, onto } = this; if (env.motion) this.time += dt; const go = (s: Scene, goal: number, up: number, down: number) => { if (s.vis === goal) return; busy = true; s.vis = env.motion ? clamp(s.vis + (goal > s.vis ? dt / up : -dt / down), 0, 1) : goal; };
    go(map, this.mode === 'country' && !this.queue ? 1 : 0, 1.15, this.queue ? 0.35 : 0.85); go(onto, this.mode === 'onto' ? 1 : 0, 0.75, 0.45); if (this.queue && map.vis === 0) this.enter(this.queue);
    sky_.vis = (1 - smooth(0.05, 0.62, map.vis)) * (1 - smooth(0, 0.7, onto.vis)); if (this.mouse && !this.held) this.look();
    const px = 1 / this.r!.resolution, all: [Scene, number][] = [[sky_, sky_.vis], [onto, smooth(0.15, 1, onto.vis)], [map, smooth(0, 0.22, map.vis)]];
    Labels.refill(dt, !env.motion); for (const [s, alpha] of all) {
      s.labels.asleep = s !== this.now;
      if (alpha <= 0.004) { s.root.visible = false; if (s.cam.moving) s.cam.step(dt); continue; } s.root.visible = true; if (s.step(dt)) busy = true;
      const c = s.cam; let k = c.k, ox = c.ox, oy = c.oy; if (s === onto && onto.vis < 1) { const q = lerp(0.84, 1, easeInOut(onto.vis)); k *= q; ox = c.cx + (ox - c.cx) * q; oy = c.cy + (oy - c.cy) * q; }
      /* 中间那颗星一路跟着星空里的同一颗走，两张图才接得上 */
      if (s === map && map.vis < 1) { const g = map.data && sky_.where(map.data.id); if (g) { const e = 1 - smooth(0.8, 1, map.vis); ox += (g.x - c.sx(0)) * e; oy += (g.y - c.sy(0)) * e; } }
      const v: View = { k, ox, oy, size: s.view().size, time: this.time % 3600, alpha, motion: env.motion ? 1 : 0, px }; s.draw(v, this.time); const p = this.pads; if (s.name(dt, { x: p.left, y: p.top, w: this.w - p.left - p.right, h: this.h - p.top - p.bottom }, s === this.now ? alpha : alpha * alpha * alpha)) busy = true;
    }
    /* 远处的星尘和星云只跟着镜头挪一点点，显得远 */
    const c = this.now.cam, gx = clamp(-(c.x - c.bounds.x - c.bounds.w / 2) * c.k * 0.02, -60, 60), gy = clamp(-(c.y - c.bounds.y - c.bounds.h / 2) * c.k * 0.02, -60, 60), f = env.motion ? damp(3.5, dt) : 1; this.drift.x += (gx - this.drift.x) * f; this.drift.y += (gy - this.drift.y) * f; if (Math.abs(gx - this.drift.x) + Math.abs(gy - this.drift.y) > 0.3) busy = true;
    this.back!.view(this.w, this.h, -this.drift.x / 3200, -this.drift.y / 2200); this.dust!.view({ k: 1, ox: this.drift.x, oy: this.drift.y, size: 1, time: this.time % 3600, alpha: 1, motion: env.motion ? 1 : 0, px });
    const key = this.key ? this.now.spots().find((s) => s.id === this.key) : undefined; this.mark!.clear(); if (key) this.mark!.add(key.x, key.y, Math.max(9, key.r) + 7, S.Focus, C.gold, 1, 0); this.mark!.flush({ k: 1, ox: 0, oy: 0, size: 1, time: this.time, alpha: 1, motion: 0, px }); return busy || !!this.held;
  }
  private sprinkle() {
    const d = this.dust!, rand = rng(41), n = clamp(Math.round((this.w * this.h) / 4200), 90, 900); d.clear();
    for (let i = 0; i < n; i++) { const u = rand(), v = rand(), near = Math.exp(-((v - (0.86 - u * 0.62)) ** 2) * 9), b = Math.pow(rand(), 3); if (rand() > 0.35 + near * 0.65) continue; d.add((u * 1.12 - 0.06) * this.w, (v * 1.12 - 0.06) * this.h, 0.45 + b * 0.75, S.Speck, rand() > 0.75 ? C.gold : C.moon, 0.16 + b * 0.5, 0.25, rand()); }
    d.flush({ k: 1, ox: 0, oy: 0, size: 1, time: 0, alpha: 1, motion: 1, px: 1 });
  }

  /* ── 鼠标、触摸 ── */
  private held: { id: string | null; x: number; y: number; px: number; py: number; t: number; how: 'wait' | 'pan' | 'node' | 'pinch' | 'dead'; touch: boolean; vx: number; vy: number; at: number } | null = null; private fingers = new Map<number, { x: number; y: number }>(); private gap = 0; private press = 0; private tap = { t: 0, x: 0, y: 0 };
  private get live() { return this.mode !== 'country' || this.map.vis > 0.85; }
  private look() { const m = this.mouse!, id = this.live ? this.now.hit(m.x, m.y, false) : null; if (id === this.over) return; this.over = id; this.now.hover(id); this.r!.canvas.style.cursor = id ? 'pointer' : 'grab'; this.host.onHover(id ? this.now.pick(id) ?? null : null); this.active = performance.now(); }
  private click(id: string | null) { if (!id) { this.host.onPick(null); return; } const p = this.now.pick(id); if (p !== undefined) this.host.onPick(p); }

  private listen(cv: HTMLCanvasElement, el: HTMLElement, calm: MediaQueryList) {
    const on = <T extends EventTarget>(t: T, n: string, f: (e: any) => void, o?: AddEventListenerOptions) => { t.addEventListener(n, f, o); this.off.push(() => t.removeEventListener(n, f, o)); };
    const at = (e: PointerEvent | WheelEvent) => { const b = cv.getBoundingClientRect(); return { x: e.clientX - b.left, y: e.clientY - b.top }; };
    const seize = () => { const h = this.held; if (!h?.id || !this.live) return false; const c = this.now.cam; h.how = 'node'; this.now.grab(h.id, c.ux(h.px), c.uy(h.py)); cv.style.cursor = 'grabbing'; return true; };
    on(cv, 'pointerdown', (e: PointerEvent) => {
      if (e.button > 0) return; const p = at(e); this.fingers.set(e.pointerId, p); try { cv.setPointerCapture(e.pointerId); } catch { /* 合成事件没有真的指针 */ } this.key = null; clearTimeout(this.press); this.now.cam.fling(0, 0);
      if (this.fingers.size === 2) { if (this.held?.how === 'node') this.now.drop(); const [a, b] = [...this.fingers.values()]; this.gap = Math.hypot(a.x - b.x, a.y - b.y); this.held = { id: null, x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, px: (a.x + b.x) / 2, py: (a.y + b.y) / 2, t: e.timeStamp, how: 'pinch', touch: true, vx: 0, vy: 0, at: e.timeStamp }; return; }
      if (this.fingers.size > 2) return; const touch = e.pointerType !== 'mouse', id = this.live ? this.now.hit(p.x, p.y, touch) : null; this.held = { id, x: p.x, y: p.y, px: p.x, py: p.y, t: e.timeStamp, how: 'wait', touch, vx: 0, vy: 0, at: e.timeStamp };
      /* 手指要先按住一会儿才算抓住星星，不然滑动画面老是误抓 */
      if (touch && id) { this.press = window.setTimeout(() => { if (this.held?.how === 'wait' && seize()) { this.now.hover(id); this.wake(); } }, 260); this.now.hover(id); } this.wake();
    });
    on(cv, 'pointermove', (e: PointerEvent) => {
      const p = at(e), h = this.held; this.wake(); if (e.pointerType === 'mouse') this.mouse = p; if (!h || !this.fingers.has(e.pointerId)) return; this.fingers.set(e.pointerId, p); const c = this.now.cam;
      if (h.how === 'pinch') { const [a, b] = [...this.fingers.values()]; if (!b) return; const g = Math.hypot(a.x - b.x, a.y - b.y), mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2; c.pan(mx - h.px, my - h.py); c.zoomAt(mx, my, g / Math.max(1, this.gap)); this.gap = g; h.px = mx; h.py = my; return; }
      if (h.how === 'wait' && Math.hypot(p.x - h.x, p.y - h.y) > (h.touch ? 9 : 4)) { clearTimeout(this.press); if (h.touch || !seize()) { h.how = 'pan'; if (h.touch) this.now.hover(null); cv.style.cursor = 'grabbing'; } }
      const dt = Math.max(1, e.timeStamp - h.at); if (h.how === 'pan') { c.pan(p.x - h.px, p.y - h.py); const q = Math.min(1, dt / 40); h.vx = lerp(h.vx, ((p.x - h.px) / dt) * 1000, q); h.vy = lerp(h.vy, ((p.y - h.py) / dt) * 1000, q); } else if (h.how === 'node') this.now.move(c.ux(p.x), c.uy(p.y)); if (h.how !== 'wait') { h.px = p.x; h.py = p.y; } h.at = e.timeStamp;
    });
    const up = (e: PointerEvent) => {
      if (!this.fingers.delete(e.pointerId)) return; clearTimeout(this.press); const h = this.held; this.wake(); if (!h) return; if (h.how === 'pinch' && this.fingers.size === 1) { h.how = 'dead'; return; } if (this.fingers.size) return; this.held = null; cv.style.cursor = this.over ? 'pointer' : 'grab';
      if (h.how === 'node') { this.now.drop(); if (h.touch) this.now.hover(null); return; } if (h.how === 'pan') { if (e.timeStamp - h.at < 60 && this.env.motion) this.now.cam.fling(h.vx, h.vy); return; } if (h.how !== 'wait' || e.type === 'pointercancel') return; if (h.touch) this.now.hover(null);
      const twice = e.timeStamp - this.tap.t < 340 && Math.hypot(h.x - this.tap.x, h.y - this.tap.y) < 26; this.tap = { t: twice ? 0 : e.timeStamp, x: h.x, y: h.y }; if (twice && !h.id) { this.now.reset(); return; } this.click(h.id);
    };
    on(cv, 'pointerup', up); on(cv, 'pointercancel', up); on(cv, 'pointerleave', () => { this.mouse = null; if (this.over && !this.held) { this.over = null; this.now.hover(null); this.host.onHover(null); this.wake(); } });
    on(cv, 'wheel', (e: WheelEvent) => { e.preventDefault(); const p = at(e), d = e.deltaY * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 300 : 1); this.now.cam.spin(p.x, p.y, clamp(-d * (e.ctrlKey ? 0.011 : 0.0021), -0.6, 0.6)); this.wake(); }, { passive: false });
    on(cv, 'contextmenu', (e: Event) => { if (this.held?.touch) e.preventDefault(); }); on(cv, 'keydown', (e: KeyboardEvent) => this.type(e)); on(cv, 'blur', () => { if (this.key) { this.key = null; this.now.hover(null); this.wake(); } });
    on(cv, 'webglcontextlost', (e: Event) => { e.preventDefault(); this.lost = true; }); on(cv, 'webglcontextrestored', () => { this.lost = false; window.setTimeout(() => { if (this.dead) return; for (const s of this.scenes) s.labels.reset(); this.sprinkle(); this.wake(); }, 0); });
    on(document, 'visibilitychange', () => { if (!document.hidden) this.wake(); }); on(calm, 'change', () => { this.env.motion = !calm.matches; this.wake(); });
    let wait = 0; const ro = new ResizeObserver(() => { const w = el.clientWidth, h = el.clientHeight; if (w === this.w && h === this.h) return; this.w = w; this.h = h; if (!w || !h || !this.r) return; this.r.resize(w, h, Math.min(2, devicePixelRatio || 1)); this.pace = { tick: 0, best: 99, slow: 0, half: false, until: 0, wait: 4000 }; this.scaleText(); for (const s of this.scenes) s.cam.resize(w, h); this.sprinkle(); clearTimeout(wait); wait = window.setTimeout(() => { if (!this.ready) return; for (const s of this.scenes) s.refit(); this.wake(); }, 90); this.wake(); }); ro.observe(el); this.off.push(() => { ro.disconnect(); clearTimeout(wait); clearTimeout(this.press); });
  }

  /* ── 键盘和读屏 ── */
  private voice(cv: HTMLCanvasElement) {
    cv.tabIndex = 0; cv.setAttribute('role', 'application'); const hide = 'position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap'; this.say = document.createElement('div'); this.say.setAttribute('aria-live', 'polite'); this.say.style.cssText = hide; this.hint = document.createElement('div'); this.hint.id = 'graph-hint'; this.hint.style.cssText = hide; cv.setAttribute('aria-describedby', 'graph-hint'); this.el!.append(this.hint, this.say);
  }
  private about() { if (!this.r) return; const s = this.now.about(), cut = s.search(/。|\. /) + 1; this.r.canvas.setAttribute('aria-label', cut > 0 ? s.slice(0, cut) : s); if (this.hint) this.hint.textContent = cut > 0 ? s.slice(cut).trim() : ''; }
  private type(e: KeyboardEvent) {
    const way = { ArrowRight: [1, 0], ArrowLeft: [-1, 0], ArrowDown: [0, 1], ArrowUp: [0, -1] }[e.key], s = this.now, c = s.cam, ms = this.env.motion ? 260 : 0; if (e.altKey || e.ctrlKey || e.metaKey) return;
    if (way) {
      const spots = s.spots(), cur = spots.find((q) => q.id === this.key), x0 = cur?.x ?? c.cx, y0 = cur?.y ?? c.cy; let best: Spot | null = null, low = Infinity;
      for (const q of spots) { if (q === cur) continue; const dx = q.x - x0, dy = q.y - y0, along = dx * way[0] + dy * way[1], side = Math.abs(dx * way[1] - dy * way[0]); if (cur && along <= 2) continue; const cost = cur ? along + side * 2.4 : Math.hypot(dx, dy); if (cost < low && (!cur || side < along * 2.2 + 8)) { low = cost; best = q; } }
      if (best) { this.key = best.id; s.hover(best.id); if (this.say) this.say.textContent = s.tell(best.id); const r = c.room, l = c.cx - r.w / 2, t = c.cy - r.h / 2, m = 46; if (best.x < l + m || best.x > l + r.w - m || best.y < t + m || best.y > t + r.h - m) { c.to(c.ux(best.x), c.uy(best.y), c.k, ms); c.touched = true; } }
    } else if (e.key === 'Enter' || e.key === ' ') { if (this.key) this.click(this.key); } else if (e.key === 'Escape') { this.key = null; s.hover(null); this.host.onPick(null); } else if (e.key === '+' || e.key === '=') { c.stop(); c.spin(c.cx, c.cy, 0.35); } else if (e.key === '-' || e.key === '_') { c.stop(); c.spin(c.cx, c.cy, -0.35); } else if (e.key === '0' || e.key === 'Home') s.reset(); else return;
    e.preventDefault(); this.wake();
  }
}

export function createGraph(model: Model, index: Index, host: GraphHost, lang: Lang): GraphView { return new Graph(model, index, host, lang); }
