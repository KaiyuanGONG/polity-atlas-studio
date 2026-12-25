/* 纸模页自己的界面文字。各国的讲解、条文在 data 里，不写在这里。 */
import { type Bi, type Lang } from "../../types";

const W = {
  wait: ["正在摆纸模…", "Setting up the model…"],
  noGl: ["这台设备画不出立体纸模，下面是同样内容的文字。", "This device cannot draw the model. The same content is below as text."],
  pull: ["拉到底", "Pull it all the way"], next: ["下一步", "Next step"], again: ["再看一遍", "Watch again"], reset: ["从头再来", "Start over"], letGo: ["松手", "Let go"],
  /* 引导页最后一步也写着这个按钮的名字，改了要一起改 */ why: ["这根拉杆讲什么？", "What does this lever show?"], with: ["和另一国比", "Compare"],
  whySame: ["对每一国，我们都问同样两个问题：领导政府的人怎么上任，怎么让这个人离任。", "Every country is asked the same two questions: how the person who leads the government takes office, and how that person can be made to leave."],
  whyIn: ["怎么上任", "Taking office"], whyOut: ["怎么离任", "Leaving office"], whyRest: ["这两个问题，条文怎么写", "What the texts say about both questions"],
  whyMore: ["上任和离任都归在这两种里的，还有 {n} 国。", "{n} other countries fall into the same two types."], whyOne: ["上任和离任都归在这两种里的，还有 1 国：{x}。", "One other country falls into the same two types: {x}."], whyFew: ["上任和离任都归在这两种里的，还有 {n} 国：{x}。", "{n} other countries fall into the same two types: {x}."], whyNone: ["上任和离任都归在这两种里的，没有别的国家。", "No other country falls into the same two types."], whySky: ["在星图上看这几国", "See them on the star map"],
  load: ["正在载入…", "Loading…"], whyFail: ["说明没有载入。", "The explanation did not load."], retry: ["再试一次", "Try again"],
  waitStart: ["这根拉杆只讲怎么离任，先等另一边讲完上任。", "This lever only shows leaving office. It waits for the other one to finish taking office."], waitHalf: ["上任讲完了，等另一边。", "Taking office is done. Waiting for the other side."],
  full: ["看完整的纸模", "Open the full model"], map: ["看这一国的图谱", "See this country’s map"], other: ["换一种：{x}", "Try another: {x}"],
  arts: ["条文", "Articles"], back: ["返回", "Back"], whole: ["回到全景", "Back to the whole model"], prev: ["上一条", "Previous"], nextArt: ["下一条", "Next"],
  open: ["还没核实", "Not checked yet"], openSay: ["这一项的资料还没核实，先空着。", "This has not been checked against the sources yet, so it is left blank."],
  practice: ["实际做法，不是法律写的", "Practice, not written in law"], own: ["中文为本站自译，以原文为准。", "Translated by this site. The original text prevails."], orig: ["原文", "Original text"], src: ["打开官方原文", "Open the official text"],
  chapters: ["分章看", "By topic"], relations: ["和别的机构", "Links with other institutions"], seats: ["{n} 席", "{n} seats"], goal: ["过半要 {n} 票", "{n} votes make a majority"],
  day: ["切到白天", "Switch to day"], night: ["切到夜晚", "Switch to night"], split: ["拆开", "Take apart"], left: ["向左转", "Turn left"], right: ["向右转", "Turn right"], home: ["摆正", "Reset the view"],
  tools: ["看模型", "View"], lever: ["拉杆：{x}", "Lever: {x}"], leverHelp: ["用上下方向键拉，或按回车自动拉", "Use the up and down arrow keys, or press Enter to pull it"],
  draft: ["草稿，还没有复核", "Draft, not reviewed yet"], step: ["第 {i} 步，共 {n} 步", "Step {i} of {n}"], model: ["{x}的纸模，可以拖动转盘、滚轮放大", "Paper model of {x}. Drag to turn it, scroll to zoom"], modelSmall: ["{x}的纸模，可以横着拖动转盘", "Paper model of {x}. Drag sideways to turn it"],
  asof: ["资料核对日期见各条文下的来源。", "Dates checked are given with each article’s source."],
} satisfies Record<string, [string, string]>;
export type Word = keyof typeof W;
export const words = (lang: Lang) => (k: Word, v: Record<string, string | number> = {}) => W[k][lang === "en" ? 1 : 0].replace(/\{(\w+)\}/g, (_, x: string) => String(v[x] ?? ""));
export const pick = (b: Bi | undefined, lang: Lang) => (b ? b[lang] || b.zh || b.en : "");
