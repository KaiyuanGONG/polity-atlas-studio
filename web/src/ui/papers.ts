/* 哪几国有纸模。名单在打包时数文件得出（见 vite.config.ts），做好一国，重新打包就多一国。 */
declare const __PAPERS__: { own: string[]; auto: string[]; compare: boolean };
/** own 是单独画的，auto 是按资料自动拼的，compare 是法德对比做好了没有 */
export const PAPERS = __PAPERS__;
const all = new Set([...PAPERS.own, ...PAPERS.auto]);
export const hasPaper = (id: string): boolean => all.has(id);
