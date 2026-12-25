/* 名字。每个名字只画一次贴图，之后只挪位置、调深浅；每隔一会儿重新排一次谁能露出来。 */
import { Container, Text, type TextStyleOptions } from 'pixi.js';
import { BODY, clamp, damp, INK, TITLE, type Box } from './base';

export interface Label {
  id: string; text: string; size: number; title?: boolean; color?: string;
  /** 越大越先占位置；小于 0 就不露出来 */
  prio: number; alpha: number;
  /** 屏幕上的点和它的半径 */
  x: number; y: number; r: number;
  /** 只许放在这几个方向；默认下、上、右、左 */
  sides?: string; align?: 'left' | 'right'; force?: boolean; /** 要等这个名字先露出来，自己才露 */ needs?: string;
}
/** key 是已经画好的，goal 是想要的；两样不同就等着补画 */
interface Live { text: Text | null; key: string; goal: string; label: Label; old: boolean; a: number; want: number; side: string; dx: number; dy: number; seen: number; w: number; h: number; peak: number }

/* 字宽按 100 像素量一次，别的字号按比例算。汉字和全角标点在这两种字体里都正好一个字宽，不用量 */
const EM = 100, widths = new Map<string, number>(), rulers = [BODY, TITLE].map((f) => { const g = document.createElement('canvas').getContext('2d')!; g.font = `${EM}px ${f}`; return g; });
export const measure = (s: string, size: number, title = false) => {
  const all = (title ? 'T' : 'B') + s, had = widths.get(all); if (had !== undefined) return (had * size) / EM;
  let most = 0; for (const line of s.split('\n')) { let w = 0; for (const p of line.match(/[\u3000-\u303f\u3400-\u9fff\uff00-\uff60]+|[ -\u024f’]+|./gsu) ?? []) { if (p >= '\u3000' && p < '\uff61') { w += p.length * EM; continue; } const k = (title ? 't' : 'b') + p; let one = widths.get(k); if (one === undefined) { one = rulers[+title].measureText(p).width; widths.set(k, one); } w += one; } most = Math.max(most, w); }
  widths.set(all, most); return (most * size) / EM;
};
/* 字体到了以后，Pixi 自己记住的字宽也要作废：换一个等价的字体串，它就会重新量 */
let era = 0; export const forgetWidths = () => { widths.clear(); folded.clear(); era++; [BODY, TITLE].forEach((f, i) => { rulers[i].font = '1px serif'; rulers[i].font = `${EM}px ${f}`; }); };

/** 太长的名字折成两三行，每行尽量一样长；英文按词折 */
const folded = new Map<string, string>();
export function wrap(s: string, max: number, size: number): string { const k = `${max}|${size}|${s}`; let r = folded.get(k); if (r === undefined) folded.set(k, (r = fold(s, max, size))); return r; }
function fold(s: string, max: number, size: number): string {
  const all = measure(s, size); if (all <= max) return s; const latin = !/[\u3400-\u9fff]/.test(s), parts = latin ? s.split(' ') : s.match(/[A-Za-z0-9.’'-]+|./gu) ?? [s], join = latin ? ' ' : '', least = Math.ceil(all / max);
  /* 有逗号或括号的先在那里断开，免得把一个词劈成两半 */
  if (!latin && least === 2) { let best = '', low = max + size * 1.5; for (let i = 2; i < s.length - 1; i++) if (/[，、：；]/.test(s[i - 1]) || s[i] === '（') { const w = Math.max(measure(s.slice(0, i), size), measure(s.slice(i), size)); if (w < low) { low = w; best = s.slice(0, i) + '\n' + s.slice(i); } } if (best) return best; }
  const fill = (limit: number) => { const out: string[] = []; let line = ''; for (const p of parts) { const next = line ? line + join + p : p; if (line && measure(next, size) > limit && !/^[）)」”、，：]/.test(p)) { out.push(line); line = p; } else line = next; } if (line) out.push(line); return out; };
  for (let rows = least; rows <= least + 1; rows++) for (let limit = all / rows; limit <= max + size; limit += size / 3) { const out = fill(limit); if (out.length <= rows) return out.join('\n'); } return fill(max).join('\n');
}

export class Labels {
  readonly root = new Container(); private live = new Map<string, Live>(); private spare = new Map<string, Text>(); private grid = new Map<number, Box[]>(); private names = new Map<number, Box[]>(); private view: Box = { x: 0, y: 0, w: 0, h: 0 }; private tick = 0; res = 1; /** 不在台上的图不补画名字 */ asleep = false;
  /** 这一帧还能画几张新名字，三张图共用 */
  private static quota = 0; static refill(dt: number, quick: boolean) { Labels.quota = quick ? 999 : Math.min(4, Labels.quota + dt * 230); }
  constructor() { this.root.eventMode = 'none'; this.root.interactiveChildren = false; }

  private cells(b: Box, f: (k: number) => boolean): boolean { for (let i = Math.floor(b.x / 90); i <= Math.floor((b.x + b.w) / 90); i++) for (let j = Math.floor(b.y / 40); j <= Math.floor((b.y + b.h) / 40); j++) if (f(i * 4096 + j)) return true; return false; }
  private hits(g: Map<number, Box[]>, b: Box) { return this.cells(b, (k) => (g.get(k) ?? []).some((o) => b.x < o.x + o.w && b.x + b.w > o.x && b.y < o.y + o.h && b.y + b.h > o.y)); }
  private take(g: Map<number, Box[]>, b: Box) { this.cells(b, (k) => { const l = g.get(k); if (l) l.push(b); else g.set(k, [b]); return false; }); }

  /** 重新排：谁露、放哪边。solid 是图上的点。名字之间绝不相压，也不出 view；放不下的就不露 */
  place(list: Label[], view: Box, solid: Box[], most = 400) {
    this.tick++; this.view = view; this.grid.clear(); this.names.clear(); for (const b of solid) this.take(this.grid, b); let n = 0;
    const order = list.filter((l) => l.prio >= 0 && l.x > view.x - 60 && l.x < view.x + view.w + 60 && l.y > view.y - 40 && l.y < view.y + view.h + 40).sort((a, b) => b.prio - a.prio);
    for (const l of order) {
      if (n >= most) break; if (l.needs && this.live.get(l.needs)?.seen !== this.tick) continue; const w = measure(l.text, l.size, l.title), rows = l.text.split('\n').length, h = rows * l.size * 1.24, old = this.live.get(l.id), sides = l.sides ?? 'btrl';
      const tryAt = (s: string): [number, number] => (s === 'b' ? [-w / 2, l.r + 3] : s === 't' ? [-w / 2, -l.r - 3 - h] : s === 'r' ? [l.r + 5, -h / 2] : s === 'l' ? [-l.r - 5 - w, -h / 2] : [-w / 2, -h / 2]);
      let at: [number, number] | null = null, side = ''; const seq = old && old.want > 0 && sides.includes(old.side) ? old.side + sides.replace(old.side, '') : sides, x1 = view.x + view.w - w - 4, y1 = view.y + view.h - h - 2;
      /* 先找干净的地方。要紧的名字找不到时，可以压住几个点、往画面里推一推 */
      const here = l.x > view.x && l.x < view.x + view.w && l.y > view.y && l.y < view.y + view.h;
      for (const push of (l.force || l.prio >= 900) && here ? [false, true] : [false]) {
        for (const s of seq) { const p = tryAt(s); if (push) { p[0] = clamp(l.x + p[0], view.x + 4, Math.max(view.x + 4, x1)) - l.x; p[1] = clamp(l.y + p[1], view.y + 2, Math.max(view.y + 2, y1)) - l.y; } const b = { x: l.x + p[0] - 2, y: l.y + p[1], w: w + 4, h }; if (!push && (b.x < view.x + 2 || b.x + b.w > view.x + view.w - 2 || b.y < view.y + 2 || b.y + b.h > view.y + view.h - 2)) continue; if (this.hits(this.names, b) || (!push && this.hits(this.grid, b))) continue; at = p; side = s; this.take(this.names, b); break; }
        if (at) break;
      }
      if (!at) continue; n++; this.show(l, side, at[0] + w / 2, at[1] + h / 2, w, h);
    }
    for (const v of this.live.values()) if (v.seen !== this.tick) v.want = 0;
  }
  private show(l: Label, side: string, dx: number, dy: number, w: number, h: number) {
    const goal = `${l.title ? 't' : 'b'}|${l.size}|${l.color ?? INK}|${l.align ?? ''}|${l.text}`; let v = this.live.get(l.id);
    if (!v) { v = { text: null, key: '', goal, label: l, old: false, a: 0, want: 0, side, dx, dy, seen: 0, w, h, peak: 1 }; this.live.set(l.id, v); } v.goal = goal; v.label = l;
    if (v.a < 0.05 || v.side !== side) { v.a *= 0.4; v.dx = dx; v.dy = dy; } else { v.dx = dx; v.dy = dy; }
    v.side = side; v.want = l.alpha; v.seen = this.tick; v.w = w; v.h = h;
  }
  /** 画一张要一两毫秒，一下子画上百张会卡住，所以每帧只补几张。返回画没画成 */
  private make(v: Live): boolean {
    let t = v.old ? undefined : this.spare.get(v.goal); if (t) this.spare.delete(v.goal); else { if (Labels.quota < 1 || this.asleep) return false; Labels.quota--; t = new Text({ text: v.label.text, resolution: this.res, style: this.style(v.label) }); }
    t.anchor.set(0.5); t.alpha = v.a; this.root.addChild(t); if (v.text) this.retire(v); v.text = t; v.key = v.goal; v.old = false; return true;
  }
  private style(l: Pick<Label, 'title' | 'size' | 'color' | 'align'>): TextStyleOptions { return { fontFamily: `${l.title ? TITLE : BODY}${era ? `,"e${era}"` : ''}`, fontSize: l.size, fill: l.color ?? INK, align: l.align ?? 'center', lineHeight: l.size * 1.24, stroke: { color: '#0a0917', width: l.title ? 4 : 3.2, join: 'round' }, padding: 4 }; }
  /** 字体晚到：露着的名字一张张换成新的，换好之前旧的还在 */
  redraw() { for (const t of this.spare.values()) t.destroy(); this.spare.clear(); for (const v of this.live.values()) v.old = true; }
  private retire(v: Live) { const t = v.text!; this.root.removeChild(t); if (v.old || this.spare.has(v.key)) { t.destroy(); return; } this.spare.set(v.key, t); if (this.spare.size > 260) { const [k, o] = this.spare.entries().next().value as [string, Text]; this.spare.delete(k); o.destroy(); } }

  /** 每帧：跟着点走，慢慢显、慢慢隐。返回还有没有在变 */
  follow(at: (id: string) => Label | undefined, dt: number, alpha: number, quick = false): boolean {
    let busy = false; const f = quick ? 1 : damp(12, dt); /* 透明的时候也照画，贴图就能提前一张张传给显卡，不会等露面那一刻挤在一起 */ this.root.alpha = clamp(alpha, 0.001, 1);
    for (const [id, v] of this.live) {
      /* 镜头在动时，走到顶栏或抽屉底下的名字先隐去 */
      const l = at(id), y = l ? l.y + v.dy - v.h / 2 : 0, goal = l && y > this.view.y - 5 && y + v.h < this.view.y + this.view.h + 5 ? v.want : 0; if ((v.old || v.key !== v.goal) && goal > 0 && !this.make(v)) { busy ||= !this.asleep; if (!v.text) continue; } if (Math.abs(goal - v.a) > 0.01) { v.a += (goal - v.a) * f; busy = true; } else v.a = goal;
      if (v.a <= 0.012 && goal === 0) { if (v.text) this.retire(v); this.live.delete(id); continue; } if (!v.text) continue;
      v.text.alpha = v.a; if (l) v.text.position.set(Math.round((l.x + v.dx) * this.res) / this.res, Math.round((l.y + v.dy) * this.res) / this.res);
    }
    return busy;
  }
  /** 换字体或换语言后，旧贴图全部作废 */
  reset() { for (const v of this.live.values()) v.text?.destroy(); for (const t of this.spare.values()) t.destroy(); this.live.clear(); this.spare.clear(); this.root.removeChildren(); }
  destroy() { this.reset(); this.root.destroy({ children: true }); }
}
