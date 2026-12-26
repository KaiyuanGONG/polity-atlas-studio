/* 界面用的数据类型，图谱、面板、纸模共用。由 tools/web_data.py 生成的 JSON 要和这里一致。

   shell 加的内容（只加，没有改原有字段的意思）：
   - Index.dims、Index.common：分簇项清单。“怎么产生”这类属性挂在职位和议院上，一国有好几个答案，
     所以 facets 的键不只是属性编号，还有“属性.对象”，例如 selectionRoute 是政府首脑，selectionRoute.headOfState 是国家元首。
     图谱收到的 by 就是 dims 里的 id（或 'region'），显示名字用 dims 的 zh/en，不要用 attributes 的。
   - Facet：没有 v 只有 n 的，用 n.en 当分组的键。s 不是 stated 的，各自成一簇。why 是不适用的原因，或者说明答案取自哪个职位。
   - Index.without：联合国会员国里还没有资料的，写着属于哪种情况和依据，来自 data/pending.json；checked 是核对到哪一天。Country.on：每个分簇项的答案取自哪几个对象。
   - 去掉了 CountryRow.paper：有没有纸模改由打包时数文件，见 src/ui/papers.ts。纸模添了一国，资料文件不用跟着重做。
   - Index.uses：每个概念直接被哪几国用到（下级概念的不算进上级），本体图谱的星星大小按它的个数。
   - 分簇、筛选的算法在 src/data/query.ts（groupsOf、matchFilters），“和谁最接近”在 src/graph/near.ts，图上和面板上要用同一份。
   - 画布上的字体名：标题 "ZCOOL XiaoWei"，正文 "LXGW WenKai"，数字 "PA Song"。按字分片，画之前先 await document.fonts.load('16px "LXGW WenKai"', 要画的字)。
   - Country.answers：覆盖表 23 个问题的一句话答案，没有填表的国家也有。
   - 其余是可以没有的字段：全名、原文名、条文摘录、是否过期。 */

export type Lang = 'zh' | 'en';
export interface Bi { zh: string; en: string }

/** 六种状态：条文写明 / 交给普通法律 / 条文没写 / 条文排除 / 不适用 / 还没核实 */
export type State = 'stated' | 'deferred' | 'silent' | 'excluded' | 'na' | 'open';
export type Basis = 'law' | 'practice' | 'judgment';
export type Tier = 'core' | 'full' | 'front' | 'derived';

/* ── 本体 ── */
export interface Block extends Bi { id: string; def: Bi }
export interface Example extends Bi { claims?: string[] }
export interface NotSame extends Bi { id?: string }
/** 概念、属性、类、关系的详细说明，按编号放在 details.json，打开说明时才载 */
export interface Detail { ask?: Bi; test?: Bi; notSame?: NotSame[]; eg?: Example[] }
export interface Klass extends Bi { id: string; parent: string | null; block: string; def: Bi }
export interface Scheme extends Bi { id: string; block: string; def: Bi }
export interface Concept extends Bi {
  id: string; scheme: string; parent: string | null; short?: Bi; def: Bi; catchAll?: boolean; /** 别的译名，只用来搜索 */ aliases?: string;
}
export interface Attribute extends Bi {
  id: string; of: string; block: string; def: Bi;
  kind: 'concept' | 'number' | 'fraction' | 'duration' | 'bool' | 'ref' | 'text';
  scheme?: string; many: boolean; tier: Tier;
}
export interface Relation extends Bi { id: string; from: string; to: string; def: Bi; inverse?: Bi }
export interface Model {
  version: string; blocks: Block[]; classes: Klass[]; schemes: Scheme[]; concepts: Concept[]; attributes: Attribute[]; relations: Relation[];
  rules: (Bi & { id: string; gives: string })[]; states: (Bi & { id: State; def: Bi })[];
}

/* ── 首页索引 ── */
/** v 是概念编号；数字、期限、比例放在 n 里，写成能直接显示的双语短语 */
export interface Facet { s: State; v?: string[]; n?: Bi; why?: 'highest' | 'collegial' | 'oneChamber' }
export interface CountryRow extends Bi { id: string; region: string; claims: number; facets: Record<string, Facet>; full?: Bi; native?: string; /** 别的叫法，只用来搜索 */ alias?: string }
/** 一个可以用来分簇、筛选的项。attr 是属性编号，role 是取哪个对象的答案 */
export interface Dim extends Bi { id: string; attr: string; role?: string; block: string; kind: Attribute['kind']; tier: Tier; scheme?: string }
/** 还没有资料的会员国 */
export interface Lack extends Bi { id: string; full?: Bi; alias?: string; kind: string; why?: Bi; sources: (Bi & { url: string })[] }
export interface Index { asOf: string; checked: string; /** 没有资料的几种情况，then 是以后怎么办 */ kinds: (Bi & { id: string; then: Bi })[]; without: Lack[]; regions: (Bi & { id: string })[]; dims: Dim[]; common: string[]; uses: Record<string, string[]>; countries: CountryRow[] }

/* ── 一国 ── */
export interface SourceRef { key: string; ref: string; title: string; url: string; grade: string; version?: string }
export interface Claim extends Bi {
  id: string; s: string; v: string; o: string | null; verb: Bi; rel?: string; basis: Basis; review: string; when?: Bi; sources: SourceRef[];
  /** event：一次具体的事，不是规则 */
  event?: boolean; from?: string; to?: string;
}
export interface Entity extends Bi { id: string; type: string; native?: string }
export interface Obj extends Bi { id: string; class: string; entity?: string; partOf?: string }
/** 直接引的条文：条款号、原文、来源。title 没有时是网站域名 */
export interface Cite { article: string; quote: string; url: string; title: string; grade?: string; version?: string; /** 网址没记下来，或者链接的不是引的那一版 */ note?: Bi }
/** text 是取值的双语显示文字；concepts 是取值里的概念编号 */
export interface Value {
  obj: string; attr: string; state: State; text?: Bi; concepts?: string[]; basis?: Basis; claims: string[]; note?: Bi; from?: string; until?: string;
  /** 不经过主张、直接引条文的取值附 cite；past 已经不适用，later 还没到生效日或还没施行 */
  cite?: Cite; force?: string; past?: boolean; later?: boolean;
}
export interface Answer { id: string; block: string; ask: Bi; state: State; claims: string[]; zh?: string; en?: string }
/** a/<CC>.json：条文摘录，按主张挂好，展开依据时才载 */
export interface Article { law?: string; no?: string; para?: string; title?: string; zh?: string; en?: string; orig?: string }
export interface Articles { claims: Record<string, string[]>; articles: Record<string, Article> }
export interface Derived { obj: string; attr: string; status: 'derived' | 'unknown' | 'noClass' | 'notApplicable'; is?: string[]; missing?: Bi[]; used?: string[] }
export interface Country extends Bi {
  id: string; entities: Entity[]; claims: Claim[]; objects: Obj[]; values: Value[]; derived: Derived[]; answers: Answer[]; on: Record<string, string[]>;
}

/* ── 图谱模块和壳之间的约定 ── */
export type Pick =
  | { kind: 'country'; id: string } | { kind: 'concept'; id: string } | { kind: 'entity'; country: string; id: string }
  | { kind: 'class' | 'attribute' | 'block' | 'scheme'; id: string } | null;

export interface GraphHost {
  /** 图上点了什么，由壳决定开哪个面板、改不改地址 */
  onPick(p: Pick): void;
  onHover(p: Pick): void;
}
export interface GraphView {
  mount(el: HTMLElement): Promise<void>;
  setLang(l: Lang): void;
  /** 星空：按哪个属性分簇（'region' 是地区），哪些国家亮着（null 是全部） */
  sky(by: string, lit: Set<string> | null): void;
  country(c: Country): void;
  ontology(focus: string | null): void;
  select(p: Pick): void;
  /** 面板占掉的边，图谱把画面中心让开 */
  inset(top: number, right: number, bottom: number, left: number): void;
  destroy(): void;
  /** 被列表、关于页或纸模盖住时停下，不再画 */
  pause?(on: boolean): void;
}
/** src/graph/index.ts 要导出：createGraph(model: Model, index: Index, host: GraphHost, lang: Lang): GraphView */
/** src/paper/index.ts 要导出：openPaper(el: HTMLElement, id: string, lang: Lang): Promise<{ setLang(l: Lang): void; destroy(): void }> */
/** src/paper/index.ts 还可以导出 openCompare(el: HTMLElement, lang: Lang)，返回值同上，给 #/compare/FR/DE 用；没有的话，法德这一对也走两国对比的通用页 */
