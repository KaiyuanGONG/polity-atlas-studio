import type { Query } from '../data/query';
import type { Facet, Index, Lack, Model, State } from '../types';
import { h } from './dom';
import type { Route } from './route';
import { write } from './route';
import { now, say, t } from './words';
import type { Word } from './words';

/** 各个面板共用的东西 */
export interface Ctx {
  model: Model; index: Index; q: Query; route: Route;
  /** 上一次的星空（分簇和筛选），从别的页面回来时接着用 */
  sky: Route;
  go(r: Partial<Route>): void;
}
export const rowOf = (x: Ctx, id: string) => x.index.countries.find((c) => c.id === id);
export const countryName = (x: Ctx, id: string): string => say(rowOf(x, id)) || id;
/** 标题里用的短国名，不带括号里的说明 */
export const shortName = (x: Ctx, id: string): string => countryName(x, id).replace(/ \(.*\)$/, '').replace(/^(United Kingdom|United States) of .*/, '$1');
/** 会员国里还没有资料的，按打的字找。全名和别的叫法也算 */
export const lackOf = (x: Ctx, typed: string): Lack[] => { const q = typed.trim().toLowerCase(); return q.length > 1 ? x.index.without.filter((c) => [c.zh, c.en, c.full?.zh, c.full?.en, c.alias].some((w) => w?.toLowerCase().includes(q))) : []; };
export const skyHref = (x: Ctx, more: Partial<Route> = {}): string => write({ ...x.sky, sel: '', ...more, view: 'sky' });

/** 在当前页面里打开一个概念、属性之类的说明：一国页留在一国页，星空里的概念留在星空，其余去本体页 */
export function termHref(x: Ctx, id: string): string {
  const r = x.route;
  if (r.view === 'country') return write({ ...r, sel: 'c.' + id });
  if (r.view === 'sky' && x.q.concepts.has(id)) return write({ ...r, sel: 'c.' + id });
  return write({ view: 'ontology', id });
}
export const countryHref = (x: Ctx, id: string): string => (x.route.view === 'sky' ? write({ ...x.route, sel: id }) : write({ view: 'country', id }));

/** 六种状态的记号：靠形状认，不靠颜色 */
export function mark(s: State): Element {
  const kids: Record<State, Element[]> = {
    stated: [h('circle', { cx: 8, cy: 8, r: 5, class: 'fill' })],
    deferred: [h('circle', { cx: 8, cy: 8, r: 5 }), h('path', { d: 'M8 3a5 5 0 0 1 0 10z', class: 'fill' })],
    silent: [h('circle', { cx: 8, cy: 8, r: 5 })],
    excluded: [h('circle', { cx: 8, cy: 8, r: 5 }), h('path', { d: 'M4.5 11.5l7-7' })],
    na: [h('path', { d: 'M4 8h8' })],
    open: [h('circle', { cx: 8, cy: 8, r: 5, 'stroke-dasharray': '2 2.2' })],
  };
  return h('svg', { viewBox: '0 0 16 16', class: 'mark', 'aria-hidden': 'true' }, kids[s]);
}
/** 为什么不适用，或者取的是哪个职位的答案 */
export function whyText(f?: Facet): string {
  if (f?.why === 'highest') return t('whyHighest') + (f.s === 'na' ? '' : (now() === 'zh' ? '' : ' ') + t('whyHighestAt'));
  return f?.why === 'collegial' ? t('whyCollegial') : f?.why === 'oneChamber' ? t('whyOneChamber') : '';
}
export const stateName = (x: Ctx, s: State): string => say(x.model.states.find((q) => q.id === s));

const TYPE: Record<string, Word> = { Office: 'tOffice', Body: 'tBody', Chamber: 'tChamber', Group: 'tGroup', Procedure: 'tProcedure', Function: 'tFunction', State: 'tState', Category: 'tCategory' };
export const typeName = (k: string): string => (TYPE[k] ? t(TYPE[k]) : k);

/** 载入中、出错、再试一次 */
export function waiting(): HTMLElement { return h('p', { class: 'wait', role: 'status' }, t('loading')); }
export function failed(text: string, again: () => void): HTMLElement {
  return h('div', { class: 'oops', role: 'alert' }, h('p', null, text), h('button', { class: 'btn', type: 'button', onclick: again }, t('retry')));
}
