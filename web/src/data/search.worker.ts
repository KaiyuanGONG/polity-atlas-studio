/* 搜索放在后台线程：建索引要一两秒，不能卡住星图。先建国家和概念，再载机构和条文。 */
import MiniSearch from 'minisearch';
import type { Index, Model } from '../types';

export type Kind = 'country' | 'entity' | 'concept' | 'attribute' | 'class' | 'claim';
export interface Doc { id: string; kind: Kind; key: string; cc: string; type: string; zh: string; en: string; alt: string }
export interface Hits { kind: Kind; total: number; items: Doc[] }
export type Ask = { type: 'open'; base: string } | { type: 'find'; n: number; q: string; more: Kind | '' };
export type Reply = { type: 'hits'; n: number; q: string; groups: Hits[] } | { type: 'state'; stage: 'first' | 'all' | 'half' | 'fail' };

const HAN = /\p{Script=Han}/u, WORD = /\p{Script=Han}+|(?:(?!\p{Script=Han})[\p{L}\p{N}\p{M}])+/gu;
const fold = (s: string): string => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').normalize('NFC').toLowerCase();
/** 中文按单字和双字切；查的时候两个字以上只用双字，免得一个字对上就算 */
const cut = (s: string, asking: boolean): string[] => (fold(s).match(WORD) ?? []).flatMap((w) => {
  if (!HAN.test(w)) return [w];
  const c = [...w], two = c.slice(1).map((x, i) => c[i]! + x);
  return asking ? (two.length ? two : c) : [...c, ...two];
});
const ms = new MiniSearch<Doc>({ fields: ['zh', 'en', 'alt'], storeFields: ['kind', 'key', 'cc', 'type', 'zh', 'en', 'alt'], tokenize: (s) => cut(s, false), processTerm: (s) => s });
const docs = new Map<string, Doc>();
const ORDER: Kind[] = ['country', 'entity', 'concept', 'attribute', 'class', 'claim'], CAP: Record<Kind, number> = { country: 5, entity: 6, concept: 6, attribute: 4, class: 3, claim: 5 }, LIFT: Record<Kind, number> = { country: 6, entity: 1.6, concept: 2.2, attribute: 1.6, class: 1.6, claim: 1 };

const put = (list: Doc[]): void => { for (const d of list) docs.set(d.id, d); ms.addAll(list); };
const tell = (r: Reply): void => (self as unknown as Worker).postMessage(r);

function find(n: number, q: string, more: Kind | ''): void {
  const want = fold(q.trim()), terms = cut(q, true);
  const opt = { tokenize: (s: string) => cut(s, true), prefix: (w: string) => !HAN.test(w), boostDocument: (id: string) => LIFT[docs.get(id)!.kind] };
  let hits = want ? ms.search(q, { ...opt, combineWith: 'AND' }) : [];
  if (!hits.length && terms.length > 1) hits = ms.search(q, { ...opt, combineWith: 'OR' });
  if (!hits.length) hits = ms.search(q, { ...opt, combineWith: 'OR', fuzzy: (w) => (!HAN.test(w) && w.length > 4 ? 0.25 : false) });
  // 名字和要找的一模一样、或以它开头的排最前
  const near = (d: Doc): number => { const names = [d.zh, d.en, ...d.alt.split('|')].map(fold); return names.includes(want) ? 0 : names.some((x) => x.startsWith(want)) ? 1 : 2; };
  const by = new Map<Kind, Doc[]>();
  for (const x of hits) { const d = docs.get(x.id as string)!; (by.get(d.kind) ?? by.set(d.kind, []).get(d.kind)!).push(d); }
  const groups = ORDER.filter((k) => by.has(k)).map((kind) => { const all = by.get(kind)!, rank = kind === 'claim' ? all : all.map((d, i) => ({ d, i, r: near(d) })).sort((a, b) => a.r - b.r || a.i - b.i).map((x) => x.d); return { kind, total: all.length, items: rank.slice(0, more === kind ? 40 : CAP[kind]) }; });
  tell({ type: 'hits', n, q, groups });
}

let base = '';
const get = async <T>(f: string): Promise<T> => { const r = await fetch(base + f); if (!r.ok) throw new Error(f); return r.json() as Promise<T>; };
async function start(): Promise<void> {
  const [index, model] = await Promise.all([get<Index>('index.json'), get<Model>('model.json')]);
  const doc = (kind: Kind, key: string, zh: string, en: string, alt = '', cc = '', type = ''): Doc => ({ id: `${kind}|${cc}|${key}`, kind, key, cc, type, zh, en, alt });
  put(index.countries.map((c) => doc('country', c.id, c.zh, c.en, [c.id, c.full?.zh, c.full?.en, c.native, c.alias].filter(Boolean).join('|'))));
  put(model.concepts.map((c) => doc('concept', c.id, c.zh, c.en, [c.short?.zh, c.short?.en, c.aliases].filter(Boolean).join('|'), '', c.scheme)));
  const own = new Set(index.dims.map((d) => d.attr));
  put(model.attributes.map((a) => { const names = own.has(a.id) ? index.dims.filter((d) => d.attr === a.id).flatMap((d) => [d.zh, d.en]) : []; return doc('attribute', a.id, a.zh, a.en, names.join('|'), '', a.block); }));
  put(model.classes.map((c) => doc('class', c.id, c.zh, c.en)));
  tell({ type: 'state', stage: 'first' });
  // 单独接住：机构和条文没载到，国家和概念照样能找
  void (async () => {
    try {
      const s = await get<{ entities: string[][]; claims: string[][] }>('search.json');
      const rest = [...s.entities.map((e) => doc('entity', e[1]!, e[3]!, e[4]!, e[5], e[0], e[2])), ...s.claims.map((c) => doc('claim', c[0]!, c[1]!, c[2]!, c[0], c[0]!.slice(0, 2)))];
      for (let i = 0; i < rest.length; i += 400) {
        put(rest.slice(i, i + 400));
        if (i === Math.floor(s.entities.length / 400) * 400) tell({ type: 'state', stage: 'half' });
        await new Promise((r) => setTimeout(r));  // 让出一下，正在打字的人先得到回答
      }
      tell({ type: 'state', stage: 'all' });
    } catch { tell({ type: 'state', stage: 'fail' }); }
  })();
}
let ready: Promise<void> | null = null;
self.onmessage = (e: MessageEvent<Ask>): void => {
  const m = e.data;
  if (m.type === 'open') { base = m.base; ready = start(); ready.catch(() => tell({ type: 'state', stage: 'fail' })); }
  else ready?.then(() => find(m.n, m.q, m.more), () => undefined);
};
