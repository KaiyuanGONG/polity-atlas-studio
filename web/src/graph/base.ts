/* 图谱各部分共用的小东西：颜色、字体、缓动、固定随机数。 */
import type { Bi, Lang } from '../types';

export type RGB = [number, number, number];
export const hex = (h: string): RGB => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255) as RGB;
export const mix = (a: RGB, b: RGB, t: number): RGB => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

export const INK = '#f4ecdd', DIM = '#b4adc8', GOLD = '#ffdba6';
export const C = {
  ink: hex('#f4ecdd'), dim: hex('#9a93b5'), gold: hex('#ffd79a'), moon: hex('#dcd6f2'), violet: hex('#8a7be0'),
};
/* 颜色只用来认地区和类型，不分好坏 */
export const REGION: Record<string, string> = { europe: '#7db1ff', asia: '#ff9c69', americas: '#5cdcc6', africa: '#ffcd66', oceania: '#f78fc6' };
export const regionColor = (id: string) => REGION[id] ?? '#cfc8dc';

export const BODY = '"LXGW WenKai","LXGW WenKai GB","WenKai","Noto Sans SC","Microsoft YaHei","PingFang SC",sans-serif';
export const TITLE = '"ZCOOL XiaoWei","ZCOOLXiaoWei","LXGW WenKai","Noto Serif SC","Microsoft YaHei",serif';

export const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const smooth = (a: number, b: number, v: number) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
export const easeOut = (t: number) => 1 - Math.pow(1 - t, 3);
/* 按时间收敛，和帧率无关 */
export const damp = (rate: number, dt: number) => 1 - Math.exp(-rate * dt);

/* 同一个编号每次都得到同一个数，版面才不会每次打开都变 */
export const hash = (s: string) => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); h ^= h >>> 15; h = Math.imul(h, 2246822507); h ^= h >>> 13; return (h >>> 0) / 4294967296; };
export const rng = (seed: number) => () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

export const say = (b: Bi, l: Lang) => (l === 'en' ? b.en : b.zh);
/* 有短名用短名；程序推出的属性名字里带着说明，图上不写 */
export const nameOf = (b: Bi & { short?: Bi }, l: Lang) => say(b.short ?? b, l).replace(/（推出）|\s*\((?:derived|worked out)\)/gi, '');

export interface Box { x: number; y: number; w: number; h: number }
export interface Insets { top: number; right: number; bottom: number; left: number }
