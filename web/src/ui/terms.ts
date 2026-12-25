/* 概念体系里的一项：板块、对象、一组答案、概念、问题、关系；星空里的一簇 */
import { loadDetails } from '../data/load';
import type { Group } from '../data/query';
import type { Attribute, Bi, Concept, Example, NotSame, Relation, Tier } from '../types';
import type { Ctx } from './ctx';
import { countryHref, countryName, failed, mark, rowOf, skyHref, termHref, whyText } from './ctx';
import { h, swap } from './dom';
import { sumLine } from './left';
import { write } from './route';
import { countries, now, order, say, t } from './words';
import type { Word } from './words';

const TIER: Record<Tier, Word> = { core: 'tierCore', full: 'tierFull', front: 'tierFront', derived: 'tierDerived' };
type Named = Bi & { id: string };

export type Term = { kind: 'block' | 'class' | 'scheme' | 'concept' | 'attribute' | 'relation'; item: Named };
export function findTerm(x: Ctx, id: string): Term | null {
  const m = x.model;
  const look: [Term['kind'], Named[]][] = [['concept', m.concepts], ['class', m.classes], ['attribute', m.attributes], ['block', m.blocks], ['scheme', m.schemes], ['relation', m.relations]];
  for (const [kind, list] of look) { const item = list.find((q) => q.id === id); if (item) return { kind, item }; }
  // 分簇项的编号比属性多一段“.对象”
  const attr = x.q.dims.get(id)?.attr;
  return attr && attr !== id ? findTerm(x, attr) : null;
}

const head = (kind: Word, trail: (Element | string | null)[], item: Bi, id?: string): Element[] => [h('p', { class: 'kind' }, t(kind), trail.filter((q) => !!q).map((q) => [' · ', q])), h('h2', { tabindex: -1, 'data-id': id }, say(item))];
const part = (w: Word, body: Element | string | null | undefined | false): Element[] => (body ? [h('h3', null, t(w)), typeof body === 'string' ? h('p', null, body) : body] : []);
const link = (x: Ctx, item: Named & { short?: Bi }): Element => h('a', { href: termHref(x, item.id) }, say(item));
const links = (x: Ctx, items: Named[]): Element | null => (items.length ? h('ul', { class: 'terms' }, items.map((i) => h('li', null, link(x, i)))) : null);
function notSame(x: Ctx, list?: NotSame[]): Element | null {
  return list?.length ? h('ul', { class: 'plain' }, list.map((n) => { const it = n.id ? findTerm(x, n.id)?.item : undefined; return h('li', null, it && [link(x, it), now() === 'zh' ? '：' : ': '], say(n)); })) : null;
}
/** 例子后面接主张编号，点了去那一国看原条文 */
const examples = (list: Example[] | undefined): Element | null => (list?.length ? h('ul', { class: 'plain' }, list.map((e) => h('li', null, say(e), e.claims?.map((id) => [' ', h('a', { class: 'claim-id', href: write({ view: 'country', id: id.slice(0, 2), sel: 'm.' + id }) }, id)])))) : null);
/** 问什么、怎么判断、不是什么、例子。单独一份文件，到了再填进来 */
export function detail(x: Ctx, id: string): Element {
  const box = h('div');
  const fill = (): void => void loadDetails().then((all) => { const d = all[id]; swap(box, d && [part('ask', d.ask && say(d.ask)), part('test', d.test && say(d.test)), part('notSame', notSame(x, d.notSame)), part('eg', examples(d.eg))]); }, () => swap(box, failed(t('failDetail'), fill)));
  fill();
  return box;
}
export function chips(x: Ctx, ids: string[], cap = 24): Element {
  const list = [...ids].sort((a, b) => order(countryName(x, a), countryName(x, b))), li = (id: string): Element => h('li', null, h('a', { href: countryHref(x, id) }, countryName(x, id)));
  const ul = h('ul', { class: 'chips' }, list.slice(0, cap).map(li));
  if (list.length > cap) ul.append(h('li', null, h('button', { type: 'button', class: 'link', onclick: (e: Event) => { (e.currentTarget as Element).parentElement!.remove(); ul.append(...list.slice(cap).map(li)); } }, t('more', { n: list.length - cap }))));
  return ul;
}

export function termPanel(x: Ctx, term: Term): Element[] {
  const m = x.model, blockOf = (id: string): Element | null => { const b = m.blocks.find((q) => q.id === id); return b ? h('a', { href: termHref(x, id) }, say(b)) : null; };
  if (term.kind === 'concept') {
    const c = term.item as Concept, scheme = m.schemes.find((s) => s.id === c.scheme)!, parent = c.parent ? x.q.concepts.get(c.parent) : undefined, used = x.q.usedBy(c.id), dims = x.index.dims.filter((d) => d.scheme === c.scheme);
    const siblings = m.concepts.filter((q) => q.scheme === c.scheme && q.parent === c.parent && q.id !== c.id);
    return [...head('kConcept', [link(x, scheme)], c, c.id), h('p', { class: 'def' }, say(c.def)),
      detail(x, c.id),
      ...part('parent', parent && h('p', null, link(x, parent))), ...part('kids', links(x, (x.q.children.get(c.id) ?? []).map((i) => x.q.concepts.get(i)!))),
      h('h3', null, t('usedBy'), used.length ? h('span', { class: 'n' }, used.length) : null), used.length ? chips(x, used) : h('p', { class: 'small' }, t('usedNone')),
      dims.length ? h('div', { class: 'acts col' }, h('p', { class: 'small' }, t('groupSome')), dims.map((d) => { const g = x.q.groupsOf(d.id).find((q) => q.key === c.id); return h('a', { class: 'btn', href: skyHref(x, { by: d.id, filters: [], sel: 'c.' + c.id }) }, say(d), h('span', { class: 'n' }, g ? g.countries.length : 0)); })) : null,
      ...part('inScheme', links(x, siblings))].filter(Boolean) as Element[];
  }
  if (term.kind === 'attribute') {
    const a = term.item as Attribute, cls = m.classes.find((q) => q.id === a.of), scheme = m.schemes.find((s) => s.id === a.scheme), dims = x.index.dims.filter((d) => d.attr === a.id);
    return [...head('kAttribute', [blockOf(a.block)], a, a.id), h('p', { class: 'def' }, say(a.def)), h('p', { class: 'small' }, t(TIER[a.tier]), cls && [' · ', t('onClass'), now() === 'zh' ? '：' : ': ', link(x, cls)]),
      dims.length === 1 ? h('p', { class: 'acts' }, h('a', { class: 'btn main', href: skyHref(x, { by: dims[0]!.id, filters: [] }) }, t('groupIt'))) : dims.length ? h('div', { class: 'acts col' }, h('p', { class: 'small' }, t('groupSome')), dims.map((d) => h('a', { class: 'btn', href: skyHref(x, { by: d.id, filters: [] }) }, say(d)))) : null,
      detail(x, a.id),
      ...dims.flatMap((d) => [h('h3', null, dims.length > 1 ? say(d) : t('answers')), groupList(x, d.id)]),
      ...(dims.length ? [] : part('kScheme', scheme && h('p', null, link(x, scheme)))),
    ].filter(Boolean) as Element[];
  }
  if (term.kind === 'class') {
    const c = m.classes.find((q) => q.id === term.item.id)!, up: string[] = [];
    for (let k = c as typeof c | undefined; k; k = k.parent ? m.classes.find((q) => q.id === k!.parent) : undefined) up.push(k.id);
    const rel = m.relations.filter((r) => up.includes(r.from) || up.includes(r.to));
    return [...head('kClass', [blockOf(c.block)], c, c.id), h('p', { class: 'def' }, say(c.def)), detail(x, c.id),
      ...part('parent', c.parent && h('p', null, link(x, m.classes.find((q) => q.id === c.parent)!))), ...part('kids', links(x, m.classes.filter((q) => q.parent === c.id))), ...part('attrsOf', links(x, m.attributes.filter((a) => up.includes(a.of)))), ...part('relOf', links(x, rel))];
  }
  if (term.kind === 'scheme') {
    const s = m.schemes.find((q) => q.id === term.item.id)!;
    const tree = (parent: string | null): Element => h('ul', { class: 'tree' }, m.concepts.filter((c) => c.scheme === s.id && c.parent === parent).map((c) => h('li', null, link(x, c), h('span', { class: 'n' }, x.q.usedBy(c.id).length), x.q.children.get(c.id)?.length ? tree(c.id) : null)));
    return [...head('kScheme', [blockOf(s.block)], s, s.id), h('p', { class: 'def' }, say(s.def)), h('h3', null, t('gConcept')), tree(null), ...part('usesScheme', links(x, m.attributes.filter((a) => a.scheme === s.id)))];
  }
  if (term.kind === 'relation') {
    const r = term.item as Relation, a = m.classes.find((c) => c.id === r.from), b = m.classes.find((c) => c.id === r.to);
    return [...head('kRelation', [], r, r.id), h('p', { class: 'def' }, say(r.def)), a && b ? h('p', { class: 'small' }, t('fromTo', { a: say(a), b: say(b) })) : null, ...part('inverse', r.inverse && say(r.inverse)), detail(x, r.id)].filter(Boolean) as Element[];
  }
  const b = m.blocks.find((q) => q.id === term.item.id)!;
  return [...head('kBlock', [], b, b.id), h('p', { class: 'def' }, say(b.def)), ...part('classesIn', links(x, m.classes.filter((q) => q.block === b.id))), ...part('attrsIn', links(x, m.attributes.filter((q) => q.block === b.id))), ...part('schemesIn', links(x, m.schemes.filter((q) => q.block === b.id)))];
}

/** 一项下面的各种取值和国家数 */
export function groupList(x: Ctx, by: string): Element {
  return h('div', null, h('ul', { class: 'counts' }, x.q.groupsOf(by).map((g) => h('li', { style: `--d:${g.depth}` }, g.kind === 'state' && mark(g.key.slice(1) as 'open'), h('a', { href: skyHref(x, { by, filters: [{ dim: by, keys: [g.key] }] }) }, say(g.name)), h('span', { class: 'n' }, g.countries.length)))), sumLine(x, by));
}

/** 星空里的一簇：地区、数值、状态。概念另有自己的说明 */
export function groupPanel(x: Ctx, by: string, g: Group): Element[] {
  const kind: Word = g.kind === 'region' ? 'kRegion' : g.kind === 'state' ? 'kState' : 'kValue', def = g.kind === 'state' ? x.model.states.find((s) => '~' + s.id === g.key)?.def : undefined;
  return [...head(kind, [by === 'region' ? null : say(x.q.dimName(by))], g.full), def ? h('p', { class: 'def' }, say(def)) : null, h('p', { class: 'acts' }, h('a', { class: 'btn', href: skyHref(x, { by, filters: [{ dim: by, keys: [g.key] }] }) }, t('lightOnly'))),
    ...byWhy(x, by, g)].filter(Boolean) as Element[];
}
/** 不适用的那一簇，知道原因的按原因分开列 */
function byWhy(x: Ctx, by: string, g: Group): Element[] {
  const sets = new Map<string, string[]>();
  for (const id of g.countries) { const why = g.key === '~na' ? whyText(rowOf(x, id)?.facets[by]) : ''; sets.set(why, [...(sets.get(why) ?? []), id]); }
  return [...sets].sort((a, b) => Number(!a[0]) - Number(!b[0])).flatMap(([why, ids]) => [h('h3', null, countries(ids.length)), why && h('p', { class: 'small' }, why), chips(x, ids, 60)]).filter(Boolean) as Element[];
}
