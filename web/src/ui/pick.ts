/* 选国家的框：输入中文名、英文名或代码，上下键选，回车确定。两个框加一个对调钮，就是对比用的那一条。 */
import type { CountryRow } from '../types';
import type { Ctx } from './ctx';
import { lackOf, rowOf } from './ctx';
import { h, icon, swap } from './dom';
import type { Word } from './words';
import { now, order, other, say, t } from './words';

let made = 0;
/** 不分大小写，不管字母上的符号：cote 也找得到 Côte */
const flat = (s: string): string => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[’‘]/g, "'").trim().toLowerCase();
const namesOf = (c: CountryRow): string[] => [c.zh, c.en, c.full?.zh, c.full?.en, ...(c.alias?.split('|') ?? [])].filter((n): n is string => !!n).map(flat);

class CountryPick {
  readonly el: HTMLElement; readonly input: HTMLInputElement;
  private box: HTMLElement; private rows: CountryRow[] = []; private at = -1; private value = '';
  constructor(private x: () => Ctx, label: Word, value: string, private done: (id: string) => void) {
    const id = `pick-${++made}`;
    this.input = h('input', { type: 'text', id, autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false', role: 'combobox', 'aria-expanded': 'false', 'aria-controls': `${id}-list`, 'aria-autocomplete': 'list', placeholder: t('pickHint') });
    this.box = h('ul', { id: `${id}-list`, class: 'pick-list', role: 'listbox', 'aria-label': t(label), hidden: true });
    this.el = h('div', { class: 'pick-c' }, h('label', { for: id }, t(label)), h('div', { class: 'pick-in' }, this.input, h('span', { class: 'pick-i' }, icon('open')), this.box));
    this.input.addEventListener('focus', () => this.input.select());
    this.input.addEventListener('click', () => { if (this.box.hidden) this.show(''); });
    this.input.addEventListener('input', (e) => { if (!(e as InputEvent).isComposing) this.show(this.input.value); });
    this.input.addEventListener('compositionend', () => this.show(this.input.value));
    this.input.addEventListener('keydown', (e) => this.key(e));
    this.input.addEventListener('blur', () => this.leave());
    this.set(value);
  }
  set(id: string): void { this.value = id; this.input.value = say(rowOf(this.x(), id)); this.hide(); }
  get id(): string { return this.value; }

  private show(typed: string): void {
    const q = flat(typed), all = this.x().index.countries, lack = lackOf(this.x(), typed), hit = (c: CountryRow): number => { const names = namesOf(c); return c.id.toLowerCase() === q || names.some((n) => n.startsWith(q)) ? 0 : names.some((n) => n.includes(q)) ? 1 : 2; };
    this.rows = all.map((c) => ({ c, k: q ? hit(c) : 0 })).filter((r) => r.k < 2).sort((a, b) => a.k - b.k || order(say(a.c), say(b.c))).map((r) => r.c);
    this.at = -1; this.box.hidden = false; this.input.setAttribute('aria-expanded', 'true'); this.input.removeAttribute('aria-activedescendant');
    swap(this.box, this.rows.map((c, i) => h('li', { id: `${this.box.id}-${i}`, role: 'option', class: 'hit', 'aria-selected': 'false', 'data-now': c.id === this.value ? '' : null, onpointerdown: (e: Event) => e.preventDefault(), onclick: () => this.take(c.id) }, h('span', null, say(c)), h('small', null, other(c)))), !this.rows.length && h('li', { class: 'pick-none', role: 'option', 'aria-disabled': 'true', 'aria-selected': 'false' }, lack.length ? t('noData', { x: lack.map((c) => say(c)).join(now() === 'zh' ? '、' : ', ') }) : t('pickNone')));
    this.box.scrollTop = 0;
    if (!q) this.box.querySelector<HTMLElement>('[data-now]')?.scrollIntoView({ block: 'nearest' });
  }
  private hide(): void { this.box.hidden = true; this.at = -1; this.input.setAttribute('aria-expanded', 'false'); this.input.removeAttribute('aria-activedescendant'); }
  private take(id: string): void { this.set(id); this.done(id); }
  /** 走开时：名字写全了就算选了，没写全就放回原来那一国 */
  private leave(): void {
    const q = flat(this.input.value), c = q ? this.x().index.countries.find((r) => flat(r.id) === q || namesOf(r).includes(q)) : undefined;
    if (c && c.id !== this.value) this.take(c.id); else this.set(this.value);
  }
  private move(to: number): void {
    const kids = this.box.children, n = this.rows.length;
    if (!n) return;
    kids[this.at]?.setAttribute('aria-selected', 'false');
    this.at = (to + n) % n;
    kids[this.at]!.setAttribute('aria-selected', 'true'); kids[this.at]!.scrollIntoView({ block: 'nearest' });
    this.input.setAttribute('aria-activedescendant', kids[this.at]!.id);
  }
  private key(e: KeyboardEvent): void {
    if (e.isComposing) return;
    const shut = this.box.hidden;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); if (shut) this.show(''); const now = this.rows.findIndex((c) => c.id === this.value); this.move(shut && now >= 0 ? now : e.key === 'ArrowDown' ? this.at + 1 : this.at < 0 ? -1 : this.at - 1); }
    else if (e.key === 'Enter' && !shut) { e.preventDefault(); const c = this.rows[Math.max(0, this.at)]; if (c) this.take(c.id); }
    else if (e.key === 'Escape' && !shut) { e.preventDefault(); e.stopPropagation(); this.set(this.value); this.input.select(); }
  }
}

/** 两国各一个框，中间对调。在一边选了另一边的国家，就是对调 */
export class PairBar {
  readonly el: HTMLElement; private A: CountryPick; private B: CountryPick;
  constructor(x: () => Ctx, a: string, b: string, private done: (a: string, b: string) => void) {
    this.A = new CountryPick(x, 'pickFirst', a, (id) => this.took(id, 0)); this.B = new CountryPick(x, 'pickSecond', b, (id) => this.took(id, 1));
    this.el = h('div', { class: 'pairbar' }, this.A.el, h('button', { type: 'button', class: 'ico', 'aria-label': t('swapSides'), title: t('swapSides'), onclick: () => this.turn() }, icon('turn')), this.B.el);
    this.was = [a, b];
  }
  private was: [string, string];
  set(a: string, b: string): void { this.was = [a, b]; if (this.A.id !== a) this.A.set(a); if (this.B.id !== b) this.B.set(b); }
  private turn(): void { const [a, b] = this.was; this.set(b, a); this.done(b, a); }
  private took(id: string, side: 0 | 1): void {
    const [a, b] = this.was;
    if (side ? id === a : id === b) this.set(b, a); else this.was = side ? [a, id] : [id, b];
    this.done(...this.was);
  }
  /** 把光标放到还空着的那个框里 */
  need(): boolean { const e = !this.A.id ? this.A : !this.B.id ? this.B : null; e?.input.focus(); return !!e; }
}
