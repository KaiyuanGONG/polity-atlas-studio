/* 两国对比的开始页：选两国，或者从现成的几对里挑一对。地址里的国家不对、两边一样，也落到这里。 */
import { PAIRS } from '../pair/pairs';
import type { Ctx } from './ctx';
import { rowOf, shortName } from './ctx';
import { h, swap } from './dom';
import { PAPERS } from './papers';
import { PairBar } from './pick';
import type { Route } from './route';
import { write } from './route';
import { now, say, t } from './words';

/** 法德这一对有单独画的一页，次序不论 */
export const ownPair = (r: Route): boolean => PAPERS.compare && [r.id, r.to].sort().join() === 'DE,FR';
/** 地址里两国都认得，又不是同一国 */
export const goodPair = (x: Ctx): boolean => !!x.route.to && x.route.id !== x.route.to && !!rowOf(x, x.route.id) && !!rowOf(x, x.route.to);
/** 英文国名里自己带 and 的，不再用 and 连 */
export const pairName = (x: Ctx, A: string, B: string): string => { const a = shortName(x, A), b = shortName(x, B); return t(/ and /.test(a + b) ? 'pairOf2' : 'pairOf', { a, b }); };

export function pairsPage(x: Ctx): Element[] {
  const { id: A, to: B } = x.route, bad = [...new Set([A, B])].filter((c) => c && !rowOf(x, c)), same = !!A && A === B && !bad.length;
  const why = [...bad.map((c) => { const none = x.index.without.find((w) => w.id === c); return none ? [t('pairNoData', { x: say(none) }), now() === 'zh' ? '' : ' ', h('a', { href: write({ view: 'country', id: c }) }, t('seeWhy'))] : t('pairBad', { x: c }); }), same ? t('pairSame') : ''].filter(Boolean);
  let at: [string, string] = [bad.includes(A) ? '' : A, same || bad.includes(B) ? '' : B];
  const note = h('p', { class: 'small', role: 'status' }), go = h('button', { type: 'submit', class: 'btn main' }, t('pairGo'));
  const bar = new PairBar(() => x, ...at, (a, b) => { at = [a, b]; swap(note); if (a && b) go.focus(); else bar.need(); });
  return [h('h1', { tabindex: -1 }, t('pairs')), h('p', { class: 'lead' }, t('pairIntro')),
    why.length > 0 && h('div', { class: 'warn', role: 'alert' }, why.map((w) => h('p', null, w))),
    h('form', { class: 'pairform', onsubmit: (e: Event) => { e.preventDefault(); if (bar.need()) swap(note, t('pickNeed')); else x.go({ view: 'compare', id: at[0], to: at[1] }); } }, bar.el, h('p', { class: 'acts' }, go), note),
    h('h2', null, t('pairReady')),
    h('ul', { class: 'pairs' },
      PAPERS.compare && h('li', { class: 'own' }, h('a', { href: write({ view: 'compare', id: 'FR', to: 'DE' }) }, pairName(x, 'FR', 'DE')), h('p', null, t('compareIntro'))),
      PAIRS.map((p) => h('li', null, h('a', { href: write({ view: 'compare', id: p.a, to: p.b }) }, pairName(x, p.a, p.b)), h('p', null, say(p.say))))),
  ].filter(Boolean) as Element[];
}
