/* 依据：主张的中英文、条款号、来源链接和等级、是不是惯例、条文摘录。点开才建。 */
import { loadArticles } from '../data/load';
import type { Article, Cite, Claim, Country } from '../types';
import { h, icon, swap } from './dom';
import { now, other, say, t } from './words';
import type { Word } from './words';

const GRADE: Record<string, Word> = { A: 'gradeA', B: 'gradeB', C: 'gradeC' };
const BASIS: Record<string, [Word, Word]> = { practice: ['practice', 'practiceLong'], judgment: ['judgment', 'judgmentLong'] };

/** 开新窗口的外部链接 */
export const away = (url: string, text: string): Element | string => (url ? h('a', { href: url, target: '_blank', rel: 'noopener noreferrer', class: 'away' }, text, icon('out'), h('span', { class: 'sr' }, now() === 'zh' ? `（${t('newWindow')}）` : ` (${t('newWindow')})`)) : text);
/** 是惯例、判决或事例的，在取值旁边直接写出来 */
export function basisTag(basis?: string, event?: boolean): Element | null {
  if (event) return h('span', { class: 'tag', title: t('eventLong') }, t('event'));
  const w = basis ? BASIS[basis] : undefined;
  return w ? h('span', { class: 'tag', title: t(w[1]) }, t(w[0])) : null;
}

function excerpt(a: Article): Element {
  const otherText = now() === 'en' ? a.en : a.zh;
  return h('div', { class: 'art' }, h('p', { class: 'art-no' }, [now() === 'zh' ? a.law : '', a.no, now() === 'zh' ? a.para : ''].filter(Boolean).join(' ')),
    a.orig && h('blockquote', { lang: '' , dir: 'auto' }, a.orig),
    otherText && otherText !== a.orig && [h('p', { class: 'art-t' }, now() === 'en' ? t('english') : t('translation')), h('p', null, otherText)]);
}

/** 条款号、来源链接、等级和版本 */
function source(ref: string, s: { url: string; title: string; grade?: string; version?: string }): Element {
  const more = [s.grade ? (GRADE[s.grade] ? t(GRADE[s.grade]!) : t('grade', { x: s.grade })) : '', s.version].filter(Boolean).join(' · ');
  return h('li', null, h('span', { class: 'ref', dir: 'auto' }, ref), ' ', away(s.url, s.title || t('source')), more && h('span', { class: 'src-m' }, more));
}

export function claimCard(c: Claim, cc: string, open = false): Element {
  const arts = h('div', { class: 'arts' });
  loadArticles(cc).then((a) => {
    const hit = (a.claims[c.id] ?? []).map((i) => a.articles[i]).filter((x): x is Article => !!x);
    if (hit.length) swap(arts, h('details', { open }, h('summary', null, t('article')), hit.map(excerpt)));
  }, () => { /* 有的国家没有摘录，不算错 */ });
  return h('article', { class: 'claim' },
    h('p', { class: 'claim-t' }, say(c), basisTag(c.basis, c.event)),
    h('p', { class: 'claim-o', lang: now() === 'zh' ? 'en' : 'zh-CN' }, other(c)),
    c.when && h('p', { class: 'claim-w' }, h('b', null, t('when')), ' ', say(c.when)),
    h('ul', { class: 'src' }, c.sources.map((s) => source(s.ref, s))),
    arts,
    h('p', { class: 'claim-id' }, c.id, c.from ? ' · ' + t('since', { d: c.from }) : '', c.to ? ' · ' + t('until', { d: c.to }) : '', c.review === 'single-pass' ? ' · ' + t('single') : ''));
}

/** 取值旁边的“依据”。推出来的值，依据是它用到的那些取值的依据 */
export function evidence(country: Country, claims: string[], what: string, cites: Cite[] = [], from?: { name: string; text: string }[]): Element | null {
  const list = [...new Set(claims)].map((id) => country.claims.find((c) => c.id === id)).filter((c): c is Claim => !!c);
  const texts = cites.filter((q, i) => cites.findIndex((p) => p.article === q.article && p.quote === q.quote) === i);
  if (!list.length && !texts.length && !from?.length) return null;
  const body = h('div', { class: 'ev-body' });
  const box = h('details', { class: 'ev' }, h('summary', { 'aria-label': t('evidenceOf', { x: what }) }, t('evidence')), body);
  box.addEventListener('toggle', () => {
    if (!(box as HTMLDetailsElement).open || body.childElementCount) return;
    swap(body,
      from?.length ? h('div', { class: 'from' }, h('p', { class: 'small' }, t('usedValues')), h('ul', null, from.map((f) => h('li', null, f.name, now() === 'zh' ? '：' : ': ', h('b', null, f.text))))) : null,
      texts.map((q) => h('article', { class: 'claim' }, h('p', { class: 'art-t' }, t('quoted')), q.quote && h('blockquote', { lang: '', dir: 'auto' }, q.quote), h('ul', { class: 'src' }, source(q.article, q)), q.note && h('p', { class: 'note' }, say(q.note)))),
      list.map((c) => claimCard(c, country.id)));
  });
  return box;
}
