# 主张这一层

这里说明 `data/<国家>.json` 里的主张怎么记。概念体系见 [README.md](README.md)。要保留一个容易消失的区别。**一个人可以决定是否任命某位当选者，同时无权另选人选。** 因此最小记录单位是一项有条件、有出处的主张。制度分类、实际情况、当事人身份和图上位置不参与推导授权。

## 规范文件

- [OWL 词表](atlas.ttl)定义类、属性、互斥类和外部对照。[SHACL](shapes.ttl)限制图中必要字段、双语、日期、引文与步骤。命名空间为 `urn:polity-atlas:vocab:` 和 `urn:polity-atlas:data:`，无需注册域名或在线导入。
- [JSON Schema 2020-12](source.schema.json)约束每份国别文件和补充的分类文件。[动作表](actions.json)限制动词两端的类型。[约束表](constraints.json)记录分母、比较符、程序参数与不能并用的条件。
- [编辑校验](../engine/checks.py)验证跨文档 ID、时序、无环性、来源、分组、引用完整性和历史衔接。RDF 图由[转换器](../engine/rdf.py)生成。需使用完整条件字典和比较摘要时读取 [JSON 快照](../exports/atlas.json)。RDF 是查询投影，未编码所有应用层校验。
- [版本登记](../data/edition.json)保留同源组和版本线。[路径](../data/procedures.json)与[比较](../data/comparison.json)是编辑视图。补全一条关系不自动改写任一比较结果。

## 语义边界

| 类型 | 正例 | 不应发生的推导 |
|---|---|---|
| State | FR.state 是管辖范围 | 政府更迭不重建国家。国家连续性发生争议时另记版本与身份判断。 |
| Body / Chamber | FR.parliament 与 FR.nationalAssembly，CH.unitedFederalAssembly 与 CH.federalAssembly | 议院是机关的子类。两院联席不等于又有一个常设议院。某院表决不自动表示全体议会表决。 |
| Office / Person | CH.president、CH.kellerSutter | 同一人可以先后任不同职。某人当选、接受任命、就任或留任处理日常事务分别陈述。 |
| Group | IR.assemblyOfExpertsMembers | 选民选出成员。具有选择领袖职权的是议会机关。见 IR-02、28、03。 |
| Function | CH.headOfStateFunction | 可由集体履行。主席职位的存在不蕴含其独占元首职能。 |
| Procedure / Route / Step | DE.entry、finalPlurality、最后一步的选择组 | 程序可以有多条已知路径。列举不足时不把已列路径解释为穷尽。 |
| Category / ClassificationClaim | FR-C1 与 FR-C2 | 分类属于某位作者或框架。一个标签不会自动生成任何宪法权限。 |
| Claim / Citation / SourceVersion | DE-09、该项第 1 个定位、第 63 条德文页 | 一条主张可依赖多处条文。页面标题、网址、检索日和法源版本均不能互相替代。 |

除 Chamber 继承 Body 外，实体的根类型彼此分开。录入时使用最具体的一类。动作字典使用显式端点白名单，允许 Body 的动作如需允许某个 Chamber，也要明列。组织成员、原称和职务是不同识别线索。人名没有跨国自动去重。当前六个国家码是冻结的本地助记键，M49 只是某次登记的对照。存在继承、解体或编码复用时必须创建独立标识与有效期映射。

### 主张与条件

每条主张在一个管辖范围内有一个主语、动作及宾语。以 DE-09 为例，主体是联邦总统，动作是任命，客体是联邦总理职位。人选约束来自末轮胜者，另有七天、法定多数基数、非防御状态和互斥结果。新闻里如果给出具体当选人，另建 EventClaim 指向 Person，例如 DE-16、23。不能把任命某职位直接解释为任命所有任职者。

`mode` 区分 duty、power、option、bar、fact、unknown。power 只承认有此权限，不能从中推出任意裁量。fact 描述规则内容、事件或观察，具体须看 `layer`。bar 只在限定条件内排除。动作的上位关系是检索层的 SKOS 关系，如 formallyAppoints → appoints → appointment。在任命检索中日本能被找到，但不能继承提名权。RDF 只发出带主张节点的限定关系。即使 bar 与 option 的三元主体相同也不会生成矛盾的无条件授权。

`after` 表示某条已知路径上的前序。多前序必须标明 any 或 all。FR-05 可以接任一辞呈来源，JP-15 的观察则涉及两院不同结果。先后关系没有跨层因果含义。每条可执行路径按 sequence 排序，支持并列必经、互斥二选一、参考资料和确切条件匹配。约束表中的排斥只在同一次程序内生效。缺少明确前提时返回未知。本轮没有通用法律推理器，尚不能从自然语言解释中完成自动裁决。

对整数分母 n，过半门槛为 floor(n/2)+1，至少三分之二为 ceil(2n/3)，至少五分之三为 ceil(3n/5)，至少四分之一为 ceil(n/4)。最高票和未达多数无法仅由分母算出胜者。德国使用法定成员数，瑞士个别选举排除空白与无效票，美国众院例外按州而非按出席代表个人计票。出席门槛与获胜门槛分别存储。不能用职务任期 years 推断实际任职天数。

### 四个时间概念

1. **条文有效期或事件区间**采用 [from, to)，左含右不含。缺少 from 的记录不能证明某历史日期适用。缺少 to 时最多查到该项 observedOn。截止日后的查询保留未知。
2. **观察日**是本轮对主张的资料核读日期。来源另存 accessed。变更版本登记不会刷新旧记录。网站合订日期、网页发布日期和法律生效日分开处理。
3. **时间精度**中 day 代表按日编目，year 代表按年度名册展示，例如 CH-19，不能推出精确交接时刻。
4. **修订版本**随主张记录 revision，版本登记说明迁移。含义变化时新增主张，旧主张封口。校正错字时更新修订号并留理由。当前只有一个编目版本和两组显式历史序列，尚无完整数据库事务时间或所有条款的修法谱系。

### 证据和分歧

A 是原语官方法源，B 是官方译本、说明和纪事，C 是学术与研究资料，D 是待核二手资料。等级描述来源类型，不能拿来计算答案正确概率。事件使用官方会议记录往往比宪法更直接。对法律层仅有非 A 来源的记录按 provisional 展示。证据引用指向版本、定位和原称。所有中英摘要均为项目转述，引用同一文书的多个译本不能按独立证据投票。

缺材料返回 unknown。条文排除某种行为返回 barred。问题前提不适用时只有经编辑注明及解释才返回 notApplicable。不同体系共享 positionGroup 并分列 scheme，返回 plural。同一范围、同一含义下的实质矛盾可以用双向 conflictsWith 保存，查询返回 conflict。真实样本中没有虚构冲突，突变测试在内存构造一对反例。禁止用缺失资料淘汰候选国家。

## 与既有工作的对照

- [W3C ORG §2.2、§5.3](https://www.w3.org/TR/vocab-org/)把组织、岗位、人员和成员关系分开。Body 可视作 org:Organization。Office 与 org:Post 对照，部分宪制职位尚无单一所属机构证据，因此不强制等价。任职用有时间和出处的 holdsOffice 主张。历史职务的组织归属待核后再投影成 org:Membership。
- [PROV-O](https://www.w3.org/TR/prov-o/)用于主张派生和来源实体。版本化网页只是记录载体，采用 wasDerivedFrom。只有直接证明时才考虑更强的 hadPrimarySource。后续独立审校应增加活动、审校者、修改说明与异议。暂不编造审校人。
- [英国议会程序本体](https://ukparliament.github.io/ontologies/procedure/procedure-ontology.html)把路径是否可用与条件、议事规则变化联系起来。本轮以有序步骤和明确备选组表达，保留不同国家未能归一的条件。[CPOV](https://semiceu.github.io/CPOV/releases/2.1.2/)适合机构沿革，[FIBO 政府实体](https://github.com/edmcouncil/fibo/blob/master/BE/GovernmentEntities/GovernmentEntities.rdf)适合核对政府实体层级。均未整体导入。
- [ELI](https://op.europa.eu/en/web/eu-vocabularies/eli)启发文书、载体与版本分离。[OWL-Time](https://www.w3.org/TR/owl-time/)是复杂区间和精度的后续对照，当前采用明确的日期规则。[SKOS](https://www.w3.org/TR/skos-reference/)描述动词检索层次。[SHACL](https://www.w3.org/TR/shacl/)对交付的具体图做完整性检验。通过校验不等于证实来源可信或解释唯一。
- [Elgie 2009](https://doras.dcu.ie/4513/)质疑以法国代替全部半总统制情形。[Denk 与 Åberg](https://link.springer.com/article/10.1057/s41304-024-00499-0)对照直选、任命权限、议会问责和民主条件等不同定义，并按免职权限区别亚型。由此保留可分别查询的产生与存续条件。法国的[Vedel 委员会报告第 17 页](https://www.vie-publique.fr/files/rapport/pdf/084000091.pdf#page=17)同时谈到议会结构和总统特征。FR-C1 与 FR-C2 是两种论述，无法据此认定两位作者对同一年按同一套标准编码相反。
