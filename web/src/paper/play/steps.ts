/* 拉杆的步骤机：往下拉，遇到关就顶住，打开以后接着拉，拉到底自动演完剩下的。
   只管数，不管画面；一帧一帧地 tick。 */
import { clamp, damp, inv, spring } from "../engine/math";
import { type After, type Gate, type LeverSpec, type PaperData, type Run, type Step } from "./types";

const END = 0.985;
export class Play {
  run: string;
  pull = 0; T = 0; latched = false; jam = -1; jamT = 0; failT = 9; held = false; auto = false;
  /** 杆子跟着行程走，有一点弹性 */
  arm = { x: 0, v: 0 };
  opened: number[] = []; opening: boolean[] = [];
  /** 自己往下走时走到这里先停住。两张纸模一起演，先到的等另一张；平时不设限 */
  limit = 2; private pace = 1;
  /** 放慢，让每一步平均讲得到 sec 秒；本来就够慢的不动。从头再来时恢复 */
  slow(sec: number) { this.pace = Math.max(1, (this.R.steps.length * sec) / this.dur); }
  /** 减少动态效果时一步一停，停在这里不往回掉 */
  private stay = 0; private resume = false; private want = 0; private spec: LeverSpec; private has: (k: string) => boolean; private dur: number;
  constructor(spec: LeverSpec, data: PaperData) { this.spec = spec; this.run = spec.first || Object.keys(spec.runs)[0]; this.has = (k) => !!data.script[k]; this.dur = spec.dur ?? data.motion.pullDur ?? 4.2; this.clear(); }
  get R(): Run { return this.spec.runs[this.run]; }
  get gates(): Gate[] { return this.R.gates || []; }
  get after(): After[] { return this.R.after || []; }
  get end() { return Math.max(0.4, ...this.after.map((a) => a.to)) + 0.5; }
  get done() { return this.latched && this.T >= this.end; }
  private clear() { this.opened = this.gates.map(() => 0); this.opening = this.gates.map(() => false); }
  /** 从头再来；run 换一条路 */
  reset(run = this.run) { this.run = run; this.limit = 2; this.pace = 1; this.pull = this.T = this.want = this.stay = 0; this.resume = false; this.latched = this.held = this.auto = false; this.jam = -1; this.failT = 9; this.clear(); }

  /** 还没打开的第一道关 */
  private shut() { return this.gates.findIndex((_, i) => this.opened[i] < 1); }
  /** 松手以后退回哪里：打开过的最后一道关 */
  get rest() { let r = this.stay; this.gates.forEach((g, i) => { if (this.opened[i] >= 1) r = Math.max(r, g.at); }); return r; }
  /** 手上的位置 0…1 */
  drag(v: number) { if (this.latched) return; this.held = true; this.resume = false; this.auto = false; this.want = clamp(v); }
  drop() { if (!this.held) return; this.held = false; const g = this.gates[this.jam]; if (g?.by === "release") this.open(this.jam); else if (this.jam < 0 && this.pull > this.rest + 0.04) this.failT = 0; }
  /** 自己往下走，走到下一道关或者底 */
  go() { if (this.latched || this.auto) return; this.held = false; this.auto = true; this.jam = -1; }
  /** 减少动态效果时用：走到下一步的末尾停下 */
  next() {
    if (this.latched) { const L = this.after.map((a) => a.to).filter((t) => t > this.T + 1e-3).sort((a, b) => a - b); this.T = L.length ? L[0] : this.end; return; }
    const i = this.shut(), J = i < 0 ? 1 : this.gates[i].at, L = [...this.R.steps.flatMap((q) => (q.at ? [q.at[1]] : [])), 1].filter((v) => v > this.pull + 1e-3).sort((a, b) => a - b), to = Math.min(J, L[0] ?? 1); this.held = this.auto = false; this.pull = this.stay = to; if (i >= 0 && to >= J) this.hit(i); else this.jam = -1;
  }
  /** 打开一道关。带 run 就换到那条路 */
  open(i = this.shut(), run?: string) {
    const g = this.gates[i]; if (!g || g.by === "never" || this.opening[i] || this.latched) return false;
    if (run && run !== this.run) { const o = this.opened.slice(); this.run = run; this.clear(); this.opened = this.gates.map((_, k) => o[k] || 0); }
    this.opening[i] = true; this.jam = -1; this.failT = 9; if (!this.held) this.want = 0; return true;
  }

  /** 返回这一帧有没有在动 */
  tick(dt: number, reduced: boolean): boolean {
    this.jamT += dt; this.failT += dt; const g0 = this.gates[this.jam];
    /* 自己会开的关：wait 停够了就开；release 是手松开以后开（自动拉的时候停一会儿再开，好让人读完）。
       减少动态效果时都不自己开，讲解栏给按钮，读完再点 */
    if (g0 && !reduced && ((g0.by === "wait" && this.jamT > (g0.wait ?? 0.8)) || (g0.by === "release" && !this.held && this.jamT > (g0.wait ?? 2.2)))) { if (this.held) this.resume = false; this.open(this.jam); }
    let busy = this.failT < 3.3 || (!reduced && !!g0 && (g0.by === "wait" || g0.by === "release"));
    this.opening.forEach((on, i) => { if (on && this.opened[i] < 1) { this.opened[i] = reduced ? 1 : Math.min(1, this.opened[i] + dt / (this.gates[i].dur ?? 0.9)); busy = true; if (this.opened[i] >= 1 && this.resume) { this.resume = false; this.auto = !this.held; } } });
    if (this.latched) { if (this.T < this.end && !reduced) { this.T += dt; busy = true; } }
    else {
      const i = this.shut(), J = i < 0 ? 2 : this.gates[i].at, wait = this.opening[i];
      if (this.auto && !wait) { const to = Math.min(1, J, this.limit); busy = this.pull < to || J <= to; this.pull = reduced ? to : Math.min(to, this.pull + dt / this.dur / this.pace); if (this.pull >= J && J <= 1) { this.auto = false; this.resume = true; this.hit(i); } }
      else if (this.held) { const v = this.want; if (v > J) { const to = J + Math.min(0.03, (v - J) * 0.08); this.pull = damp(this.pull, to, 22, dt); if (this.jam !== i && !wait) this.hit(i); } else { this.pull = reduced ? v : damp(this.pull, v, 26, dt); if (this.jam >= 0 && v < J - 0.03) this.jam = -1; } busy = Math.abs(this.pull - Math.min(v, J)) > 2e-3; }
      else if (!this.auto) { const r = this.jam >= 0 ? this.gates[this.jam].at : wait ? Math.min(this.pull, J) : this.rest; this.pull = Math.abs(this.pull - r) < 1e-3 ? r : damp(this.pull, r, 9, dt); }
      if (this.pull >= END && J > 1) { this.pull = 1; this.latched = true; this.held = this.auto = false; this.T = 0; busy = true; }
    }
    const to = this.latched ? 1 : this.pull; if (reduced) { this.arm.x = to; this.arm.v = 0; } else spring(this.arm, to, 520, 27, dt);
    return busy || this.arm.x !== to || this.arm.v !== 0 || (this.jam >= 0 ? this.jamT < 1.2 || this.pull !== this.gates[this.jam].at : !this.held && !this.latched && !this.auto && this.pull !== this.rest);
  }
  private hit(i: number) { this.jam = i; this.jamT = 0; }

  /** 某一步走了几成 */
  p(id: string): number {
    const s = this.R.steps.find((q) => q.id === id); if (s) { if (this.latched) return 1; const a = s.at; return a ? inv(a[0], a[1], this.pull) : 0; }
    const a = this.after.find((q) => q.id === id); return a && this.latched ? inv(a.from, a.to, this.T) : 0;
  }
  /** 正在数的数：数到几、一共几、红不红 */
  count(of: (k: string) => number): [number, number, boolean] | null {
    if (this.latched || this.jam >= 0) return null; let s: Step | undefined; for (const q of this.R.steps) if (q.at && this.pull > q.at[0] + 1e-4) s = q;
    const n = s?.count ? of(s.count) : 0; return s && n ? [Math.round(this.p(s.id) * n), n, !!s.hot] : null;
  }
  /** 现在讲哪一步：给出讲解的键和亮着的机构 */
  now(): { say: string; focus?: string[] } {
    if (this.latched) { if (this.done) return { say: "done" }; const L = this.after.filter((a) => this.T >= a.from && this.has(a.say || a.id)), a = L[L.length - 1] || this.after[0]; return a ? { say: a.say || a.id, focus: a.focus } : { say: "done" }; }
    if (this.jam >= 0) { const g = this.gates[this.jam]; return { say: g.say || "jam", focus: g.focus }; }
    if (this.failT < 3.3 && this.has("fail")) return { say: "fail" };
    let last = -1; this.opening.forEach((o, i) => { if (o) last = i; });
    if (last >= 0) { const g = this.gates[last], k = g.then ?? "placed"; if (this.pull <= g.at + 0.012 && this.has(k)) return { say: k, focus: g.focus }; }
    let s: Step | undefined; for (const q of this.R.steps) if (q.at && this.pull > q.at[0] + 1e-4 && this.has(q.say || q.id)) s = q;
    return s ? { say: s.say || s.id, focus: s.focus } : { say: "ready", focus: this.pull > 0.004 || this.held ? this.spec.ready : undefined };
  }
}
