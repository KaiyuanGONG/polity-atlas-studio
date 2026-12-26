/* 界面文字。资料里的文字不在这里，在 public/data/。 */
import type { Bi, Lang } from '../types';

const W = {
  site: ['政体星图', 'Polity Atlas'],
  siteAlt: ['Polity Atlas', '政体星图'],
  titleTail: ['看各国的制度怎么写、怎么连', 'How countries write and connect their institutions'],
  skip: ['跳到主要内容', 'Skip to content'],
  sky: ['星空', 'Sky'], ontology: ['概念体系', 'Concepts'], papers: ['纸模', 'Paper models'], about: ['关于', 'About'],
  langOther: ['EN', '中文'], langOtherLong: ['Switch to English', '切换到中文'],
  menu: ['菜单', 'Menu'], nav: ['主导航', 'Main'],
  search: ['找国家、机构、概念或条文', 'Find a country, institution, concept or rule'], searchShort: ['搜索', 'Search'],
  searchKey: ['按 / 开始搜索', 'Press / to search'], searchNone: ['没有找到。换一个词试试。', 'Nothing found. Try another word.'],
  searchWait: ['正在载入搜索资料…', 'Loading search data…'], searchMore: ['机构和条文还在载入…', 'Institutions and rules are still loading…'],
  searchFail: ['机构和条文没有载入，现在只能找国家和概念。', 'Institutions and rules did not load. Only countries and concepts can be found for now.'],
  gCountry: ['国家', 'Countries'], gEntity: ['机构、人群和程序', 'Institutions, groups and procedures'], gConcept: ['概念', 'Concepts'], gAttribute: ['问题', 'Questions'], gClass: ['对象', 'Kinds of things'], gClaim: ['条文写了什么', 'What the texts say'],
  loading: ['正在载入…', 'Loading…'], fail: ['资料没有载入。可能是网络断了。', 'The data did not load. The connection may have dropped.'],
  failCountry: ['这一国的资料没有载入。', 'The data for this country did not load.'], failDetail: ['详细说明没有载入。', 'The details did not load.'], failGraph: ['这台设备画不出星图，先用列表看。内容是一样的。', 'This device cannot draw the star map. The list shows the same content.'], missGraph: ['星图没有载入，先用列表看。内容是一样的。', 'The star map did not load. The list shows the same content.'], retry: ['再试一次', 'Try again'],
  close: ['关闭', 'Close'], back: ['返回', 'Back'], backSky: ['回到星空', 'Back to the sky'],
  groupBy: ['按什么分簇', 'Group by'], allDims: ['全部 {n} 项', 'All {n} items'], change: ['换一项', 'Change'],
  region: ['地区', 'Region'],
  values: ['点一种答案，只亮起这些国家', 'Pick an answer to light up its countries'], filters: ['筛选条件', 'Filters'], match: ['符合 {n}', 'Matching: {n}'], matchShort: ['符合 {n} 国', 'Matching: {n}'], all: ['全部 {n} 国', 'All {n} countries'], clear: ['清掉', 'Clear'], removeFilter: ['去掉这个条件：{x}', 'Remove filter: {x}'],
  noMatch: ['没有国家同时符合这些条件。', 'No country meets all of these.'], panelLeft: ['分簇与筛选', 'Group and filter'],
  list: ['列表', 'List'], asList: ['用列表看', 'View as a list'], asGraph: ['回到星图', 'Star map'],
  colCountry: ['国家', 'Country'], colRegion: ['地区', 'Region'], colClaims: ['资料', 'Records'], colValue: ['答案', 'Answer'], colName: ['名称', 'Name'], colLinks: ['关系', 'Links'],
  countryN: ['{n} 国', '{n} countries'], oneCountry: ['1 国', '1 country'],
  claimsN: ['{n} 条资料', '{n} records'], claimsWhat: ['一条资料就是条文里的一句规则：谁对谁做什么。', 'A record is one rule from a text: who does what to whom.'],
  enter: ['看它的关系图', 'Open its star map'], paper: ['看纸模', 'Paper model'], near: ['答案最接近的国家', 'Closest answers'], nearSame: ['{of} 项里有 {n} 项一样', '{n} of {of} answers the same'], nearNone: ['这一国有答案的项还太少，比不出来。', 'Too few answers to compare yet.'],
  nearHow: ['只比两国都有答案的项。', 'Only items answered for both countries are compared.'],
  atGlance: ['常用的几项', 'At a glance'], byBlock: ['分块看', 'By topic'], attrs: ['各项答案', 'Answers'], derivedTag: ['按规则得出', 'by rule'], derivedLong: ['由程序按写明的规则从别的答案得出，不是条文原话。', 'Worked out by written rules from other answers. Not a quotation.'],
  notYet: ['还没核实的 {n} 项', '{n} not verified yet'], nothingYet: ['这一块还没有资料。', 'Nothing on this topic yet.'], noClass: ['现有几类都不合', 'Fits none of the categories'],
  past: ['以前的规定', 'Earlier rule'], later: ['还没施行', 'Not yet in force'], since: ['{d} 起', 'from {d}'], until: ['到 {d} 为止', 'until {d}'],
  naList: ['不适用的 {n} 项', '{n} not applicable'],
  sumAll: ['合计 {n} 国。', '{n} countries in all.'], sumTwice: ['其中 {n} 国有几种答案，在每一种里都算了一次。', '{n} of them have more than one answer and are counted under each.'], sumNest: ['缩进的几行已经算在上面一行里。', 'Indented lines are already included in the line above.'],
  whyHighest: ['条文没有把哪个职位称为国家元首。', 'The text calls no office the head of state.'], whyHighestAt: ['这里看的是位次最高的那个职位。', 'The answer here is for its highest office.'], whyCollegial: ['政府集体行事，没有单独的政府首脑。', 'The government acts as a body, with no separate head.'], whyOneChamber: ['议会只有一院。', 'Parliament has a single chamber.'],
  evidence: ['依据', 'Evidence'], evidenceOf: ['依据：{x}', 'Evidence: {x}'], usedValues: ['从这些答案得出', 'Worked out from'],
  law: ['条文', 'Text'], practice: ['惯例', 'Custom'], judgment: ['判决', 'Court ruling'], event: ['事例', 'Event'], practiceLong: ['这是惯例，不是条文。', 'This is custom, not written law.'], eventLong: ['这是一次具体的事，不是规则。', 'This records one event, not a rule.'], judgmentLong: ['这是法院判决确立的。', 'Established by a court ruling.'],
  single: ['只核对过一遍', 'Checked once'], when: ['条件', 'Condition'], source: ['来源', 'Source'], newWindow: ['在新窗口打开', 'opens in a new window'], article: ['条文摘录', 'Excerpt'], quoted: ['条文原文', 'Text of the provision'], translation: ['中文译文（自译，以原文为准）', 'Chinese translation (ours; the original prevails)'], english: ['英文译文', 'English translation'],
  gradeA: ['一级来源：官方文本', 'Grade A: official text'], gradeB: ['二级来源：官方或专业机构整理', 'Grade B: official or specialist compilation'], gradeC: ['三级来源：研究或媒体', 'Grade C: research or press'], grade: ['来源等级 {x}', 'Source grade {x}'],
  does: ['它做的', 'What it does'], done: ['对它做的', 'What is done to it'], noLinks: ['资料里没有写它和别的机构的关系。', 'No links to other institutions on file.'], native: ['原文名', 'Original name'],
  entityList: ['机构、人群和程序', 'Institutions, groups and procedures'], relationList: ['全部关系', 'All relations'], colFrom: ['谁', 'Who'], colVerb: ['做什么', 'Does what'], colTo: ['对谁', 'To whom'], itself: ['自身', 'itself'],
  tOffice: ['职位', 'Office'], tBody: ['机关', 'Body'], tChamber: ['议院', 'Chamber'], tGroup: ['人群', 'Group'], tProcedure: ['程序', 'Procedure'], tFunction: ['职能', 'Function'], tState: ['国家', 'State'], tCategory: ['类别', 'Category'],
  kBlock: ['板块', 'Topic'], kClass: ['对象', 'Kind of thing'], kScheme: ['一组答案', 'Set of answers'], kConcept: ['概念', 'Concept'], kAttribute: ['问题', 'Question'], kRelation: ['关系', 'Relation'], kValue: ['答案', 'Answer'], kState: ['资料状态', 'Status of the answer'], kRegion: ['地区', 'Region'],
  test: ['我们怎么判断', 'How we decide'], notSame: ['不是什么', 'What it is not'], eg: ['例子', 'Examples'], ask: ['问什么', 'The question'], parent: ['上一级', 'Broader'], kids: ['下面分成', 'Narrower'], inScheme: ['同一组答案', 'Same set'], usedBy: ['属于它的国家', 'Countries'], usedNone: ['有答案的国家里还没有属于它的。', 'No country with an answer falls under it so far.'], groupIt: ['按这一项分簇', 'Group the sky by this'], groupSome: ['在星空里看它，按哪一项分簇', 'See it in the sky, grouped by'], lightOnly: ['只亮起这些国家', 'Light up only these'], attrsOf: ['对它问的问题', 'Questions about it'], relOf: ['和它有关的关系', 'Relations'], classesIn: ['这一块的对象', 'Kinds of things'], schemesIn: ['这一块的答案', 'Sets of answers'], attrsIn: ['这一块的问题', 'Questions'], usesScheme: ['从这组答案里选的问题', 'Questions answered from this set'], fromTo: ['从{a}到{b}', 'From {a} to {b}'], inverse: ['反过来说', 'Inverse'], answers: ['各国的答案', 'Answers by country'], onClass: ['问的是', 'Asked of'],
  tierCore: ['每一国都要答', 'Asked of every country'], tierFull: ['资料够的国家才答', 'Answered where the sources allow'], tierFront: ['按规则得出，可以用来分簇', 'Worked out by rule; can be used for grouping'], tierDerived: ['按规则得出', 'Worked out by rule'],
  ontoIntro: ['为了把各国条文放在一起比，我们先定好一份固定的清单。它分 {b} 个板块，每个板块有几种对象，比如职位、议院；对每种对象问一套同样的问题；答案只从定好的概念里选。', 'To compare the texts side by side we keep one fixed list. It has {b} topics. Each topic covers a few kinds of things, such as offices or chambers. The same questions are asked of each, and answers come from a fixed set of concepts.'], ontoCount: ['{b} 个板块，{k} 种对象，{a} 个问题，{s} 组答案，{c} 个概念，{r} 种关系', '{b} topics, {k} kinds of things, {a} questions, {s} sets of answers, {c} concepts, {r} relations'],
  paperIntro: ['每一国的制度折成一张纸模，可以转、可以拆开。前面几国是单独画的，其余按资料自动拼。', 'Each country’s institutions as a paper model you can turn and take apart. The first few are drawn one by one; the rest are put together from the data.'], paperOwn: ['单独画的', 'Drawn one by one'], paperAll: ['按资料拼的', 'Put together from the data'], compare: ['法德对比', 'France and Germany'], compareIntro: ['一根拉杆同时带动两国的不信任案，看哪一步不一样。', 'One lever runs a no-confidence vote in both countries, so you can see where they part.'],
  papersTodo: ['纸模还在做，做好一国开放一国。', 'The paper models are still being made and open one country at a time.'],
  paperNone: ['还没有纸模的', 'No paper model yet'], paperTodo: ['这一国还没有纸模。', 'There is no paper model for this country yet.'], paperFail: ['纸模没有载入。', 'The paper model did not load.'],
  lostTitle: ['没有这一页', 'No such page'], lostText: ['地址可能少了一段，或者这一页改了名字。', 'The address may be incomplete, or the page has been renamed.'], noData: ['{x}还没有资料。', 'No data yet: {x}.'], noDataAll: ['看还没有资料的国家', 'See the countries without data'], noDataHead: ['还没有资料的国家', 'Countries without data yet'], seeWhy: ['看原因', 'See why'], noDataMore: ['另外 {n} 国没有资料', '{n} more without data'], lostCountry: ['名单里没有“{x}”这一国。', '“{x}” is not on the list of countries.'], toSky: ['去星空', 'Go to the sky'],
  guide: ['从一个例子看懂', 'Start with one example'], guideNav: ['第一次来？', 'New here?'], guideEntry: ['第一次来？从一个例子开始', 'New here? Start with one example'], guideWhat: ['拿西班牙做例子，五步看懂一张纸模。', 'Five short steps with Spain, up to a working paper model.'],
  gSteps: ['五个步骤', 'Steps'], gStep: ['第 {n} 步', 'Step {n}'], gModel: ['西班牙的纸模', 'Paper model of Spain'],
  gName1: ['谁领导政府', 'Who leads'], gName2: ['查条文', 'The articles'], gName3: ['怎么上任', 'Taking office'], gName4: ['怎么离任', 'Leaving office'], gName5: ['拉一下', 'Pull it'], gName6: ['轮到你', 'Your turn'],
  gHead1: ['谁领导政府？', 'Who leads the government?'], gHead2: ['答案写在宪法里', 'The answers are in the constitution'], gHead3: ['怎么上任，是哪一种？', 'Taking office: which type is it?'], gHead4: ['怎么离任，是哪一种？', 'Leaving office: which type is it?'], gHead5: ['把两个答案连着演一遍', 'Watch both answers in one run'],
  gSay1: ['西班牙有国王，也有政府首相，是两个职务。你觉得哪一个领导政府？', 'Spain has a King and a President of the Government. They are two separate offices. Which one do you think leads the government?'],
  gYes1: ['对。政府首相领导政府，国王是国家元首。', 'Yes. The President of the Government leads the government. The King is the head of state.'], gNo1: ['国王是国家元首。领导政府的是政府首相。', 'The King is the head of state. The President of the Government leads the government.'],
  gTitles: ['各国叫法不同。有的叫总理，有的叫首相，也有的国家由总统自己领导政府。叫什么都行，先找到领导政府的那个人。', 'Titles differ. In some countries it is a prime minister, a premier or a chancellor. In others the president leads the government. Spain uses the word “president” for the office that many countries call prime minister. Whatever the title, first find the person who leads the government.'],
  gTwo: ['找到以后，对每一国都问同样两个问题：', 'Then every country gets the same two questions:'], gAskUp: ['这个人怎么上任？', 'How does this person take office?'], gAskDown: ['怎么能让这个人离任？', 'How can this person be made to leave?'],
  gSay2: ['两条都点开，读画了线的那一句。', 'Open both articles and read the marked sentence.'], gOpen: ['打开{x}', 'Open {x}'], gMeans: ['这一句的意思', 'What it means'], gTrans: ['中文译文（自译，以原文为准）', 'Spanish original'],
  gWordUp: ['“给予信任”就是投票同意由这个人领导政府。', 'Giving “confidence” means voting to let this person lead the government.'], gWordDown: ['“不信任动议”是要求政府离任的提案，要表决。', 'A “motion of no confidence” asks the government to leave. It is put to a vote.'],
  gYes2: ['两个答案都有了：众议院先同意，国王才任命；要让政府离任，动议里得写明由谁接任。', 'Now you have both answers. The Congress agrees first, and the King then appoints. A motion to remove the government has to name the person who takes over.'],
  gSay3: ['{all} 国的写法放在一起，上任有 {n} 种。西班牙是众议院先同意，国王才任命。你选一种。', 'Across {all} countries there are {n} ways of taking office. In Spain the Congress agrees first and the King then appoints. Pick the type that fits.'],
  gSay4: ['离任有 {n} 种。西班牙的不信任动议要写明由谁接任。你选一种。', 'There are {n} types for leaving office. In Spain a motion of no confidence has to name the person who takes over. Pick the type that fits.'],
  gNo3: ['西班牙不是这样写的，再选一次。', 'Spain’s text says something else. Try again.'], gYes3: ['西班牙就归在这一种，同一种的一共 {n} 国。', 'This is Spain’s type. It covers {n} countries in all.'], gOthers: ['点别的几种，可以看它们是什么意思。', 'Select any other type to see what it means.'], gOpenN: ['另有 {n} 国，这一项还没核实。', 'Not yet checked for {n} more.'], gTell: ['告诉我', 'Show me'],
  gSay5: ['拉杆先演上任，再演离任。拖红球，或者点纸模下面的按钮。中途会顶住，看看那时还缺什么。', 'The lever first plays taking office, then leaving it. Drag the red ball, or use the button under the model. It gets stuck along the way. See what is still missing at that point.'], gFlat5: ['先上任，再离任，一步一步写在这里。', 'Taking office first, then leaving it, step by step.'],
  gYes5: ['每一国的纸模都这样来：问同样两个问题，按这一国的答案搭起来。', 'Every paper model here starts from the same two questions and is put together from that country’s answers.'],
  gSay6: ['三件小事，先做哪件都行。', 'Three small things to try, in any order.'],
  gTry1: ['拉日本的拉杆', 'Pull Japan’s lever'], gTry1Say: ['两院各指名一个人，名字对不上的时候，拉杆会停住。看看接下来怎么办。', 'When the two houses name different people, the lever stops. See what happens next.'],
  gTry2: ['比一比德国和西班牙', 'Compare Germany and Spain'], gTry2Say: ['两国离任的办法归在同一种。上任的办法呢？', 'Leaving office falls into the same type in both. Does taking office?'],
  gTry3: ['给星图分簇', 'Group the star map'], gTry3Say: ['按“{x}”分簇，找找西班牙在哪一簇。', 'Group the countries by “{x}” and find Spain.'],
  gCap0: ['现在是一张平铺的纸。答完第一个问题，它就开始立起来。', 'For now this is a flat sheet. Answer the first question and it starts to stand up.'], gCap1: ['国王的塔楼和政府的房子立起来了。', 'The King’s tower and the government building are up.'], gCap2: ['议会、法院、选民和自治区也摆上来了。', 'Parliament, the court, the voters and the autonomous communities are in place.'], gCap3: ['前面多了一块牌子：{x}。', 'There is a new sign in front: {x}.'], gCap4: ['又多了一块牌子：{x}。', 'And one more sign: {x}.'],
  gWhy: ['看别的国家时，点开纸模页上的“这根拉杆讲什么？”，就知道它归在哪两种，根据哪几条规则。', 'On any other country’s paper model page, open “What does this lever show?” to see its two types and the rules behind them.'],
  gPrev: ['上一步', 'Back'], gNext: ['下一步', 'Next'], gSkip: ['跳过这一步', 'Skip this step'], gAgain: ['从第一步再来', 'Start again from step 1'], gFull: ['看西班牙完整的纸模', 'Spain’s full paper model'],
  pairs: ['两国对比', 'Compare two countries'], pairNav: ['两国对比', 'Compare'], pairWith: ['和另一国比', 'Compare'], pairAny: ['任选两国来比', 'Compare any two countries'],
  pairIntro: ['选两个国家，把两套规则并排放着看。', 'Choose two countries and look at their rules side by side.'], pairReady: ['现成的几对', 'Pairs to start with'], pairOf: ['{a}与{b}', '{a} and {b}'], pairOf2: ['{a}与{b}', '{a} compared with {b}'], pairGo: ['开始比', 'Compare them'],
  pickFirst: ['第一国', 'First country'], pickSecond: ['第二国', 'Second country'], pickHint: ['输入国名来找', 'Type a country name'], pickNone: ['名单里没有这个国名。', 'No country by that name on the list.'], pickNeed: ['还要再选一国。', 'Choose one more country.'], swapSides: ['两国对调', 'Swap the two countries'],
  pairSame: ['两边是同一个国家。换掉一边就能比了。', 'Both sides are the same country. Change one of them to compare.'], pairBad: ['名单里没有代码是“{x}”的国家，请重新选。', 'No country on the list has the code “{x}”. Please choose again.'], pairNoData: ['{x}还没有资料，请换一国。', 'No data yet: {x}. Please choose another country.'],
  pull2: ['两边一起拉', 'Pull both levers'], again2: ['两边再看一遍', 'Watch both again'], reset2: ['两边从头再来', 'Start both over'], step2: ['两边各走一步', 'Next step on both sides'], pull2Say: ['也可以只拉其中一根。', 'You can also pull just one of them.'],
  asks: ['一个问题一个问题地比', 'Question by question'], asksHow: ['一样还是不一样，看答案归在哪一类。归在同一类的，细节仍然可能不同。', 'Answers are compared by category. Two countries in the same category can still differ in the details.'],
  differN: ['不一样的 {n} 项', 'Different: {n}'], sameN: ['一样的 {n} 项', 'The same: {n}'], gapN: ['现在比不了的 {n} 项', 'Not comparable yet: {n}'], differNone: ['两国都有答案的各项里，没有看到不同。', 'No difference shows among the items answered for both countries.'],
  gapHow: ['有一国没写、不适用或还没核实，或者两边写得粗细不同。这些不算不同。', 'One text is silent, the question does not apply, the answer is not verified, or one text says less than the other. None of these counts as a difference.'],
  draft: ['研究草稿，没有经过法律专业人士审校', 'Research draft, not reviewed by legal professionals'], asOf: ['按 {d} 有效的条文', 'Texts in force on {d}'], stat: ['{n} 国 · {c} 条资料', '{n} countries · {c} records'],
  drag: ['拖动调高低', 'Drag to resize'], more: ['还有 {n} 个', '{n} more'],
} as const satisfies Record<string, readonly [string, string]>;

export type Word = keyof typeof W;
let lang: Lang = 'zh';
export const setWords = (l: Lang): void => { lang = l; };
export const now = (): Lang => lang;
export const t = (k: Word, vars?: Record<string, string | number>): string => {
  let s: string = W[k][lang === 'zh' ? 0 : 1];
  if (vars) for (const [a, b] of Object.entries(vars)) s = s.replace(`{${a}}`, String(b));
  return s;
};
export const say = (b: Bi | undefined): string => (b ? b[lang] : '');
export const other = (b: Bi): string => b[lang === 'zh' ? 'en' : 'zh'];
export const countries = (n: number): string => (n === 1 ? t('oneCountry') : t('countryN', { n }));
export const order = (a: string, b: string): number => a.localeCompare(b, lang === 'zh' ? 'zh-Hans-CN' : 'en');
