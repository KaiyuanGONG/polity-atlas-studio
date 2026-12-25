/* 引导页指着的资料都在不在：画线的句子和条文一字不差，说明引的正是那一条，西班牙的两个答案、“轮到你”的三件事都还说得通。
   跑法：node tests/guide.mjs（npm run check 会带上） */
import { readFileSync } from 'node:fs';
import { Query } from '../src/data/query.ts';
import { BATCH, ID, READ, TRY, WHO } from '../src/guide/spain.ts';
import { setWords, t } from '../src/ui/words.ts';

const read = (name) => JSON.parse(readFileSync(new URL(`../public/${name}`, import.meta.url), 'utf8'));
const index = read('data/index.json'), q = new Query(read('data/model.json'), index), levers = read('paper/auto/levers.json'), full = read(`data/c/${ID}.json`), paper = read(`paper/auto/${ID}.json`), bad = [];
const need = (ok, why) => { if (!ok) bad.push(why); return !!ok; }, claim = (id) => full.claims.find((c) => c.id === id), kind = (cc) => levers.of[cc] ?? {};

/* ── 第一步和第二步 ── */
for (const id of [...WHO, ...READ.map((r) => r.claim)]) need(claim(id)?.zh && claim(id)?.en, `没有说明 ${id}`);
for (const id of ['head', 'hog']) need(paper.nodes[id]?.name.zh && paper.nodes[id]?.name.en, `纸模里没有 ${id}`);
for (const r of READ) {
  const a = paper.articles[r.art];
  if (!need(a, `没有条文 ${r.art}`)) continue;
  for (const l of ['zh', 'en']) need(a.text[l].split(r.mark[l]).length === 2, `${r.art} 画线的那一句和条文对不上（${l}）`);
  need(claim(r.claim)?.sources.some((s) => new RegExp(`(?<!\\d)${a.num}(?!\\d)`).test(s.ref)), `${r.claim} 引的不是 ${a.no.zh}`);
}

/* ── 第三步和第四步：页面上的那句话说的就是这两种 ── */
need(kind(ID).up === 'approvedBefore' && kind(ID).down === 'constructiveVote', `西班牙的分型变了：${kind(ID).up} + ${kind(ID).down}`);
for (const k of ['up', 'down']) need(levers[k].filter((x) => x.id !== 'open').every((x) => x.n > 0 && x.what.zh && x.what.en), `${k} 有一种没有国家或者没有说明`);
need(paper.auto.signs.lead?.zh && paper.auto.signs.exit?.zh, '纸模上没有上任、离任的牌子');
need(levers.same.some((s) => s.ids.includes(ID)), '找不到和西班牙同型的一组');

/* ── 轮到你 ── */
const row = (id) => index.countries.some((c) => c.id === id), jam = read(`paper/${TRY.stop.id}.json`).script.jam;
need(jam?.t.zh.includes('两院') && jam.t.en.includes('Houses'), '日本的拉杆不再停在两院指名不同的地方');
need(row(TRY.pair.id) && row(TRY.pair.to) && kind(TRY.pair.id).down === kind(TRY.pair.to).down && kind(TRY.pair.id).up !== kind(TRY.pair.to).up, '那两国不再是“离任同一种、上任不同种”');
need(q.dims.has(TRY.sky.by) && q.dimName(TRY.sky.by).en && q.groupsOf(TRY.sky.by).some((g) => g.countries.includes(ID)), '星空里没有这一项，或者找不到西班牙');
const why = readFileSync(new URL('../src/paper/play/words.ts', import.meta.url), 'utf8').match(/\bwhy: \["(.+?)", "(.+?)"\]/);
for (const [i, l] of ['zh', 'en'].entries()) { setWords(l); need(why && t('gWhy').includes(why[i + 1]), `最后一步说的按钮和纸模页上的不是同一个名字（${l}）`); }

/* ── 分批立起来：五批都有东西，拉杆在最后 ── */
const parts = ['/disc', 'head/body', 'gov/body', 'hog/body', 'house/body', 'hog/sign', '/sign', 'mstamp1/stamp', 'mpusher1/pusher', 'lever/lever'].map(BATCH.of);
need(parts.every((n) => Number.isInteger(n) && n >= 0 && n < BATCH.n) && new Set(parts).size === BATCH.n && BATCH.of('lever/lever') === BATCH.n - 1, `分批不对：${parts}`);
if (bad.length) { console.error(bad.join('\n')); process.exit(1); }
console.log(`引导页用到的 ${WHO.length + READ.length} 条说明、${READ.length} 条条文、三个去处都对得上`);
