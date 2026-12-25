/* 引导页：拿西班牙做例子，从一张平铺的纸走到能拉的纸模。每一步动一下手，纸模就多立起来一批。
   条文、说明、分型都从资料里取，取哪几条见 spain.ts。第几步写在地址里，随时能跳。 */
import './guide.css';
import type { Kind, Levers } from '../data/levers';
import { loadLevers } from '../data/levers';
import { json, loadCountry } from '../data/load';
import type { PaperData, SmallPaper } from '../paper';
import { openSmall } from '../paper';
import { words } from '../paper/play/words';
import type { Bi, Country, Lang } from '../types';
import type { Ctx } from '../ui/ctx';
import { failed, rowOf, waiting } from '../ui/ctx';
import { h, icon, swap } from '../ui/dom';
import { evidence } from '../ui/evidence';
import { write } from '../ui/route';
import type { Word } from '../ui/words';
import { now, order, say, t } from '../ui/words';
import { BATCH, ID, READ, TRY, WHO } from './spain';

type Paper = PaperData & { auto: { signs: Record<'lead' | 'exit', Bi> } };
interface Got { lv: Levers; es: Country; paper: Paper }
const LAST = 6, tag = (s: string): Node[] => [h('span', { class: 'g-tag' }, s + (now() === 'zh' ? '：' : ':')), document.createTextNode(' ')], href = (n: number): string => write({ view: 'guide', sel: n > 1 ? String(n) : '' });
/** 两句话之间：中文不空格 */
const gap = (): string => (now() === 'zh' ? '' : ' ');

class Guide {
  private at = 0; private got: Got | null = null; private gone = false; private paper: SmallPaper | null = null; private moved = false;
  /** 做完的步骤，和每一步里选过、点开过的 */
  private did = new Set<number>(); private who = ''; private read = new Set<string>(); /** 第三、四步里点开过的几种 */ private seen = new Set<string>();
  private h1 = h('h1', { tabindex: -1 }); private what = h('p', { class: 'small' }); private bar = h('ol', { class: 'g-bar' }); private barBox = h('nav', null, this.bar); private text = h('section', { class: 'g-text' }); private stage = h('div', { class: 'paper-stage' }, waiting()); private under = h('div', { class: 'g-under' }); private side = h('section', { class: 'g-side' }, h('div', { class: 'g-box' }, this.stage), this.under);
  private back = h('div', { class: 'g-back', role: 'status' }); private nav = h('p', { class: 'g-nav' });

  constructor(private el: HTMLElement, private x: () => Ctx) {
    swap(el, h('div', { class: 'g-top' }, this.h1, this.what), this.barBox, h('div', { class: 'g-main' }, this.side, this.text));
    this.at = this.want(); this.words(); this.load(); void this.model();
    if (import.meta.env.DEV) (window as unknown as { __guide?: Guide }).__guide = this;
  }
  private want(): number { const n = Number(this.x().route.sel); return Number.isInteger(n) && n > 1 && n <= LAST ? n : 1; }
  move(): void { const n = this.want(); if (n === this.at) return; this.at = n; this.moved = true; this.draw(); }
  setLang(l: Lang): void { this.words(); this.paper?.setLang(l); this.draw(); }
  destroy(): void { this.gone = true; this.paper?.destroy(); }

  /* ── 载入 ── */
  private load(): void {
    swap(this.text, waiting());
    Promise.all([loadLevers(), loadCountry(ID), json<Paper>(`../paper/auto/${ID}.json`)]).then(([lv, es, paper]) => { if (this.gone) return; this.got = { lv, es, paper }; this.draw(); }, (e) => { console.warn(e); if (!this.gone) swap(this.text, failed(t('failCountry'), () => this.load())); });
  }
  private async model(): Promise<void> {
    try {
      const n = this.stands(), p = await openSmall(this.stage, ID, now(), { batch: { ...BATCH, note: (i) => { const s = this.got?.paper.auto.signs; return i === 2 ? s?.lead : i === 3 ? s?.exit : undefined; } }, upTo: n, from: Math.max(0, n - 1), beat: () => this.beat() });
      if (this.gone) { p.destroy(); return; }
      this.paper = p; this.el.classList.toggle('flat', !p.player); this.grow(); this.caption(); if (this.at === 5) this.draw();
      await p.ready;
    } catch (e) { console.warn(e); if (!this.gone) swap(this.stage, h('div', { class: 'g-none' }, failed(t('paperFail'), () => location.reload()))); }
  }

  /* ── 纸模 ── */
  /** 立起来几批：走到第几步，前面几批就都在；这一步做完再添一批。拉杆到第五步才装上 */
  private stands(): number { return this.at >= 5 ? 5 : Math.max(this.at - 1, this.did.has(this.at) ? this.at : 0, ...[...this.did].filter((n) => n < 5)); }
  private up = 0;
  private grow(): void { this.up = Math.max(this.up, this.stands()); this.paper?.player?.unfold(this.up); }
  private caption(): void {
    const s = this.got?.paper.auto.signs, n = this.up;
    if (this.paper && this.at === 5) { if (this.under.firstChild !== this.paper.line) swap(this.under, this.paper.line); return; }
    const text = this.paper && !this.paper.player ? '' : n === 3 ? s && t('gCap3', { x: say(s.lead) }) : n === 4 ? s && t('gCap4', { x: say(s.exit) }) : n < 3 ? t(`gCap${n}` as Word) : '';
    swap(this.under, h('p', { class: 'g-cap', role: 'status' }, text));
  }
  /** 纸模画完一帧来问一次：拉到底了，这一步就算做完 */
  private beat(): void { if (this.at === 5 && !this.did.has(5) && this.paper?.player?.play.done) this.finish(); }

  /* ── 字 ── */
  private words(): void { this.h1.textContent = t('guide'); this.what.textContent = t('guideWhat'); this.barBox.setAttribute('aria-label', t('gSteps')); this.side.setAttribute('aria-label', t('gModel')); }
  private steps(): void {
    swap(this.bar, Array.from({ length: LAST }, (_, i) => { const n = i + 1, name = t(`gName${n}` as Word); return h('li', null, h('a', { href: href(n), 'aria-current': n === this.at ? 'step' : null, class: this.did.has(n) ? 'did' : null }, n < LAST && h('b', { 'aria-hidden': 'true' }, n), n < LAST && h('span', { class: 'sr' }, t('gStep', { n })), h('span', { class: 'g-name' }, name))); }));
  }
  private draw(): void {
    this.el.dataset.step = String(this.at); this.steps(); this.grow(); this.caption();
    if (!this.got) return;
    const n = this.at, head = h('h2', { tabindex: -1 }, n === 1 ? t('gHead1') : n === 2 ? t('gHead2') : n === 3 ? t('gHead3') : n === 4 ? t('gHead4') : n === 5 ? t('gHead5') : t('gName6'));
    swap(this.back); swap(this.text, head, n === 1 ? this.who1() : n === 2 ? this.read2() : n === 3 ? this.type('up') : n === 4 ? this.type('down') : n === 5 ? this.pull() : this.turn(), n < LAST && this.back, this.nav);
    this.foot();
    if (this.moved) { this.moved = false; const page = this.el.parentElement!, stacked = this.text.offsetTop > this.side.offsetTop + 9; page.scrollTop = stacked ? Math.min(page.scrollTop, this.barBox.offsetTop + this.barBox.offsetHeight) : 0; head.focus({ preventScroll: true }); }
  }
  private foot(): void {
    const n = this.at, did = this.did.has(n);
    swap(this.nav, n > 1 && n < LAST && h('a', { class: 'btn', href: href(n - 1) }, t('gPrev')), n < LAST && h('a', { class: did ? 'btn main' : 'btn', href: href(n + 1) }, t(n === 5 ? 'gName6' : did ? 'gNext' : 'gSkip')), n === LAST && [h('a', { class: 'btn', href: write({ view: 'paper', id: ID }) }, t('gFull')), h('a', { class: 'btn', href: href(1) }, t('gAgain'))]);
  }
  /** 这一步做完了：纸模添一批，进度条和“下一步”跟着变 */
  private finish(): void { const n = this.at; if (!this.did.has(n)) { this.did.add(n); this.steps(); this.foot(); this.grow(); this.caption(); } if (n === 5) this.end(); }

  /* 一，谁领导政府 */
  private who1(): Node[] {
    const { es, paper } = this.got!, L = (['head', 'hog'] as const).map((id) => h('button', { type: 'button', class: 'g-one', onclick: () => { this.who = id; mark(); this.finish(); } }, say(paper.nodes[id]!.name)));
    const mark = (): void => { if (!this.who) return; L.forEach((b, i) => { b.setAttribute('aria-pressed', String(['head', 'hog'][i] === this.who)); b.classList.toggle('right', i === 1); }); swap(this.back, h('p', { class: 'g-yes' }, t(this.who === 'hog' ? 'gYes1' : 'gNo1')), evidence(es, WHO, t('gHead1')), h('p', null, t('gTitles')), h('p', null, t('gTwo')), h('ol', { class: 'g-two' }, h('li', null, t('gAskUp')), h('li', null, t('gAskDown')))); };
    mark(); return [h('p', { class: 'g-say' }, t('gSay1')), h('div', { class: 'g-pick two' }, L)];
  }
  /* 二，读两条条文 */
  private read2(): Node[] {
    const { es, paper } = this.got!, mark = (): void => { if (READ.every((r) => this.read.has(r.art))) { swap(this.back, h('p', { class: 'g-yes' }, t('gYes2'))); this.finish(); } };
    const L = READ.map((r) => {
      const a = paper.articles[r.art]!, text = say(a.text), [pre = '', post = ''] = text.split(say(r.mark)), name = say(a.no), claim = es.claims.find((c) => c.id === r.claim), up = r.kind === 'up', label = h('b'), tip = (on: boolean): void => { label.textContent = on ? name : t('gOpen', { x: name }); };
      const box = h('details', { class: 'g-art', open: this.read.has(r.art) }, h('summary', null, h('span', null, t(up ? 'gAskUp' : 'gAskDown')), label),
        h('div', null, h('p', { class: 'art-no' }, say(a.law), ' ', name, a.para ? ` ${say(a.para)}` : '', ' · ', t('gTrans')), h('blockquote', { lang: now() === 'zh' ? null : 'es' }, pre, h('mark', null, say(r.mark)), post), h('p', null, tag(t('gMeans')), say(claim)), h('p', { class: 'small' }, t(up ? 'gWordUp' : 'gWordDown')), claim && evidence(es, [r.claim], name)));
      tip(this.read.has(r.art)); box.addEventListener('toggle', (e) => { if (e.target !== box) return; const on = (box as HTMLDetailsElement).open; tip(on); if (on && !this.read.has(r.art)) { this.read.add(r.art); mark(); } }); return box;
    });
    mark(); return [h('p', { class: 'g-say' }, t('gSay2')), h('div', { class: 'g-arts' }, L)];
  }
  /* 三和四，归在哪一种。意思就写在点的那一格里，手机上不用往下找 */
  private type(k: 'up' | 'down'): Node[] {
    const { lv } = this.got!, all = lv[k].filter((q) => q.id !== 'open'), left = lv[k].find((q) => q.id === 'open')?.n ?? 0, right = all.find((q) => q.id === lv.of[ID]![k])!, n = this.at, key = (q: Kind): string => `${k}:${q.id}`;
    const L = all.map((q) => h('button', { type: 'button', class: 'g-one g-kind', onclick: () => hit(q) }, h('span', null, say(q)), h('span', { class: 'n' }), h('span', { class: 'g-mean' }))), tell = h('button', { type: 'button', class: 'link', onclick: () => { hit(right); L[all.indexOf(right)]!.focus({ preventScroll: true }); } }, t('gTell'));
    const mark = (): void => {
      const did = this.did.has(n); tell.hidden = did; if (did) this.seen.add(key(right));
      L.forEach((b, i) => { const q = all[i]!, on = this.seen.has(key(q)), [, count, mean] = b.children; b.setAttribute('aria-expanded', String(on)); b.classList.toggle('right', did && q === right); count!.textContent = did ? String(q.n) : ''; mean!.textContent = on ? say(q.what) + (did ? '' : gap() + t('gNo3')) : ''; });
      if (did) swap(this.back, h('p', { class: 'g-yes' }, tag(say(right)), t('gYes3', { n: right.n })), h('p', { class: 'small' }, t('gOthers'), left ? gap() + t('gOpenN', { n: left }) : ''));
    };
    const hit = (q: Kind): void => {
      const id = key(q), was = this.did.has(n);
      if (q !== right && this.seen.has(id)) this.seen.delete(id); else this.seen.add(id);
      if (q === right) this.finish(); mark();
      if (q !== right) { if (!was && this.seen.has(id)) swap(this.back, h('p', { class: 'sr' }, `${say(q)}${now() === 'zh' ? '。' : '. '}${say(q.what)}${gap()}${t('gNo3')}`)); } else if (!was) this.nav.scrollIntoView({ block: 'nearest', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    };
    mark(); return [h('p', { class: 'g-say' }, t(k === 'up' ? 'gSay3' : 'gSay4', { all: this.x().index.countries.length, n: all.length })), h('div', { class: 'g-pick' }, L), h('p', null, tell)];
  }
  /* 五，拉 */
  private pull(): Node[] { const flat = !!this.paper && !this.paper.player; if (this.did.has(5)) this.end(); else if (flat) queueMicrotask(() => { if (this.at === 5) this.finish(); }); return [h('p', { class: 'g-say' }, t(flat ? 'gFlat5' : 'gSay5'))]; }
  /** 演完以后：这张纸模是怎么来的，还有哪几国和它同在一格 */
  private end(): void {
    const { lv } = this.got!, w = words(now()), same = lv.same.find((s) => s.ids.includes(ID))!, rest = same.ids.filter((c) => c !== ID), n = rest.length, x = rest.map((c) => say(rowOf(this.x(), c))).sort(order).join(now() === 'zh' ? '、' : ', ');
    swap(this.back, h('p', { class: 'g-yes' }, t('gYes5')), h('p', null, n > 8 ? w('whyMore', { n }) : n > 1 ? w('whyFew', { n, x }) : n ? w('whyOne', { x }) : w('whyNone')), n ? h('p', null, h('a', { href: write({ view: 'sky', ...same.sky }) }, w('whySky'))) : '');
  }
  /* 轮到你 */
  private turn(): Node[] {
    const one = (k: keyof typeof TRY, name: Word, text: string): Node => h('li', null, h('a', { href: write(TRY[k]) }, t(name), icon('go')), h('p', null, text));
    return [h('p', { class: 'g-say' }, t('gSay6')), h('ul', { class: 'g-try' }, one('stop', 'gTry1', t('gTry1Say')), one('pair', 'gTry2', t('gTry2Say')), one('sky', 'gTry3', t('gTry3Say', { x: say(this.x().q.dimName(TRY.sky.by!)) }))), h('p', null, t('gWhy'))];
  }
}

export const openGuide = async (el: HTMLElement, x: () => Ctx): Promise<Guide> => new Guide(el, x);
