import type { Container } from 'pixi.js';
import type { Index, Lang, Model, Pick } from '../types';
import type { Box } from './base';
import type { Camera } from './camera';
import type { View } from './gl';
import type { Labels } from './labels';

export interface Env { model: Model; index: Index; lang: Lang; motion: boolean; /** 大屏上字放大一点 */ em: number }
export interface Spot { id: string; x: number; y: number; r: number }
/** 三张图共用的一套动作，index.ts 只认这个 */
export interface Scene {
  root: Container; cam: Camera; vis: number; labels: Labels;
  step(dt: number): boolean;
  draw(v: View, time: number): void;
  view(): { size: number };
  /** 排名字；返回还有没有在变 */
  name(dt: number, view: Box, alpha: number): boolean;
  hit(px: number, py: number, touch: boolean): string | null;
  hover(id: string | null): void;
  select(p: Pick): void;
  /** 不对应任何面板的点返回 undefined */
  pick(id: string): Pick | undefined;
  tell(id: string): string; about(): string; spots(): Spot[];
  /** 这张图上会写出来的全部字，用来先把字体载好 */
  text(): string;
  grab(id: string, x: number, y: number): void; move(x: number, y: number): void; drop(): void;
  reset(): void; refit(): void; relang(): void; destroy(): void;
}
