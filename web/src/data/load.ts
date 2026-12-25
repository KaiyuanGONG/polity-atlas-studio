/* 载入 JSON。同一个文件只取一次；失败的不留在缓存里，再点一次会重取。 */
import type { Articles, Country, Detail, Index, Model } from '../types';

const kept = new Map<string, Promise<unknown>>();

export function json<T>(path: string): Promise<T> {
  let hit = kept.get(path) as Promise<T> | undefined;
  if (!hit) {
    hit = fetch(`${import.meta.env.BASE_URL}data/${path}`).then((r) => {
      if (!r.ok) throw new Error(`${path} ${r.status}`);
      return r.json() as Promise<T>;
    });
    hit.catch(() => kept.delete(path));
    kept.set(path, hit);
    // 一国的资料最多留 12 份，翻得多了不越积越大
    const old = [...kept.keys()].filter((k) => /^[ac]\//.test(k));
    if (old.length > 24) for (const k of old.slice(0, old.length - 24)) kept.delete(k);
  }
  return hit;
}
export const loadIndex = () => json<Index>('index.json');
export const loadModel = () => json<Model>('model.json');
export const loadDetails = () => json<Record<string, Detail>>('details.json');
export const loadCountry = (id: string) => json<Country>(`c/${id}.json`);
export const loadArticles = (id: string) => json<Articles>(`a/${id}.json`);
