/* 拉杆这时候能怎么动：讲解栏和小纸模下面那一行共用这一份按钮。 */
import { type Bi, type Lang } from "../../types";
import { type PanelHost } from "./panel";
import { type Play } from "./steps";
import { pick, words } from "./words";

export interface Act { text: string; fn: () => void; main: boolean }
/** 走到第几步。L 是每一步走了几成，i 是开始了几步 */
export const where = (p: Play) => {
  const L = [...p.R.steps.filter((s) => s.at).map((s) => p.p(s.id)), ...p.after.map((a) => p.p(a.id))];
  return { L, i: L.filter((v) => v > 0).length, playing: p.auto || p.held || p.opening.some((o, j) => o && p.opened[j] < 1) || (p.latched && !p.done) };
};
export const acts = (x: PanelHost, lang: Lang, i: number, playing: boolean): Act[] => {
  const p = x.play!, g = p.gates[p.jam], t = words(lang), b = (q: Bi | undefined) => pick(q, lang), runs = Object.entries(x.spec!.runs), L: Act[] = [], born = performance.now(), add = (text: string, fn: () => void, main = false) => { L.push({ text, fn, main }); };
  /* 会自己开的关一开，这个按钮就换到了原来那个的位置上；手已经点下去的，不能算成从头再来 */
  const over = () => add(t("reset"), () => { if (performance.now() - born > 600) x.reset(); }), other = (main = false) => { for (const [id, r] of runs) if (id !== p.run && r.name) add(t("other", { x: b(r.name) }), () => x.reset(id, true), main); };
  if (p.done) { add(t("again"), () => x.reset(undefined, true), true); other(); }
  else if (g) {
    if (g.choices) for (const c of g.choices) add(b(c.name), () => x.openGate(c.run), true); else if (g.by === "release") add(b(g.name) || t("letGo"), () => x.openGate(), true); else if (g.by === "never") other(true); else if (g.by !== "wait" || x.still()) add(b(g.name) || t("next"), () => x.openGate(), true);
    over();
  } else if (x.still()) { add(t("next"), () => x.next(), true); if (i) over(); }
  else if (playing) over();
  else { add(t("pull"), () => x.go(), true); if (runs.length > 1 && !i) other(); if (i) over(); }
  return L;
};
