# 政体星图的网页

看 171 国的制度怎么写、怎么连。中英文都有。研究草稿，没有经过法律专业人士审校。

## 装

要 Node 24 以上和 Python 3.11。在 `web/` 里：

```
npm ci
```

## 重新生成数据

网页读的数据和纸模的文案不进仓库，第一次要先生成：

```
npm run data              三步依次跑完
npm run data -- --check   只看有没有过期，不写文件
```

它替你跑的是上一级 `polity-atlas/` 里的三个工具，也可以分开跑：

```
python -B -X utf8 tools/web_data.py      国家页、星空、概念体系、搜索，写到 web/public/data/
python -B -X utf8 tools/paper_web.py     单独画的八国和法德对比，写到 web/public/paper/
python -B -X utf8 tools/paper_auto.py    其余 163 国，和 171 国的拉杆各归在哪一种，写到 web/public/paper/auto/
```

都是先算完、查完再写，有问题就不写。`npm run data` 自己会在 `python`、`python3`、`py -3` 里找一个够 3.11 的。

页面上出现了新的汉字，最后重裁一次字体。要用 fontTools 和 brotli，原始字体的位置写在脚本开头：

```
python -B -X utf8 tools/web_fonts.py
```

## 跑

```
npm run dev       边改边看
npm run check     查类型，查每一项分簇是不是都数得出全部国家，把 171 国两两对比的话都念一遍，查引导页指着的条文还在不在
npm run build     先跑 check，再打包到 dist/
npm run preview   看打包好的
```

有哪几国的纸模能看，是打包时数文件得出的。做好一国，重新打包就会出现在目录里。

## 部署

`dist/` 全是静态文件，用的是相对路径，放在哪个目录下都能打开。页面地址写在 `#` 后面，服务器不用设转发。

正式网站由 Vercel 托管，仓库的 main 一更新就重新打包。`vercel.json` 写好了构建命令、安全规则和缓存。构建要用 Python 3.11 以上，托管平台没有的话，在本机打包好再传 `dist/`。分享图是 `public/share.jpg`，网址写在 `index.html` 开头，换域名时一起改。

## 文件在哪

- `src/ui/` 顶栏、面板、列表、搜索、关于页，界面文字都在 `words.ts`
- `src/graph/` 星空、一国的图、概念体系的图
- `src/paper/` 纸模，法国和德国单独画的那一页也在这里（`#/compare/FR/DE`）
- `src/pair/` 任选两国的对比页（`#/compare/ES/DE`），开始页在 `src/ui/pairs.ts`
- `src/guide/` 引导页（`#/guide`），拿西班牙做例子
- `src/data/` 载入数据、分簇和筛选的算法、搜索
- `src/types.ts` 数据的样子，和 `tools/web_data.py` 写出来的要一致
- `tests/` 检查

Created by Kyberagerie.
