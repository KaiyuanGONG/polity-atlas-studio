/* 地址：?lang=zh 或 ?lang=en 放在问号后面，页面、分簇、筛选、选中的东西都写在 # 后面，能分享，后退键有效。 */
import type { Filter } from '../data/query';
import type { Lang } from '../types';

export type View = 'sky' | 'country' | 'paper' | 'papers' | 'compare' | 'guide' | 'ontology' | 'about' | 'lost';
export interface Route {
  view: View; id: string;
  /** 对比页的第二个国家 */
  to: string;
  by: string; filters: Filter[];
  /** 选中的东西：FR 国家、c.概念、e.机构、m.一条资料、v.取值（按当前分簇）、d.分簇项（一国页里）；引导页上是第几步 */
  sel: string;
  list: boolean;
}
export const HOME: Route = { view: 'sky', id: '', to: '', by: 'region', filters: [], sel: '', list: false };

export function parse(hash: string): Route {
  const [path = '', query = ''] = hash.replace(/^#/, '').split(/\?(.*)/s);
  const q = new URLSearchParams(query), parts = path.split('/').filter(Boolean).map((p) => { try { return decodeURIComponent(p); } catch { return p; } });
  const filters: Filter[] = [];
  for (const one of q.getAll('f')) {
    const cut = one.indexOf(':');
    if (cut < 1) continue;
    const dim = one.slice(0, cut), key = one.slice(cut + 1), had = filters.find((f) => f.dim === dim);
    if (!had) filters.push({ dim, keys: [key] });
    else if (!had.keys.includes(key)) had.keys.push(key);
  }
  const base: Route = { ...HOME, by: q.get('by') || 'region', filters, sel: q.get('s') ?? '', list: q.get('view') === 'list' };
  const [a, b, c] = parts;
  if (!a) return base;
  if (a === 'c' && b) return parts.length > 3 || (c && c !== 'paper') ? { ...base, view: 'lost', id: path } : { ...base, view: c ? 'paper' : 'country', id: b.toUpperCase() };
  if (a === 'o' && parts.length < 3) return { ...base, view: 'ontology', id: b ?? '' };
  if (parts.length === 1 && (a === 'about' || a === 'guide')) return { ...base, view: a };
  // #/compare 开始页，#/compare/ES 先选好一国，#/compare/ES/DE 两国对比
  if (a === 'compare' && parts.length < 4) return { ...base, view: a, id: (b ?? '').toUpperCase(), to: (c ?? '').toUpperCase() };
  if (parts.length === 1 && a === 'paper') return { ...base, view: 'papers' };
  return { ...base, view: 'lost', id: path };
}

export function write(r: Partial<Route>): string {
  const x: Route = { ...HOME, ...r }, q = new URLSearchParams();
  const path = { sky: '/', country: `/c/${x.id}`, paper: `/c/${x.id}/paper`, papers: '/paper', compare: ['/compare', x.id, x.id && x.to].filter(Boolean).join('/'), guide: '/guide', ontology: x.id ? `/o/${x.id}` : '/o', about: '/about', lost: '/' }[x.view];
  if (x.view === 'sky') {
    if (x.by !== 'region') q.set('by', x.by);
    for (const f of x.filters) for (const k of f.keys) q.append('f', `${f.dim}:${k}`);
  }
  if (x.sel) q.set('s', x.sel);
  if (x.list) q.set('view', 'list');
  // 冒号、逗号、波浪号留着不转，地址读得懂
  const s = q.toString().replace(/%3A/gi, ':').replace(/%7E/gi, '~').replace(/%2C/gi, ',');
  return `#${path}${s ? '?' + s : ''}`;
}

/** 地址里写了语言就照写的来，没写就跟着浏览器 */
export function langOf(): Lang {
  const l = new URLSearchParams(location.search).get('lang');
  return l === 'zh' || l === 'en' ? l : /^zh\b/i.test(navigator.language) ? 'zh' : 'en';
}
export function setLang(l: Lang): void {
  const q = new URLSearchParams(location.search);
  q.set('lang', l);
  history.replaceState(null, '', `${location.pathname}?${q}${location.hash}`);
}
