/* 每一国的拉杆属于哪一型：怎么上任、怎么离任，手工画的几国也在内。tools/paper_auto.py 写出这份数据，拉杆的说明、两国对比和引导页都用它。 */
import type { Bi } from '../types';
import { json } from './load';
import type { Filter } from './query';

/** 上任或离任的一型。what 是一句说明，n 是有几国 */
export interface Kind extends Bi { id: string; what: Bi; n: number }
/** lead 领导政府的职务，who 说明它和国家元首是不是同一个；in、out 是半句话，前面接国名，后面接标点 */
export interface LeverRow { up: string; down: string; lead: Bi; who: Bi; in: Bi; out: Bi }
export interface Levers {
  up: Kind[]; down: Kind[]; of: Record<string, LeverRow>;
  /** 上任和离任都相同的几国，和星空里正好筛出它们的条件 */
  same: { up: string; down: string; ids: string[]; sky: { by: string; filters: Filter[] } }[];
}
export const loadLevers = (): Promise<Levers> => json<Levers>('../paper/auto/levers.json');
