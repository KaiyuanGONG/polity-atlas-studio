/* 左侧：按什么分簇，下面是这一项的各种取值，点了就只亮起这些国家。本体页的左侧是 15 块的目录 */
import type { Group } from '../data/query';
import type { Concept } from '../types';
import type { Ctx } from './ctx';
import { mark, termHref } from './ctx';
import { h, icon } from './dom';
import type { Route } from './route';
import { write } from './route';
import { findTerm } from './terms';
import { countries, now, say, t } from './words';

/** “全部各项”里哪几块开着；整张清单开没开 */
const open = new Set<string>();
let whole = false;

export function toggled(r: Route, dim: string, key: string): Route {
  const had = r.filters.find((f) => f.dim === dim), keys = had?.keys.includes(key) ? had.keys.filter((k) => k !== key) : [...(had?.keys ?? []), key];
  const filters = had ? r.filters.map((f) => (f === had ? { dim, keys } : f)) : [...r.filters, { dim, keys }];
  return { ...r, filters: filters.filter((f) => f.keys.length) };
}

export function leftPanel(x: Ctx, shut: () => void): Element[] {
  const r = x.route, lit = x.q.matchFilters(r.filters);
  const pick = (id: string): Element => {
    return h('li', null, h('a', { class: 'dim', href: write({ ...r, by: id, sel: '' }), 'aria-current': r.by === id ? 'true' : null }, h('span', null, say(x.q.dimName(id)))));
  };
  const groups = x.q.groupsOf(r.by), chosen = r.filters.find((f) => f.dim === r.by)?.keys ?? [];
  const value = (g: Group): Element => h('li', { style: `--d:${g.depth}` }, h('button', { type: 'button', class: 'pick', 'aria-pressed': chosen.includes(g.key), 'data-key': g.key, onclick: () => x.go(toggled(r, r.by, g.key)) }, g.kind === 'state' ? mark(g.key.slice(1) as 'open') : h('i', { class: 'box' }), h('span', null, say(g.name)), h('span', { class: 'n' }, g.countries.length)));
  const all = h('details', { class: 'all', open: whole }, h('summary', null, t('allDims', { n: x.index.dims.length + 1 })), x.model.blocks.map((b) => {
    const dims = x.index.dims.filter((d) => d.block === b.id);
    if (!dims.length) return null;
    const box = h('details', { class: 'blk', open: open.has(b.id) }, h('summary', null, h('span', null, say(b)), h('span', { class: 'n' }, dims.length)), h('ul', { class: 'dims' }, dims.map((d) => pick(d.id))));
    box.addEventListener('toggle', () => (box.open ? open.add(b.id) : open.delete(b.id)));
    return box;
  }));
  all.addEventListener('toggle', (e) => { if (e.target === all) whole = all.open; });
  return [
    h('p', { class: 'intro' }, h('a', { href: write({ view: 'guide' }) }, t('guideEntry')), h('span', { class: 'small' }, t('guideWhat'))),
    h('div', { class: 'panel-h' }, h('h2', null, t('groupBy')), h('button', { type: 'button', class: 'ico shut', 'aria-label': t('close'), onclick: shut }, icon('close'))),
    filterBar(x, lit),
    h('ul', { class: 'dims common' }, (x.index.common.includes(r.by) ? x.index.common : [...x.index.common, r.by]).map(pick)),
    h('section', { class: 'values', 'aria-label': say(x.q.dimName(r.by)) }, h('h3', null, say(x.q.dimName(r.by))), h('p', { class: 'small' }, t('values')), h('ul', null, groups.map(value)), sumLine(x, r.by, groups.some((g) => g.depth > 0))),
    all,
  ].filter(Boolean) as Element[];
}

/** 几簇合起来是几国。有几种答案的国家每一簇里都算，不说明白会以为数错了 */
export function sumLine(x: Ctx, by: string, nested = false): Element {
  const n = x.q.totalOf(by);
  return h('p', { class: 'small sum' }, [t('sumAll', { n: n.all }), n.twice > 0 && t('sumTwice', { n: n.twice }), nested && t('sumNest')].filter(Boolean).join(now() === 'zh' ? '' : ' '));
}

/** 已选的条件和符合的国家数 */
export function filterBar(x: Ctx, lit: Set<string> | null): Element {
  const r = x.route;
  return h('div', { class: 'filters' + (lit ? '' : ' none') },
    h('p', { class: 'match', role: 'status' }, lit ? t('match', { n: countries(lit.size) }) : [h('span', null, t('all', { n: x.index.countries.length })), x.index.without.length > 0 && h('a', { class: 'link', href: write({ view: 'about', sel: 'without' }) }, t('noDataMore', { n: x.index.without.length }))], lit && h('button', { type: 'button', class: 'link', onclick: () => x.go({ ...r, filters: [] }) }, t('clear'))),
    lit && h('ul', { class: 'chips' }, r.filters.flatMap((f) => f.keys.map((k) => { const g = x.q.groupsOf(f.dim).find((q) => q.key === k), name = `${say(x.q.dimName(f.dim))}${now() === 'zh' ? '：' : ': '}${g ? say(g.name) : k}`; return h('li', null, h('button', { type: 'button', class: 'chip', 'aria-label': t('removeFilter', { x: name }), onclick: () => x.go(toggled(r, f.dim, k)) }, h('span', null, name), icon('close'))); }))),
    lit && !lit.size && h('p', { class: 'small' }, t('noMatch')));
}
export function blocksPanel(x: Ctx, shut: () => void): Element[] {
  const m = x.model, term = x.route.id ? findTerm(x, x.route.id) : null, at = !term ? '' : term.kind === 'block' ? term.item.id : term.kind === 'concept' ? m.schemes.find((s) => s.id === (term.item as Concept).scheme)?.block : (term.item as Partial<{ block: string }>).block ?? '';
  return [h('div', { class: 'panel-h' }, h('h2', null, t('ontology')), h('button', { type: 'button', class: 'ico shut', 'aria-label': t('close'), onclick: shut }, icon('close'))),
    h('div', { class: 'intro' }, h('p', null, t('ontoIntro', { b: m.blocks.length })), h('p', { class: 'small' }, t('ontoCount', { b: m.blocks.length, k: m.classes.length, a: m.attributes.length, s: m.schemes.length, c: m.concepts.length, r: m.relations.length }))),
    h('ul', { class: 'dims common' }, m.blocks.map((b) => h('li', null, h('a', { class: 'dim', href: termHref(x, b.id), 'aria-current': at === b.id ? 'true' : null }, h('span', null, say(b)), h('span', { class: 'n' }, m.attributes.filter((a) => a.block === b.id).length)))))];
}
