/* 两根拉杆一起拉。关到时候自己开。上任和上任一起讲，离任和离任一起讲：先讲完上任的停下来等另一张。 */
import type { Player } from '../paper/play/player';

/** 顶住以后停多久再开，每一步平均讲几秒：两边的字都要读得完 */
const READ = 2800, STEP = 2;
/** 上任讲完是在行程的哪里。按资料拼的看“在任”那一步，单独画的看 meet；没有的，整张演完才算 */
const half = (p: Player): number | undefined => p.spec.meet ?? p.play.R.steps.find((s) => (s.say ?? s.id) === 'pause')?.at?.[1];
const gate = (p: Player) => p.play.gates[p.play.jam];
const over = (p: Player): boolean => p.play.done || gate(p)?.by === 'never';
/** 没在动，也不是在等关打开：有人自己动过它了 */
const idle = (p: Player): boolean => { const q = p.play; return !q.auto && !q.latched && q.jam < 0 && !q.opening.some((o, i) => o && q.opened[i]! < 1); };

export class Both {
  on = false; private wait = new Map<Player, ReturnType<typeof setTimeout>>();
  /** two 给出现在的两张；changed 在开始和停下时叫一次 */
  constructor(private two: () => Player[], private changed: () => void) {}
  get done(): boolean { const P = this.two(); return P.length > 0 && P.every(over); }
  /** 按下那个钮。减少动态效果时一次走一步 */
  press(): void {
    const P = this.two(), again = this.on;
    this.stop();
    if (P[0]?.still()) { if (this.done) P.forEach((p) => p.reset()); else for (const p of P) { if (p.play.done) continue; if (p.play.jam >= 0) this.open(p); else p.next(); } this.changed(); return; }
    P.forEach((p) => p.reset());
    if (again) return;
    // 至少有一张要讲两段，才用得着等
    const at = P.map(half), meet = P.length > 1 && at.some((a) => a);
    P.forEach((p, i) => { p.play.slow(STEP); if (meet) p.play.limit = at[i] ?? 2; p.go(); });
    this.on = true; this.changed();
  }
  /** 不再替人开关，也不再互相等；正在演的接着演完 */
  stop(): void {
    this.wait.forEach((t) => clearTimeout(t)); this.wait.clear();
    if (!this.on) return;
    this.on = false;
    for (const p of this.two()) if (p.play.limit < 2) { p.play.limit = 2; p.wake(); }
    this.changed();
  }
  private open(p: Player): void { const g = gate(p); p.openGate(g?.choices && (g.choices.find((c) => c.run === p.play.run) ?? g.choices[0])?.run); }
  /** 哪一张画完一帧都来问一次 */
  beat(): void {
    if (!this.on) return;
    const P = this.two();
    if (P.every(over) || P.some((p) => p.play.held || idle(p))) { this.stop(); return; }
    for (const p of P) {
      const g = gate(p), i = p.play.jam;
      if (!g || g.by === 'never' || ((g.by === 'wait' || g.by === 'release') && !g.choices) || this.wait.has(p)) continue;
      this.wait.set(p, setTimeout(() => { this.wait.delete(p); if (this.on && p.play.jam === i) this.open(p); }, READ));
    }
    if (P.some((p) => p.play.limit < 2) && P.every((p) => over(p) || (p.play.auto && p.play.pull >= p.play.limit))) for (const p of P) { p.play.limit = 2; p.wake(); }
  }
}
