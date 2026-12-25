/* 翻开：刀版图从书页上揭起来、折成立体、飞到位；其余零件从台面长出来。总长 2.4 秒。 */
import { type Mat, I, R, S, S3, T, ap, clamp, easeBack, easeIn, easeInOut, inv, invM, lerp, mul, mul2 } from "../engine/math";
import { type Node } from "../engine/scene";
import { type Kit, type Rise, PAGE_Y } from "../kit/kit";
import { type Slots } from "./desk";

export const RISE = 2.4;
/** 没有写时刻的零件，按摆放次序排开；一个零件里的多件，挨着错开一点 */
export const schedule = (k: Kit) => { const G = k.groups; G.forEach((L, g) => L.forEach((r, i) => { if (r.at < 0) r.at = 0.06 + 0.54 * (g / Math.max(1, G.length)) + 0.2 * (i / Math.max(6, L.length)); })); for (const r of k.rises) { if (r.at < 0) r.at = 0.4; if (r.dur < 0) r.dur = r.how === "fold" ? 0.72 : 0.36; r.at = Math.min(r.at * RISE, RISE - r.dur - 0.02); } };
/** 分 n 批立起来，一批一批地等人叫：of 说一个零件在第几批。返回每一批立完的时刻，第一批连同书翻开，和平时一样长 */
export const batches = (k: Kit, n: number, of: (r: Rise) => number): number[] => {
  const B: Rise[][][] = Array.from({ length: n }, () => []); for (const L of k.groups) if (L.length) B[of(L[0])].push(L); let from = 0;
  return B.map((G, b) => { const len = b ? 1 + Math.min(1.4, G.length * 0.08) : RISE, start = from; G.forEach((L, g) => L.forEach((r, i) => { r.at = start + Math.min(len * (0.06 + 0.54 * (g / G.length) + 0.2 * (i / Math.max(6, L.length))), len - r.dur - 0.02); })); return (from += len); });
};
const world = (n: Node | null): Mat => { let m = I(); for (; n; n = n.parent) m = mul2(n.m, m); return m; };
const squash = (t: number) => (t < 0 || t > 0.8 ? 0 : Math.exp(-8 * t) * Math.cos(t * 27) * 0.2);

export const rise = (k: Kit, slots: Slots, disc: Node | null, t: number, full = RISE) => {
  const end = t >= full; if (disc) { const u = end ? 1 : easeBack(inv(0.02, 0.42, t), 1.4); disc.m = T(0, (1 - u) * (PAGE_Y + 0.03), 0); }
  k.rises.forEach((r, i) => { r.node.hidden = false; if (end) { r.node.m = I(); r.fold?.unfold(0); return; } one(r, slots.get(i), t - r.at); });
};
const one = (r: Rise, slot: Mat | undefined, t: number) => {
  const f = inv(0, r.dur, t), c = r.base, n = r.node; if (r.how === "none") return;
  if (r.how === "fold" && slot) {
    const F = world(n.parent), M = r.fold!.M, b = M.f[0].p, q: [number, number, number] = [0, 0, 0]; for (const p of b) for (let e = 0; e < 3; e++) q[e] += p[e] / b.length;
    const u = 1 - easeBack(inv(0, 0.52, f), 1.7), e = easeInOut(inv(0.28, 1, f)), A = ap(slot, q), B = ap(F, q), yaw = (m: Mat) => Math.atan2(m[2], m[0]), size = (m: Mat) => Math.hypot(m[0], m[3], m[6]); let d = yaw(F) - yaw(slot); d -= Math.round(d / (Math.PI * 2)) * Math.PI * 2;
    const h = Math.min(6, Math.hypot(A[0] - B[0], A[2] - B[2]) * 0.26 + 0.4), y = lerp(A[1], B[1], e) + Math.sin(e * Math.PI) * h + Math.sin(inv(0, 0.4, f) * Math.PI) * 0.4, W = mul(T(lerp(A[0], B[0], e), y, lerp(A[2], B[2], e)), R([0, 1, 0], yaw(slot) + d * e), S(lerp(size(slot), size(F), e)), T(-q[0], -q[1], -q[2]));
    r.fold!.unfold(f <= 0 ? 1 : Math.max(-0.06, u)); const z = squash(t - r.dur); n.m = f >= 1 ? (z ? S3(1 + z * 0.4, 1 - z, 1 + z * 0.4, q) : I()) : mul2(invM(F), W); return;
  }
  if (f <= 0) { n.hidden = true; return; }
  if (r.how === "drop") { const z = squash(t - r.dur); n.m = f < 1 ? T(0, 9 * (1 - easeIn(f)), 0) : S3(1 + z * 0.5, 1 - z, 1 + z * 0.5, c); return; }
  const e = easeBack(f, 2); n.m = r.how === "grow" ? S(Math.max(0.01, e), Math.max(0.01, e), c) : S3(1, Math.max(0.01, clamp(e, 0, 1.3)), 1, c);
};
