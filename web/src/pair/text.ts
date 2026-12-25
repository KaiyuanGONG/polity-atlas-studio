/* 两国放在一起比：哪几项不同、哪几项相同，开头那句话怎么说。
   只算和写字，不碰页面。tests/compare.mjs 用 node 直接读这个文件，把每一对国家都念一遍。 */
import type { Levers } from '../data/levers';
import type { Query } from '../data/query';
import type { Bi, CountryRow, Facet } from '../types';

/** 不同；相同；有一国没有答案，不能比 */
export type Verdict = 'differ' | 'same' | 'gap';
/** 一个问题：看哪几项的分类，用覆盖表里哪一句答案。topic 是英文放在句子中间的说法 */
export interface Question { id: string; ask: Bi; topic: string; dims: string[]; answer: string }

const q1 = (id: string, zh: string, en: string, topic: string, answer: string, ...dims: string[]): Question => ({ id, ask: { zh, en }, topic, dims, answer });
export const QUESTIONS: Question[] = [
  q1('entry', '领导政府的人怎么上任', 'How does the leader of the government take office?', 'how the leader of the government takes office', 'entry', 'selectionRoute', 'investitureRule', 'appointerDiscretion'),
  q1('exit', '议会能不能让政府离任', 'Can parliament make the government leave?', 'whether parliament can make the government leave', 'confidence', 'confidenceType', 'noConfidenceEffect'),
  q1('removal', '谁能让领导政府的人提前离任', 'Who can remove the leader of the government early?', 'who can remove the leader of the government early', 'exit', 'removalDecider.headOfGovernment'),
  q1('head', '国家元首怎么产生', 'How does the head of state come to office?', 'how the head of state comes to office', 'head', 'headOrigin', 'selectionRoute.headOfState'),
  q1('headTerm', '国家元首一任几年，能连任几届', 'How long can a head of state serve?', 'how long a head of state can serve', 'headTerm', 'termYears', 'maxConsecutiveTerms'),
  q1('headRemoval', '谁能让国家元首提前离任', 'Who can remove the head of state early?', 'who can remove the head of state early', 'headRemoval', 'removalDecider'),
  q1('executive', '行政权归谁', 'Who holds executive power?', 'who holds executive power', 'executive', 'executiveVestedIn'),
  q1('chambers', '议会有几院', 'How many chambers does parliament have?', 'how many chambers parliament has', 'chambers', 'chamberCount'),
  q1('mpElection', '议员怎么选出', 'How are members of parliament elected?', 'how members of parliament are elected', 'mpElection', 'lowerHouseElection'),
  q1('mpTerm', '议员一届几年', 'How long is a term in parliament?', 'how long a term in parliament is', 'mpTerm', 'termYears.firstChamber'),
  q1('dissolve', '谁能让议会提前改选', 'Who can call an early election of parliament?', 'who can call an early election of parliament', 'dissolve', 'dissolutionDecider'),
  q1('franchise', '几岁可以投票', 'From what age can people vote?', 'the age from which people can vote', 'franchise', 'votingAge'),
  q1('veto', '国家元首能不能退回或拒绝法案', 'Can the head of state send back or refuse a bill?', 'whether the head of state can send back or refuse a bill', 'veto', 'headBillPower'),
  q1('review', '谁判断法律合不合宪法', 'Who decides whether a law fits the constitution?', 'who decides whether a law fits the constitution', 'review', 'reviewLocus'),
  q1('local', '地方能不能自己制定法律', 'Can the regions make laws of their own?', 'whether the regions can make laws of their own', 'local', 'lawmakingLevels'),
  q1('party', '宪法怎么写政党', 'What does the constitution say about parties?', 'what the constitution says about parties', 'party', 'partyProvision'),
  q1('amend', '修宪要不要公投', 'Does amending the constitution take a referendum?', 'whether amending the constitution takes a referendum', 'amend', 'amendmentSummary'),
];
const [ENTRY, EXIT] = QUESTIONS as [Question, Question];
/** 上任和离任都分不出不同时，开头那句按这个次序找。前两项说是主要的不同，后面的只说是一处不同 */
const NEXT = ['head', 'chambers', 'mpElection', 'dissolve', 'executive', 'headTerm', 'mpTerm', 'review', 'local', 'veto', 'amend', 'party', 'franchise', 'removal', 'headRemoval'];
/** 一个问题看好几项分类的，单说其中一项时用的说法 */
const PART: Record<string, Bi> = {
  termYears: { zh: '国家元首一任几年', en: 'how long one term of the head of state lasts' },
  maxConsecutiveTerms: { zh: '国家元首最多连任几届', en: 'how many terms in a row a head of state may serve' },
  'selectionRoute.headOfState': { zh: '国家元首由谁定人选', en: 'who settles the choice of head of state' },
};

/** 条文提到了这件事，没写结果。和没写一样，不拿来比 */
const UNSAID = new Set(['effectNotWritten', 'resultNotWritten', 'unitsNotWritten']);
const said = (f?: Facet): f is Facet => !!f && (f.s === 'excluded' || (f.s === 'stated' && !f.v?.some((v) => UNSAID.has(v))));
const keys = (f: Facet): string[] => (f.v?.length ? f.v : f.n ? [f.n.en] : []);

/** 一项分类：两国都有答案才比。一国写得粗、一国写得细的，也不算不同 */
export function verdict(q: Query, a?: Facet, b?: Facet): Verdict {
  if (!said(a) || !said(b)) return 'gap';
  if (a.s !== b.s) return 'differ';
  if (a.s === 'excluded') return 'same';
  const A = keys(a), B = keys(b);
  // 两国都归在“其他”，不等于一样
  if (A.length === B.length && A.every((k) => B.includes(k))) return A.some((k) => q.concepts.get(k)?.catchAll) ? 'gap' : 'same';
  const near = (x: string, y: string): boolean => x === y || q.up(x).includes(y) || q.up(y).includes(x), covers = (L: string[], R: string[]): boolean => L.every((x) => R.some((y) => near(x, y)));
  return covers(A, B) && covers(B, A) ? 'gap' : 'differ';
}
/** 政府集体行事、没有单独首脑的，“怎么上任”看的是同时担任国家元首的那个集体 */
export const dimAt = (c: CountryRow, dim: string): string => (dim === 'selectionRoute' && c.facets[dim]?.why === 'collegial' ? 'selectionRoute.headOfState' : dim);
export const facetAt = (c: CountryRow, dim: string): Facet | undefined => c.facets[dimAt(c, dim)];
/** 一个问题：有一项不同就是不同；有一项只有一国答得出，就是不能比 */
export function judge(q: Query, one: Question, a: CountryRow, b: CountryRow): Verdict {
  const all = one.dims.filter((d) => said(facetAt(a, d)) || said(facetAt(b, d))).map((d) => verdict(q, facetAt(a, d), facetAt(b, d)));
  return all.includes('differ') ? 'differ' : !all.length || all.includes('gap') ? 'gap' : 'same';
}

/** 句子里的英文国名：去掉括号里的说明，该加 the 的加上 */
export const place = (c: Bi): string => {
  const s = c.en.replace(/ \(.*\)$/, '').replace(/^(United Kingdom|United States) of .*/, '$1').replace(/'/g, '’');
  return (/^(Bahamas|Comoros|Congo|Democratic|Dominican|Gambia|Lao|Maldives|Marshall|Netherlands|Philippines|Republic|Russian|Solomon|United)\b/.test(s) ? 'the ' : '') + s;
};
export const upper = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);

/** 这几种答案能写成半句话，不用引分类的名字 */
const HALF: Record<string, Bi> = {
  voterChosenHead: { zh: '国家元首由选民选出', en: 'voters choose the head of state' },
  bodyChosenHead: { zh: '国家元首由议会或专门的会议选出', en: 'parliament or a special assembly chooses the head of state' },
  hereditaryHead: { zh: '国家元首是世袭的', en: 'the head of state inherits the office' },
  rulerChosenHead: { zh: '国家元首从世袭的统治者里推选', en: 'the head of state is chosen from among hereditary rulers' },
  '1 chamber': { zh: '议会只有一院', en: 'parliament has one chamber' },
  '2 chambers': { zh: '议会有两院', en: 'parliament has two chambers' },
};
/** 一项答案写成短语：分类的名字、数字，或者“条文写明没有” */
export function valueOf(q: Query, f: Facet): Bi {
  if (f.s === 'excluded') return { zh: '条文写明没有', en: 'Ruled out by the text' };
  if (!f.v?.length) return f.n!;
  const all = f.v.map((v) => q.concepts.get(v)!);
  return { zh: all.map((c) => c.zh).join('、'), en: all.map((c) => c.en).join(', ') };
}

export interface Lead { text: Bi; also: Bi[]; /** 开头那句说的是哪个问题；没有不同就是空的 */ on: string }
/** 开头那句话。先看怎么上任，再看怎么离任，都分不出不同才往下找；没说到的那一半用第二句交代 */
export function lead(q: Query, x: Levers, a: CountryRow, b: CountryRow): Lead {
  const A = x.of[a.id]!, B = x.of[b.id]!, pa = place(a), pb = place(b);
  const half = (k: 'up' | 'down', one: Question): Verdict => (A[k] === B[k] ? (['open', 'resultNotWritten'].includes(A[k]) ? 'gap' : 'same') : judge(q, one, a, b) === 'differ' ? 'differ' : 'gap');
  const goIn = half('up', ENTRY), goOut = half('down', EXIT);
  const twoIn: Bi = { zh: `${a.zh}的${A.in.zh}；${b.zh}的${B.in.zh}。`, en: `in ${pa}, ${A.in.en}; in ${pb}, ${B.in.en}.` };
  const twoOut: Bi = { zh: `在${a.zh}，${A.out.zh}；在${b.zh}，${B.out.zh}。`, en: `in ${pa}, ${A.out.en}; in ${pb}, ${B.out.en}.` };
  const what = (k: 'up' | 'down'): Bi => x[k].find((t) => t.id === A[k])!.what;
  const restIn = (): Bi => (goIn === 'same' ? { zh: `上任的办法属于同一种：${what('up').zh}`, en: `Taking office works in the same kind of way in both. ${what('up').en}` } : { zh: `再看上任：${twoIn.zh}`, en: `As for taking office: ${twoIn.en}` });
  const restOut = (): Bi => (goOut === 'same' ? { zh: `离任的办法属于同一种：${what('down').zh}`, en: `Leaving office works in the same kind of way in both. ${what('down').en}` }
    : goOut === 'differ' ? { zh: `离任的办法也不同：${twoOut.zh}`, en: `Leaving office differs too: ${twoOut.en}` } : { zh: `再看离任：${twoOut.zh}`, en: `As for leaving office: ${twoOut.en}` });
  if (goIn === 'differ') return { on: 'entry', text: { zh: `主要的不同在领导政府的人怎么上任：${twoIn.zh}`, en: `The main difference is how the leader of the government takes office: ${twoIn.en}` }, also: [restOut()] };
  if (goOut === 'differ') return { on: 'exit', text: { zh: `主要的不同在政府怎么离任：${twoOut.zh}`, en: `The main difference is how the government can be made to leave: ${twoOut.en}` }, also: [restIn()] };
  const also = [restIn(), restOut()];
  for (const id of NEXT) {
    const one = QUESTIONS.find((o) => o.id === id)!, dim = one.dims.find((d) => verdict(q, a.facets[d], b.facets[d]) === 'differ');
    if (!dim) continue;
    const fa = a.facets[dim]!, fb = b.facets[dim]!, ha = HALF[keys(fa).join()], hb = HALF[keys(fb).join()], va = valueOf(q, fa), vb = valueOf(q, fb);
    const big = NEXT.indexOf(id) < 2, topic = PART[dim] ?? { zh: one.ask.zh, en: one.topic }, start: Bi = { zh: `${big ? '主要的' : '一处'}不同在${topic.zh}：`, en: `${big ? 'The main' : 'One'} difference is ${topic.en}: ` };
    const rest: Bi = ha && hb ? { zh: `在${a.zh}，${ha.zh}；在${b.zh}，${hb.zh}。`, en: `in ${pa}, ${ha.en}; in ${pb}, ${hb.en}.` }
      : fa.n && fb.n ? { zh: `${a.zh}是 ${va.zh}，${b.zh}是 ${vb.zh}。`, en: `${va.en} in ${pa}, ${vb.en} in ${pb}.` }
        : { zh: `${a.zh}的答案是“${va.zh}”，${b.zh}的答案是“${vb.zh}”。`, en: `the answer is “${va.en}” for ${pa} and “${vb.en}” for ${pb}.` };
    return { on: id, text: { zh: start.zh + rest.zh, en: start.en + rest.en }, also };
  }
  return { on: '', text: { zh: '两国都有答案的各项里，没有看到不同。', en: 'Among the items answered for both countries, no difference shows.' }, also };
}
