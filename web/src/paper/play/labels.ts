/* 名签：DOM 按钮，跟着模型走，互相让开。放不下的收成一个小点，点了照样能开。 */
import { type Stroke } from "../engine/scene";
import { damp } from "../engine/math";
import { h } from "../../ui/dom";

export interface TagItem { id: string; text: string; kind?: "org" | "lever" | "verb" | "take" | "new"; /** 屏幕上指着哪里 */ to: [number, number]; on?: boolean; faint?: boolean; /** 尽量往这个方向放（离开模型中心） */ away?: [number, number]; near?: boolean }
interface Box { x: number; y: number; w: number; h: number }
interface Tag { el: HTMLElement; w: number; h: number; x: number; y: number; k: number; dot: boolean; text: string; fresh: boolean }
const hit = (a: Box, b: Box, g: number) => Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x) + g) * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y) + g);
/* 候选位置：16 个方向，3 种远近 */
const DIRS = Array.from({ length: 16 }, (_, i) => [Math.cos((i / 16) * Math.PI * 2), Math.sin((i / 16) * Math.PI * 2)] as const);

export class Tags {
  /** 只写名字，不能点（小纸模没有讲解栏可开） */ quiet = false; box: HTMLElement; private map = new Map<string, Tag>(); onpick: (id: string, kind: string) => void = () => {}; onhover: (id: string | null) => void = () => {};
  constructor(box: HTMLElement) { this.box = box; }
  private get(q: TagItem): Tag {
    let t = this.map.get(q.id); if (!t) { const mute = this.quiet && q.kind !== "lever" && q.kind !== "take", el: HTMLElement = h(mute ? "span" : "button", { type: mute ? null : "button", class: `pm-tag ${q.kind || "org"}`, "data-id": q.id }) as HTMLElement; if (!mute) el.onclick = (e) => { e.stopPropagation(); this.onpick(q.id, q.kind || "org"); }; el.onpointerenter = (e) => e.pointerType === "mouse" && this.onhover(q.id); el.onpointerleave = () => this.onhover(null); this.box.append(el); t = { el, w: 0, h: 0, x: 0, y: 0, k: -1, dot: false, text: "", fresh: true }; this.map.set(q.id, t); }
    if (t.text !== q.text) { t.text = q.text; t.el.textContent = q.text; t.w = t.el.offsetWidth; t.h = t.el.offsetHeight; } return t;
  }
  /** 摆好全部名签。返回要画的引线和还在不在动。keep 是要躲开的框（工具条、球） */
  lay(L: TagItem[], o: { W: number; H: number; x0: number; keep: Box[]; dt: number; ink: string; snap: boolean; gap: number }): { strokes: Stroke[]; busy: boolean } {
    const seen = new Set(L.map((q) => q.id)), put: Box[] = [], strokes: Stroke[] = []; let busy = false;
    for (const [id, t] of this.map) if (!seen.has(id)) { t.el.remove(); this.map.delete(id); }
    for (const q of L.slice().sort((a, b) => Number(!!b.on) - Number(!!a.on) || (a.kind === "verb" ? 1 : 0) - (b.kind === "verb" ? 1 : 0) || a.to[1] - b.to[1])) {
      const t = this.get(q), [ax, ay] = q.to; t.el.classList.toggle("on", !!q.on); t.el.classList.toggle("faint", !!q.faint); let best = 1e9, bx = 0, by = 0, bk = 0;
      const off = ax < o.x0 - 30 || ax > o.W + 30 || ay < -30 || ay > o.H + 30, R = q.near ? [0, 16, 34, 58] : [o.gap, o.gap * 1.6, o.gap * 2.5];
      R.forEach((r, ri) => DIRS.forEach(([dx, dy], di) => {
        if (r === 0 && di) return; const k = ri * 16 + di, x = ax + dx * (r + t.w / 2) - t.w / 2, y = ay + dy * (r + t.h / 2) - t.h / 2, b = { x, y, w: t.w, h: t.h };
        let s = r * 0.5 + (k === t.k ? 0 : 14) + (q.away ? (1 - (dx * q.away[0] + dy * q.away[1])) * 16 : 0) + (dy > 0.3 ? 8 : 0);
        s += (Math.max(0, o.x0 + 6 - x) + Math.max(0, x + t.w - o.W + 6) + Math.max(0, 6 - y) + Math.max(0, y + t.h - o.H + 6)) * 12; for (const p of put) s += hit(b, p, 6) * 0.9; for (const p of o.keep) s += hit(b, p, 4) * 0.5;
        for (const p of L) if (p !== q && p.to[0] > x && p.to[0] < x + t.w && p.to[1] > y && p.to[1] < y + t.h) s += 26;
        if (s < best) { best = s; bx = x; by = y; bk = k; }
      }));
      const dot = !q.on && best > 260; t.k = bk; if (off) { t.el.hidden = true; t.fresh = true; continue; } t.el.hidden = false; if (dot !== t.dot) { t.dot = dot; t.el.classList.toggle("dot", dot); }
      if (dot) { bx = ax - t.w / 2; by = ay - t.h / 2; } else put.push({ x: bx, y: by, w: t.w, h: t.h });
      if (o.snap || t.fresh) { t.x = bx - ax; t.y = by - ay; t.fresh = false; } else { const X = bx - ax, Y = by - ay; if (Math.hypot(X - t.x, Y - t.y) > 0.5) { t.x = damp(t.x, X, 14, o.dt); t.y = damp(t.y, Y, 14, o.dt); busy = true; } else { t.x = X; t.y = Y; } }
      const x = Math.round((ax + t.x) * 2) / 2, y = Math.round((ay + t.y) * 2) / 2; t.el.style.transform = `translate(${x}px,${y}px)`;
      if (!dot && !q.near) { const ex = Math.max(x + 6, Math.min(ax, x + t.w - 6)), ey = ay < y ? y : ay > y + t.h ? y + t.h : y + t.h / 2, sx = ey === y + t.h / 2 ? (ax < x ? x : x + t.w) : ex, a = q.faint ? 0.45 : 1; strokes.push({ P: [[sx, ey], [ax, ay]], w: 3, c: "#0B0A12", a: 0.3 * a }, { P: [[sx, ey], [ax, ay]], w: 1.4, c: o.ink, a }, { P: [[ax, ay], [ax + 0.01, ay]], w: 6, c: o.ink, a }); }
    }
    return { strokes, busy };
  }
  /** 字体到了或者换了语言，宽高要重量 */
  remeasure() { for (const t of this.map.values()) t.text = ""; }
  clear() { this.map.clear(); this.box.replaceChildren(); }
}
