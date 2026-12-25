/* 纸色。每种纸五个颜色：最亮、正面、侧面、背光、折痕露出的纸芯。
   夜里的颜色由白天的乘上暖光算出来；要单独定的，在后面再写五个。 */

export type Tones = readonly string[];
export interface Palette { colors: Record<string, Tones>; /** 窗：白天、白天退淡、夜里亮、夜里退暗 */ win: [string, string, string, string] }

/** 夜里灯光下，每一档各乘多少（红、绿、蓝） */
export const WARM = [[1, 0.9, 0.75], [0.9, 0.785, 0.64], [0.62, 0.565, 0.52], [0.4, 0.4, 0.44], [0.98, 0.89, 0.76]] as const;
/** 白天退到后面时往这两个颜色靠：面、白边 */
export const PALE = ["#DEDBD3", "#F6F4EE"] as const;
/** 夜里退到后面时往这个颜色靠 */
export const DARK = "#1B2632";

/** 公用色表。各国从里面挑 3–4 个主色，再配中性纸。红球 ball 各国共用 */
export const PAPERS = {
  /* 中性 */
  white: ["#F8F5ED", "#ECE8DD", "#CDC9C1", "#A3A2A2", "#FFFEFA"],
  card: ["#DEDCD5", "#CFCDC6", "#ADACAA", "#85868C", "#F6F4EE"],
  cream: ["#FFF8E6", "#FBECCD", "#E4CEA6", "#BFA57F", "#FFFDF5"],
  steel: ["#989FA6", "#7E858D", "#5E656E", "#434954", "#E5E8EB"],
  ink: ["#424B5C", "#343C4B", "#272D39", "#1B202A", "#BFC7D2"],
  kraft: ["#D9C3A0", "#C9B08A", "#A68E6E", "#7D6B58", "#F4E9D6"],
  /* 主色 */
  slate: ["#66748A", "#525F73", "#3D4859", "#2B3341", "#CBD3DC"],
  blue: ["#A3B5C3", "#8399AB", "#62788B", "#465A6C", "#E8EEF1"],
  mauve: ["#BFB3CE", "#A599B9", "#817798", "#5F5775", "#EFEAF4"],
  clay: ["#DFAD9D", "#CD9383", "#A87366", "#7E544B", "#F8E7DF"],
  sage: ["#B1C0B3", "#96A89A", "#73867A", "#54645B", "#EAF0EA"],
  ochre: ["#DCC38F", "#C9AA6E", "#A28654", "#776142", "#F7EDD6"],
  teal: ["#8FB3B0", "#6F9895", "#527572", "#3B5655", "#E2EEEC"],
  plum: ["#A98594", "#8F6A7B", "#6D505F", "#4E3A47", "#F0E2E8"],
  moss: ["#A8AC83", "#8D9268", "#6B7050", "#4D513B", "#EDEEDD"],
  rust: ["#C98F6B", "#B47650", "#8E5B3E", "#67432F", "#F6E4D8"],
  sand: ["#E3D2B4", "#D3BE9A", "#B09C7C", "#87775F", "#FAF3E4"],
  rose: ["#D9B1B3", "#C6989B", "#A07679", "#765659", "#F8E9EA"],
  ball: ["#D9593C", "#C5452B", "#A03622", "#7A2A1C", "#F6C6AE"],
  /* 特别用处 */
  core: ["#FFFEFA", "#FBF8F0", "#D9D5CB", "#B1AEAA", "#FFFEFA"],
  paper: ["#DEDCD5", "#CFCDC6", "#ADACAA", "#85868C", "#F6F4EE"],
  glass: ["#C6D6DE", "#BACED8", "#9CB8C8", "#87A3B4", "#7E858D", "#D6DCDC", "#B9C4C6", "#93A6B4", "#7C909F", "#8E8576"],
  tracing: ["#F6F1E4", "#EFE8D8", "#D9D1C2", "#BDB6AA", "#9A8F86"],
  glow: ["#FFF8E6", "#FFF3DA", "#FBECCD", "#F5E2BC", "#FFFDF5", "#FFF1D2", "#FFEBC2", "#FFE2B4", "#F7D5A0", "#FFF6E2"],
  /* 书和桌子 */
  page: ["#DDD8CC", "#DDD8CC", "#C4BEB1", "#A39E95", "#F3EFE5", "#B2AFBA", "#B2AFBA", "#918E98", "#69666F", "#C7C6D3"],
  cloth: ["#BCB0AC", "#BCB0AC", "#A59996", "#8C8180", "#D6CCC8", "#2A1E33", "#2A1E33", "#21172A", "#18111F", "#3F304A"],
  cover: ["#8E6F6C", "#8E6F6C", "#6F5553", "#5D4A50", "#E8D5CC", "#5D3F40", "#5D3F40", "#452E31", "#2C1C22", "#8A6A62"],
  block: ["#DAD3C4", "#D6CFBF", "#C6BFB0", "#A9A294", "#EFE9DC", "#B4AB9D", "#A89F92", "#8F867C", "#6D665F", "#C9C0B0"],
} satisfies Record<string, Tones>;
export type PaperName = keyof typeof PAPERS;

export const palette = (own: Record<string, Tones> = {}, win: Partial<Record<"day" | "night", string>> = {}): Palette => ({ colors: { ...PAPERS, ...own }, win: [win.day || "#8398A8", "#C2CACF", win.night || "#FFE2B4", "#857B70"] });
