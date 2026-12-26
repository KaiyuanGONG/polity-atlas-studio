/* 关于页、纸模目录、404 */
import type { Lack, State } from '../types';
import type { Ctx } from './ctx';
import { countryName, mark } from './ctx';
import { h } from './dom';
import { away } from './evidence';
import { hasPaper, PAPERS } from './papers';
import { write } from './route';
import { now, order, say, t } from './words';

const L = (zh: string, en: string): string => say({ zh, en });

/** 一国为什么还没有资料：属于哪种情况、查到哪一步，下面是依据 */
const why = (x: Ctx, c: Lack): Element => h('div', { class: 'why' }, h('p', null, say(x.index.kinds.find((k) => k.id === c.kind)), L('。', '. '), c.why && say(c.why)), h('p', { class: 'small' }, L('依据：', 'Source: '), c.sources.map((s, i) => [i > 0 && L('；', '; '), away(s.url, say(s))])));

export function aboutPage(x: Ctx): Element[] {
  const all = x.index.countries, claims = all.reduce((n, c) => n + c.claims, 0), gaps = all.map((c) => Object.values(c.facets).filter((f) => f.s === 'open').length), open = gaps.reduce((n, g) => n + g, 0), where = gaps.filter((g) => g > 0).length;
  const lack = [...x.index.without].sort((a, b) => order(say(a), say(b)));
  const p = (zh: string, en: string): Element => h('p', null, L(zh, en));
  const row = (k: State): Element => { const s = x.model.states.find((q) => q.id === k)!; return h('div', null, h('dt', null, mark(k), say(s)), h('dd', null, say(s.def))); };
  return [h('h1', null, L('关于政体星图', 'About Polity Atlas')),
    h('p', { class: 'warn' }, L('这是研究草稿，没有经过法律专业人士审校。不要拿它当法律意见。要引用，请点开来源读原文。', 'This is a research draft. No legal professional has reviewed it, and it is not legal advice. To cite something, open the source and read the original.')),
    h('h2', null, L('这是什么', 'What this is')),
    p('读新闻时容易把总统和总理弄混。问一句“谁任命总理”，还得接着问“谁能决定人选”“谁能让他离任”。这里把各国宪法和有关法律拆成一条条规则，再用同一套问题去问每一国，看答案哪里一样，哪里不一样。', 'Reading the news, it is easy to mix up a president and a prime minister. Asking who appoints the prime minister leads to who picks the person, and who can end the term. This site breaks constitutions and related laws into single rules, then puts the same questions to every country to see where the answers agree and where they do not.'),
    p('不排名，不打分。颜色只用来认地区和机构类型。星星大小按我们手上的资料条数，不代表国家大小，也不代表制度好坏。', 'There are no rankings and no scores. Colours only tell regions and types of institution apart. A star’s size follows how many rules we have on file, not the size of the country or the merit of its system.'),
    h('h2', null, L('数据从哪来', 'Where the data comes from')),
    h('p', null, L(`现在有 ${all.length} 国，${claims.toLocaleString('zh-CN')} 条资料。一条资料就是条文里的一句规则，写明谁对谁做什么，附条款号和来源链接。来源以官方公布的宪法和法律文本为主，分三级：`, `There are ${all.length} countries and ${claims.toLocaleString('en')} records. A record is one rule from a text: who does what to whom, with the article number and a link. Most sources are constitutions and laws published by official bodies. They come in three grades:`)),
    h('ul', { class: 'plain' }, h('li', null, t('gradeA')), h('li', null, t('gradeB')), h('li', null, t('gradeC'))),
    p('除标明官方译文的以外，译文是我们自己译的，以原文为准。惯例、判决和具体事例会单独标出来，不写成法律。', 'Unless marked as official, translations are ours and the original prevails. Custom, court rulings and single events are labelled as such and never presented as law.'),
    h('h2', null, L('怎么放在一起比', 'How countries are compared')),
    h('p', null, L(`每一国都问同一套问题。其中 ${x.index.dims.length} 项可以在星空里用来分簇。一国可能有几种答案，比如两组议席各用一种选法，这样的国家在每一种里都算一次。`, `The same questions are asked of every country, and ${x.index.dims.length} of them can be used to group the sky. A country can have more than one answer, for example when two sets of seats are filled in different ways. It is then counted under each.`)),
    p('标着“按规则得出”的，是程序按写明的规则从别的答案得出的，旁边能看到用了哪些答案。', 'Answers marked “by rule” are worked out from other answers by written rules. Each one shows which answers it used.'),
    h('p', null, L('想看两国差在哪里，可以', 'To see where two countries part, '), h('a', { href: write({ view: 'compare' }) }, L('任选两国来比', 'compare any two of them')), now() === 'zh' ? '。' : '.'),
    h('h2', null, L('答案有六种状态', 'Six states of an answer')),
    p('“没写”“不许”和“没查过”是三件不同的事，所以分开写。', '“Not written”, “forbidden” and “not checked” are three different things, so they are kept apart.'),
    h('dl', { class: 'states' }, (['stated', 'deferred', 'silent', 'excluded', 'na', 'open'] as State[]).map(row)),
    open ? h('p', null, L(`分簇用的各项里，现在还有 ${open} 处没核实，分在 ${where} 国，会陆续补上。`, `Among the items used for grouping, ${open} answers in ${where} countries are not verified yet. They will be filled in over time.`)) : null,
    h('h2', { id: 'without' }, L('还没有资料的国家', 'Countries without data yet')),
    h('p', null, L(`收录范围按联合国会员国名单，一共 ${all.length + lack.length} 国，这里有 ${all.length} 国。另外 ${lack.length} 国还没有资料，分成下面几种情况，核对到 ${x.index.checked}。点国名可以看依据。`, `Coverage follows the list of United Nations member states. There are ${all.length + lack.length}, and ${all.length} are here. The other ${lack.length} have no data yet, for the reasons below, checked on ${x.index.checked}. Choose a country to see the source.`)),
    h('dl', { class: 'states' }, x.index.kinds.map((k) => h('div', null, h('dt', null, say(k)), h('dd', null, h('p', null, say(k.then)), h('ul', { class: 'names' }, lack.filter((c) => c.kind === k.id).map((c) => h('li', null, h('a', { href: write({ view: 'country', id: c.id }) }, say(c))))))))),
    h('h2', null, L('国名和地名', 'Names of countries and places')),
    h('p', null, L('国名和大洲分区照', 'Country names and regions follow the '), away('https://unstats.un.org/unsd/methodology/m49/', L('联合国统计司的名单', 'United Nations Statistics Division list')), L('，有常用简称的写简称。不是会员国的地方没有单独列出。各国内部的地方叫什么、有几个，照该国的宪法和法律写。这样写只是为了整理资料，不表示我们对任何地方的法律地位或边界有看法。', ', with a common short name where there is one. Places that are not member states are not listed separately. Places inside a country are named and counted as that country’s constitution and laws do. This is only for organising the material and implies no opinion on the legal status or borders of any place.')),
    h('h2', null, L('我们不写什么', 'What we leave out')),
    p('不写现任人物的名字，不画国旗、国徽、国界和地图，也不给国家贴“总统制”“议会制”这类标签。条文点名某个政党的，星图和列表里写成“宪法指明的政党”。', 'We do not name sitting office-holders, and we draw no flags, emblems, borders or maps. We do not label countries “presidential” or “parliamentary”. Where a constitution names a party, the star map and lists say “the party named in the constitution”.'),
    h('h2', null, L('字体', 'Typefaces')),
    h('p', null, L('标题用站酷小薇体，正文用霞鹜文楷，数字和英文用思源宋体、思源黑体。都按 SIL 开放字体许可使用，裁剪后改了名字。', 'Headings use ZCOOL XiaoWei, Chinese text LXGW WenKai, and figures and English text Noto Serif and Noto Sans. All are used under the SIL Open Font License; the subsets carry different names. '), h('a', { href: `${import.meta.env.BASE_URL}fonts/LICENSES.txt`, target: '_blank', rel: 'noopener' }, L('许可全文', 'Full licences'))),
    h('p', { class: 'sign' }, t('asOf', { d: x.index.asOf }), now() === 'zh' ? '。' : '. ', L('概念体系第 ', 'Concept list version '), x.model.version, now() === 'zh' ? ' 版。' : '.'),
    h('p', { class: 'sign' }, 'Created by Kyberagerie.', h('br'), L('不是所有事情都需要一个理由。', 'Not everything needs a reason.')),
  ].filter((e): e is HTMLElement => !!e);
}

/** 纸模目录：打包时有哪几国能看就列哪几国 */
export function papersPage(x: Ctx): Element[] {
  const sort = (a: string, b: string): number => order(countryName(x, a), countryName(x, b)), ids = x.index.countries.map((c) => c.id);
  const list = (some: string[]): Element => h('ul', { class: 'chips big' }, some.sort(sort).map((id) => h('li', null, h('a', { href: write({ view: 'paper', id }) }, countryName(x, id)))));
  const own = ids.filter((c) => PAPERS.own.includes(c)), auto = ids.filter((c) => PAPERS.auto.includes(c)), none = ids.filter((c) => !hasPaper(c)).sort(sort);
  return [h('h1', null, t('papers')), h('p', { class: 'lead' }, t(auto.length ? 'paperIntro' : 'papersTodo')),
    h('p', { class: 'acts' }, PAPERS.compare && h('a', { class: 'btn main', href: write({ view: 'compare', id: 'FR', to: 'DE' }) }, t('compare')), h('a', { class: 'btn', href: write({ view: 'compare' }) }, t('pairAny')), h('a', { class: 'btn', href: write({ view: 'guide' }) }, t('guideEntry'))), PAPERS.compare && h('p', { class: 'small' }, t('compareIntro')),
    own.length > 0 && [h('h2', null, t('paperOwn')), list(own)],
    auto.length > 0 && [h('h2', null, t('paperAll')), x.index.regions.map((r) => { const here = auto.filter((c) => x.index.countries.find((q) => q.id === c)!.region === r.id); return here.length > 0 && [h('h3', null, say(r)), list(here)]; })],
    none.length > 0 && [h('h2', null, t('paperNone')), h('p', null, none.map((c) => countryName(x, c)).join(now() === 'zh' ? '、' : ', '))],
  ].flat(3).filter(Boolean) as Element[];
}

/** 地址不对。cc 是地址里写的国家代码：会员国但还没有资料的，直说还没有资料 */
export function lostPage(x?: Ctx, cc = ''): Element[] {
  const none = x?.index.without.find((c) => c.id === cc);
  return [h('h1', null, none ? say(none) : t('lostTitle')), h('p', { class: 'lead' }, none ? t('noData', { x: say(none) }) : cc ? t('lostCountry', { x: cc }) : t('lostText')),
    none && why(x!, none), none && h('p', { class: 'small' }, L(`核对到 ${x!.index.checked}。`, `Checked on ${x!.index.checked}.`)),
    h('p', { class: 'acts' }, h('a', { class: 'btn main', href: '#/' }, t('toSky')), none ? h('a', { class: 'btn', href: write({ view: 'about', sel: 'without' }) }, t('noDataAll')) : null)].filter((e): e is HTMLElement => !!e);
}
