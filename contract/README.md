# 给界面和研究工具的读取约定 · 0.1

加载 [atlas.json](../exports/atlas.json) 这一份本地快照即可。它不包含界面、地图投影、字体、坐标、配色或外部脚本。[reader.mjs](reader.mjs) 是可选的无依赖读取器，接受已解析的对象，既不发请求也不写浏览器状态。用构建器导入 JSON、由宿主读取本地文件或从本地服务读取都可以。直接以 file 协议在网页里 fetch 相邻文件会受浏览器限制。浏览器内把正文当作纯文本，只有用户打开出处时才访问外部网址。

## 第一个问题

```js
import { createReader } from './contract/reader.mjs'
const atlas = createReader(snapshot)
const comparison = atlas.compare()
const germany = comparison.rows.find(row => row.country === 'DE')
const path = atlas.route(germany.procedure, germany.route)
const branch = atlas.select('DE.entry', {
  stage: 'final', result: 'plurality', defence: 'no'
})
const detail = atlas.trace('DE-09')
const earlier = atlas.series('FR.article6', '1999-01-01')
```

这次选中的末轮分支在 `branch.sequence` 末尾返回 `{"oneOf":["DE-09","DE-10"]}`。两项互斥。任命胜者与解散议院共用七天的决定窗口。切换到 `result: 'majority'`，末步只剩 `DE-08`。输入不完整、最高票并列等未覆盖情形返回 `unknown`。如需按票数演算，Python 另有 `ballot`，仅接受已确认是末轮最高票者的票数。

`detail` 给出 `subject`、`action`、`object`、`claim` 和 `citations`。按语言读取 `detail.claim.zh` 或 `detail.claim.en`，显示 `claim.mode` 和 `claim.when`。在 `citations` 中可见原题、原文语言、来源等级、版本、定位、网址和查阅日。例见[德国基本法第 63 条第 4 款第 3 句](https://www.gesetze-im-internet.de/gg/art_63.html)。关闭依据时只需恢复 `{procedure, route, stepIndex, claimId, language}` 和触发元素焦点。换国家时保留比较问题，独有条件不跨国套用。

## 可稳定引用的键

| 键 | 内容与读取约束 |
|---|---|
| `edition` | 格式 0.1.x、查阅截止、语言和情态表、版本序列和同源文书分组。数组标签按 [中, 英] 排列。 |
| `entities` | 例如 `DE.bundestag`。有类型、中文、英文及本地原称。原称用于认读，含描述性名称。不要按总统、总理等译名合并。 |
| `actions` | 动词表和允许的主客体类型。上位词仅供检索。不把谓词单独当成结论。 |
| `claims` | 主张 ID 映射。记录方向、语气、条件、前序、层次、时间、审校、证据。可选数值用 `days`、`years`、`parameters`。 |
| `sources` | 证据的 `source` 在这里解引用。`work` 相同表示同一文书或材料组，包含不同条文、语言或版本。不同组也未必独立。 |
| `procedures` | 问题 → 明确命名的情形 → 有序步骤。字符串是一项主张。`oneOf` 恰取一项，`allOf` 全部适用，组内不主张先后。`context` 是相关证据或反例，不能拼进必经路径。 |
| `constraints` | 分母、门槛、起算点、排除情形和互斥选择。表决数与法定出席数要分别判断。 |
| `comparison` | 首个问题的三条编辑摘要。`basis` 保存支持摘要的全部主张。法国 `selection: []` 仅表示该条没有画出先行遴选程序。 |

## 结果语义

- `supported` 表示所选材料可支持该表述。`qualified` 需要同时看限制或先例。`choice` 有明确选择组。`barred` 有排除依据，适用条件随证据显示。
- `unknown` 须保留未知原因。缺证据时读取器不交付可执行路径。`provisional` 只有待核证据。`notApplicable` 是该比较框架不适用，仍有解释来源。
- `plural` 对应不同观察框架。`conflict` 对应有明示互反记录的主张或重叠版本。两者都不合并为单一结论。
- `outside` 仅指给定日期不在该版本区间。省略日期是看整份研究样本，包含旧版。`time: "unfiltered"` 不能解释为今天有效。传入日期只查询有起点的版本。资料截止日之后统一保留未知。
- 所有 `teachingReady` 均为 false。即使有一个必经结果，仍未通过对外教学的独立审校。本地展示时保留研究草稿标记。

## 同一条路径的两个陷阱

1. 德国 `DE-06` 是一个可继续投票的窗口。进入 `DE-07` 的条件是届满无人当选。即使在窗口期没有举行新投票也可能满足。末轮结果决定下一步。防御状态下解散被排除，不能直接把剩下一项推成强制结论。
2. 日本 `JP-04` 和 `JP-05` 是两种独立条件。`JP-25` 和 `JP-26` 只走到协商成案送两院，尚未选定首相。`JP-07` 解除本次不信任案的即时后果，后续总选举与内阁辞职仍需另查。

Python 与 JS 的交叉测试读取全部主张与分支，比较来源 URL、结果、步骤、选定历史日期和比较结论。见 [test_contract.py](../tests/test_contract.py)。
