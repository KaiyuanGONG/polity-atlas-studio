import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { defineConfig } from 'vite';

/** 数一数哪几国的纸模能看：单独画的要有场景和文字两份文件，自动拼的要有拼装程序和这一国的文字 */
function papers() {
  const here = (path: string) => new URL(path, import.meta.url), names = (path: string, end: string) => (existsSync(here(path)) ? readdirSync(here(path)).filter((f) => f.endsWith(end) && f.length === 2 + end.length).map((f) => f.slice(0, 2)) : []);
  const text = new Set(names('public/paper/', '.json')), own = names('src/paper/countries/', '.ts').filter((c) => text.has(c));
  const auto = existsSync(here('src/paper/auto.ts')) ? names('public/paper/auto/', '.json').filter((c) => !own.includes(c)) : [];
  const entry = here('src/paper/index.ts');
  return { own, auto, compare: existsSync(entry) && /export[^;]*\bopenCompare\b/.test(readFileSync(entry, 'utf8')) };
}

// 路由写在 # 后面，所以用相对地址：放在哪个目录下都能打开
export default defineConfig({
  base: './',
  define: { __PAPERS__: JSON.stringify(papers()) },
  build: { target: 'es2022', assetsInlineLimit: 0, chunkSizeWarningLimit: 900 },
  worker: { format: 'es' },
});
