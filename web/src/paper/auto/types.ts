/* 自动拼的那些国家，文字数据里多出来的一段：场景要的取值。由 tools/paper_auto.py 写出。 */
import { type Bi } from "../../types";
import { type LeverSpec, type PaperData } from "../play/types";

export interface House { seats: number | null; min: number | null; max: number | null; groups: { n: number | null; way: string }[]; system: string }
/** 一段剧本：编号、演哪几步、第几道关、那道关能不能点一下东西打开 */
export interface Script { id: string; steps: string[]; gate: number; tap: boolean }
export interface Auto {
  lead: "head" | "hog"; leadName: Bi; merged: boolean; holders: { kind: string; n: number | null };
  head: { way: string; origin: string }; /** 谁任命，是节点编号 */ from: string | null; winning: string; discretion: string; investiture: string; voteUp: number | null; voteDown: number | null; removal: string[]; dismissal: string;
  house: House; senate: House | null; review: string[]; amend: string; local: { levels: string; rule: string; words: string[] };
  signs: Record<"head" | "lead" | "exit" | "ballot" | "amend" | "local" | "house", Bi> & { senate: Bi | null; review: Bi[] }; words: Record<string, Bi>;
  up: Script; down: Script; lever: Pick<LeverSpec, "runs">;
}
export type AutoData = PaperData & { auto: Auto };
