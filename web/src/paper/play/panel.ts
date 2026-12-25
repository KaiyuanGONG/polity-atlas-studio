/* 讲解栏：宽屏在左边，手机在下面。五种样子：讲解、拉杆的说明、一章、一个机构、一条条文。 */
import { loadLevers } from "../../data/levers";
import { loadIndex } from "../../data/load";
import { h, icon, swap } from "../../ui/dom";
import { write } from "../../ui/route";
import { type Lang } from "../../types";
import { type Play } from "./steps";
import { type LeverSpec, type PaperData, type Told } from "./types";
import { acts, where } from "./acts";
import { type Word, pick, words } from "./words";

export interface PanelState { chapter: string | null; org: string | null; art: { list: string[]; i: number } | null; /** 开着拉杆的说明 */ why?: boolean }
export interface PanelHost { play: Play | null; spec: LeverSpec | null; still(): boolean; go(): void; next(): void; reset(run?: string, go?: boolean): void; openGate(run?: string): void; setChapter(id: string | null): void; setOrg(id: string | null): void; setArt(list: string[], i?: number): void; closeArt(): void; /** 没有这一项，就不摆“这根拉杆讲什么” */ setWhy?(on: boolean): void }
type Kid = Parameters<typeof h>[2];
/** 同一部法、同一条号的并成一组，写成“键+键”。键名里带款号，按键名排就是按款排 */
const group = (d: PaperData, list: string[]) => {
  const M = new Map<string, string[]>(); for (const k of new Set(list)) { const a = d.articles[k]; if (!a) continue; const id = a.law.zh + "|" + a.no.zh; M.set(id, [...(M.get(id) || []), k]); }
  return [...M.values()].map((L) => L.sort((x, y) => x.localeCompare(y, "en", { numeric: true })).join("+"));
};
const parts = (d: PaperData, ks: string) => ks.split("+").filter((k) => d.articles[k]);

export class Panel {
  el: HTMLElement; private say = h("div", { class: "pm-say", "aria-live": "polite" }); private arts = h("div", { class: "pm-arts" }); private hint = h("p", { class: "pm-hint", "aria-live": "polite", hidden: true }); private top = h("div", { class: "pm-top" }, this.say, this.hint, this.arts); private act = h("div", { class: "pm-act" }); private num = h("p", { class: "pm-count", "aria-hidden": "true", hidden: true }, h("b"), h("span")); private numKey = ""; private prog = h("p", { class: "pm-prog", "aria-hidden": "true" }); private more: HTMLElement | null = null; private main = h("div", { class: "pm-main" }); private tabs: HTMLElement; head: HTMLElement;
  private d: PaperData; private lang: Lang; private t: (k: Word, v?: Record<string, string | number>) => string; private x: PanelHost; private key = ""; private actKey = ""; private actSame = ""; private sayKey = ""; private from: string | null = null;
  constructor(d: PaperData, lang: Lang, host: PanelHost) {
    this.d = d; this.lang = lang; this.t = words(lang); this.x = host; const n = pick(d.name, lang);
    this.head = h("header", { class: "pm-head" }, h("a", { class: "pm-back", href: `#/c/${d.id}`, "aria-label": this.t("map") }, icon("back")), h("h1", null, n), d.native !== n ? h("span", { lang: "und" }, d.native) : null, d.draft ? h("span", { class: "pm-draft" }, this.t("draft")) : null);
    this.tabs = h("nav", { class: "pm-tabs", "aria-label": this.t("chapters") }, d.chapters.map((c) => h("button", { type: "button", "data-ch": c.id, "aria-pressed": "false", title: pick(c.name, lang), onclick: () => host.setChapter(c.id) }, pick(c.short, lang))));
    if (host.setWhy && d.lever.why) this.more = h("p", { class: "pm-more" }, h("button", { type: "button", onclick: () => host.setWhy!(true) }, this.t("why")), h("a", { href: write({ view: "compare", id: d.id }) }, this.t("with")));
    this.el = h("section", { class: "pm-panel" }, this.main, this.tabs);
  }
  private b(b: { zh: string; en: string } | undefined) { return pick(b, this.lang); }
  /** 标题按标点断行，一行放不下时也不把词拆开 */
  private lines(s: string): Kid { return this.lang === "en" ? s : s.split(/(?<=[，。；：、」！？])(?![，。；：、」！？])/).map((q) => h("span", { class: "pm-seg" }, this.terms(q).map((w) => h("span", null, w)))); }
  private terms(s: string): string[] {
    const L: string[] = []; if (typeof Intl.Segmenter !== "function") return [s]; const names = Object.values(this.d.nodes).map((n) => n.name.zh).filter((n) => n.length > 2 && s.includes(n)), cut = new Intl.Segmenter("zh", { granularity: "word" }), P = names.length ? s.split(new RegExp(`(${names.join("|")})`)) : [s];
    for (const { segment: w, isWordLike } of P.flatMap((q): { segment: string; isWordLike?: boolean }[] => (names.includes(q) ? [{ segment: q, isWordLike: true }] : [...cut.segment(q)]))) if (L.length && ((!isWordLike && !/[「“（]/.test(w)) || /[「“（ ]$/.test(L[L.length - 1]) || /^[的了们里上下中]$/.test(w))) L[L.length - 1] += w; else L.push(w); return L;
  }
  private btn(text: string, fn: () => void, main = false, more: Record<string, unknown> = {}) { return h("button", { type: "button", class: "btn" + (main ? " main" : ""), onclick: fn, ...more }, text); }
  /** 法名加条号，有短法名就用短的 */
  artName(k: string) { const a = this.d.articles[parts(this.d, k)[0]]; if (!a) return ""; return this.b(a.cite) || `${this.b(a.law)}${this.lang === "en" ? ", " : ""}${this.b(a.no)}`; }
  private artFull(k: string) { const a = this.d.articles[parts(this.d, k)[0]]; return `${this.b(a.law)}${this.lang === "en" ? ", " : ""}${this.b(a.no)}`; }
  /** 按钮上的字：本国宪法只写条号，别的法带上法名。两部法短名一样时（英国两部《王位继承法》）改用全名 */
  private artTag(k: string) { const a = this.d.articles[parts(this.d, k)[0]]; return a.other ? this.artName(k) : this.b(a.no); }
  private chips(list: string[], label = true): Kid { const L = group(this.d, list), S = L.map((k) => this.artTag(k)), T = S.map((x, i) => (S.indexOf(x) === S.lastIndexOf(x) ? x : this.artFull(L[i]))); return L.length ? h("p", { class: "pm-chips" }, label ? h("span", null, this.t("arts")) : null, L.map((k, i) => h("button", { type: "button", class: "chip", "data-art": k, title: this.artName(k), onclick: () => this.x.setArt(L, i) }, T[i]))) : null; }

  render(s: PanelState) {
    const key = JSON.stringify([s.chapter, s.org, s.art, !!s.why]), say = !s.art && !s.org && !s.chapter && !s.why; if (key !== this.key) {
      const had = this.el.contains(document.activeElement) && document.activeElement !== document.body, was = this.key; this.key = key; const shut = this.el.dataset.mode === "why" && say; this.el.dataset.mode = s.art ? "art" : s.why ? "why" : s.org ? "org" : s.chapter ? "chapter" : "say";
      for (const b of this.tabs.children) b.setAttribute("aria-pressed", String(!s.org && (b as HTMLElement).dataset.ch === s.chapter));
      if (s.art) { if (!this.from) this.from = (document.activeElement as HTMLElement)?.dataset?.art || null; this.article(s.art); }
      else if (s.why) this.why(); else if (s.org) this.org(s.org); else if (s.chapter) this.chapter(s.chapter); else { this.sayKey = this.actKey = ""; swap(this.main, this.top, this.prog, this.act, this.more, this.num); }
      this.main.scrollTop = 0; if (say) this.talk(); // 先把按钮摆好，焦点才有地方回
      const back = !s.art && this.from ? this.main.querySelector<HTMLElement>(`[data-art="${this.from}"]`) : null; if (!s.art) this.from = null;
      if (back) back.focus({ preventScroll: true }); else if (had && shut) this.more?.querySelector("button")?.focus({ preventScroll: true }); else if (had && was && !say) this.main.querySelector<HTMLElement>("h2")?.focus({ preventScroll: true });
    }
    if (say) this.talk();
  }

  /** 讲解：跟着拉杆换 */
  private talk() {
    const p = this.x.play, d = this.d; if (!p) { if (!this.sayKey) { this.sayKey = "none"; swap(this.say, h("h2", null, this.b(d.name))); swap(this.act, h("a", { class: "btn", href: `#/c/${d.id}` }, this.t("map"))); } return; }
    const n = p.now(), k = d.script[n.say] ? n.say : "ready", q = d.script[k];
    if (k !== this.sayKey) { this.sayKey = k; swap(this.say, h("h2", { tabindex: "-1" }, this.lines(this.b(q?.t))), q && this.b(q.s) ? h("p", null, this.b(q.s)) : null); swap(this.arts, this.chips(q?.arts || [])); this.main.scrollTop = 0; }
    const c = p.count((x) => d.figures[x] || (d as unknown as Record<string, number>)[x] || 0), nk = c ? c.join() : ""; if (nk !== this.numKey) { this.numKey = nk; this.num.hidden = !c; if (c) { this.num.children[0].textContent = String(c[0]); this.num.children[1].textContent = "/ " + c[1]; this.num.classList.toggle("hot", c[2]); } }
    const { L, i, playing } = where(p), dots = L.map((v) => (v >= 1 ? "2" : v > 0 ? "1" : "0")).join("");
    const g = p.gates[p.jam], key = [p.run, p.jam, p.done, playing, p.latched, this.x.still(), dots].join();
    /* 关开了又停着，要人接着拉。placed 和 fail 那两段自己会说 */
    const keep = !g && !playing && !p.done && !this.x.still() && p.rest > 0.004 && n.say !== "placed" && n.say !== "fail" ? this.b(d.ui?.keep) : ""; if (keep !== this.hint.textContent) { this.hint.textContent = keep; this.hint.hidden = !keep; }
    if (key === this.actKey) return; this.actKey = key;
    swap(this.prog, L.map((_, j) => h("i", { "data-s": dots[j] })), h("span", null, i ? this.t("step", { i, n: L.length }) : "")); this.prog.hidden = !i;
    const A: HTMLElement[] = acts(this.x, this.lang, i, playing).map((a) => this.btn(a.text, a.fn, a.main)), focus = this.act.contains(document.activeElement); if (p.done) A.push(h("a", { class: "btn", href: `#/c/${d.id}` }, this.t("map")));
    /* 字一样、做的事不一样的也要换：关上的“下一步”和平常的“下一步” */ const same = [p.run, p.jam, ...A.map((e) => e.className + e.textContent)].join("|"); if (same === this.actSame && this.act.childElementCount) return; this.actSame = same;
    swap(this.act, A); if (focus) this.act.querySelector<HTMLElement>("button,a")?.focus({ preventScroll: true });
  }

  /** 拉杆的说明：两个问题、这一国各归在哪一种、根据哪条规则、还有几国和它一样 */
  private why() {
    const d = this.d, w = d.lever.why!, from = this.from, body = h("div", { class: "pm-why" }, h("p", { class: "pm-ask", role: "status" }, this.t("load"))), told = (x: Told | undefined): Kid => (x ? [h("p", null, this.b(x.t)), this.chips(x.arts, false)] : null);
    swap(this.main, this.back(this.t("back"), () => this.x.setWhy!(false)), h("h2", { tabindex: "-1" }, this.t("why")), h("p", { class: "pm-line" }, this.t("whySame")), body);
    Promise.all([loadLevers(), loadIndex()]).then(([L, index]) => {
      const me = L.of[d.id], same = L.same.find((s) => s.ids.includes(d.id)); if (!me || !same) throw new Error(`${d.id} 没有拉杆分型`);
      const rest = same.ids.filter((c) => c !== d.id), names = rest.map((c) => this.b(index.countries.find((q) => q.id === c))).sort((a, b) => a.localeCompare(b, this.lang === "zh" ? "zh-Hans-CN" : "en")), x = names.join(this.lang === "zh" ? "、" : ", "), n = rest.length;
      const kind = (k: "up" | "down", head: "whyIn" | "whyOut"): Kid => { const one = L[k].find((q) => q.id === me[k]); return h("li", null, h("h3", null, this.t(head)), h("p", { class: "pm-kind" }, this.b(one)), told(w[k])); };
      swap(body, h("p", null, this.b(me.who)), w.say ? [told(w.say), h("p", { class: "pm-ask pm-rest" }, this.t("whyRest"))] : null, h("ul", { class: "pm-rows" }, kind("up", "whyIn"), kind("down", "whyOut")),
        h("p", null, n > 8 ? this.t("whyMore", { n }) : n > 1 ? this.t("whyFew", { n, x }) : n ? this.t("whyOne", { x }) : this.t("whyNone")), n ? h("p", null, h("a", { class: "btn", href: write({ view: "sky", ...same.sky }) }, this.t("whySky"))) : null);
      if (from) this.main.querySelector<HTMLElement>(`[data-art="${from}"]`)?.focus();
    }).catch((e: unknown) => { console.warn(e); swap(body, h("p", null, this.t("whyFail")), this.btn(this.t("retry"), () => this.why())); });
  }
  private back(text: string, fn: () => void) { return h("button", { type: "button", class: "pm-up", onclick: fn }, icon("back"), text); }
  private chapter(id: string) {
    const c = this.d.chapters.find((q) => q.id === id)!, notes = this.d.practice.filter((q) => q.ch === id);
    swap(this.main, this.back(this.t("whole"), () => this.x.setChapter(null)), h("h2", { tabindex: "-1" }, this.b(c.name)), h("p", { class: "pm-ask" }, this.b(c.ask)),
      c.rows.length ? h("ul", { class: "pm-rows" }, c.rows.map((r) => h("li", null, h("p", null, this.b(r.t)), r.art ? this.chips([r.art], false) : null))) : h("p", { class: "pm-open" }, h("b", null, this.t("open")), this.t("openSay")),
      notes.length ? [h("h3", null, this.t("practice")), h("ul", { class: "pm-rows note" }, notes.map((q) => h("li", null, h("p", null, this.b(q.t)), q.url ? h("a", { href: q.url, target: "_blank", rel: "noopener" }, this.b(q.src)) : h("small", null, this.b(q.src)))))] : null,
      c.nodes.length ? h("p", { class: "pm-orgs" }, c.nodes.map((n) => this.d.nodes[n] && h("button", { type: "button", class: "btn", onclick: () => this.x.setOrg(n) }, this.b(this.d.nodes[n].name)))) : null);
  }
  private org(id: string) {
    const o = this.d.nodes[id], rs = this.d.relations.filter((r) => r.from === id || r.to === id), name = this.b(o.name), nat = this.b(o.native);
    swap(this.main, this.back(this.t("whole"), () => this.x.setOrg(null)), h("h2", { tabindex: "-1" }, name), nat && nat !== name ? h("p", { class: "pm-ask", lang: "und" }, nat) : null, h("p", { class: "pm-line" }, this.b(o.line)), o.seats ? h("p", { class: "pm-num" }, this.t("seats", { n: o.seats })) : null, this.chips(o.arts),
      rs.length ? [h("h3", null, this.t("relations")), h("ul", { class: "pm-rows" }, rs.map((r) => h("li", null, h("p", null, this.b(r.say)), r.art ? this.chips([r.art], false) : null)))] : null);
  }
  /** 一条条文。同一条里有几款的，依次排下来 */
  private article(q: { list: string[]; i: number }) {
    const ks = parts(this.d, q.list[q.i]), A = ks.map((k) => this.d.articles[k]), a = A[0], many = A.length > 1, zh = this.lang === "zh", dot = zh ? "，" : ", ", L = q.list.length, orig = (x: typeof a) => (x.orig && x.orig !== this.b(x.text) ? x.orig : "");
    const gist = (x: typeof a) => (x.gist && this.b(x.gist) !== this.b(x.title) ? h("p", { class: "pm-gist" }, this.b(x.gist)) : null), note = (x: typeof a) => (orig(x) ? (x.by && !zh ? x.by : this.t("own")) : ""), notes = [...new Set(A.map(note).filter(Boolean))], small = (s: string) => h("p", { class: "pm-small" }, s);
    const body = (x: typeof a, own: boolean): Kid => [h("blockquote", null, this.b(x.text)), own && note(x) ? small(note(x)) : null, orig(x) ? h("details", null, h("summary", null, this.t("orig")), h("blockquote", { lang: "und" }, orig(x))) : null];
    const src = [...new Set(A.map((x) => x.src))].map((k) => this.d.sources[k]).filter(Boolean);
    swap(this.main, h("div", { class: "pm-leaf" }, h("div", { class: "pm-leaf-h" }, this.back(this.t("back"), () => this.x.closeArt()), L > 1 ? h("span", { class: "pm-nav" }, h("button", { type: "button", class: "btn", disabled: q.i ? null : true, onclick: () => this.x.setArt(q.list, q.i - 1) }, this.t("prev")), h("span", null, `${q.i + 1} / ${L}`), h("button", { type: "button", class: "btn", disabled: q.i < L - 1 ? null : true, onclick: () => this.x.setArt(q.list, q.i + 1) }, this.t("nextArt"))) : null),
      many ? [h("h2", { tabindex: "-1" }, this.b(a.no)), h("p", { class: "pm-ask" }, this.b(a.law)), A.map((x) => h("section", { class: "pm-part" }, h("h3", null, this.b(x.title)), this.b(x.para) ? h("p", { class: "pm-ask" }, this.b(x.para)) : null, gist(x), body(x, notes.length > 1))), notes.length === 1 ? small(notes[0]) : null]
        : [h("h2", { tabindex: "-1" }, this.b(a.title)), h("p", { class: "pm-ask" }, this.b(a.law), zh ? " " : ", ", this.b(a.no), this.b(a.para) ? dot + this.b(a.para) : ""), gist(a), body(a, true)],
      src.map((s) => h("p", { class: "pm-small" }, h("a", { href: s.url, target: "_blank", rel: "noopener" }, this.t("src")), h("br"), this.b(s.name), dot, this.b(s.note)))));
  }
  /** 只有字的版本：全部内容排下来 */
  static plain(d: PaperData, lang: Lang, why: string): HTMLElement {
    const t = words(lang), b = (x: { zh: string; en: string } | undefined) => pick(x, lang), art = (ks?: string) => { const A = ks ? parts(d, ks).map((k) => d.articles[k]) : [], a = A[0]; return a ? h("details", null, h("summary", null, `${b(a.law)} ${b(a.no)}`), A.map((x) => h("blockquote", null, b(x.text))), d.sources[a.src] ? h("p", { class: "pm-small" }, h("a", { href: d.sources[a.src].url, target: "_blank", rel: "noopener" }, t("src"))) : null) : null; };
    return h("article", { class: "pm-plain" }, h("a", { class: "pm-up", href: `#/c/${d.id}` }, icon("back"), t("map")), h("h1", null, b(d.name)), h("p", { class: "pm-ask" }, why),
      d.lever.why ? [h("h2", null, t("why")), h("p", null, t("whySame")), [d.lever.why.say, d.lever.why.up, d.lever.why.down].map((w) => w && h("p", null, b(w.t)))] : null,
      Object.keys(d.script).length ? [h("h2", null, b(d.lever.name)), h("ol", null, Object.values(d.script).map((s) => h("li", null, h("b", null, b(s.t)), " ", b(s.s), group(d, s.arts).slice(0, 2).map(art))))] : null,
      d.chapters.map((c) => [h("h2", null, b(c.name)), c.rows.length ? h("ul", null, c.rows.map((r) => h("li", null, b(r.t), art(r.art)))) : h("p", null, t("open"))]));
  }
}
