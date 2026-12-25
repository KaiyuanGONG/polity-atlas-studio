/* 印在纸上的字用什么字体。字体由外壳在 src/ui/fonts.css 里登记，按字分片。 */
import { type Ctx } from "../engine/geom";

const BACK = '"Songti SC","Noto Serif SC",SimSun,serif';
export const HEAD = `"ZCOOL XiaoWei",${BACK}`, TEXT = `"LXGW WenKai",${BACK}`, NUM = `"PA Song","LXGW WenKai",${BACK}`;
export const font = (size: number, f = HEAD) => `${size}px ${f}`;

/** 画一行字。单位很小（纸的单位），先放大一百倍排版再缩回去，不然浏览器会把字号取整 */
export const line = (x: Ctx, s: string, X: number, Y: number, size: number, o: { f?: string; ls?: number; align?: "left" | "center" | "right"; c?: string } = {}) => {
  const k = 100; x.save(); x.translate(X, Y); x.scale(1 / k, 1 / k); x.font = font(size * k, o.f); x.textAlign = "left"; if (o.c) x.fillStyle = o.c;
  const ls = (o.ls || 0) * k, C = [...s], W = C.map((c) => x.measureText(c).width), w = W.reduce((a, b) => a + b, 0) + ls * Math.max(0, C.length - 1); let p = o.align === "center" ? -w / 2 : o.align === "right" ? -w : 0;
  if (!ls) x.fillText(s, o.align === "center" ? -x.measureText(s).width / 2 : o.align === "right" ? -x.measureText(s).width : 0, 0); else C.forEach((c, i) => { x.fillText(c, p, 0); p += W[i] + ls; });
  x.restore(); return w / k;
};
/** 放不下就缩小字号 */
export const fit = (x: Ctx, s: string, size: number, w: number, f = HEAD) => { x.save(); x.font = font(100, f); const m = x.measureText(s).width / 100; x.restore(); return Math.min(size, w / Math.max(1e-6, m)); };

/** 花纹画进图集以后就改不了，所以先等要用的字到齐。words 是会印到纸上的全部文字 */
export const loadFonts = async (words: string) => { await Promise.all([HEAD, TEXT, NUM].map((f) => document.fonts.load(`20px ${f}`, words).catch(() => []))); };
