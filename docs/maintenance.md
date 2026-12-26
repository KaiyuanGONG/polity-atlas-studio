# 维护

资料怎么存、改完怎么查、怎么重新打包。网页那边的文件和命令在 [web/README.md](../web/README.md)。

## 东西放在哪

| 部分 | 位置 | 内容 |
|---|---|---|
| 网页 | `web/` | 星空、一国的关系图、概念体系图、171 国纸模、任选两国对比、引导页、列表和搜索。中英文 |
| 概念体系 | `ontology/` | 47 类对象、557 个概念、190 个属性、84 种关系和 93 条推导规则。先看 [ontology/README.md](../ontology/README.md) |
| 国家事实 | `data/facts/<国家代码>.json` | 171 国照概念体系填的取值，每个取值写明依据哪条主张或哪条条文 |
| 国家资料 | `data/<国家代码>.json` | 171 国，5459 条双语主张，1671 个来源条目 |
| 纸模文案 | `data/paper/` | 法国、德国、中国、美国、英国、日本、瑞士、伊朗八国和法德对比页的文案，每句写明依据哪条主张、哪条条文。其余 163 国的句式在 `data/paper/auto/` |
| 条文摘录 | `data/articles/` | 原文、中文译文、来源，171 国 |
| 覆盖表 | `data/coverage/` | 每国回答 23 个问题，问题清单在 `contract/coverage.json` |
| 国家名单 | `data/members.json` | 联合国 193 个会员国。国名和大洲分区照联合国统计司的名单，`short` 是网页上写的简称，`aliases` 是别的叫法，只用来搜索 |
| 还没做的国家 | `data/pending.json` | 每国属于哪种情况、查到哪一步、依据哪里。只写文本找不找得到、是不是过渡期，不写人物、党派和冲突。补上一国的时候从这里删掉 |
| 给别的程序读的快照 | `exports/` | 由程序生成，不要手改。读法见 [contract/README.md](../contract/README.md) |

覆盖表的每一格有四种状态：有条文、不适用、条文没写、还没核实。有些国家正在过渡期、宪法刚改过还没有定论，或者没有找到最新的官方全文，这些国家先不做，原因写在 `data/pending.json`，网站的「关于」页、国家页和搜索里都看得到。

资料按官方文本整理，除标明官方译文的以外，译文是本项目自己译的，都没有经过法律专业人士审校。171 国都做过第二轮复核。复核时改过或新增的主张又单独核对了一遍。还有 39 条只核对过一遍，数据里标为 `single-pass`。

## 装校验环境

用 Python 3.11。校验要用到的库装在不进 Git 的 `.local/python`：

```powershell
python -m pip install --target .local/python -r requirements-verify.txt
```

只想生成网页要读的资料，标准库就够，不用装这些。

## 改了国家资料

依次运行：

```powershell
python -B -X utf8 atlas.py build
python -B -X utf8 atlas.py verify
python -B -X utf8 atlas.py test
```

`build` 重新生成 `exports/`，`verify` 核对但不写文件。verify 和 test 各要一两分钟。`exports/atlas.nt` 有 27 MB，不进仓库，新拷贝里先运行一次 `build` 就有。

再到 `web/` 里：

```powershell
npm run data
npm run build
```

`npm run data` 依次运行 `tools/web_data.py`、`tools/paper_web.py` 和 `tools/paper_auto.py`，都是先算完、查完再写。只想看有没有过期，用 `npm run data -- --check`。

## 改了纸模文案

改 `data/paper/` 里的文件，写法见 [engine/paper.py](../engine/paper.py) 开头的说明。改完运行：

```powershell
python -B -X utf8 atlas.py paper           # 核对，列出没有依据的句子等清单
```

再运行 `npm run data`。

条文原文、出处网址和席位、票数都从国家资料取，纸模里不另存一份。国家资料还没收的条文先放在 `data/paper/`，清单里会列出来。数字、条文或关系和主张对不上，就报错停下，不写文件。

国家资料里被引用的主张或条文改过以后，检查会停下来，列出引用它的句子。重读这些句子，该改的改好，再运行 `atlas.py paper --seen` 记下已经读过。

## 改了概念体系或国家事实

用 `python -B -X utf8 atlas.py facts` 检查，后面可以写国家代码，会显示推出来的类别。

## 查一条资料

只需标准库：

```powershell
python -B -X utf8 atlas.py trace DE-09                      # 一条主张和它的出处
python -B -X utf8 atlas.py facts FR                         # 一国填了什么、推出了什么
python -B -X utf8 atlas.py find --country CH --layer event --at 2025-01-01
python -B -X utf8 atlas.py route DE.entry --given stage=final result=plurality defence=no
```
