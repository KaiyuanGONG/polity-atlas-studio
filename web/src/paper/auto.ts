/* 没有手工纸模的国家：读 paper/auto/<国家>.json，用公用零件拼一个。
   哪一处放什么零件，全看资料里的取值；样子（图样、主色、屋顶）按国家代号挑，见 auto/look.ts。 */
import { json } from "../data/load";
import { palette } from "./kit";
import { type PaperData, type PaperModel } from "./play/types";
import { lookOf } from "./auto/look";
import { scene } from "./auto/scene";
import { type AutoData } from "./auto/types";

const DUR = 14; /* 从头自动拉到底要多少秒，不算停下来等人的时间 */
export async function autoPaper(id: string): Promise<{ model: PaperModel; data: PaperData } | null> {
  if (!/^[A-Z]{2}$/.test(id)) return null;
  const data = await json<AutoData>(`../paper/auto/${id}.json`).catch(() => null); if (!data?.auto) return null;
  const L = lookOf(id), A = data.auto, model: PaperModel = {
    id, palette: palette(), page: L.page, scene: (k, d) => scene(L)(k, d as AutoData), lever: { runs: A.lever.runs, dur: DUR },
    chapters: { exec: { turn: 6, lift: { side: 0.5 } }, parl: { lift: { hall: 0.3, hall2: 0.3, back: 0.7 } }, elec: { turn: 8 }, jud: { turn: -22, lift: { side: 0.8 } }, local: { turn: 34, lift: { roof: 0.7 } }, party: { turn: -4 } },
  };
  return { model, data };
}
