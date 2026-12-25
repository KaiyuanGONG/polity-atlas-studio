/* 桌子和摊开的书。刀版图排进书页里，印上刀口的虚线；折起来以后书页上还留着它的轮廓。 */
import { type Paint, box, flatMats, ink, netBox, skin } from "../engine/geom";
import { type Mat, type V2, RY, S, T, ap, mul, rgba, rng } from "../engine/math";
import { type Cam } from "../engine/gl";
import { type Kit, PAGE_Y, TR } from "../kit/kit";
import { INK, PT, dot, fillP, line, pl, ring, speck } from "./ink";

/** 书：左右边、中缝、上下边 */
export const BOOK = { x0: -41.6, x1: 13.6, gut: -14, z0: -32, z1: 13 };
/** 放得下整本书的镜头，翻开时从这里开始 */
export const flatCam = (W: number, H: number): Cam => { const g = BOOK, el = (58 * Math.PI) / 180, s = Math.min(W / 58.5, H / 41.5), zc = (g.z0 + g.z1) / 2; return { el, s, cx: W / 2 - s * g.gut, cy: H / 2 + s * (PAGE_Y * Math.cos(el) - zc * Math.sin(el)) }; };

/** 每一件刀版图躺在书页哪里：矩阵把立体自己的坐标变到桌面坐标 */
export type Slots = Map<number, Mat>;
interface Item { i: number; b: [number, number, number, number] }
/** 最大空矩形法排版：从大到小放，放不下就整体缩一点。不压中缝，不压转盘 */
const pack = (items: Item[]) => {
  const g = BOOK;
  const m = 1.6, R = TR + 0.7, P = [[g.x0 + m, g.z0 + m, g.gut - 1.1, g.z1 - m], [g.gut + 1.1, g.z0 + m, g.x1 - m, -R]];
  const size = (q: Item) => Math.max(q.b[1] - q.b[0], q.b[3] - q.b[2]), ord = items.slice().sort((a, b) => size(b) - size(a)), gap = 0.55;
  for (let sc = 0.86; sc > 0.12; sc *= 0.96) {
    let free = P.map((p) => p.slice()); const out = new Map<number, { x: number; z: number; t: number; sc: number }>(); let ok = true;
    for (const q of ord) {
      const w = (q.b[1] - q.b[0]) * sc + gap, h = (q.b[3] - q.b[2]) * sc + gap; let best: { v: number; x: number; z: number; a: number; b: number; t: number } | null = null;
      for (const r of free) for (const t of [0, 1]) { const a = t ? h : w, b = t ? w : h, fw = r[2] - r[0], fh = r[3] - r[1]; if (a > fw || b > fh) continue; const v = Math.min(fw - a, fh - b); if (!best || v < best.v) best = { v, x: r[0], z: r[1], a, b, t }; }
      if (!best) { ok = false; break; } const u = [best.x, best.z, best.x + best.a, best.z + best.b];
      free = free.flatMap((r) => { if (u[0] >= r[2] || u[2] <= r[0] || u[1] >= r[3] || u[3] <= r[1]) return [r]; const o: number[][] = []; if (u[0] > r[0]) o.push([r[0], r[1], u[0], r[3]]); if (u[2] < r[2]) o.push([u[2], r[1], r[2], r[3]]); if (u[1] > r[1]) o.push([r[0], r[1], r[2], u[1]]); if (u[3] < r[3]) o.push([r[0], u[3], r[2], r[3]]); return o; });
      free = free.filter((a, i) => !free.some((b, j) => i !== j && b[0] <= a[0] && b[1] <= a[1] && b[2] >= a[2] && b[3] >= a[3] && (j < i || b[0] < a[0] || b[1] < a[1] || b[2] > a[2] || b[3] > a[3])));
      const cx = ((q.b[0] + q.b[1]) / 2) * sc, cz = ((q.b[2] + q.b[3]) / 2) * sc, X = best.x + best.a / 2, Z = best.z + best.b / 2; out.set(q.i, best.t ? { x: X - cz, z: Z + cx, t: 1, sc } : { x: X - cx, z: Z - cz, t: 0, sc });
    }
    if (ok) return out;
  }
  return new Map(items.map((q, i) => [q.i, { x: g.x0 + 3 + (i % 9) * 2.6, z: g.z0 + 3 + Math.floor(i / 9) * 2.6, t: 0, sc: 0.12 }]));
};

/** 建桌布、书和书页，返回每件刀版图的位置（按 kit.rises 的序号） */
export const makeDesk = (k: Kit, o: { title: string; sub: string; seed: number; ink?: string; tint?: [string, string, string] }): Slots => {
  const g = BOOK, folds = k.rises.map((r, i) => ({ r, i })).filter((q) => q.r.fold), boxes = folds.map(({ r, i }): Item => ({ i, b: netBox(r.fold!.M) })), at = pack(boxes), slots: Slots = new Map(), cuts: { P: V2[]; fold: boolean }[] = [];
  for (const { r, i } of folds) {
    const M = r.fold!.M, q = at.get(i)!, y0 = M.v.length ? Math.min(...M.f[0].p.map((p) => p[1])) : 0, m = mul(T(q.x, PAGE_Y + 0.045, q.z), q.t ? RY(Math.PI / 2) : RY(0), S(q.sc), T(0, -y0, 0)); slots.set(i, m);
    const ms = flatMats(M); M.f.forEach((f, j) => cuts.push({ P: f.p.map((p): V2 => { const v = ap(m, ap(ms[j], p)); return [v[0], v[2]]; }), fold: false })); M.tabs?.forEach((t) => cuts.push({ P: t.p.map((p): V2 => { const v = ap(m, ap(ms[t.f], p)); return [v[0], v[2]]; }), fold: true }));
  }
  const page = (x0: number, x1: number, left: boolean): Paint => (x, w, h, _P, r) => {
    const R = rng(o.seed + (left ? 7 : 3)); void r;
    for (let i = 0; i < 9; i++) { const a = R() * w, b = R() * h, q = 4 + R() * 9, n = x.createRadialGradient(a, b, 0, a, b, q); n.addColorStop(0, R() < 0.5 ? "rgba(140,112,78,.12)" : "rgba(255,252,240,.3)"); n.addColorStop(1, "rgba(200,190,170,0)"); x.fillStyle = n; x.fillRect(a - q, b - q, q * 2, q * 2); }
    /* 三个角上的圆，和几道大圆弧 */
    const [t0, t1, t2] = o.tint || ["#8FB0C8", "#DD9C86", "#AC9CC6"]; if (left) { dot(x, 6, h - 2, 13.5, t2, 0.34); for (const q of [15.2, 15.7, 18.4]) ring(x, 6, h - 2, q, q > 18 ? 0.045 : 0.07, INK, 0.26); } else { dot(x, w + 0.5, 0, 14, t0, 0.36); dot(x, w + 1, h + 1, 12.5, t1, 0.36); for (const q of [16.4, 16.9, 19.6]) ring(x, w + 0.5, 0, q, q > 19 ? 0.045 : 0.07, INK, 0.26); }
    x.beginPath(); for (let a = left ? w % 1 : 0; a < w; a++) { x.moveTo(a, 0); x.lineTo(a, h); } for (let b = 0; b < h; b++) { x.moveTo(0, b); x.lineTo(w, b); } x.strokeStyle = rgba("#4A5C7A", 0.1); x.lineWidth = 0.035; x.stroke();
    x.save(); x.translate(-x0, -g.z0); x.lineJoin = "round"; for (const c of cuts) { const cx = c.P[0][0]; if (cx < x0 - 1 || cx > x1 + 1) continue; fillP(x, c.P, "#3C465C", 0.045); x.setLineDash([0.24, 0.17]); pl(x, c.P, 0.045, c.fold ? 0.2 : 0.34, "#303A4E"); } x.setLineDash([]);
    ring(x, 0, 0, TR + 0.25, 0.06, INK, 0.5); ring(x, 0, 0, TR + 0.5, 0.03, INK, 0.35); x.restore();
    speck(x, R, w, h, 0.012); const e = 0.7, bw = w - e; pl(x, left ? [[w, e], [e, e], [e, h - e], [w, h - e]] : [[0, e], [bw, e], [bw, h - e], [0, h - e]], 0.07, 0.5, INK, false); pl(x, left ? [[w, e + 0.3], [e + 0.3, e + 0.3], [e + 0.3, h - e - 0.3], [w, h - e - 0.3]] : [[0, e + 0.3], [bw - 0.3, e + 0.3], [bw - 0.3, h - e - 0.3], [0, h - e - 0.3]], 0.03, 0.45, INK, false);
    line(x, left ? o.title : o.sub, left ? 1.6 : w - 1.6, h - 1.5, left ? 1 : 0.8, { align: left ? "left" : "right", c: rgba(o.ink || INK, 0.75) });
    const G = x.createLinearGradient(left ? w : 0, 0, left ? w - 5.7 : 5.7, 0); for (const [p, v] of [[0, 0.72], [0.05, 0.46], [0.16, 0.22], [0.42, 0.07], [1, 0]]) G.addColorStop(p, `rgba(52,36,34,${v * 0.7})`); x.fillStyle = G; x.fillRect(left ? w - 5.7 : 0, 0, 5.7, h);
  };
  const leaf = (x0: number, x1: number, left: boolean) => { const M = box(x0, x1, PAGE_Y - 0.02, PAGE_Y, g.z0, g.z1, "page"); M.f = [ink(M.f[5], page(x0, x1, left), {}, { grain: 0.9 })]; M.ground = true; return M; };
  k.desk.sub("page", leaf(g.x0, g.gut, true), leaf(g.gut, g.x1, false));
  const blk = box(g.x0, g.x1, PAGE_Y - 1.3, PAGE_Y - 0.02, g.z0, g.z1, "block"); [1, 2, 4].forEach((i) => ink(blk.f[i], leaves, {}, { grain: 0.2 })); const cov = box(g.x0 - 0.75, g.x1 + 0.75, PAGE_Y - 1.75, PAGE_Y - 1.3, g.z0 - 0.75, g.z1 + 0.75, "cover"); k.desk.sub("book", blk, skin(cov, PT.bare));
  const t = box(-80, 62, PAGE_Y - 1.78, PAGE_Y - 1.76, -66, 52, "cloth"); t.f = [ink(t.f[5], cloth, {}, { grain: 0 })]; t.ground = true; k.desk.sub("cloth", t); return slots;
};
/* 书口：一页页的细线 */
const leaves: Paint = (x, w, h, _P, r) => { for (let i = 1; i < 14; i++) { const y = (h * i) / 14; x.beginPath(); x.moveTo(0, y); x.lineTo(w, y + (r() - 0.5) * 0.02); x.strokeStyle = rgba(r() < 0.5 ? "#5A4A3C" : "#FFFFFF", 0.3); x.lineWidth = 0.03; x.stroke(); } };
/* 桌布：宽窄条纹和几道褶 */
const cloth: Paint = (x, w, h, _P, r) => {
  for (let i = 0; i < 14; i++) { const X = i * 11.8 + 2; x.fillStyle = "rgba(150,92,120,.16)"; x.fillRect(X, 0, 4, h); x.fillRect(X + 4.8, 0, 0.3, h); x.fillStyle = "rgba(20,8,24,.13)"; x.fillRect(0, X, w, 3); x.fillRect(0, X + 3.7, w, 0.3); }
  for (let i = 0; i < 6; i++) { const a = r() * w, G = x.createLinearGradient(a, 0, a + 22 + r() * 16, 5); G.addColorStop(0, "rgba(20,6,20,0)"); G.addColorStop(0.45, "rgba(20,6,20,.14)"); G.addColorStop(0.6, "rgba(255,225,225,.06)"); G.addColorStop(1, "rgba(255,225,225,0)"); x.fillStyle = G; x.fillRect(0, 0, w, h); }
};
