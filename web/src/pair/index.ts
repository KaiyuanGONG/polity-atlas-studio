/* 任选两国的对比页：上面两张纸模，各拉各的，也能一起拉；下面一个问题一个问题地比。
   法德那一对有单独画的一页，不走这里。 */
import './pair.css';
import type { Levers } from '../data/levers';
import { loadLevers } from '../data/levers';
import { loadCountry } from '../data/load';
import type { SmallPaper } from '../paper';
import { openSmall } from '../paper';
import type { Country, CountryRow, Lang } from '../types';
import { answer } from '../ui/country';
import type { Ctx } from '../ui/ctx';
import { failed, mark, rowOf, stateName, waiting, whyText } from '../ui/ctx';
import { h, icon, swap } from '../ui/dom';
import { evidence } from '../ui/evidence';
import { pairName } from '../ui/pairs';
import { hasPaper } from '../ui/papers';
import { PairBar } from '../ui/pick';
import { now, say, t } from '../ui/words';
import { Both } from './both';
import type { Question, Verdict } from './text';
import { dimAt, facetAt, judge, lead, QUESTIONS, verdict } from './text';

interface Side { id: string; el: HTMLElement; paper: SmallPaper | null; gone: boolean; ready: Promise<unknown> }

class Pair {
  private a = ''; private b = ''; private bar!: PairBar; private sides: Side[] = []; private turn = 0; private born = -1e3; private open = { same: false, gap: false };
  private h1 = h('h1', { tabindex: -1 }); private barBox = h('div', { class: 'pr-bar' }); private lead = h('div', { class: 'pr-lead' }); private go = h('button', { type: 'button', class: 'btn main', onclick: () => this.press() }); private goSay = h('span', { class: 'small' }); private models = h('div', { class: 'pr-models' }); private goBox = h('p', { class: 'pr-go', hidden: true }, this.go, this.goSay); private asks = h('section', { class: 'pr-asks' });
  private both = new Both(() => this.sides.map((s) => s.paper?.player).filter((p) => !!p), () => this.label());

  constructor(el: HTMLElement, private x: () => Ctx) { swap(el, h('div', { class: 'pr-top' }, this.h1, this.barBox), this.lead, this.goBox, this.models, this.asks); this.move(); if (import.meta.env.DEV) (window as unknown as { __pair?: Pair }).__pair = this; }
  /** 地址变了：没换的那一国接着用，换掉的重新来 */
  move(): void {
    const { id, to } = this.x().route, first = !this.a;
    if (id === this.a && to === this.b) return;
    this.both.stop(); this.a = id; this.b = to;
    const had = new Map(this.sides.map((s) => [s.id, s])), next = [id, to].map((c) => had.get(c) ?? this.side(c));
    for (const s of this.sides) if (!next.includes(s)) { s.gone = true; s.paper?.destroy(); }
    this.sides = next; swap(this.models, next.map((s) => s.el));
    if (first) this.words(); else { this.bar.set(id, to); this.title(); }
    this.talk(first); this.unfold();
  }
  setLang(l: Lang): void { this.words(); for (const s of this.sides) { s.el.setAttribute('aria-label', say(rowOf(this.x(), s.id))); s.paper?.setLang(l); } this.talk(false); }
  destroy(): void { this.turn++; this.both.stop(); for (const s of this.sides) { s.gone = true; s.paper?.destroy(); } this.sides = []; }

  /* ── 两张纸模 ── */
  private side(id: string): Side {
    const stage = h('div', { class: 'paper-stage' }, waiting()), line = h('div', { class: 'pr-line' }), s: Side = { id, paper: null, gone: false, ready: Promise.resolve(), el: h('section', { class: 'pr-side', 'aria-label': say(rowOf(this.x(), id)) }, h('div', { class: 'pr-box' }, stage), line) };
    if (!hasPaper(id)) { swap(stage, h('p', { class: 'pr-none' }, t('paperTodo'))); return s; }
    // 先平放着，等两张都摆好了再一起翻开
    s.ready = openSmall(stage, id, now(), { upTo: 0, link: true, beat: () => this.both.beat() }).then(async (p) => { if (s.gone) { p.destroy(); return; } s.paper = p; await p.ready; if (!s.gone) swap(line, p.line); }).catch((e: unknown) => { console.warn(e); if (!s.gone) swap(stage, h('div', { class: 'pr-none' }, failed(t('paperFail'), () => location.reload()))); });
    return s;
  }
  private unfold(): void {
    const mine = this.sides;
    void Promise.allSettled(mine.map((s) => s.ready)).then(() => { if (mine !== this.sides) return; for (const s of mine) s.paper?.player?.unfold(1); this.label(); });
  }
  private label(): void {
    const two = this.sides.map((s) => s.paper?.player).filter((p) => !!p), text = t(this.both.on ? 'reset2' : this.both.done ? 'again2' : two[0]?.still() ? 'step2' : 'pull2');
    if (!this.goBox.hidden && this.go.textContent !== text) this.born = performance.now();
    this.goBox.hidden = !two.length; this.go.classList.toggle('main', !this.both.on);
    swap(this.go, !this.both.on && icon('play'), text); this.goSay.textContent = t('pull2Say'); this.goSay.hidden = this.both.on;
  }
  /** 摆着的钮刚换了字，那一下不算，免得想停的人点成了再来一遍。字没换的，点了就算 */
  private press(): void {
    if (performance.now() - this.born < 500) return;
    this.both.press();
    const box = this.models.getBoundingClientRect(), top = this.go.getBoundingClientRect();
    if (this.both.on && box.bottom > innerHeight && top.top > 80) this.goBox.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  }

  /* ── 字 ── */
  private title(): void { this.h1.textContent = pairName(this.x(), this.a, this.b); }
  private words(): void {
    this.title(); this.label();
    this.bar = new PairBar(this.x, this.a, this.b, (a, b) => this.x().go({ view: 'compare', id: a, to: b })); swap(this.barBox, this.bar.el);
  }
  private talk(first: boolean): void {
    const n = ++this.turn, x = this.x(), { a, b } = this, busy = (on: boolean): void => { for (const e of [this.lead, this.asks]) e.setAttribute('aria-busy', String(on)); };
    const wait = (): void => { if (n === this.turn) { busy(false); swap(this.lead); swap(this.asks, waiting()); } }, then = (f: () => void): void => { clearTimeout(slow); if (n === this.turn) { busy(false); f(); } };
    // 换了国家，字还是上一对的，先藏起来；等得久了才写“正在载入”，免得一闪
    busy(true); if (first) wait();
    const slow = first ? 0 : setTimeout(wait, 200);
    Promise.all([loadLevers(), loadCountry(a), loadCountry(b)]).then(([lv, ca, cb]) => then(() => this.draw(x, lv, ca, cb)), (e) => { console.warn(e); then(() => { swap(this.lead); swap(this.asks, failed(t('failCountry'), () => this.talk(true))); }); });
  }
  private draw(x: Ctx, lv: Levers, ca: Country, cb: Country): void {
    const A = rowOf(x, this.a)!, B = rowOf(x, this.b)!, top = lead(x.q, lv, A, B), by: Record<Verdict, Question[]> = { differ: [], same: [], gap: [] };
    for (const one of QUESTIONS) by[judge(x.q, one, A, B)].push(one);
    swap(this.lead, h('p', null, say(top.text)), top.also.map((s) => h('p', { class: 'small' }, say(s))));
    const list = (all: Question[]): Element => h('ul', { class: 'pr-list' }, all.map((one) => { const off = new Set(one.dims.filter((d) => verdict(x.q, facetAt(A, d), facetAt(B, d)) === 'differ')); return h('li', null, h('h4', null, say(one.ask)), h('div', { class: 'pr-two' }, cell(x, one, A, ca, off), cell(x, one, B, cb, off))); }));
    const fold = (k: 'same' | 'gap', name: string, note?: string): Element | false => {
      if (!by[k].length) return false;
      const box = h('details', { open: this.open[k] }, h('summary', null, name)) as HTMLDetailsElement, fill = (): void => { if (box.childElementCount < 2) box.append(h('div', null, note ? h('p', { class: 'small' }, note) : '', list(by[k]))); };
      if (box.open) fill();
      box.addEventListener('toggle', (e) => { if (e.target === box) { this.open[k] = box.open; if (box.open) fill(); } });
      return box;
    };
    swap(this.asks, h('h2', null, t('asks')), h('p', { class: 'small' }, t('asksHow')), h('h3', null, t('differN', { n: by.differ.length })), by.differ.length ? list(by.differ) : h('p', { class: 'lead' }, t('differNone')), fold('same', t('sameN', { n: by.same.length })), fold('gap', t('gapN', { n: by.gap.length }), t('gapHow')));
  }
}
/** 一国的一格：核对过的那句话、答案归在哪一类、依据。off 是两国归在不同类的那几项 */
function cell(x: Ctx, one: Question, c: CountryRow, full: Country, off: Set<string>): Element {
  const a = full.answers.find((q) => q.id === one.answer), mute = !!a && a.state !== 'stated' && !one.dims.some((d) => facetAt(c, d)?.s === 'stated');
  return h('div', { class: 'pr-cell' }, h('p', { class: 'pr-who' }, say(c)),
    a && h('p', null, mute && h('span', { class: 'st' }, mark(a.state), stateName(x, a.state), a.zh ? (now() === 'zh' ? '。' : '. ') : ''), a.zh && a.en ? say({ zh: a.zh, en: a.en }) : ''),
    h('dl', { class: 'pr-kind' }, one.dims.map((d) => { const dim = x.q.dims.get(dimAt(c, d))!, f = facetAt(c, d), why = f?.s === 'na' ? whyText(f) : ''; return h('div', { class: off.has(d) ? 'on' : null }, h('dt', null, say(dim)), h('dd', null, answer(x, c.id, dim), why && h('p', { class: 'note' }, why))); })),
    a && evidence(full, a.claims, say(one.ask)));
}

export const openPair = async (el: HTMLElement, x: () => Ctx): Promise<Pair> => new Pair(el, x);
