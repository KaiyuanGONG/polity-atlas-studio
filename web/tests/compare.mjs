/* 两国对比的每一句话都念一遍：171 国两两相配，中英文都不能缺字、串语言，也不能把“没写”当成不同。
   顺带核对拉杆分型里的星空条件，和开始页上现成几对的说法。
   跑法：node tests/compare.mjs（npm run check 会带上） */
import { readFileSync } from 'node:fs';
import { Query } from '../src/data/query.ts';
import { facetAt, judge, lead, place, QUESTIONS, valueOf, verdict } from '../src/pair/text.ts';
import { PAIRS } from '../src/pair/pairs.ts';

const read = (name) => JSON.parse(readFileSync(new URL(`../public/${name}`, import.meta.url), 'utf8'));
const model = read('data/model.json'), index = read('data/index.json'), levers = read('paper/auto/levers.json'), q = new Query(model, index), rows = new Map(index.countries.map((c) => [c.id, c])), bad = [];
const wrong = (where, why, text = '') => { if (bad.length < 60) bad.push(`${where} ${why}${text ? '：' + text : ''}`); };

/** 一句话有没有毛病 */
const HAN = /[㐀-鿿]/;
function look(where, zh, en) {
  if (!zh || !en) return wrong(where, '有一种语言是空的');
  for (const s of [zh, en]) {
    if (/undefined|null|NaN|\[object|[{}〔〕]/.test(s)) wrong(where, '有没填上的字', s);
    if (/[。；，：、]{2}|[.;,:]{2}|[。.][；;，,]| {2}|^\s|\s$|（）|\(\)|“”/.test(s)) wrong(where, '标点或空格不对', s);
    if (/(\b\w+\b) \1\b/i.test(s) && !/\b(that that|had had)\b/i.test(s)) wrong(where, '有重复的词', s);
  }
  if (HAN.test(en)) wrong(where, '英文里有汉字', en);
  if (!/。$/.test(zh) || !/\.$/.test(en)) wrong(where, '没有句号', `${zh} | ${en}`);
  if (/[,;:](?=[A-Za-z])|[a-z]\.[A-Z]/.test(en)) wrong(where, '英文标点后面少空格', en);
}

/* ── 每一对 ── */
const known = (f) => !!f && (f.s === 'stated' || f.s === 'excluded'), tally = { differ: 0, same: 0, gap: 0 }, on = {};
let n = 0;
for (const a of rows.values()) for (const b of rows.values()) {
  if (a === b) continue;
  n++;
  const at = `${a.id}/${b.id}`, r = lead(q, levers, a, b);
  look(at, r.text.zh, r.text.en); for (const s of r.also) look(at, s.zh, s.en);
  on[r.on || '没有不同'] = (on[r.on || '没有不同'] ?? 0) + 1;
  if (r.on && !(r.text.zh.includes(a.zh) && r.text.zh.includes(b.zh) && r.text.en.includes(place(a)) && r.text.en.includes(place(b)))) wrong(at, '开头那句少了国名', r.text.zh);
  if (r.on) { const one = QUESTIONS.find((o) => o.id === r.on); if (judge(q, one, a, b) !== 'differ') wrong(at, `开头说不同在“${one.ask.zh}”，下面却没有列成不同`); }
  for (const one of QUESTIONS) {
    const v = judge(q, one, a, b); tally[v]++;
    if (v !== judge(q, one, b, a)) wrong(at, `“${one.ask.zh}”换个次序结果就变了`);
    const real = one.dims.filter((d) => verdict(q, facetAt(a, d), facetAt(b, d)) === 'differ');
    if (v === 'differ' && !real.length) wrong(at, `“${one.ask.zh}”说不同，找不到是哪一项`);
    for (const d of real) if (!known(facetAt(a, d)) || !known(facetAt(b, d))) wrong(at, `“${one.ask.zh}”有一国没有答案，却算成了不同`);
    if (v === 'same' && !one.dims.some((d) => known(facetAt(a, d)) && known(facetAt(b, d)))) wrong(at, `“${one.ask.zh}”两国都没有答案，却算成了相同`);
  }
}

/* ── 分类的名字、拉杆的说法 ── */
for (const c of rows.values()) {
  const x = levers.of[c.id];
  if (!x) { wrong(c.id, '没有拉杆分型'); continue; }
  if (!levers.up.some((k) => k.id === x.up) || !levers.down.some((k) => k.id === x.down)) wrong(c.id, '拉杆分型不在名单里');
  look(c.id, x.who.zh, x.who.en);
  for (const one of QUESTIONS) for (const d of one.dims) { const f = facetAt(c, d); if (!f) wrong(c.id, `没有 ${d}`); else if (known(f)) { const v = valueOf(q, f); if (!v.zh || !v.en || /undefined/.test(v.zh + v.en) || HAN.test(v.en)) wrong(c.id, `${d} 的答案写不出来`, JSON.stringify(v)); } }
}
for (const k of ['up', 'down']) for (const x of levers[k]) { look(x.id, x.what.zh, x.what.en); if (x.n !== Object.values(levers.of).filter((r) => r[k] === x.id).length) wrong(x.id, '国数不对'); }

/* ── 星空里的条件要正好筛出这几国 ── */
let filed = 0;
for (const s of levers.same) {
  const got = [...(q.matchFilters(s.sky.filters) ?? [])].sort().join(), want = [...s.ids].sort().join();
  if (got !== want) wrong(`${s.up} + ${s.down}`, '星空筛出来的不是这几国', `要 ${want}，筛出 ${got}`);
  if (!q.dims.has(s.sky.by)) wrong(`${s.up} + ${s.down}`, '按不存在的一项分簇');
  filed += s.ids.length;
}
if (filed !== rows.size) wrong('同型的国家', `加起来是 ${filed} 国，不是 ${rows.size} 国`);

/* ── 现成的几对：说到的事实要和分类对得上 ── */
for (const p of PAIRS) {
  look(`${p.a}/${p.b} 现成`, p.say.zh, p.say.en);
  for (const [cc, want] of [[p.a, p.fact[0]], [p.b, p.fact[1]]]) {
    const x = levers.of[cc], f = rows.get(cc)?.facets ?? {};
    for (const [k, v] of Object.entries(want)) { const got = k === 'up' || k === 'down' ? [x?.[k]] : f[k]?.v ?? []; if (!got.includes(v)) wrong(`${p.a}/${p.b} 现成`, `${cc} 的 ${k} 应当是 ${v}，资料里是 ${got.join('、') || f[k]?.s}`); }
  }
}
if (bad.length) { console.error(bad.join('\n')); process.exit(1); }
console.log(`两国对比 ${n} 对，中英文都念过；开头说的是：${Object.entries(on).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${v}`).join('，')}。${QUESTIONS.length} 个问题合计不同 ${tally.differ}、相同 ${tally.same}、不能比 ${tally.gap}；${levers.same.length} 种拉杆组合都能在星空里筛出来`);
