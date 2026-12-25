/* 纸模页的入口。外壳按路由载入这个文件，再调 openPaper。
   有 countries/<国家>.ts 的用手工做的，没有的交给 auto.ts 按资料自动拼。 */
import "./play/paper.css";
import { json } from "../data/load";
import { type Lang } from "../types";
import { h, swap } from "../ui/dom";
import { Line } from "./play/line";
import { Panel } from "./play/panel";
import { type Batch, type PaperMounted, Player } from "./play/player";
import { type PaperData, type PaperModel } from "./play/types";
import { pick, words } from "./play/words";

const HAND = import.meta.glob<{ model: PaperModel }>("./countries/*.ts"), AUTO = import.meta.glob<{ autoPaper(id: string): Promise<{ model: PaperModel; data: PaperData } | null> }>("./auto.ts");
const gather = async (id: string): Promise<{ model: PaperModel; data: PaperData } | null> => {
  const own = HAND[`./countries/${id}.ts`]; if (own) { const [m, data] = await Promise.all([own(), json<PaperData>(`../paper/${id}.json`)]); return { model: m.model, data }; }
  const auto = Object.values(AUTO)[0]; return auto ? (await auto()).autoPaper(id) : null;
};

export async function openPaper(el: HTMLElement, id: string, lang: Lang): Promise<PaperMounted> {
  swap(el, h("p", { class: "pm-first", role: "status" }, words(lang)("wait"))); const got = await gather(id); if (!got) throw new Error(`${id} 没有纸模`); el.replaceChildren();
  const plain = (l: Lang) => swap(el, Panel.plain(got.data, l, words(l)("noGl")));
  try { const p = new Player(el, got.model, got.data, lang); p.start().catch((e) => { console.error(e); }); return p; }
  catch (e) { if ((e as Error).message !== "webgl2") throw e; plain(lang); return { destroy: () => el.replaceChildren(), setLang: plain }; }
}
/** 嵌在别的页面里的小纸模。line 是下面那一行讲解，摆在哪里由外面定；画不出立体的，el 里改放文字，player 是空的 */
export interface SmallPaper extends PaperMounted { player: Player | null; line: HTMLElement; /** 摆好了，翻得动了 */ ready: Promise<void> }
export async function openSmall(el: HTMLElement, id: string, lang: Lang, o: { upTo?: number; from?: number; batch?: Batch; link?: boolean; beat?: () => void } = {}): Promise<SmallPaper> {
  const got = await gather(id); if (!got) throw new Error(`${id} 没有纸模`); const box = h("div", { class: "pl-box" });
  const plain = (l: Lang) => swap(el, h("div", { class: "pm-plain" }, h("p", { class: "pm-ask" }, words(l)("noGl")), h("ol", null, Object.values(got.data.script).map((s) => h("li", null, pick(s.t, l))))));
  try {
    const player = new Player(el, got.model, got.data, lang, { upTo: o.upTo, from: o.from, batch: o.batch, side: (host, l) => { const line = new Line(got.data, l, host, !!o.link); swap(box, line.el); return { head: line.head, render: () => { line.render(); o.beat?.(); } }; } });
    return { player, line: box, ready: player.start().then(() => undefined), destroy: () => { player.destroy(); box.remove(); }, setLang: (l) => player.setLang(l) };
  } catch (e) { if ((e as Error).message !== "webgl2") throw e; plain(lang); return { player: null, line: box, ready: Promise.resolve(), destroy: () => el.replaceChildren(), setLang: plain }; }
}
export type { PaperData, PaperModel } from "./play/types";
/* 法德对比，给 #/compare/FR/DE 用 */
export const openCompare = async (el: HTMLElement, lang: Lang): Promise<PaperMounted> => (await import("./compare")).openCompare(el, lang);
