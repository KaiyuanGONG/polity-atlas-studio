/* 两国有多像：只比两边都核实过的属性，不打总分，只数一样的有几项。 */
import type { CountryRow, Facet, Index } from '../types';
export interface Near { id: string; same: number; of: number }
const known = (f?: Facet) => !!f && f.s !== 'open' && f.s !== 'na';
const equal = (a: Facet, b: Facet) => a.s === b.s && (a.s !== 'stated' || (a.v?.length || b.v?.length ? a.v?.length === b.v?.length && a.v!.every((x) => b.v!.includes(x)) : a.n?.zh === b.n?.zh));
export function compare(a: CountryRow, b: CountryRow): { same: string[]; of: number } { const same: string[] = []; let of = 0; for (const k in a.facets) if (known(a.facets[k]) && known(b.facets[k])) { of++; if (equal(a.facets[k], b.facets[k])) same.push(k); } return { same, of }; }
export function nearest(index: Index, id: string, n = 5): Near[] {
  const me = index.countries.find((c) => c.id === id); if (!me) return [];
  /* 只共同核实了一两项的，一样也说明不了什么 */
  return index.countries.filter((c) => c !== me).map((c) => { const r = compare(me, c); return { id: c.id, same: r.same.length, of: r.of }; }).filter((r) => r.of >= 4 && r.same >= 3).sort((a, b) => b.same / (b.of + 3) - a.same / (a.of + 3) || b.same - a.same).slice(0, n);
}
