/* 底下那张账：一步一行，左法右德。数字跟着拉杆数，做完的一边停着等另一边。点一格看那一格的条文。 */
import { h, swap } from "../../ui/dom";
import { type Bi, type Lang } from "../../types";
import { pick } from "../play/words";
import { type CC, type Pull } from "./pull";

export interface Cell { main: Bi; note: Bi; n?: number; arts: string[] }
export interface StepRow { id: "sign" | "wait" | "vote" | "appoint"; title: Bi; counting?: Bi; FR: Cell; DE: Cell }
type Line = Bi & { arts?: string[] };
type Talk = Record<string, { t: Bi | null; s: Bi | null; arts: string[] }>;
export interface CompareData { name: Bi; countries: CC[]; story: string[]; labels: Record<"lever" | "pull" | "wallNow" | "wallNext" | "draft" | "scope" | "appoint" | "appointS" | "remove" | "removeS" | "putback" | "articles", Bi>; steps: StepRow[]; leaves: Record<CC, Line>; seat: Record<"FR" | "FRdone" | "FRstuck" | "DE" | "DEstuck", Line>; stuck: Record<StepRow["id"], { rows: Bi[]; arts: string[] }>; script: Talk; scriptStuck: Talk }

/** 小人：虚线是还没有人，涂满是有了。两国的“下一位”各在哪一步出现，一眼就看得到 */
const FIG: Record<CC, string[]> = { FR: ["appoint"], DE: ["sign", "vote"] };
const man = () => h("svg", { viewBox: "0 0 16 26", class: "cp-man", "aria-hidden": "true", focusable: "false" }, h("path", { d: "M8 1.5a3.4 3.4 0 0 1 2.1 6.1c2.6.5 3.9 2 4.2 5l.4 5.2-2.3.3L12 24.5H4l-.4-6.4-2.3-.3.4-5.2c.3-3 1.6-4.5 4.2-5A3.4 3.4 0 0 1 8 1.5z" }));

interface Box { el: HTMLButtonElement; main: Element; note: Element; bar: HTMLElement; key: string; w: number }
export class Ledger {
  el: HTMLElement; private d: CompareData; private lang: Lang; private cells: Record<CC, Box>[] = []; private rows: HTMLElement[]; private tabs: HTMLButtonElement[]; private leaf: Record<CC, HTMLElement>; private row = -2;
  constructor(d: CompareData, names: Record<CC, string>, lang: Lang, open: (arts: string[], cc: CC, from: HTMLElement) => void) {
    this.d = d; this.lang = lang; const b = (x: Bi | undefined) => pick(x, lang);
    this.leaf = { FR: h("p", { class: "cp-leave off", "data-cc": "FR", "aria-hidden": "true" }, b(d.leaves.FR)), DE: h("p", { class: "cp-leave off", "data-cc": "DE", "aria-hidden": "true" }, b(d.leaves.DE)) };
    this.rows = d.steps.map((s, i) => {
      const cell = (cc: CC) => { const main = h("span", { class: "cp-main" }), note = h("span", { class: "cp-note" }), bar = h("i"), el = h("button", { type: "button", class: "cp-cell", "data-cc": cc }, h("span", { class: "cp-line" }, main, FIG[cc].includes(s.id) ? man() : null, note), h("span", { class: "cp-bar", "aria-hidden": "true" }, bar)) as HTMLButtonElement; el.onclick = () => open(this.arts(cc, i), cc, el); (this.cells[i] ||= {} as Record<CC, Box>)[cc] = { el, main, note, bar, key: "", w: -1 }; return h("div", { role: "cell", class: "cp-td", "data-cc": cc }, s.id === "appoint" ? this.leaf[cc] : null, el); };
      return h("div", { role: "row", class: "cp-row" }, cell("FR"), h("div", { role: "rowheader", class: "cp-step" }, b(s.title)), cell("DE"));
    });
    this.tabs = d.steps.map((s, i) => { const el = h("button", { type: "button", "aria-pressed": "false" }, b(s.title)) as HTMLButtonElement; el.onclick = () => this.show(i); return el; });
    this.el = h("section", { class: "cp-led" }, h("div", { class: "cp-tabs" }, this.tabs), h("p", { class: "cp-scope" }, b(d.labels.scope)), h("div", { role: "table", "aria-label": b(d.name), class: "cp-table" }, h("div", { role: "row", class: "cp-row cp-top" }, h("div", { role: "columnheader", class: "cp-td", "data-cc": "FR" }, h("small", null, b(d.labels.scope)), h("b", null, names.FR)), h("div", { role: "columnheader", class: "cp-step", "aria-label": b(d.name) }), h("div", { role: "columnheader", class: "cp-td", "data-cc": "DE" }, h("b", null, names.DE), h("small", null, b(d.labels.draft)))), this.rows));
  }
  private stuck = false;
  private arts(cc: CC, i: number) { const s = this.d.steps[i]; return cc === "DE" && this.stuck ? this.d.stuck[s.id].arts : s[cc].arts; }
  /** 手机上一次只放得下一步，点步名换 */
  private show(i: number) { this.rows.forEach((r, j) => r.toggleAttribute("data-view", j === i)); this.tabs.forEach((t, j) => t.setAttribute("aria-pressed", String(j === i))); }

  set(p: Pull) {
    const row = p.row, lang = this.lang, part = { FR: p.part("FR"), DE: p.part("DE") }; this.stuck = p.noNext;
    if (row !== this.row) { this.row = row; this.show(Math.max(0, row)); }
    this.d.steps.forEach((s, i) => {
      const r = p.done || i < row ? "past" : i === row ? "now" : "next"; if (this.rows[i].dataset.r !== r) this.rows[i].dataset.r = r; if (this.tabs[i].dataset.r !== r) this.tabs[i].dataset.r = r;
      for (const cc of ["FR", "DE"] as const) {
        const c = this.cells[i][cc], q = part[cc], f = s.id === "appoint" ? (cc === "FR" ? q.fall * 0.5 + q.thread * 0.5 : q.fall * 0.3 + q.thread * 0.7) : q[s.id], halt = cc === "DE" && p.noNext && r !== "next", src = s[cc], run = f > 0 && f < 1;
        const n = src.n === undefined ? "" : run ? Math.floor(src.n * f) : src.n, S = this.d.stuck[s.id].rows, say = halt ? S[0] : run && s.counting ? s.counting : src.main, note = halt ? S[1] : src.note, st = halt ? "halt" : f >= 1 ? "full" : run ? "run" : "idle", fig = s.id === "appoint" ? q.thread >= 1 : s.id === "sign" ? p.plate >= 1 && !p.noNext : q.vote >= 1;
        const key = [st, n, say.zh, fig].join(); if (key !== c.key) { c.key = key; c.el.dataset.s = st; c.el.toggleAttribute("data-fig", fig); swap(c.main, pick(say, lang).replace("{n}", String(n))); swap(c.note, note ? pick(note, lang) : ""); }
        const w = halt ? 0 : Math.round(f * 200) / 200; if (w !== c.w) { c.w = w; c.bar.style.transform = `scaleX(${w})`; }
      }
    });
    const gone = { FR: part.FR.fall >= 1, DE: part.DE.thread >= 1 }; for (const cc of ["FR", "DE"] as const) if (this.leaf[cc].classList.contains("off") === gone[cc]) { this.leaf[cc].classList.toggle("off", !gone[cc]); this.leaf[cc].setAttribute("aria-hidden", String(!gone[cc])); }
  }
}
