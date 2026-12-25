/* 列表：和图上一样的内容，用表格写出来，键盘和读屏能用 */
import type { Country } from '../types';
import { answer } from './country';
import type { Ctx } from './ctx';
import { countryName, mark, rowOf, termHref, typeName } from './ctx';
import { h } from './dom';
import { filterBar, sumLine } from './left';
import { write } from './route';
import { countries, now, order, say, t } from './words';

export function skyList(x: Ctx): Element[] {
  const r = x.route, lit = x.q.matchFilters(r.filters), dim = r.by === 'region' ? null : x.q.dims.get(r.by) ?? null, seen = new Set<string>();
  // 上级概念的国家已经在下级里列过的，不再重复；一国有几个取值的，在每一簇里都出现
  const groups = x.q.groupsOf(r.by).map((g) => ({ g, ids: (g.kind === 'concept' ? g.countries.filter((c) => x.q.keysOf(c, r.by).includes(g.key)) : g.countries).filter((c) => !lit || lit.has(c)) })).filter((q) => q.ids.length);
  for (const q of groups) q.ids.forEach((i) => seen.add(i));
  return [
    h('h1', null, say(x.q.dimName(r.by)), h('span', { class: 'n' }, countries(seen.size))), h('div', { class: 'only-small' }, filterBar(x, lit)), !lit && x.q.totalOf(r.by).twice > 0 && sumLine(x, r.by),
    ...groups.map(({ g, ids }) => h('table', { class: 'grid' }, h('caption', null, g.kind === 'state' && mark(g.key.slice(1) as 'open'), g.kind === 'concept' ? h('a', { href: write({ ...r, sel: 'c.' + g.key }) }, say(g.full)) : say(g.full), h('span', { class: 'n' }, ids.length)),
      h('thead', null, h('tr', null, h('th', { scope: 'col' }, t('colCountry')), dim && h('th', { scope: 'col' }, t('colRegion')), h('th', { scope: 'col', class: 'wide' }, dim ? t('colValue') : say(x.q.dimName('lowerHouseElection'))), h('th', { scope: 'col', class: 'num' }, t('colClaims')))),
      h('tbody', null, [...ids].sort((a, b) => order(countryName(x, a), countryName(x, b))).map((id) => h('tr', { 'data-on': r.sel === id }, h('th', { scope: 'row' }, h('a', { href: write({ ...r, sel: id }) }, countryName(x, id))), dim && h('td', null, answer(x, id, null)), h('td', { class: 'wide' }, answer(x, id, dim ?? x.q.dims.get('lowerHouseElection')!)), h('td', { class: 'num' }, rowOf(x, id)!.claims)))))),
    !groups.length && h('p', null, t('noMatch')),
  ].filter(Boolean) as Element[];
}

export function countryList(x: Ctx, c: Country): Element[] {
  const at = (key: string | null): Element | string => { const e = c.entities.find((q) => q.id === key); return e ? h('a', { href: write({ ...x.route, sel: 'e.' + e.id }) }, say(e)) : '—'; };
  const types = [...new Set(c.entities.map((e) => e.type))].sort((a, b) => ORDER.indexOf(a) - ORDER.indexOf(b));
  const links = (id: string): number => c.claims.filter((q) => q.s === id || q.o === id).length;
  return [h('h1', null, countryName(x, c.id)),
    h('h2', null, t('entityList')),
    ...types.map((k) => { const list = c.entities.filter((e) => e.type === k); return h('table', { class: 'grid' }, h('caption', null, typeName(k), h('span', { class: 'n' }, list.length)), h('thead', null, h('tr', null, h('th', { scope: 'col' }, t('colName')), h('th', { scope: 'col', class: 'wide' }, t('native')), h('th', { scope: 'col', class: 'num' }, t('colLinks')))), h('tbody', null, list.map((e) => h('tr', null, h('th', { scope: 'row' }, at(e.id)), h('td', { class: 'wide', dir: 'auto' }, e.native ?? ''), h('td', { class: 'num' }, links(e.id)))))); }),
    h('h2', null, t('relationList')),
    h('table', { class: 'grid rel3' }, h('caption', { class: 'sr' }, t('relationList')), h('thead', null, h('tr', null, h('th', { scope: 'col' }, t('colFrom')), h('th', { scope: 'col' }, t('colVerb')), h('th', { scope: 'col' }, t('colTo')))),
      h('tbody', null, c.claims.map((q) => h('tr', null, h('td', null, at(q.s)), h('td', null, h('a', { href: write({ ...x.route, sel: 'm.' + q.id }), 'aria-label': say(q) }, say(q.verb))), h('td', null, q.o === q.s ? t('itself') : at(q.o))))))];
}
const ORDER = ['State', 'Office', 'Body', 'Chamber', 'Group', 'Procedure', 'Function', 'Category'];

export function ontologyList(x: Ctx): Element[] {
  const m = x.model, a = (id: string, name: string, n?: number): Element => h('li', null, h('a', { href: write({ ...x.route, id }) }, name), n !== undefined && h('span', { class: 'n' }, n));
  const tree = (scheme: string, parent: string | null): Element => h('ul', { class: 'tree' }, m.concepts.filter((c) => c.scheme === scheme && c.parent === parent).map((c) => { const li = a(c.id, say(c), x.q.usedBy(c.id).length); if (x.q.children.has(c.id)) li.append(tree(scheme, c.id)); return li; }));
  // 一共一千多项，展开哪一块才建哪一块
  const lazy = (cls: string, title: Element | string, n: number, fill: () => (Element | null)[]): Element => {
    const box = h('details', { class: cls }, h('summary', null, h('span', null, title), h('span', { class: 'n' }, n)));
    box.addEventListener('toggle', (e) => { if (e.target === box && box.open && box.childElementCount === 1) box.append(...fill().filter((q): q is Element => !!q)); });
    return box;
  };
  const sub = (title: string, items: Element[]): Element | null => (items.length ? h('div', null, h('h3', null, title), h('ul', { class: 'terms' }, items)) : null);
  return [h('h1', null, t('ontology')), h('p', { class: 'lead' }, t('ontoIntro', { b: m.blocks.length })),
    ...m.blocks.map((b) => lazy('blk big', say(b), m.attributes.filter((q) => q.block === b.id).length, () => [
      h('p', { class: 'def' }, h('a', { href: termHref(x, b.id) }, say(b)), now() === 'zh' ? '：' : ': ', say(b.def)),
      sub(t('gClass'), m.classes.filter((q) => q.block === b.id).map((q) => a(q.id, say(q)))), sub(t('gAttribute'), m.attributes.filter((q) => q.block === b.id).map((q) => a(q.id, say(q)))),
      h('div', null, h('h3', null, t('schemesIn')), m.schemes.filter((q) => q.block === b.id).map((s) => lazy('blk', say(s), m.concepts.filter((c) => c.scheme === s.id).length, () => [tree(s.id, null)])))]))];
}
