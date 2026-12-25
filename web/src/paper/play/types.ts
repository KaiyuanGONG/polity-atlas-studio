/* 国家文件和玩法之间的约定。 */
import { type V3 } from "../engine/math";
import { type Palette } from "../engine/tone";
import { type Node } from "../engine/scene";
import { type Kit, type Spot } from "../kit/kit";
import { type Lever } from "../kit/things";
import { type Bi } from "../../types";

/* ── web/public/paper/<国家>.json，由 tools/paper_web.py 写出 ── */
export interface OrgData { name: Bi; native?: Bi; tag?: Bi; wall?: Bi; line: Bi; arts: string[]; seats?: number; seatsMax?: number }
export interface RelData { id: string; from: string; to: string; verb: Bi; say: Bi; art?: string }
export interface ChapterData { id: string; name: Bi; short: Bi; ask: Bi; nodes: string[]; rows: { t: Bi; art?: string }[] }
export interface SayData { t: Bi; s: Bi; arts: string[] }
/** 一段说明和它依据的条文 */
export interface Told { t: Bi; arts: string[] }
export interface ArticleData { law: Bi; no: Bi; num: string; title: Bi; gist: Bi; para?: Bi; text: Bi; orig?: string; own?: boolean; by?: string; cite?: Bi; /** 不是本国宪法，按钮上要带法名 */ other?: boolean; src: string }
export interface PaperData {
  id: string; name: Bi; native: string; goal?: number; signTo?: number; hours?: number; figures: Record<string, number>;
  nodes: Record<string, OrgData>; relations: RelData[]; chapters: ChapterData[]; practice: { ch: string; t: Bi; src: Bi; url?: string }[];
  story: string[]; lever: { name: Bi; native: string; /** 拉杆的说明：单独画的几国有 say，讲演的是哪一段、为什么选它；up、down 是定下上任和离任那一型的规则 */ why?: { say?: Told; up: Told; down: Told } }; script: Record<string, SayData>;
  motion: { jamAt?: number; pullDur?: number; phases?: Record<string, [number, number]>; runs?: Record<string, string[]> };
  articles: Record<string, ArticleData>; sources: Record<string, { name: Bi; note: Bi; url: string }>; draft?: boolean;
  /** 界面上的话，取自 common.json 的 ui。keep：关开了、停着，还要接着拉 */ ui?: { keep?: Bi };
}

/* ── 拉杆 ── */
/** 拉的过程里的一步。at 是行程（0…1）里的一段；讲解取 script[say]，不写就取 script[id] */
export interface Step { id: string; at?: [number, number]; say?: string; /** 讲到这一步时亮着的机构，不写就全亮 */ focus?: string[]; /** 讲解下面跟着跳的数字，数到多少：写 figures 里的键（goal、signTo、hours…）。资料里没有这个数就不显示 */ count?: string; /** 数字用红的 */ hot?: boolean }
/** 会顶住的地方 */
export interface Gate {
  at: number;
  /** 顶住时说哪一段，默认 jam */
  say?: string;
  /** 打开以后说哪一段，默认 placed；没有这一段就接着说下一步 */
  then?: string;
  /** 打开要多少秒，默认 0.9 */
  dur?: number;
  /** 怎么打开：press 点按钮（默认，可以配 Grip 拖）；release 读者松手就自己打开；wait 停一会儿自己打开；never 永远打不开 */
  by?: "press" | "release" | "wait" | "never";
  /** wait、release 停几秒 */
  wait?: number;
  /** 按钮上写什么 */
  name?: Bi;
  /** 顶住以后有几条路可走：每条路换到一套 run */
  choices?: { run: string; name: Bi }[];
  focus?: string[];
}
/** 拉到底以后自动演的一段，单位是秒 */
export interface After { id: string; from: number; to: number; say?: string; focus?: string[] }
export interface Run { steps: Step[]; gates?: Gate[]; after?: After[]; /** 演完以后这条路叫什么，用在“换一种”按钮上 */ name?: Bi }
export interface LeverSpec {
  /** 先走哪一条。只有一条路时写 main 就行 */
  first?: string;
  runs: Record<string, Run>;
  /** 从头自动拉到底要多少秒，默认取数据里的 pullDur */
  dur?: number;
  /** 两张纸模一起拉时，在行程的哪里等另一张讲到同一段：0 是只讲离任的，一开始先等；不写就按 pause 那一步，也没有的演完才算 */
  meet?: number;
  /** 演完以后全景停在哪几个机构上，默认全亮 */
  ready?: string[];
}
/** 能拖的东西：从 from 拖到 to 附近松手，或者点一下，就打开第 gate 道关 */
export interface Grip { gate: number; name: Bi; from: Spot; to: Spot; /** 贴一张名签，写它是什么 */ label?: Bi; /** 名签指着哪里，不写就是 from */ foot?: Spot }

/* ── 国家每一帧拿到的状态 ── */
export interface Show {
  dt: number; time: number; reduced: boolean;
  /** 0 夜，1 昼 */
  day: number;
  /** 翻开了几成；1 以后才能操作 */
  enter: number;
  /** 拉杆的行程 0…1（弹簧跟着走，会轻轻晃）；pull 是没有弹簧的 */
  lever: number; pull: number;
  run: string; latched: boolean; done: boolean;
  /** 拉到底以后过了几秒 */
  T: number;
  /** 第 i 道关打开了几成 */
  gate(i: number): number;
  /** 正顶着第几道关，没有就是 -1；jamT 是顶住以后过了几秒 */
  jam: number; jamT: number;
  /** 某一步走了几成。没走到是 0，走过了是 1 */
  p(id: string): number;
  /** 现在讲的是哪一段（script 的键） */
  say: string;
  chapter: string | null; org: string | null;
  /** 第 i 道关的东西被拖着走了多远（转盘坐标）。打开以后慢慢回到 0 */
  drag(i: number): V3;
  /** 转盘转到哪里（弧度） */
  rot: number;
  /** 全景里轻轻跳一下，a 是力气 0…1 */
  kick(a: number): void;
  /** 自己还有东西在动：下一帧接着画 */
  awake(): void;
}
export interface Built {
  lever?: Lever;
  /** 每一帧叫一次：照 s 里的数把活动件摆好。只改矩阵、dim、lit、skin，不加减纸片 */
  update?(s: Show): void;
  grips?: Grip[];
  /** 放大镜：要看清小零件时返回对准的点和放大几倍，不要时返回 null */
  lens?(s: Show): { at: Spot; zoom: number } | null;
}
export interface PaperModel {
  id: string; palette: Palette; lever: LeverSpec;
  /** 点进某一章时：转多少度（离全景的角度）、哪几层抬起来几成、亮哪些机构（不写就用数据里的） */
  chapters?: Record<string, { turn?: number; lift?: Record<string, number>; nodes?: string[] }>;
  scene(kit: Kit, data: PaperData): Built;
  /** 书页上的国名用什么颜色；书角上三片圆的颜色（右上、右下、左下），不写就是蓝、陶土、淡紫 */
  page?: { ink?: string; tint?: [string, string, string] };
  /** 哪几条关系画成断开的（写 relations 的 id）：没有这个权力。虚线另有用处，表示还没核实 */
  cut?: string[];
  /** 选中的名签、关系线、讲解栏里的提示用什么颜色，不写就是公用的红。night 是夜里的亮色；day 是白天的深色，也是选中名签的底色 */
  accent?: { night: string; day: string };
}
export type { Kit, Node, V3 };
