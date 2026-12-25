/* 一国：概况、答案最接近的国家、按 15 块列出的答案和条文；机构、单条资料、某一项的答案 */
import { nearest } from '../graph/near';
import type { Attribute, Cite, Claim, Country, Derived, Dim, Value } from '../types';
import type { Ctx } from './ctx';
import { countryHref, countryName, mark, rowOf, skyHref, stateName, termHref, typeName, whyText } from './ctx';
import { h, icon } from './dom';
import { basisTag, claimCard, evidence } from './evidence';
import { hasPaper } from './papers';
import { write } from './route';
import { detail, groupList } from './terms';
import { now, say, t } from './words';

/** 哪几块是展开的。换一国时照样展开，方便对着看 */
const open = new Set<string>(['headBlock']);

/** 一项的答案写成一行，可以点到概念 */
export function answer(x: Ctx, id: string, dim: Dim | null): Element {
  if (!dim) return h('span', null, say(x.index.regions.find((r) => r.id === rowOf(x, id)?.region)));
  const f = rowOf(x, id)?.facets[dim.id];
  if (!f || f.s !== 'stated') return h('span', { class: 'st' }, mark(f?.s ?? 'open'), stateName(x, f?.s ?? 'open'));
  if (f.v?.length) return h('span', { class: 'vals' }, f.v.map((c, i) => [i > 0 && (now() === 'zh' ? '；' : '; '), concept(x, c)]));
  return h('span', null, say(f.n));
}
const concept = (x: Ctx, id: string): Element | string => { const c = x.q.concepts.get(id); return c ? h('a', { href: termHref(x, id) }, say(c)) : id; };

export function countryPanel(x: Ctx, id: string, c: Country): Element[] {
  const row = rowOf(x, id)!, inside = x.route.view === 'country', near = nearest(x.index, id);
  const glance = x.index.common.filter((d) => d !== 'region').map((d) => x.q.dims.get(d)!);
  return [
    h('p', { class: 'kind' }, say(x.index.regions.find((r) => r.id === row.region)), ' · ', h('span', { title: t('claimsWhat') }, t('claimsN', { n: row.claims }))),
    h('h2', { tabindex: -1 }, say(row)),
    (row.native || (row.full && say(row.full) !== say(row))) && h('p', { class: 'native' }, [row.full && say(row.full) !== say(row) ? say(row.full) : '', row.native ?? ''].filter(Boolean).join(' · ')),
    h('p', { class: 'acts' }, !inside && h('a', { class: 'btn main', href: write({ view: 'country', id }) }, t('enter')), hasPaper(id) && h('a', { class: 'btn', href: write({ view: 'paper', id }) }, t('paper')), h('a', { class: 'btn', href: write({ view: 'compare', id }) }, t('pairWith')), inside && h('a', { class: 'btn', href: skyHref(x, { sel: id }) }, t('backSky'))),
    h('h3', null, t('atGlance')),
    h('dl', { class: 'facts' }, glance.map((d) => h('div', null, h('dt', null, h('a', { href: inside ? itemHref(x, d.id) : skyHref(x, { by: d.id, sel: id }) }, say(d))), h('dd', null, answer(x, id, d), row.facets[d.id]?.why && row.facets[d.id]!.s === 'na' && h('p', { class: 'note' }, whyText(row.facets[d.id])))))),
    h('h3', null, t('near')),
    near.length ? [h('ul', { class: 'near' }, near.map((n) => h('li', null, h('a', { href: countryHref(x, n.id) }, countryName(x, n.id)), h('span', { class: 'small' }, t('nearSame', { n: n.same, of: n.of }))))), h('p', { class: 'small' }, t('nearHow'))] : h('p', { class: 'small' }, t('nearNone')),
    h('h3', null, t('byBlock')),
    ...x.model.blocks.map((b) => block(x, c, b.id, say(b))),
  ].filter(Boolean) as Element[];
}

function block(x: Ctx, c: Country, id: string, name: string): Element {
  const attrs = new Map(x.model.attributes.filter((a) => a.block === id).map((a) => [a.id, a]));
  const said = c.answers.filter((a) => a.block === id), values = c.values.filter((v) => attrs.has(v.attr) && v.state !== 'open'), derived = c.derived.filter((d) => attrs.has(d.attr) && (d.status === 'derived' || d.status === 'noClass'));
  // 下面没有单独写出来的项，也要说明是没核实还是不适用
  const has = new Set([...values, ...derived].map((v) => v.obj + '.' + v.attr)), row = rowOf(x, c.id)!;
  const rest = x.index.dims.filter((d) => d.block === id && !(c.on[d.id] ?? []).some((o) => has.has(o + '.' + d.attr)));
  const gaps = rest.filter((d) => row.facets[d.id]!.s === 'open'), none = rest.filter((d) => row.facets[d.id]!.s === 'na');
  const n = new Set([...values, ...derived].map((v) => v.obj + '.' + v.attr)).size + said.filter((a) => a.state !== 'open').length;
  const body = h('div', { class: 'blk-body' });
  const box = h('details', { class: 'blk', open: open.has(id) }, h('summary', null, h('span', null, name), h('span', { class: 'n' }, n)), body) as HTMLDetailsElement;
  const fill = (): void => {
    if (body.childElementCount) return;
    if (said.length) body.append(h('ul', { class: 'said' }, said.map((a) => h('li', null, h('p', { class: 'ask' }, say(a.ask)), h('p', null, a.state !== 'stated' && h('span', { class: 'st' }, mark(a.state), stateName(x, a.state), a.zh ? (now() === 'zh' ? '。' : '. ') : ''), a.zh && a.en ? say({ zh: a.zh, en: a.en }) : ''), evidence(c, a.claims, say(a.ask))))));
    const objs = c.objects.filter((o) => values.some((v) => v.obj === o.id) || derived.some((d) => d.obj === o.id));
    for (const o of objs) {
      const rows: Element[] = [];
      for (const a of attrs.values()) {
        const mine = values.filter((v) => v.obj === o.id && v.attr === a.id), d = derived.find((q) => q.obj === o.id && q.attr === a.id);
        if (mine.length) rows.push(attrRow(x, c, a, mine));
        if (d) rows.push(derivedRow(x, c, a, d));
      }
      if (rows.length) body.append(o.class === 'state' ? h('span', { class: 'sr' }, say(o)) : h('h4', null, o.entity && c.entities.some((e) => e.id === o.entity) ? h('a', { href: write({ view: 'country', id: c.id, sel: 'e.' + o.entity }) }, say(o)) : say(o)), h('dl', { class: 'facts' }, rows));
    }
    const list = (s: 'open' | 'na', name: string, dims: Dim[]): void => { if (dims.length) body.append(h('details', { class: 'gaps' }, h('summary', null, mark(s), name), h('ul', null, dims.map((g) => h('li', null, h('a', { href: itemHref(x, g.id, c.id) }, say(g))))))); };
    list('open', t('notYet', { n: gaps.length }), gaps); list('na', t('naList', { n: none.length }), none);
    if (!body.childElementCount) body.append(h('p', { class: 'small' }, t('nothingYet')));
  };
  if (box.open) fill();
  box.addEventListener('toggle', (e) => { if (e.target !== box) return; if (box.open) { open.add(id); fill(); } else open.delete(id); });
  return box;
}

function derivedRow(x: Ctx, c: Country, a: Attribute, d: Derived): Element {
  const used = d.used ?? [];
  return h('div', null, h('dt', null, h('a', { href: termHref(x, a.id) }, say(a))), h('dd', null, h('p', null, d.is?.length ? d.is.map((i, k) => [k > 0 && (now() === 'zh' ? '；' : '; '), concept(x, i)]) : t('noClass'), h('span', { class: 'tag', title: t('derivedLong') }, t('derivedTag'))), evidence(c, basisOf(c, used), say(a), citesOf(c, used), usedText(x, c, used))));
}

/** 一国页里打开某一项 */
export const itemHref = (x: Ctx, dim: string, id = x.route.id): string => write({ view: 'country', id, sel: 'd.' + dim, list: x.route.view === 'country' && x.route.list });

/** 图上点了一颗属性星：这一国怎么答，一步去按它分簇的星空 */
export function itemPanel(x: Ctx, c: Country, id: string): Element[] | null {
  const dim = x.q.dims.get(id), a = x.model.attributes.find((q) => q.id === dim?.attr), f = rowOf(x, c.id)?.facets[id];
  if (!dim || !a || !f) return null;
  const objs = c.on[id] ?? [], why = whyText(f), state = f.s === 'stated' ? undefined : x.model.states.find((s) => s.id === f.s);
  const rows = objs.map((o) => {
    const mine = c.values.filter((v) => v.obj === o && v.attr === a.id), d = c.derived.find((q) => q.obj === o && q.attr === a.id && (q.status === 'derived' || q.status === 'noClass')), at = c.objects.find((q) => q.id === o);
    const row = mine.length ? attrRow(x, c, a, mine) : d ? derivedRow(x, c, a, d) : null;
    // 左边写是哪个职位、哪一组席位，问题的名字标题里已经有了
    if (row) row.querySelector('dt')!.replaceChildren(at?.class === 'state' || !at ? countryName(x, c.id) : say(at));
    return row;
  }).filter((r) => !!r);
  return [
    h('p', { class: 'kind' }, h('a', { href: write({ view: 'country', id: c.id }) }, countryName(x, c.id)), ' · ', h('a', { href: termHref(x, dim.block) }, say(x.model.blocks.find((b) => b.id === dim.block)))),
    h('h2', { tabindex: -1, 'data-id': id }, say(dim)),
    h('p', { class: 'lead-a' }, answer(x, c.id, dim)),
    why ? h('p', { class: 'def' }, why) : state && h('p', { class: 'def' }, say(state.def)),
    h('p', { class: 'acts' }, h('a', { class: 'btn main', href: skyHref(x, { by: id, filters: [], sel: c.id }) }, t('groupIt'))),
    rows.length ? h('h3', null, t('evidence')) : null, rows.length ? h('dl', { class: 'facts' }, rows) : null,
    h('h3', null, t('answers')), groupList(x, id), detail(x, a.id),
  ].filter(Boolean) as Element[];
}

function attrRow(x: Ctx, c: Country, a: Attribute, list: Value[]): Element {
  return h('div', null, h('dt', null, h('a', { href: termHref(x, a.id) }, say(a))), h('dd', null, list.map((v) => h('div', { class: 'val' + (v.past ? ' past' : '') },
    h('p', null, v.state === 'stated' ? (v.concepts?.length === 1 ? concept(x, v.concepts[0]!) : say(v.text)) : h('span', { class: 'st' }, mark(v.state), stateName(x, v.state)),
      basisTag(v.basis), v.past && h('span', { class: 'tag' }, t('past')), v.later && h('span', { class: 'tag' }, t('later')),
      (v.from || v.until) && h('span', { class: 'small' }, ' ', [v.from && t('since', { d: v.from }), v.until && t('until', { d: v.until })].filter(Boolean).join(now() === 'zh' ? '，' : ', '))),
    v.note && h('p', { class: 'note' }, say(v.note)),
    evidence(c, v.claims, say(a), v.cite ? [v.cite] : [])))));
}

const valuesOf = (c: Country, used: string[]): Value[] => used.flatMap((u) => { const [o, a] = u.split('.'); return c.values.filter((v) => v.obj === o && v.attr === a && !v.past && !v.later); });
const citesOf = (c: Country, used: string[]): Cite[] => valuesOf(c, used).flatMap((v) => v.cite ?? []);
const basisOf = (c: Country, used: string[]): string[] => valuesOf(c, used).flatMap((v) => v.claims);
function usedText(x: Ctx, c: Country, used: string[]): { name: string; text: string }[] {
  const out = valuesOf(c, used).map((v) => ({ name: [c.objects.find((o) => o.id === v.obj && o.class !== 'state'), x.model.attributes.find((a) => a.id === v.attr)].filter((q) => !!q).map((q) => say(q)).join(' · '), text: v.state === 'stated' ? say(v.text) : stateName(x, v.state) }));
  return out.filter((o, i) => out.findIndex((q) => q.name === o.name && q.text === o.text) === i);
}

/* ── 一个机构、人群或程序 ── */
export function entityPanel(x: Ctx, c: Country, id: string): Element[] | null {
  const e = c.entities.find((q) => q.id === id);
  if (!e) return null;
  const does = c.claims.filter((q) => q.s === id), done = c.claims.filter((q) => q.o === id && q.s !== id);
  const objs = c.objects.filter((o) => o.entity === id);
  const line = (q: Claim, to: string | null): Element => {
    const target = to && to !== id ? c.entities.find((n) => n.id === to) : undefined;
    return h('li', null, h('p', { class: 'rel' }, q.rel ? h('a', { class: 'verb', href: termHref(x, q.rel) }, say(q.verb)) : h('span', { class: 'verb' }, say(q.verb)), ' ', target ? h('a', { href: write({ view: 'country', id: c.id, sel: 'e.' + target.id }) }, say(target)) : ''), h('p', { class: 'rel-t' }, say(q), basisTag(q.basis, q.event)), evidence(c, [q.id], say(q.verb)));
  };
  return [
    h('p', { class: 'kind' }, h('a', { href: write({ view: 'country', id: c.id }) }, countryName(x, c.id)), ' · ', typeName(e.type)),
    h('h2', { tabindex: -1 }, say(e)),
    e.native && h('p', { class: 'native', dir: 'auto' }, e.native),
    ...objs.flatMap((o) => {
      const vals = c.values.filter((v) => v.obj === o.id && v.state !== 'open'), ids = [...new Set(vals.map((v) => v.attr))];
      return ids.length ? [h('h3', null, t('attrs')), h('dl', { class: 'facts' }, ids.map((a) => attrRow(x, c, x.model.attributes.find((q) => q.id === a)!, vals.filter((v) => v.attr === a))))] : [];
    }),
    does.length ? h('h3', null, t('does')) : null, does.length ? h('ul', { class: 'rels' }, does.map((q) => line(q, q.o))) : null,
    done.length ? h('h3', null, t('done')) : null, done.length ? h('ul', { class: 'rels' }, done.map((q) => h('li', null, h('p', { class: 'rel' }, h('a', { href: write({ view: 'country', id: c.id, sel: 'e.' + q.s }) }, say(c.entities.find((n) => n.id === q.s))), ' ', h('span', { class: 'verb' }, say(q.verb))), h('p', { class: 'rel-t' }, say(q), basisTag(q.basis, q.event)), evidence(c, [q.id], say(q.verb))))) : null,
    !does.length && !done.length ? h('p', { class: 'small' }, t('noLinks')) : null,
  ].filter(Boolean) as Element[];
}

/** 搜索里点到一条资料 */
export function claimPanel(x: Ctx, c: Country, id: string): Element[] | null {
  const q = c.claims.find((k) => k.id === id);
  if (!q) return null;
  const end = (key: string | null): Element | string => { const e = c.entities.find((n) => n.id === key); return e ? h('a', { href: write({ view: 'country', id: c.id, sel: 'e.' + e.id }) }, say(e)) : ''; };
  return [h('p', { class: 'kind' }, h('a', { href: write({ view: 'country', id: c.id }) }, countryName(x, c.id)), ' · ', t('gClaim')),
    h('h2', { tabindex: -1, class: 'mid' }, end(q.s), ' ', h('span', { class: 'verb' }, say(q.verb)), ' ', q.o !== q.s ? end(q.o) : ''), claimCard(q, c.id, true)];
}
export const backLink = (href: string, text: string): Element => h('a', { class: 'backlink', href }, icon('back'), text);
