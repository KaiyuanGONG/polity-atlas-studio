# 知识体系的存放格式

填表的人先看 [FILLING.md](FILLING.md)，这里写的是文件长什么样、程序怎么算。

## 一份定义：model.json

```
{
 "version": "1.0.0",
 "blocks":     [{id, zh, en, def}],                       // 15 块
 "classes":    [{id, parent, block, zh, en, def, test, notSame, xref}],
 "schemes":    [{id, block, zh, en, def, minorShare?}],   // 一套取值分类，例如“怎样算当选”
 "concepts":   [{id, scheme, parent, zh, en, short?, def, test, notSame, eg, aliases?, catchAll?, xref}],
 "attributes": [{id, of:<类>, block, zh, en, def, kind, scheme?, many, tier, test, ask, notSame, eg, onlyWhen?, needWhen?, takes?}],
 "relations":  [{id, from, to, zh, en, def, test, notSame, eg, inverse, actions}],   // 170 种动作各归一处
 "rules":      [{id, gives:<概念>, zh, en, when:<条件树>, because, over?}],
 "states":     六种：stated 条文写明 / deferred 交给普通法律 / silent 条文没写 / excluded 条文排除 / na 不适用 / open 还没核实
}
```

- def 一句话说清是什么；test 写看条文里的什么来判断；notSame 写“不是什么”；eg 是例子，有主张的附 claims 编号。都要中英文，英文里不能有汉字。
- 名称超过 14 字的概念必须有 short（最多 16 字），图和筛选项用 short，详情页用全名。
- 名称叫“其他（写明）”的概念带 catchAll。用它必须在 note 写原文意思；同一项超过 3 国在用，检查程序会提醒考虑加概念。
- kind：concept（取自 scheme）、number（数字，或 {min,max}、{min}）、fraction（{num,den,of,more}，of 是分母概念，固定人数时 den 为空）、duration（{n,unit}）、bool、ref（另一个对象）、text（{zh,en}）。
- 编号用英文小驼峰，定稿后不改。同一个词不能既当类又当概念。

### 属性分四档
| tier | 谁来填 | 用在哪里 |
|---|---|---|
| core | 人填，171 国都要答，最多 30 个 | 筛选、分簇、详情 |
| full | 人填，资料多的国家才填；写了 needWhen 的，条件成立就必须填 | 详情 |
| front | 程序推出，不手填 | 首页的筛选和分簇，例如第一院选举方式 |
| derived | 程序推出，不手填 | 详情页，或给别的规则用 |

- onlyWhen：只在条件成立时才问。不成立时可以不填，程序当作不适用；填了值会报错。
- needWhen：full 属性在条件成立时变成必填，因为推导要用。规则用到的属性要么是 core，要么写了 needWhen，否则检查不通过。
- takes：国家一级的推导属性直接取某个对象的结果。lowerHouseElection“第一院选举方式”取第一院或唯一一院的整院归类，每国正好一类，缺资料的是“还没核实”。

## 对象和席位组
分类挂在对象上，不挂在国家上。一个议院可以有几组席位，每组各记谁来选、每选区几席、每人几票、选票怎么填、怎样算当选、几轮、门槛、分席看不看别组结果。整院和国家的类别由规则推出来。同一种产生办法、当选办法、任期的席位合成一组；第一名的奖励席和比例席由同一次投票决定的，也合成一组。

## 一国一份事实

```
{ "country": "FR",
  "objects":   [{id, class, entity?, partOf?, zh, en}],
  "noObjects": [{class, claims 或 cite, note}],
  "values":    [{obj, attr, state, value, basis, claims, cite?, searched?, complete?, from?, until?, force?, note?}] }
```

- 文件是 `data/facts/<国家>.json`。条文原话、出处在 `data/<国家>.json` 的主张里，这里只写取值和主张编号。
- **cite**：没有对应的主张时，直接引条文，写 {article 条款, quote 原文照抄, source 国家资料里的来源键}；网页是那份来源的分页时另写 url。stated、deferred、excluded 至少要有 claims 或 cite。
- **noObjects**：查过、确实没有这类对象的，写在这里并附依据，例如没有地方单位。对象没建、又没写进 noObjects 的，推导一律算“还不知道”，并写出“没有建某某对象”。
- **basis** 三选一：law 条文；practice 惯例；judgment 判决。后两种推导时照用，结果里会列进 practiceUsed。用 practice 要在 note 写是什么惯例。
- **searched**：只用在“条文没写”。fullText 是通读或检索过宪法全文和有关法律；clause 是读了管这件事的条文，里面列了条件或步骤而没有这一项。note 必须写读了哪些条。两样都没做的，填 open。
- **complete: true**：可多选的属性已经查全。规则问“没有别的”时，没有这个标记就算还不知道。同一题的几条要么都写，要么都不写。
- **from / until**：from 是从这一天起适用，until 是从这一天起不再适用（那一天已经不算）。规则换新时，新值的 from 必须等于旧值的 until。不能多选的属性，任何一天最多一个有效值。
- **force** 施行状态：inForce 已生效（不写就是它）；notYetInForce 已通过还没施行；suspended 暂停；notSetUp 条文有、机构还没设。只有 inForce 参加推导。
- state 不是 stated 时 value 为 null。

## 规则的写法
条件树由下面几种拼成，程序直接能算：

| 写法 | 意思 |
|---|---|
| {attr, is/in/gt/gte/lt/lte} | 有没有一个值符合。取值按分类树算，下级概念也符合上级。is 后面也可以写状态编号，例如 silent |
| {attr, exact} | 正好是写的这个概念，没有更细的值 |
| {attr, among:类, …} | 只看这一类对象，例如只看席位组，不看议长 |
| {every:{attr, …}} | 每一个对象都有写明的值而且都符合。不适用的跳过；没写、交给法律、没核实的，都是还不知道 |
| {same:类, all:[…]} | 几个条件要落在同一个对象上 |
| {all}、{any}、{not} | 都成立、有一个成立、不成立 |
| {noObject:类} | 国家文件写明没有这类对象 |
| {within:类} | 这个对象在某类对象里面 |

- 结果分三种：成立、不成立、还不知道。
- 几条规则同时成立，只留最细的概念。规则写了 over 的，压过列出的概念。
- **5% 线**：整院选举方式这一套分类写了 minorShare。只看选民直选的席位组；同一类办法的席位合计不超过直选席位 5% 的先不看，列进 minorSeats；不经直选的列进 otherSeats。席数不明、定不了过没过线的，两种都算，结果一样才算推出。

## 推导结果：exports/derived.json
`{asOf: 按哪一天算, results: {国家: [{obj, attr, status, is, rules, used, …}]}}`。每个对象都有一条，status 是：

- derived：推出来了。used 是起作用的值，silentUsed 是靠“条文没写”成立的，practiceUsed 是靠惯例或判决的。
- unknown：缺数据，missing 列出缺什么，maybe 列出可能的类。页面写“还没核实”。
- noClass：数据齐了，但现有几类都不合。页面写“现有几类都不合”，并列出用到的值。
- notApplicable：这个对象不问这一题。

分簇时，国家级的 front 属性每国一个值，可以直接用。挂在职位、政府、议院上的 front 属性，取国家元首、政府、第一院的那一条。

## 检验
`python -B -X utf8 atlas.py facts` 检查定义和各国事实，并显示推导结果；后面可以写国家代码。`atlas.py build` 会把推导结果写进 `exports/derived.json`。故意写错的例子和推导例子在 `tests/test_facts.py`。

图上能做的事都要有对应：按任一 core 或 front 属性分簇，按概念筛选，从概念找到用它的对象，从对象回到条文。每个概念、属性、关系都有 `eg` 例子，还没有找到例子的写 `none: true`。

## 一直有效的规定
- 一题拆成几个独立属性。“元首怎么产生”拆成谁担任、怎么产生、是否兼政府首脑、有没有代表。
- 六种状态不能混。覆盖表里的 yes 只表示有条文，不表示有这个制度。
- 一个程序可以有几条路：程序、路径、步骤，每步记谁来做、什么多数、分母指谁、期限。
- 条文写了某个政党的，统一写“宪法指明的政党”，不写党名。不写人名，实体键里带姓氏的不进图谱。
- 国家结构、地方、权利保障、监督机构、紧急状态五块的 core 合计不超过 7 个。
