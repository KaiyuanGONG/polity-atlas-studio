/* 摆位置：先把一簇一簇当成圆排开，再让每个点互相让开。都是一次算完，不在动画里算。 */
import { rng } from './base';

export interface Disc { x: number; y: number; r: number; near?: number[]; pull?: number }

/** 把若干圆排进宽高比为 aspect 的画面里，尽量铺满又不碰。返回最好的那一次是第几种开头，下次可以只试它 */
export function packDiscs(d: Disc[], aspect: number, gap: number, tries: number[]): number {
  const n = d.length; if (!n) return 0; if (n === 1) { d[0].x = d[0].y = 0; return 0; }
  const order = d.map((_, i) => i).sort((a, b) => d[b].r - d[a].r), sum = Math.sqrt(d.reduce((s, c) => s + (c.r + gap) ** 2, 0)), sx = Math.sqrt(aspect), sy = 1 / sx, kx = sy * sy * (aspect > 1 ? 1 : 1.2), ky = sx * sx;
  const R = Float64Array.from(d, (c) => c.r), pull = Float64Array.from(d, (c) => (c.pull ?? 0) * sum), tie: number[] = []; d.forEach((c, i) => c.near?.forEach((j) => tie.push(i, j)));
  const x = new Float64Array(n), y = new Float64Array(n); let best = Infinity, won = 0, X = x.slice(), Y = y.slice();
  for (const t of tries) {
    const rand = rng(97 + t * 131), turn = rand() * 6.283;
    order.forEach((i, m) => { const a = turn + m * 2.39996 + rand() * 0.7, r = sum * Math.sqrt((m + 0.4) / n) * (0.7 + rand() * 0.4); x[i] = Math.cos(a) * r * sx; y[i] = Math.sin(a) * r * sy; });
    for (let s = 0; s < 420; s++) {
      const cool = s < 300 ? 0.045 * (1 - s / 340) : 0.004;
      for (let i = 0; i < n; i++) { x[i] -= x[i] * cool * kx; y[i] += pull[i] * cool - y[i] * cool * ky; }
      for (let k = 0; k < tie.length; k += 2) { const i = tie[k], j = tie[k + 1]; x[i] += (x[j] - x[i]) * cool * 0.35; y[i] += (y[j] - y[i]) * cool * 0.35; }
      for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) { const dx = x[j] - x[i], dy = y[j] - y[i], m = R[i] + R[j] + gap, q = dx * dx + dy * dy; if (q >= m * m) continue; const l = Math.sqrt(q) || 0.01, p = (m - l) / l, a = R[i] * R[i], b = R[j] * R[j], wi = (p * b) / (a + b), wj = p - wi; x[i] -= dx * wi; y[i] -= dy * wi; x[j] += dx * wj; y[j] += dy * wj; }
    }
    let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9, lap = 0; for (let i = 0; i < n; i++) { x0 = Math.min(x0, x[i] - R[i]); x1 = Math.max(x1, x[i] + R[i]); y0 = Math.min(y0, y[i] - R[i]); y1 = Math.max(y1, y[i] + R[i]); for (let j = 0; j < i; j++) lap += Math.max(0, R[i] + R[j] - Math.hypot(x[i] - x[j], y[i] - y[j])); }
    const cost = Math.max((x1 - x0) / aspect, y1 - y0) + lap * 3; if (cost < best) { best = cost; won = t; X = x.map((v) => v - (x0 + x1) / 2); Y = y.map((v) => v - (y0 + y1) / 2); }
  }
  d.forEach((c, i) => { c.x = X[i]; c.y = Y[i]; }); return won;
}

export interface Item { x: number; y: number; hw: number; up: number; down: number; fixed?: boolean; tx: number; ty: number; pull: number }
/** 每个点连名字算一个方块，互相推开；宽的名字也不会压在一起 */
export function relaxBoxes(a: Item[], steps: number, links?: [number, number, number][], outside?: (i: Item) => void): void {
  const n = a.length;
  for (let s = 0; s < steps; s++) {
    const cool = 1 - s / steps;
    for (const p of a) if (!p.fixed) { p.x += (p.tx - p.x) * p.pull * cool; p.y += (p.ty - p.y) * p.pull * cool; }
    if (links) for (const [i, j, want] of links) { const p = a[i], q = a[j], dx = q.x - p.x, dy = q.y - p.y, l = Math.hypot(dx, dy) || 1, f = ((l - want) / l) * 0.02 * cool; if (l < want) continue; if (!p.fixed) { p.x += dx * f; p.y += dy * f; } if (!q.fixed) { q.x -= dx * f; q.y -= dy * f; } }
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
      const p = a[i], q = a[j], ox = p.hw + q.hw - Math.abs(q.x - p.x); if (ox <= 0) continue; const oy = q.y > p.y ? p.down + q.up - (q.y - p.y) : q.down + p.up - (p.y - q.y); if (oy <= 0) continue;
      const wp = p.fixed ? 0 : q.fixed ? 1 : 0.5, wq = q.fixed ? 0 : p.fixed ? 1 : 0.5;
      if (ox < oy) { const g = (q.x >= p.x ? 1 : -1) * ox * 0.55; p.x -= g * wp; q.x += g * wq; } else { const g = (q.y >= p.y ? 1 : -1) * oy * 0.55; p.y -= g * wp; q.y += g * wq; }
    }
    if (outside) for (const p of a) if (!p.fixed) outside(p);
  }
}
