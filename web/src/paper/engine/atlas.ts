/* 花纹图集：每种花纹只画一次，拼进几页大图。画是分小段做的，不卡住页面。 */
import { type Ink, type Ctx } from "./geom";
import { hash, rng, TAU } from "./math";

export const PAGE = 2048, PAD = 4;
export interface Slot { page: number; x: number; y: number; d: number; w: number; h: number; step: number }
interface Item { ink: Ink; skins: Ink[]; slot: Slot }

/** 纸纹：细颗粒加几根纤维 */
let grainC: HTMLCanvasElement | null = null;
export const grain = () => {
  if (grainC) return grainC;
  const n = 256, c = document.createElement("canvas"); c.width = c.height = n; const x = c.getContext("2d")!, r = rng(256), id = x.createImageData(n, n), d = id.data;
  for (let i = 0; i < d.length; i += 4) { const v = r() + r() - 1; d[i] = d[i + 1] = d[i + 2] = v > 0 ? 255 : 20; d[i + 3] = Math.abs(v) * 26; }
  x.putImageData(id, 0, 0);
  for (let i = 0; i < 60; i++) { const a = r() * n, b = r() * n, t = r() * TAU, l = 5 + r() * 14; x.strokeStyle = r() > 0.5 ? "rgba(255,255,255,.14)" : "rgba(60,40,30,.1)"; x.lineWidth = 0.7; x.beginPath(); x.moveTo(a, b); x.lineTo(a + Math.cos(t) * l, b + Math.sin(t) * l); x.stroke(); }
  return (grainC = c);
};

export class Atlas {
  items = new Map<string, Item>();
  pages = 0;
  density: number;
  /** density：每个纸单位多少像素 */
  constructor(density: number) { this.density = density; }

  want(ink: Ink, skins: Ink[] = []) {
    const key = [ink.key, ...skins.map((s) => s.key)].join("§"); let it = this.items.get(key);
    if (!it) { it = { ink, skins, slot: { page: 0, x: 0, y: 0, d: 0, w: 0, h: 0, step: 0 } }; this.items.set(key, it); }
    return it.slot;
  }

  /** 排版：按高度从大到小一排排放，放不下就开新的一页 */
  pack() {
    const L = [...this.items.values()];
    for (const q of L) {
      const s = q.slot, n = q.skins.length + 1, max = PAGE - PAD * 2 - 12;
      s.d = Math.min(this.density * q.ink.den, max / q.ink.w, max / n / q.ink.h);
      s.w = Math.ceil(q.ink.w * s.d) + PAD * 2; s.h = Math.ceil(q.ink.h * s.d) + PAD * 2; s.step = n > 1 ? s.h : 0;
    }
    L.sort((a, b) => b.slot.h * (b.skins.length + 1) - a.slot.h * (a.skins.length + 1) || b.slot.w - a.slot.w);
    /* 每页最上面留 12 像素空白，没有花纹的面都指到这里 */
    const pages: { y: number; rows: { x: number; y: number; h: number }[] }[] = [];
    for (const q of L) {
      const s = q.slot, H = s.h * (q.skins.length + 1); let done = false;
      for (let i = 0; i < pages.length && !done; i++) {
        const p = pages[i], row = p.rows.filter((r) => r.h >= H && r.x + s.w <= PAGE).sort((a, b) => a.h - b.h)[0];
        if (row && (row.h < H * 1.6 || p.y + H > PAGE)) { s.page = i; s.x = row.x; s.y = row.y; row.x += s.w; done = true; }
        else if (p.y + H <= PAGE) { s.page = i; s.x = 0; s.y = p.y; p.rows.push({ x: s.w, y: p.y, h: H }); p.y += H; done = true; }
      }
      if (!done) { pages.push({ y: 12 + H, rows: [{ x: s.w, y: 12, h: H }] }); s.page = pages.length - 1; s.x = 0; s.y = 12; }
    }
    this.pages = Math.max(1, pages.length);
  }

  /** 一页一页地画。每画完一页交出两张画布：花纹、亮的地方（边长一半）。slice 是每一小段最多占多少毫秒 */
  async paint(give: (page: number, ink: HTMLCanvasElement, lit: HTMLCanvasElement) => void, o: { slice: number; stop: () => boolean; tick?: (done: number) => void }) {
    const mk = (n: number) => { const c = document.createElement("canvas"); c.width = c.height = n; return c; };
    const A = mk(PAGE), B = mk(PAGE / 2), x = A.getContext("2d", { willReadFrequently: true })!, g = B.getContext("2d", { willReadFrequently: true })!;
    const by: Item[][] = Array.from({ length: this.pages }, () => []); for (const q of this.items.values()) by[q.slot.page].push(q);
    let t0 = performance.now(), n = 0; const total = this.items.size;
    for (let p = 0; p < this.pages; p++) {
      x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, PAGE, PAGE); g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, PAGE / 2, PAGE / 2);
      for (const q of by[p]) {
        [q.ink, ...q.skins].forEach((k, i) => paintOne(x, g, k, q.slot, i)); n++;
        if (performance.now() - t0 > o.slice) { o.tick?.(n / total); await pause(); if (o.stop()) return; t0 = performance.now(); }
      }
      give(p, A, B); await pause(); if (o.stop()) return; t0 = performance.now();
    }
    A.width = A.height = B.width = B.height = 0;
  }
}

/* setTimeout 连着叫会被浏览器拖成每次 4 毫秒，用消息通道不会 */
const ch = new MessageChannel(), wait: (() => void)[] = []; ch.port1.onmessage = () => wait.shift()?.();
const pause = () => new Promise<void>((r) => { wait.push(r); ch.port2.postMessage(0); });

const paintOne = (x: Ctx, g: Ctx, k: Ink, s: Slot, i: number) => {
  const r = rng(hash(k.key.slice(k.key.indexOf("|"))) ^ hash(k.paint.name)), X = s.x, Y = s.y + i * s.h;
  x.save(); x.setTransform(1, 0, 0, 1, X + PAD, Y + PAD); x.beginPath(); x.rect(-PAD, -PAD, s.w, s.h); x.clip(); x.scale(s.d, s.d); x.lineJoin = "round";
  x.save(); k.paint(x, k.w, k.h, k.P, r, k.o); x.restore();
  for (const e of k.extra) { x.save(); e.draw(x, r, k.w, k.h); x.restore(); }
  if (k.grain) { x.setTransform(1, 0, 0, 1, X, Y); x.globalAlpha = k.grain; x.fillStyle = x.createPattern(grain(), "repeat")!; x.fillRect(0, 0, s.w, s.h); }
  x.restore();
  if (k.lit.length) {
    g.save(); g.setTransform(s.d / 2, 0, 0, s.d / 2, (X + PAD) / 2, (Y + PAD) / 2);
    for (const l of k.lit) { g.beginPath(); l.P.forEach((p, j) => (j ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1]))); g.closePath(); g.fillStyle = `rgba(255,255,255,${l.k})`; g.fill(); }
    g.restore();
  }
};
