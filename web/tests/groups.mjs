/* 每一项分簇都要数得出全部国家。用的是网页自己的算法，不是另写一套。
   跑法：node tests/groups.mjs（npm run check 会带上） */
import { readFileSync } from 'node:fs';
import { Query } from '../src/data/query.ts';

const read = (name) => JSON.parse(readFileSync(new URL(`../public/data/${name}`, import.meta.url), 'utf8'));
const index = read('index.json'), q = new Query(read('model.json'), index), ids = index.countries.map((c) => c.id), bad = [];
let several = 0;
for (const by of ['region', ...index.dims.map((d) => d.id)]) {
  const groups = q.groupsOf(by), seen = new Map(ids.map((c) => [c, 0]));
  for (const g of groups) {
    const own = g.kind === 'concept' ? g.countries.filter((c) => q.keysOf(c, by).includes(g.key)) : g.countries;
    if (own.length !== g.direct) bad.push(`${by} 的“${g.name.zh}”：写的是 ${g.direct} 国，数出来 ${own.length} 国`);
    if (!g.name.zh || !g.name.en) bad.push(`${by} 的 ${g.key} 没有名字`);
    for (const c of own) seen.set(c, (seen.get(c) ?? 0) + 1);
  }
  const lost = ids.filter((c) => !seen.get(c)), twice = [...seen.values()].filter((n) => n > 1).length, extra = [...seen.values()].reduce((n, k) => n + Math.max(0, k - 1), 0);
  const sum = groups.reduce((n, g) => n + g.direct, 0), total = q.totalOf(by);
  if (lost.length) bad.push(`${by} 里找不到 ${lost.join('、')}`);
  if (sum - extra !== ids.length) bad.push(`${by}：各簇加起来 ${sum}，减去重复算的 ${extra}，不等于 ${ids.length}`);
  if (total.all !== ids.length || total.twice !== twice) bad.push(`${by}：界面上写的合计不对`);
  // 只选这一项的全部答案，应当一国不少
  if (q.matchFilters([{ dim: by, keys: groups.map((g) => g.key) }]).size !== ids.length) bad.push(`${by}：全选以后国家不全`);
  if (twice) several++;
}
if (bad.length) { console.error(bad.join('\n')); process.exit(1); }
console.log(`分簇 ${index.dims.length + 1} 项（含地区），每一项都是 ${ids.length} 国；其中 ${several} 项里有的国家有几种答案，在每一种里各算一次`);
