/* 小纸模左上角的国名和下面的一行讲解：讲到哪一步，能点什么。念的稿子和讲解栏是同一份。 */
import { h, icon, swap } from "../../ui/dom";
import { type Lang } from "../../types";
import { acts, where } from "./acts";
import { type PanelHost } from "./panel";
import { type PaperData } from "./types";
import { pick, words } from "./words";

export class Line {
  private say = h("p", { class: "pl-say", "aria-live": "polite" }); private act = h("p", { class: "pl-act" }); el = h("div", { class: "pl" }, this.say, this.act); head: HTMLElement;
  private x: PanelHost; private d: PaperData; private lang: Lang; private key = ""; private same = "";
  /** link：国名点了去看完整的那一张 */
  constructor(d: PaperData, lang: Lang, host: PanelHost, link: boolean) {
    this.d = d; this.lang = lang; this.x = host; const n = pick(d.name, lang), t = words(lang);
    this.head = h("header", { class: "pm-head" }, h("h2", null, link ? h("a", { href: `#/c/${d.id}/paper`, title: t("full") }, n, icon("go"), h("span", { class: "sr" }, t("full"))) : n));
  }
  /** 每一帧叫一次，没变就不动 */
  render() {
    const p = this.x.play!, n = p.now(), q = this.d.script[n.say] || this.d.script.ready, wait = p.auto && p.pull >= p.limit, text = wait ? words(this.lang)(p.pull ? "waitHalf" : "waitStart") : pick(q?.t, this.lang), { i, playing } = where(p); if (this.say.textContent !== text) this.say.textContent = text;
    const key = [p.run, p.jam, p.done, playing, this.x.still(), i > 0].join(); if (key === this.key) return; this.key = key;
    const L = acts(this.x, this.lang, i, playing), same = [p.run, p.jam, ...L.map((a) => a.text)].join("|"); if (same === this.same) return; this.same = same;
    const had = this.act.contains(document.activeElement); swap(this.act, L.map((a) => h("button", { type: "button", class: a.main ? "btn" : "link", onclick: a.fn }, a.text))); if (had) this.act.querySelector("button")?.focus({ preventScroll: true });
  }
}
