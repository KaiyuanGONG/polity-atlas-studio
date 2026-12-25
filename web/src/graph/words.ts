/* 画布上和读屏里用到的话 */
import type { Lang } from '../types';
const W = {
  countries: { zh: (n: number) => `${n} 国`, en: (n: number) => (n === 1 ? '1 country' : `${n} countries`) },
  same: { zh: (a: number, b: number) => `${b} 项里 ${a} 项一样`, en: (a: number, b: number) => `same on ${a} of ${b}` },
  claims: { zh: (n: number) => `${n} 条资料`, en: (n: number) => `${n} records` },
  notYet: { zh: (n: number) => `还有 ${n} 项没核实`, en: (n: number) => `${n} more not verified yet` },
  links: { zh: (n: number) => `${n} 条关系`, en: (n: number) => (n === 1 ? '1 relation' : `${n} relations`) },
  used: { zh: (n: number) => (n ? `${n} 国用到` : '还没有国家用到'), en: (n: number) => (n ? `used by ${n === 1 ? '1 country' : n + ' countries'}` : 'no country uses it yet') },
  near: { zh: (s: string) => `答案最接近的是 ${s}`, en: (s: string) => `closest answers: ${s}` },
  group: { zh: (s: string, n: number) => `${s}，这一簇有 ${n} 国`, en: (s: string, n: number) => `${s}, a cluster of ${n}` },
  region: { zh: () => '地区', en: () => 'region' },
  sky: { zh: (n: number, by: string) => `星空图：${n} 个国家，按${by}分成几簇。`, en: (n: number, by: string) => `Sky chart: ${n} countries, clustered by ${by}. ` },
  country: { zh: (s: string, n: number, m: number) => `${s}的图谱：${n} 个机构、职位、人群和程序，${m} 条关系。`, en: (s: string, n: number, m: number) => `Chart of ${s}: ${n} bodies, offices, groups and procedures, ${m} relations. ` },
  onto: { zh: (n: number) => `概念体系图：15 个板块，${n} 种对象、问题、答案和概念。`, en: (n: number) => `Concept chart: 15 topics with ${n} kinds of things, questions, answers and concepts. ` },
  keys: { zh: () => '方向键在点之间走，回车选中，Esc 取消，加减号缩放，0 看全图。同样的内容在旁边的列表里也有。', en: () => 'Arrow keys move between points, Enter selects, Escape clears, plus and minus zoom, 0 shows everything. The list view holds the same content.' },
} as const;
type Words = typeof W;
export const word = <K extends keyof Words>(k: K, l: Lang, ...a: Parameters<Words[K]['zh']>): string => (W[k][l] as (...x: unknown[]) => string)(...a);

export const TYPES: Record<string, { zh: string; en: string }> = {
  Office: { zh: '职位', en: 'Offices' }, Body: { zh: '机关', en: 'Bodies' }, Chamber: { zh: '议院', en: 'Chambers' }, Group: { zh: '人群', en: 'Groups' }, Procedure: { zh: '程序', en: 'Procedures' }, Function: { zh: '职能', en: 'Functions' }, Other: { zh: '其他', en: 'Other' },
};
export const KINDS: Record<string, { zh: string; en: string }> = {
  block: { zh: '板块', en: 'topic' }, class: { zh: '对象', en: 'kind of thing' }, attribute: { zh: '问题', en: 'question' }, scheme: { zh: '一组答案', en: 'set of answers' }, concept: { zh: '概念', en: 'concept' }, country: { zh: '国家', en: 'country' },
};
