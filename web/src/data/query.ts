/* 分簇、筛选、找相近的国家。图谱和面板都从这里算，两边说的才一致。 */
import type { Bi, Concept, Dim, Facet, Index, Model, State } from '../types';

/** key：概念编号、地区编号、数值的英文说法，或者“~状态” */
export interface Group { key: string; kind: 'region' | 'concept' | 'value' | 'state'; name: Bi; full: Bi; depth: number; direct: number; countries: string[] }
export interface Filter { dim: string; keys: string[] }

const REGION: Bi = { zh: '地区', en: 'Region' };
export const STATES: State[] = ['deferred', 'silent', 'excluded', 'na', 'open'];

export class Query {
  concepts = new Map<string, Concept>();
  dims = new Map<string, Dim>();
  children = new Map<string, string[]>();
  private cache = new Map<string, Group[]>();
  // 不用参数属性的写法，tests/ 里 node 能直接读这个文件
  readonly model: Model;
  readonly index: Index;

  constructor(model: Model, index: Index) {
    this.model = model;
    this.index = index;
    for (const c of model.concepts) {
      this.concepts.set(c.id, c);
      if (c.parent) this.children.set(c.parent, [...(this.children.get(c.parent) ?? []), c.id]);
    }
    for (const d of index.dims) this.dims.set(d.id, d);
  }

  dimName(id: string): Bi { return id === 'region' ? REGION : this.dims.get(id) ?? { zh: id, en: id }; }
  /** 自己和全部上级 */
  up(id: string): string[] {
    const out: string[] = [];
    for (let c = this.concepts.get(id); c; c = c.parent ? this.concepts.get(c.parent) : undefined) out.push(c.id);
    return out;
  }
  /** 自己和全部下级 */
  down(id: string): string[] { return [id, ...(this.children.get(id) ?? []).flatMap((c) => this.down(c))]; }
  /** 用到这个概念（含下级）的国家 */
  usedBy(id: string): string[] { return [...new Set(this.down(id).flatMap((c) => this.index.uses[c] ?? []))].sort(); }

  /** 一国在这一项上直接落在哪几簇 */
  keysOf(country: string, by: string): string[] {
    const row = this.index.countries.find((c) => c.id === country);
    return row ? (by === 'region' ? [row.region] : facetKeys(row.facets[by])) : [];
  }

  /** 按一个项分出来的簇，概念按本体里的先后排，状态放最后。上级概念只有在自己被用到、或下面有两类以上时才单列 */
  groupsOf(by: string): Group[] {
    const kept = this.cache.get(by);
    if (kept) return kept;
    const rows = this.index.countries, out: Group[] = [];
    if (by === 'region') {
      for (const r of this.index.regions) {
        const countries = rows.filter((c) => c.region === r.id).map((c) => c.id);
        if (countries.length) out.push({ key: r.id, kind: 'region', name: r, full: r, depth: 0, direct: countries.length, countries });
      }
    } else {
      const direct = new Map<string, string[]>(), values = new Map<string, Bi>();
      for (const c of rows) {
        const f = c.facets[by];
        for (const k of facetKeys(f)) direct.set(k, [...(direct.get(k) ?? []), c.id]);
        if (f?.n) values.set(f.n.en, f.n);
      }
      const walk = (id: string, depth: number) => {
        const c = this.concepts.get(id)!, all = this.down(id).filter((x) => direct.has(x));
        if (!all.length) return;
        const kids = (this.children.get(id) ?? []).filter((k) => this.down(k).some((x) => direct.has(x)));
        const show = direct.has(id) || kids.length > 1;
        if (show) out.push({ key: id, kind: 'concept', name: c.short ?? c, full: c, depth, direct: direct.get(id)?.length ?? 0, countries: [...new Set(all.flatMap((x) => direct.get(x)!))] });
        for (const k of kids) walk(k, depth + (show ? 1 : 0));
      };
      const roots = new Set([...direct.keys()].filter((k) => this.concepts.has(k)).map((k) => this.up(k).at(-1)!));
      for (const c of this.model.concepts) if (roots.has(c.id)) walk(c.id, 0);
      const num = (s: string) => parseFloat(s.replace(/^[^\d]*/, '')) || 0;
      for (const [k, n] of [...values].sort((a, b) => num(a[0]) - num(b[0]) || a[0].localeCompare(b[0]))) out.push({ key: k, kind: 'value', name: n, full: n, depth: 0, direct: direct.get(k)!.length, countries: direct.get(k)! });
      for (const s of STATES) {
        const hit = direct.get('~' + s), n = this.model.states.find((x) => x.id === s);
        if (hit && n) out.push({ key: '~' + s, kind: 'state', name: n, full: n, depth: 0, direct: hit.length, countries: hit });
      }
    }
    this.cache.set(by, out);
    return out;
  }

  /** 各簇合起来是几国；twice 是有几种答案的国家，它们在每一簇里都算了一次 */
  totalOf(by: string): { all: number; twice: number } {
    const times = new Map<string, number>();
    for (const g of this.groupsOf(by)) for (const c of g.countries) if (g.kind !== 'concept' || this.keysOf(c, by).includes(g.key)) times.set(c, (times.get(c) ?? 0) + 1);
    return { all: times.size, twice: [...times.values()].filter((n) => n > 1).length };
  }

  /** 同一项里选几个是“或”，不同项之间是“且”。没有条件时返回 null */
  matchFilters(filters: Filter[]): Set<string> | null {
    const live = filters.filter((f) => f.keys.length);
    if (!live.length) return null;
    const sets = live.map((f) => new Set(this.groupsOf(f.dim).filter((g) => f.keys.includes(g.key)).flatMap((g) => g.countries)));
    return new Set(this.index.countries.map((c) => c.id).filter((id) => sets.every((s) => s.has(id))));
  }
}

export function facetKeys(f?: Facet): string[] {
  if (!f) return ['~open'];
  if (f.s !== 'stated') return ['~' + f.s];
  return f.v?.length ? [...f.v] : f.n ? [f.n.en] : ['~open'];
}
