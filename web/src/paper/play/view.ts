/* 镜头：转盘转到哪、拆开几成、放大几成；把模型上的点换算到屏幕上，也反过来问点到了谁。 */
import { type V3, D2R, TAU, ap, clamp, damp, lerp, norm, smooth, spring } from "../engine/math";
import { type Cam } from "../engine/gl";
import { type Node, type Scene } from "../engine/scene";
import { HOME, type Kit, TR } from "../kit/kit";
import { flatCam } from "./desk";

export class View {
  W = 1; H = 1; /** 画布只放模型、字在别处（手机和平板） */ compact = false; rot = HOME; v = 0; to: number | null = null; zoom = 1; zoomTo = 1; ox = 0; oy = 0;
  /** 每一层抬起来几成 */
  lifts: { x: number; v: number }[] = []; split = 0; cam: Cam = { el: 30 * D2R, s: 20, cx: 0, cy: 0 }; kicks: { t: number; a: number }[] = []; 
  size(W: number, H: number, compact: boolean) { this.W = W; this.H = H; this.compact = compact; }
  /** 站好以后的镜头。宽屏把左边三成让给字 */
  home(): Cam { const { W, H } = this, el = 30 * D2R; if (this.compact) { const s = Math.min(W / 25, H / 20.4); return { el, cx: W / 2, cy: H / 2 + 1.75 * s, s }; } return { el, cx: W * 0.655, cy: H * 0.695, s: Math.min(W / 41.5, H / 25.6) }; }

  /** u：0 平躺的书，1 站好。hop 是竖直方向的抖动（像素） */
  frame(u: number, hop: number) {
    const h = this.home(), z = this.zoom, e = this.split; let c: Cam = { el: h.el, s: h.s * lerp(1, 0.78, e) * z, cx: h.cx + this.ox, cy: h.cy + e * this.H * (this.compact ? 0.02 : 0.045) + this.oy };
    if (u < 1) { const f = flatCam(this.W, this.H), v = smooth(u); c = { el: lerp(f.el, c.el, v), s: Math.exp(lerp(Math.log(f.s), Math.log(c.s), v)), cx: lerp(f.cx, c.cx, v), cy: lerp(f.cy, c.cy, v) }; }
    c.cy += hop; this.cam = c;
  }
  /** 惯性、吸附、层的弹簧。返回还在不在动 */
  tick(dt: number, o: { reduced: boolean; hold: boolean; targets: number[] }): boolean {
    let busy = false; const n = o.targets.length; while (this.lifts.length < n) this.lifts.push({ x: 0, v: 0 });
    o.targets.forEach((t, i) => { const s = this.lifts[i]; if (o.reduced) { s.x = t; s.v = 0; return; } if (s.x === t && s.v === 0) return; spring(s, t, 250 * (t > 0.5 ? 1 - (i % 5) * 0.09 : 0.7 + (i % 5) * 0.1), t > s.x ? 18 : 22, dt); if (s.x < 0) { s.x = 0; s.v *= -0.3; } busy = true; });
    const want = Math.max(0, ...o.targets), q = damp(this.split, want, o.reduced ? 1e3 : 9, dt); if (Math.abs(q - want) > 1e-3) busy = true; this.split = Math.abs(q - want) > 1e-3 ? q : want;
    if (this.zoom !== this.zoomTo) { this.zoom = Math.abs(this.zoom - this.zoomTo) < 2e-3 || o.reduced ? this.zoomTo : damp(this.zoom, this.zoomTo, 14, dt); busy = true; } if (this.zoomTo === 1 && (this.ox || this.oy)) { const k = o.reduced ? 0 : Math.exp(-12 * dt); this.ox *= k; this.oy *= k; if (Math.hypot(this.ox, this.oy) < 0.4) this.ox = this.oy = 0; busy = true; }
    if (o.hold) return busy;
    if (this.to !== null) { let d = this.to - this.rot; d -= Math.round(d / TAU) * TAU; this.v = 0; this.rot += o.reduced ? d : d * (1 - Math.exp(-7 * dt)); if (Math.abs(d) < 1e-3) { this.to = null; } return true; }
    if (Math.abs(this.v) > 0.05) { this.rot += this.v * dt; this.v *= Math.exp(-2.6 * dt); return true; } this.v = 0; return busy;
  }
  spin(dx: number, dt: number) { const s = 1 / (TR * this.cam.s * 0.9), d = dx * s; this.rot += d; this.to = null; this.v = dt > 0 ? lerp(this.v, d / Math.max(0.012, dt), 0.4) : 0; }
  turnTo(deg: number) { this.to = HOME + deg * D2R; }
  /** 以屏幕上一点为中心放大 */
  zoomAt(k: number, x: number, y: number) { const z = clamp(this.zoomTo * k, 0.7, 3.2), q = z / this.zoomTo, h = this.home(), cx = h.cx + this.ox, cy = h.cy + this.oy; if (z <= 1.02 && k < 1) { this.zoomTo = Math.abs(z - 1) < 0.05 ? 1 : z; if (z >= 0.98) this.zoomTo = 1; return; } this.ox += (x - cx) * (1 - q); this.oy += (y - cy) * (1 - q); const m = Math.min(this.W, this.H) * 0.5 * z; this.ox = clamp(this.ox, -m, m); this.oy = clamp(this.oy, -m, m); this.zoomTo = z; }

  /** 桌面坐标 → 屏幕像素 */
  px(p: V3): [number, number] { const c = this.cam, a = Math.cos(c.el), b = Math.sin(c.el); return [c.cx + c.s * p[0], c.cy - c.s * (p[1] * a - p[2] * b)]; }
  depth(p: V3) { return p[1] * Math.sin(this.cam.el) + p[2] * Math.cos(this.cam.el); }
  sun(day: number): V3 { const e = lerp(33, 42, day) * D2R, x = lerp(-0.93, -0.88, day), z = lerp(0.36, 0.47, day); return norm([x * Math.cos(e), Math.sin(e), z * Math.cos(e)]); }

  /** 屏幕上这一点最前面的是哪个节点 */
  hit(S: Scene, x: number, y: number): { node: Node; d: number } | null {
    let best: { node: Node; d: number } | null = null;
    for (const n of S.nodes) {
      if (!n.pieces.length || n.hidden) continue;
      for (const { M, only } of n.pieces) { if (M.ground) continue; for (let i = 0; i < M.f.length; i++) { if (only !== undefined && i !== only) continue; const P = M.f[i].p.map((p) => ap(n.w, p)), Q = P.map((p) => this.px(p)); let inside = false; for (let a = 0, b = Q.length - 1; a < Q.length; b = a++) if (Q[a][1] > y !== Q[b][1] > y && x < ((Q[b][0] - Q[a][0]) * (y - Q[a][1])) / (Q[b][1] - Q[a][1]) + Q[a][0]) inside = !inside; if (!inside) continue; let d = 0; for (const p of P) d += this.depth(p) / P.length; if (!best || d > best.d) best = { node: n, d }; } }
    }
    return best;
  }
}
/** 节点算哪个机构：自己没有就看上一级 */
export const ownerOf = (n: Node | null): string | undefined => { for (; n; n = n.parent) if (n.pick) return n.pick; return undefined; };
export const liftAll = (k: Kit, L: { x: number }[]) => k.lifts.forEach((l, i) => { const x = L[i]?.x || 0; l.node.m = [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, l.up * x, 0]; });
