/* 搜索框：结果分组，上下键选，回车直达 */
import type { Ask, Doc, Hits, Kind, Reply } from '../data/search.worker';
import type { Ctx } from './ctx';
import { countryName, lackOf, typeName } from './ctx';
import { h, icon, swap } from './dom';
import { write } from './route';
import type { Word } from './words';
import { now, say, t } from './words';

const HEAD: Record<Kind, Word> = { country: 'gCountry', entity: 'gEntity', concept: 'gConcept', attribute: 'gAttribute', class: 'gClass', claim: 'gClaim' };

export class Search {
  readonly el: HTMLElement;
  private input: HTMLInputElement; private box: HTMLElement; private worker: Worker | null = null;
  private n = 0; private at = -1; private groups: Hits[] = []; private stage: 'none' | 'first' | 'half' | 'all' | 'fail' = 'none'; private more: Kind | '' = '';
  private links: HTMLAnchorElement[] = [];

  constructor(private ctx: () => Ctx, private onDone: () => void) {
    this.input = h('input', { type: 'search', id: 'q', autocomplete: 'off', spellcheck: 'false', enterkeyhint: 'go', role: 'combobox', 'aria-expanded': 'false', 'aria-controls': 'hits', 'aria-autocomplete': 'list' });
    this.box = h('div', { id: 'hits', role: 'listbox', hidden: true });
    this.el = h('div', { class: 'find', role: 'search' }, h('span', { class: 'find-i' }, icon('search')), this.input, h('kbd', { 'aria-hidden': 'true' }, '/'), h('button', { type: 'button', class: 'ico find-x', onclick: () => this.done() }, icon('close')), this.box);
    this.input.addEventListener('focus', () => { this.start(); if (this.input.value.trim()) this.ask(); });
    this.input.addEventListener('input', () => { this.more = ''; this.ask(); });
    this.input.addEventListener('keydown', (e) => this.key(e));
    // 点到别处就收起
    document.addEventListener('pointerdown', (e) => { if (!this.el.contains(e.target as Node)) this.hide(); });
    this.words();
  }
  words(): void {
    this.input.placeholder = t('search'); this.input.setAttribute('aria-label', t('search')); this.input.title = t('searchKey');
    this.el.querySelector('.find-x')!.setAttribute('aria-label', t('close'));
    this.box.setAttribute('aria-label', t('searchShort'));
    if (!this.box.hidden) this.draw();
  }
  focus(): void { this.input.focus(); this.input.select(); }
  private done(): void { this.input.value = ''; this.hide(); this.input.blur(); this.onDone(); }
  private hide(): void { this.box.hidden = true; this.at = -1; this.input.setAttribute('aria-expanded', 'false'); this.input.removeAttribute('aria-activedescendant'); }

  /** 第一次点进搜索框才载 */
  private start(): void {
    if (this.worker) return;
    this.worker = new Worker(new URL('../data/search.worker.ts', import.meta.url), { type: 'module' });
    this.send({ type: 'open', base: new URL(`${import.meta.env.BASE_URL}data/`, location.href).href });
    this.worker.onmessage = (e: MessageEvent<Reply>) => {
      const r = e.data;
      if (r.type === 'state') { this.stage = r.stage; if (this.input.value.trim() && !this.box.hidden) this.ask(); return; }
      if (r.n !== this.n) return;
      this.groups = r.groups; this.at = -1; this.draw();
    };
    this.worker.onerror = () => { this.stage = 'fail'; this.draw(); };
  }
  private again(): void { this.worker?.terminate(); this.worker = null; this.stage = 'none'; this.start(); this.ask(); this.input.focus(); }
  private ask(): void {
    const q = this.input.value;
    if (!q.trim()) { this.groups = []; this.hide(); return; }
    this.box.hidden = false; this.input.setAttribute('aria-expanded', 'true');
    if (this.stage === 'none') this.draw();
    this.send({ type: 'find', n: ++this.n, q, more: this.more });
  }
  private send(m: Ask): void { this.worker?.postMessage(m); }
  private href(d: Doc): string {
    const x = this.ctx();
    if (d.kind === 'country') return x.route.view === 'sky' ? write({ ...x.route, sel: d.key }) : write({ view: 'country', id: d.key });
    if (d.kind === 'entity') return write({ view: 'country', id: d.cc, sel: 'e.' + d.key });
    if (d.kind === 'claim') return write({ view: 'country', id: d.cc, sel: 'm.' + d.key });
    return write({ view: 'ontology', id: d.key });
  }
  private sub(d: Doc): string {
    const x = this.ctx();
    if (d.kind === 'entity') return `${countryName(x, d.cc)} · ${typeName(d.type)}`;
    if (d.kind === 'claim') return countryName(x, d.cc);
    if (d.kind === 'concept') return say(x.model.schemes.find((s) => s.id === d.type));
    if (d.kind === 'attribute') return say(x.model.blocks.find((b) => b.id === d.type));
    return d.kind === 'country' ? (now() === 'zh' ? d.en : d.zh) : '';
  }
  private draw(): void {
    this.links = [];
    const q = this.input.value.trim().toLowerCase();
    const bold = (s: string): (Element | string)[] => { const i = s.toLowerCase().indexOf(q); return i < 0 || !q ? [s] : [s.slice(0, i), h('mark', null, s.slice(i, i + q.length)), s.slice(i + q.length)]; };
    const hit = (href: string, name: string, note: string, long = false): Element => { const a = h('a', { id: `hit-${this.links.length}`, role: 'option', 'aria-selected': 'false', tabindex: -1, class: long ? 'hit long' : 'hit', href, onclick: () => this.leave() }, h('span', null, bold(name)), h('small', null, note)); this.links.push(a); return a; };
    const row = (d: Doc): Element => hit(this.href(d), now() === 'zh' ? d.zh : d.en, this.sub(d), d.kind === 'claim');
    const early = this.stage === 'none' || this.stage === 'first' || this.stage === 'half';
    // 还没有资料的会员国也列出来，点开看原因。名字正好是要找的排最前，不然排在有资料的国家后面
    const lack = lackOf(this.ctx(), q), same = lack.some((c) => [c.zh, c.en, c.full?.zh, c.full?.en, ...(c.alias?.split('|') ?? [])].some((w) => w?.toLowerCase() === q));
    const parts: (() => Element)[] = this.groups.map((g) => () => h('div', { role: 'group', 'aria-label': t(HEAD[g.kind]) }, h('p', { class: 'hit-h' }, t(HEAD[g.kind]), h('span', { class: 'n' }, g.total)), g.items.map(row), g.total > g.items.length && this.more !== g.kind ? h('button', { type: 'button', class: 'link', tabindex: -1, onclick: () => { this.more = g.kind; this.ask(); this.input.focus(); } }, t('more', { n: g.total - g.items.length })) : null));
    if (lack.length) parts.splice(same ? 0 : this.groups.findIndex((g) => g.kind === 'country') + 1, 0, () => h('div', { role: 'group', 'aria-label': t('noDataHead') }, h('p', { class: 'hit-h' }, t('noDataHead')), lack.map((c) => hit(write({ view: 'country', id: c.id }), say(c), t('seeWhy')))));
    swap(this.box,
      parts.map((f) => f()),
      h('p', { class: 'small', role: 'status' }, this.stage === 'none' ? t('searchWait') : this.stage === 'fail' ? t('searchFail') : early ? t('searchMore') : this.groups.length || lack.length ? '' : t('searchNone')),
      this.stage === 'fail' && h('button', { type: 'button', class: 'btn', onclick: () => this.again() }, t('retry')));
  }
  private leave(): void { this.input.value = ''; this.hide(); this.input.blur(); this.onDone(); }
  private move(to: number): void {
    if (!this.links.length) return;
    this.links[this.at]?.setAttribute('aria-selected', 'false');
    this.at = (to + this.links.length) % this.links.length;
    const a = this.links[this.at]!;
    a.setAttribute('aria-selected', 'true'); a.scrollIntoView({ block: 'nearest' });
    this.input.setAttribute('aria-activedescendant', a.id);
  }
  private key(e: KeyboardEvent): void {
    if (e.isComposing) return;
    if (e.key === 'ArrowDown') { e.preventDefault(); this.move(this.at + 1); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); this.move(this.at < 0 ? -1 : this.at - 1); }
    else if (e.key === 'Enter') { const a = this.links[Math.max(0, this.at)]; if (a && !this.box.hidden) { e.preventDefault(); location.hash = a.getAttribute('href')!; this.leave(); } }
    else if (e.key === 'Escape') { e.stopPropagation(); if (this.box.hidden || !this.input.value) this.done(); else this.hide(); }
  }
}
