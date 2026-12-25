/* 镜头：世界坐标 (x, y) 落在可用画面的正中，k 是倍数。 */
import { clamp, damp, easeInOut, lerp, type Box, type Insets } from './base';

export class Camera {
  x = 0; y = 0; k = 1; w = 1; h = 1; fitK = 1; min = 0.3; max = 12;
  /** 用户自己动过镜头以后，面板开合时就不再替他重新取景 */
  touched = false;
  private pad: Insets = { top: 0, right: 0, bottom: 0, left: 0 }; private goal: Insets = { top: 0, right: 0, bottom: 0, left: 0 };
  private fly: { t: number; ms: number; k0: number; k1: number; tx: number; ty: number; sx0: number; sy0: number; sx1: number; sy1: number; done?: () => void } | null = null;
  private wheel = 0; private wx = 0; private wy = 0; private vx = 0; private vy = 0;
  bounds: Box = { x: -500, y: -400, w: 1000, h: 800 };

  get cx() { return this.pad.left + (this.w - this.pad.left - this.pad.right) / 2; }
  get cy() { return this.pad.top + (this.h - this.pad.top - this.pad.bottom) / 2; }
  get ox() { return this.cx - this.x * this.k; }
  get oy() { return this.cy - this.y * this.k; }
  /** 相对“正好看全”放大了几倍 */
  get zoom() { return this.k / this.fitK; }
  get moving() { return !!this.fly || Math.abs(this.wheel) > 1e-4 || Math.abs(this.vx) + Math.abs(this.vy) > 2 || this.settling; }
  private get settling() { const a = this.pad, b = this.goal; return Math.abs(a.top - b.top) + Math.abs(a.right - b.right) + Math.abs(a.bottom - b.bottom) + Math.abs(a.left - b.left) > 0.5; }
  sx(x: number) { return x * this.k + this.ox; }
  sy(y: number) { return y * this.k + this.oy; }
  ux(px: number) { return (px - this.ox) / this.k; }
  uy(py: number) { return (py - this.oy) / this.k; }
  /** 面板全开好以后还剩多大地方 */
  get room() { const g = this.goal; return { w: Math.max(120, this.w - g.left - g.right), h: Math.max(120, this.h - g.top - g.bottom) }; }

  /** 面板全开好以后，可用画面的正中 */
  get aim() { const g = this.goal; return { x: g.left + (this.w - g.left - g.right) / 2, y: g.top + (this.h - g.top - g.bottom) / 2 }; }

  resize(w: number, h: number) { this.w = w; this.h = h; }
  inset(i: Insets, now: boolean) { this.goal = i; if (now) this.pad = { ...i }; }
  fitting(b: Box, most = 1.6) { const r = this.room; return clamp(Math.min(r.w / b.w, r.h / b.h), 0.05, most); }
  home(now: boolean, ms = 700) { this.fitK = this.fitting(this.bounds); this.min = this.fitK * 0.6; this.max = Math.max(this.fitK * 9, 4); this.touched = false; this.to(this.bounds.x + this.bounds.w / 2, this.bounds.y + this.bounds.h / 2, this.fitK, now ? 0 : ms); }

  to(x: number, y: number, k: number, ms: number, done?: () => void) {
    this.vx = this.vy = this.wheel = 0; k = clamp(k, this.min * 0.5, this.max * 1.5);
    if (ms <= 0) { this.x = x; this.y = y; this.k = k; this.fly = null; done?.(); return; }
    /* 放大时盯着终点，缩小时盯着起点，看起来是朝一个地方飞，不会甩出去再绕回来 */
    const into = k >= this.k, tx = into ? x : this.x, ty = into ? y : this.y;
    this.fly = { t: 0, ms, k0: this.k, k1: k, tx, ty, sx0: (tx - this.x) * this.k, sy0: (ty - this.y) * this.k, sx1: (tx - x) * k, sy1: (ty - y) * k, done };
  }
  stop() { this.fly = null; this.wheel = this.vx = this.vy = 0; }
  zoomAt(px: number, py: number, f: number) { const x = this.ux(px), y = this.uy(py); this.k = clamp(this.k * f, this.min, this.max); this.x = x - (px - this.cx) / this.k; this.y = y - (py - this.cy) / this.k; this.touched = true; this.keep(); }
  /** 滚轮一格一格地来，存起来慢慢放完 */
  spin(px: number, py: number, d: number) { this.fly = null; this.wheel = clamp(this.wheel + d, -1.6, 1.6); this.wx = px; this.wy = py; }
  pan(dx: number, dy: number) { this.fly = null; this.x -= dx / this.k; this.y -= dy / this.k; this.touched = true; this.keep(); }
  fling(vx: number, vy: number) { this.vx = clamp(vx, -3000, 3000); this.vy = clamp(vy, -3000, 3000); }
  private keep() { const b = this.bounds, mx = this.w * 0.35 / this.k, my = this.h * 0.35 / this.k; this.x = clamp(this.x, b.x - mx, b.x + b.w + mx); this.y = clamp(this.y, b.y - my, b.y + b.h + my); }

  step(dt: number) {
    if (this.settling) { const t = damp(11, dt), a = this.pad, b = this.goal; a.top = lerp(a.top, b.top, t); a.right = lerp(a.right, b.right, t); a.bottom = lerp(a.bottom, b.bottom, t); a.left = lerp(a.left, b.left, t); if (!this.settling) this.pad = { ...b }; }
    const f = this.fly;
    if (f) {
      f.t += dt * 1000; const e = easeInOut(Math.min(1, f.t / f.ms)); this.k = Math.exp(lerp(Math.log(f.k0), Math.log(f.k1), e));
      this.x = f.tx - lerp(f.sx0, f.sx1, e) / this.k; this.y = f.ty - lerp(f.sy0, f.sy1, e) / this.k; if (f.t >= f.ms) { this.fly = null; f.done?.(); }
    }
    if (Math.abs(this.wheel) > 1e-4) { const d = this.wheel * damp(16, dt); this.wheel -= d; this.zoomAt(this.wx, this.wy, Math.exp(d)); if (Math.abs(this.wheel) < 1e-3) this.wheel = 0; }
    if (Math.abs(this.vx) + Math.abs(this.vy) > 2) { this.x -= (this.vx * dt) / this.k; this.y -= (this.vy * dt) / this.k; const d = Math.exp(-5.5 * dt); this.vx *= d; this.vy *= d; this.keep(); } else this.vx = this.vy = 0;
  }
}
