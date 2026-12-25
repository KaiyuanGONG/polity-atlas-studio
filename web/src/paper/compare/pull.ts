/* 一根拉杆带两国：走到哪、两边各做完几成、停在哪里。只管数，不管画面。
   两边走同样的步子：先做完的一边停着，等另一边做完，再一起进下一步。 */
import { clamp, damp, inv, spring } from "../engine/math";

/** 行程上停得住的几处：PLATE 德国的提案要写下一位，SIGNED 签名够了、要等 48 小时，VOTED 票数够了。过了 END 就扣住 */
export const PLATE = 0.04, SIGNED = 0.34, VOTED = 0.96;
/** 该说的说完以后，钟还要走到这里：法国飞起来的纸片这时才都落地，早停了会悬在半空 */
export const LAND_T = 6.1;
const END = 0.985, PLATE_T = 0.9, WAIT_T = 2.4, SIGN_T = 2.4, VOTE_T = 3.2, APPOINT_T = 3;
/** 扣住以后各件事的起止（秒）。法国的“再任命”不在里面，要读者请总统来做 */
const AFTER = { FR: { fall: [0.15, 1.5], letter: [1.6, 3.2] }, DE: { fall: [0.15, 1.5], letter: [1.5, 3], thread: [3, 5.4] } } as const;

export type CC = "FR" | "DE";
export type Say = "ready" | "sign" | "wait" | "vote" | "fail" | "fall" | "letter" | "done" | "appointed";
export interface Part { sign: number; wait: number; vote: number; fall: number; letter: number; thread: number }

export class Pull {
  /** 德国的提案没写下一位 */
  noNext = false;
  pull = 0; arm = { x: 0, v: 0 }; plate = 0; wait = 0; latched = false; T = 0; held = false; failT = 9;
  /** 请总统任命以后过了几秒，-1 是还没请 */
  asked = -1;
  /** 德国顶住、撞上 48 小时以后各过了几秒 */
  jamT = 9; hitT = 9;
  private stop = 0; private to = -1; private want = 0; private clock = false; private block = false;
  private need: Record<CC, { sign: number; vote: number }>;
  constructor(need: Record<CC, { sign: number; vote: number }>) { this.need = need; }

  reset(noNext = this.noNext) { this.noNext = noNext; this.pull = this.plate = this.wait = this.T = this.stop = this.want = 0; this.latched = this.held = this.clock = this.block = false; this.failT = this.jamT = this.hitT = 9; this.asked = this.to = -1; }
  get end() { return this.noNext ? 3.7 : 5.9; }
  get done() { return this.latched && this.T >= this.end; }
  get appointed() { return this.asked >= APPOINT_T; }
  get playing() { return this.latched ? !this.done || (this.asked >= 0 && !this.appointed) : this.held || this.to >= 0 || (this.clock && this.wait < 1); }
  /** 停在半路，可以接着拉 */
  get rest() { return !this.latched && !this.playing && this.stop > 0; }

  /** 手抓住球 */
  grab() { this.block = false; }
  drag(v: number) { if (this.latched) return; this.held = true; this.to = -1; this.want = clamp(v); }
  drop() { if (!this.held) return; this.held = false; if (!this.stop && this.pull > PLATE) this.failT = 0; }
  /** 一直拉到底 */
  go() { if (this.latched) return; this.held = false; this.to = 1; this.failT = 9; }
  /** 只走一步 */
  next(reduced: boolean) {
    this.held = false; this.failT = 9;
    if (this.latched) { if (reduced) { const t = [AFTER.FR.fall[1], AFTER.FR.letter[1], this.end].find((v) => v > this.T + 1e-3); if (t) this.T = t; } return; }
    if (this.stop < SIGNED) this.to = SIGNED; else if (this.wait < 1) this.clock = true; else this.to = this.stop < VOTED ? VOTED : 1;
    if (!reduced) return;
    if (this.clock) this.wait = 1; if (this.to < 0) return;
    this.plate = this.noNext ? 0 : 1; this.pull = this.stop = this.to; this.to = -1; if (this.pull >= END) this.latch(true);
  }
  appoint(reduced: boolean) { if (this.done && this.asked < 0) this.asked = reduced ? APPOINT_T : 0; }
  private latch(reduced: boolean) { this.pull = this.stop = 1; this.latched = true; this.held = false; this.to = -1; this.T = reduced ? AFTER.FR.fall[1] : 0; }

  /** 返回这一帧有没有在动 */
  tick(dt: number, reduced: boolean): boolean {
    this.failT += dt; this.jamT += dt; this.hitT += dt; let busy = this.failT < 3.4 || this.jamT < 0.6 || this.hitT < 0.6;
    if (this.latched) {
      if ((this.T < LAND_T || (this.asked >= 0 && this.asked < APPOINT_T)) && !reduced) { this.T += dt; busy = true; }
      if (this.asked >= 0 && this.asked < APPOINT_T) { this.asked = reduced ? APPOINT_T : this.asked + dt; busy = true; }
    } else {
      const was = this.pull, goal = this.held ? Math.max(this.want, this.stop) : this.to >= 0 ? this.to : this.stop, lim = !this.noNext && this.plate < 1 ? PLATE : this.wait < 1 || this.block ? SIGNED : 1, to = Math.min(goal, lim + (this.held ? Math.min(0.02, Math.max(0, goal - lim) * 0.06) : 0));
      if (this.held) this.pull = reduced ? Math.min(goal, lim) : damp(this.pull, to, 24, dt);
      else if (this.to >= 0) { if (this.pull < to) this.pull = Math.min(to, this.pull + dt * (this.pull < SIGNED ? SIGNED / SIGN_T : (1 - SIGNED) / VOTE_T)); if (this.pull >= this.to) this.to = -1; busy = true; }
      else this.pull = Math.abs(this.pull - to) < 1e-3 ? to : damp(this.pull, to, 9, dt);
      const at = this.pull + 2e-3;
      if (was < PLATE && at >= PLATE && this.noNext) this.jamT = 0;
      if (was < SIGNED && at >= SIGNED && this.wait < 1) this.hitT = 0;
      if (at >= SIGNED) this.stop = Math.max(this.stop, SIGNED); if (at >= VOTED) this.stop = Math.max(this.stop, VOTED);
      /* 德国先把下一位的名牌插上，拉杆才往下走；法国没有这一件，跟着等 */
      if (!this.noNext) { if (at >= PLATE && this.plate < 1 && (this.held || this.to >= 0)) { this.plate = reduced ? 1 : Math.min(1, this.plate + dt / PLATE_T); busy = true; } else if (this.pull < PLATE / 2 && this.plate > 0 && !this.held && this.to < 0) { this.plate = reduced ? 0 : Math.max(0, this.plate - dt * 2.4); busy = true; } }
      if (at >= SIGNED && this.wait < 1 && goal > SIGNED + 5e-3) this.clock = true;
      if (this.clock && this.wait < 1) { this.wait = reduced ? 1 : Math.min(1, this.wait + dt / WAIT_T); if (reduced && this.held) this.block = true; busy = true; }
      if (this.held ? Math.abs(this.pull - to) > 2e-3 : this.pull !== was) busy = true;
      if (this.pull >= END) { this.latch(reduced); busy = true; }
    }
    if (reduced) { this.arm.x = this.pull; this.arm.v = 0; } else spring(this.arm, this.pull, 520, 27, dt);
    return busy || this.arm.x !== this.pull || this.arm.v !== 0;
  }

  /** 这一国每件事做了几成。签名和投票两边一样快，所以人数少的一边先够 */
  part(cc: CC): Part {
    if (cc === "DE" && this.noNext) return { sign: 0, wait: 0, vote: 0, fall: 0, letter: 0, thread: 0 };
    const n = this.need, most = (k: "sign" | "vote") => Math.max(n.FR[k], n.DE[k]) / n[cc][k], a = AFTER[cc], t = (q: readonly [number, number]) => (this.latched ? inv(q[0], q[1], this.T) : 0);
    return { sign: Math.min(1, inv(PLATE + 0.005, SIGNED, this.pull) * most("sign")), wait: this.wait, vote: Math.min(1, inv(SIGNED + 0.02, VOTED, this.pull) * most("vote")), fall: t(a.fall), letter: t(a.letter), thread: cc === "DE" ? t(AFTER.DE.thread) : this.asked < 0 ? 0 : inv(0, APPOINT_T, this.asked) };
  }
  /** 正走到哪一步：0 签名，1 等候，2 表决，3 任命；-1 是还没动 */
  get row() { return this.latched ? 3 : this.pull > SIGNED + 0.02 ? 2 : this.stop >= SIGNED && (this.clock || this.wait >= 1) ? 1 : this.pull > PLATE / 2 || this.to >= 0 ? 0 : -1; }
  get say(): Say {
    if (this.latched) return this.asked >= 0 ? "appointed" : this.done ? "done" : this.T > AFTER.FR.letter[0] ? "letter" : "fall";
    if (this.failT < 3.4) return "fail"; return (["ready", "sign", "wait", "vote"] as const)[this.row + 1];
  }
}
