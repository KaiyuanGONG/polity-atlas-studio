# 填表规则

一国一个文件：`data/facts/<国家代码>.json`。准确第一，没查到就填“还没核实”，不要猜。词义以 `model.json` 里每一项的判定（test）为准，文件写法见 `FORMAT.md`，样板见法、德、中、美、伊五国。
## 一、开一张表
照一个相近国家的文件另存一份，对象编号照下一节，必答题先一律记“还没核实”（open），再逐条换成查到的值。`python -B -X utf8 atlas.py facts NO` 检查一国并显示推出来的类，要做到 0 个错误；写“现有几类都不合”的，先查是不是填错了。

## 二、对象和编号（各国统一，不要自己起名）
| 编号 | 类 | 什么时候建 |
|---|---|---|
| state | state | 每国一个 |
| headOfState | office | 每国都建。元首兼政府首脑的只建这一个，officeRole 填两项，把 headOfGovernment 删掉。几人并列或由委员会担任，也只建一个，人数填 holderStructure |
| headOfGovernment | office | 有单独首脑的国家 |
| crownRepresentative | office | 君主由总督代表的国家。君主仍是 headOfState，总督另建 |
| highestOffice | office | 条文另设一个位次更高、又不叫元首的职位。例：伊朗领袖 |
| government | governmentBody | 每国都建。没有内阁条文的，写由元首和各部主官组成 |
| parliament | legislature | 每国都建，一院制也建；议院的 partOf 写它 |
| soleChamber | soleChamber | 一院制 |
| firstChamber、secondChamber | 同名 | 两院制。第一院先看哪一院能让政府离任；都不能时，看哪一院全部直选、按人口分席；还分不出的按条文排列先后，note 写明。不看本国名字。例：荷兰的 Tweede Kamer 是 firstChamber |
| standingOrgan、supremeAssembly、electoralAssembly | 同名 | 议会常设机关；议会之外的最高代表会议；专门选某个职位的会议。有才建 |
| 席位组 | seatGroup | 编号用“议院编号＋Seats＋说明”，如 secondChamberSeatsAppointed。来源、当选办法、任期有一样不同就分开；第一名奖励席和比例席由同一次投票决定的合成一组 |
| lawMaking | legislativeProcedure | 每国都建 |
| review；reviewBody、supremeCourt | reviewProcedure；reviewOrgan、court | 有违宪审查就建 review。专设机关用 reviewBody，由最高法院审查用 supremeCourt |
| amendment；amendmentRoute | amendmentProcedure；amendmentRoute | 每国都建。只有一条路用 amendmentRoute，有几条用 amendmentByVote、amendmentByCongress 这样的名字，partOf 都写 amendment |
| units；unitsXxx | territorialUnit | units 是最高一级地方单位。下一级、特别地位的单位另建，如 unitsMunicipal、unitsSpecial |
| emergency；emergencyXxx | emergencyRegime | 有紧急状态条文才建，一种一个 |

- 对象的中英文名称写本国的正式叫法；`entity` 写国家资料里的实体键，没有就不写。不写人名和政党名。
- 查过、确实没有的，删掉对象，写进 `noObjects`：{class, claims 或 cite, note}。没建对象又没写 noObjects，程序一律当作没查过。
## 三、每个值怎么写
- 先用现成主张：`data/<国家>.json`。主张没有的，用 `cite` 写 article、quote（原文照抄）、source（国家资料里的来源键）。
- `basis`：条文 law，惯例 practice（note 写什么惯例），判决 judgment。新旧规则交替写 from、until；通过了还没施行写 `force: notYetInForce`。

| 状态 | 什么时候用 |
|---|---|
| stated 条文写明 | 条文、判决或公认的惯例给了答案 |
| deferred 交给普通法律 | 宪法写“由法律规定”，而那部法律还没查到。查到了就填 stated |
| silent 条文没写 | **真读过**管这件事的条文而没有。必须写 searched（fullText 通读全文；clause 只读了有关条文），note 写读了哪几条 |
| excluded 条文排除 | 条文明写不许或没有。例：“议会不得解散”“连任次数不限” |
| na 不适用 | 这一题对这个对象没有意义。例：世袭君主的投票年龄 |
| open 还没核实 | 没查到、没读、来源打不开。只是现有主张没提到的，也填这个，不能填 silent |
## 四、30 个必答题
**每个职位和席位组都答**
- officeRole 担任什么角色（只问职位，可多选）：先找条文写的称呼，没有再按职能判断；填完标 complete。
- selectionRoute 怎么产生：只看最后定下人选的那一步。议会表决选出的填 chosenByParliament，别人直接定人的填 appointmentBy。选不出时改走的路填 fallbackRoute。
- seatsPerDistrict 每个选区选几人：职位填 1；几至几名填 {min,max}；只有平均数的填 open 并写 note。
- winningFormula 怎样算当选：有几轮时填第一轮的规则，第二轮填 runoffRule。只写“按比例”没写算法的，填上一级 proportionalRule。
- maxRounds 最多投几轮：写要再投、没写最多几次的填 {min:2}。排序选票填 1。初选不算一轮。
- votingAge 投票年龄：只问选民投票产生的岗位。参选年龄填 candidateMinAge。
- termYears 一任几年：没有固定年数的填 silent，并用 tenureBasis 写靠什么维持。不要把议会任期填给由议会选出的首脑。
- maxConsecutiveTerms 最多连任几届：连第一届一起数，“可连任一次”是 2。写明不限填 excluded；任职没有年限填 na。
- maxTotalTerms 一共最多几届：条文写“一生”“总共”才填数字。只写“连续”的，这里填 silent。
- appointerDiscretion 任命人能不能自己挑：“应当任命当选人”是 formalityOnly，“根据提名”是 boundByProposal，“经同意”是 consentNeeded，“最可能得到多数支持的人”是 criterionBound。没有任命手续的填 na。
- dismissalDiscretion 免职的人能不能自己决定：和上一题是两套取值，都以 dismissal 开头。随时可免是 dismissalFree；要先有同意或认定是 dismissalNeedsConsent；辞职或表决后才终止是 dismissalFormality。没有人能以一纸决定免去他的，填 silent。
- removalDecider 谁能让其提前离任（可多选）：只填最后决定的。前面要谁先认定，填 removalNeedsFirst。辞职、死亡不算。

**只问席位组**
- listThreshold 名单得几成票才能分席位：{num, den, of}，of 写分母。法律没写门槛填 silent，明写没有门槛才填 excluded。
- groupLink 名单席位和选区席位挂不挂钩：每组只问自己。选区席位先定、不看别组填 separateCount；减去别组已得席位填 fullOffset 或 partialOffset 的下级；别组出现某种结果才给填 triggeredByOther；院里只有一组选举席位填 na。

**政府和议会**
- investitureRule 上任要不要议会表决：没有这一步填 silent；元首自己是首脑填 na。
- noConfidenceEffect 议会表决能不能让政府离任（可多选）：先找不信任条款，再看后果。弹劾和罢免个人不填这里。写了表决没写后果，填 resultNotWritten。
- chamberCount 议会有几院：数“议会由……组成”里的议院。常设机关、总督不算。
- dissolutionDecider 谁能让议会提前改选（每院都答，可多选）：看谁的意思算数。元首须照首相建议办的，填 byGovernmentLead；只须征求意见的，填 byStateHead。
- headBillPower 元首能不能退回或拒绝法案：写明必须签署填 excluded；只写由他签署、没说能否拒绝填 silent。送去违宪审查不算。
- repassageMajority 退回后再通过要多少票：分母写清是全体、在任、到会还是投票的人。没有退回权填 na。

**国家、审查、修宪、地方**
- structureSelfDescription、regimeWording 宪法怎样自称国家结构、政体：只抄用词，不从有没有州、有没有君主来推。
- executiveVestedIn 行政权归谁：找“行政权属于……”。没有总的一句填 silent，不从实际做法推。
- partyProvision 宪法怎样写政党：只看宪法正文。指明某一政党的优先填 partyNamed，note 写“宪法指明的政党”，不写党名。
- reviewLocus 谁判断法律是否违宪（可多选）：只记能对议会的法律作认定的。写了专设机关以后，还要查各级法院能不能在个案里不适用违宪法律。
- amendmentMajority、amendmentReferendum 议会要多少票、要不要公投：一条路一条路地填。两院要求不同的填较高的，note 写明。
- unitRulePower 能制定什么规则：看宪法给的是立法权还是规章权。
- rightsRemedy 权利受侵害找谁（可多选）：只看宪法写的途径。
- oversightBodies 单设了哪些监督机构（可多选）：只记宪法有专条的。

**看情形还要答的九题**（检查程序会提醒）：seatCount、ballotForm、votesPerVoter、maxTotalYears、successorRequired、governmentHeadExists、reviewEffect、centreMayChangeDivision、specialStatusUnit。
## 五、最容易填错的十五处
1. 主张里没提到，就填了“条文没写”。没读过条文只能填 open。
2. 席数空着。seatCount 不明，5% 线定不了，全院就归不了类。只知道范围也要填 {min,max}。
3. 把一次投票决定的奖励席拆成单独一组。它和比例席合成一组，winningFormula 填 topListBonus。
4. 没有单独选票、按别组结果分的席位，填成了直选。选票上没有这份名单的填 allottedToParties，votesPerVoter 填 noOwnVote，note 写用哪一组的票；选票本来就投给这份名单、一票算两组的才是直选。
5. 把候选人自己要过的最低票填进 listThreshold。那是 firstRoundShare 或 extraWinningCondition。
6. 门槛写 0。法律没写是 silent，明写没有是 excluded，都不写 0。
7. 两组共用一张票就填成互相抵扣。抵扣看的是席位减不减，不看几张票。共用一票的，两组都把 sharedVote 填是；没有单独一票的那组 votesPerVoter 填 noOwnVote。
8. 初选算成一轮。初选只决定候选人，不算。
9. “可以连任一次”填成 1。应该填 2。
10. 可多选的题没标 `complete: true`。没有这个标记，程序不敢说“没有别的”。查全了才标，没查全不标。
11. 总统由选举人选出、由议会决选，填混了。正常路径填 selectionRoute，备用路径填 fallbackRoute。
12. 弹劾填成不信任，或者把议会罢免填进 dismissalDiscretion。罢免都填 removalDecider。
13. 惯例当成条文。例如君主照首相建议办事，条文没写的 basis 要写 practice。
14. 分母含糊。“三分之二”要查清是全体议员、到会议员还是投票数；条文没说清的写进 note。
15. 把整个政府离任、全体部长离任而首脑留任、个别部长离任看成一回事。三种后果各有一项，条文给了几种就填几种。
## 六、交之前
检查 0 个错误；推导结果逐条看过；open 的每一条在 note 里写缺什么；中英文都有，英文里没有汉字；不用评价性的词，也不给国家贴学者归类的标签。
