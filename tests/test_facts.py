"""故意写错的例子和小型推导例子。这里的国家是编的，只用来试程序。

甲组：把一个写得对的小国家改坏一处，检查程序必须报出那一处。乙组：把 model.json 改坏一处。丙组：几种填法必须推出（或推不出）指定的结果。
"""
import copy, json, unittest
from engine import facts as K
from engine.derive import Model, Country
from engine.model import ONTO, ROOT, read
MODEL = read(ONTO / "model.json"); DAY = "2026-12-24"
N = {"zh": "通读了第一条到第十条", "en": "Articles 1 to 10 were read"}
def o(id, cls, part=None): return {"id": id, "class": cls, "zh": "对象", "en": "Object", **({"partOf": part} if part else {})}
def v(obj, attr, value=None, state="stated", **k):
    x = {"obj": obj, "attr": attr, "state": state, "value": value, "basis": "law", "claims": ["XX-01"] if state in ("stated", "deferred", "excluded") else []}
    if state == "silent": x.update(searched="clause", note=N)
    return {**x, **k}
def base():
    """一院制、直选、多数制；总统由选民选出并领导政府。"""
    t = {"country": "XX", "objects": [o("state", "state"), o("president", "office", "state"), o("government", "governmentBody", "state"), o("parliament", "legislature", "state"), o("house", "soleChamber", "parliament"), o("seats", "seatGroup", "house"),
        o("lawMaking", "legislativeProcedure", "state"), o("amendment", "amendmentProcedure", "state"), o("routeA", "amendmentRoute", "amendment"), o("provinces", "territorialUnit", "state")], "values": []}
    A = t["values"]
    A += [v("president", "officeRole", "headOfStateRole", complete=True), v("president", "officeRole", "headOfGovernmentRole", complete=True), v("government", "noConfidenceEffect", state="silent"), v("parliament", "chamberCount", 1),
          v("lawMaking", "headBillPower", state="silent"), v("routeA", "amendmentMajority", {"num": 2, "den": 3, "of": "allSeats"}), v("routeA", "amendmentReferendum", "referendumNotUsed"), v("provinces", "unitRulePower", "makesLocalRules"),
          v("state", "reviewLocus", "topCourtOnly", complete=True), v("seats", "seatCount", 100), v("seats", "groupLink", state="na"), v("state", "regimeWording", "wordedRepublic")]
    for p in ("president", "seats"):
        A += [v(p, "selectionRoute", "directBallot"), v(p, "seatsPerDistrict", 1), v(p, "winningFormula", "mostVotes"), v(p, "maxRounds", 1), v(p, "votingAge", 18), v(p, "termYears", 5), v(p, "maxConsecutiveTerms", 2), v(p, "maxTotalTerms", state="silent"), v(p, "maxTotalYears", state="silent"),
              v(p, "appointerDiscretion", state="na"), v(p, "dismissalDiscretion", state="silent"), v(p, "removalDecider", "byParliament", complete=True)]
    A += [v("house", "dissolutionDecider", state="silent"), v("government", "investitureRule", state="na")]
    done = {x["attr"] for x in A}
    for a in MODEL["attributes"]:
        if a["tier"] == "core" and a["id"] not in done and a["of"] == "state": A.append(v("state", a["id"], state="open"))
    return t
def find(t, obj, attr): return next(x for x in t["values"] if x["obj"] == obj and x["attr"] == attr)
def setv(obj, attr, **k): return lambda t: find(t, obj, attr).update(k)
def add(*xs): return lambda t: t["values"].extend(copy.deepcopy(xs))
def drop(obj, attr): return lambda t: t["values"].remove(find(t, obj, attr))
def allof(*fs):
    def f(t):
        for x in fs: x(t)
    return f
def gone(obj):
    def f(t): t["objects"] = [x for x in t["objects"] if x["id"] != obj]; t["values"] = [x for x in t["values"] if x["obj"] != obj]
    return f
def put(**k): return lambda t: t.update(k)
def group(id, seats, **k):
    """加一组席位。"""
    def f(t):
        t["objects"].append(o(id, "seatGroup", "house"))
        d = {"selectionRoute": "directBallot", "seatsPerDistrict": 10, "winningFormula": "dHondt", "maxRounds": 1, "listThreshold": {"num": 5, "den": 100, "of": "validVotes"}, "votingAge": 18, "termYears": 5, "seatCount": seats, **k}
        t["values"] += [v(id, a, x) if x is not None else v(id, a, state="open") for a, x in d.items()]
        for a in ("maxConsecutiveTerms", "maxTotalTerms", "maxTotalYears", "appointerDiscretion", "dismissalDiscretion", "removalDecider"): t["values"].append(v(id, a, state="open"))
    return f

BAD = [
 # 没建对象
 ("一类对象没建，也没写进 noObjects", gone("provinces"), "没有可以回答 core 属性 unitRulePower 的对象"),
 ("写了没有，却又建了对象", put(noObjects=[{"class": "territorialUnit", "claims": ["XX-01"], "note": N}]), "写了没有，却建了对象"),
 ("写了没有，不附依据", allof(gone("provinces"), put(noObjects=[{"class": "territorialUnit", "note": N}])), "没有依据"),
 ("noObjects 写成一串字", allof(gone("provinces"), put(noObjects=["territorialUnit"])), "要写成"),
 # 日期
 ("旧值没写 until，新值已经开始", add(v("routeA", "amendmentReferendum", "referendumMust", **{"from": "2026-01-01"})), "起同时有两个有效值"),
 ("新旧之间空了一段", allof(setv("routeA", "amendmentReferendum", until="2027-01-01"), add(v("routeA", "amendmentReferendum", "referendumMust", **{"from": "2027-06-01"}))), "中间空了一段"),
 ("只剩过去的值", setv("routeA", "amendmentReferendum", until="2020-01-01"), "只有过去或将来的值"),
 ("from 晚于 until", setv("routeA", "amendmentReferendum", **{"from": "2025-01-01", "until": "2024-01-01"}), "from 要早于 until"),
 ("日期写法不对", setv("routeA", "amendmentReferendum", until="2027年"), "不是日期"),
 # 已查全
 ("不能多选的属性写了 complete（任期）", setv("seats", "termYears", complete=True), "不能多选，不用写 complete"),
 ("complete 一条写一条不写", lambda t: find(t, "president", "officeRole").pop("complete"), "complete 要么都写"),
 ("complete 写在条文没写上", setv("government", "noConfidenceEffect", complete=True), "complete 只能是真假值"),
 # 条文没写
 ("条文没写，没说怎么查的", lambda t: find(t, "house", "dissolutionDecider").pop("searched"), "没写 searched"),
 ("条文没写，没说读了哪些条", lambda t: find(t, "house", "dissolutionDecider").pop("note"), "note 没写读了哪些条"),
 ("有值却写了 searched", setv("seats", "termYears", searched="clause"), "只有条文没写才用 searched"),
 # 施行状态、依据
 ("施行状态写错", setv("seats", "termYears", force="soon"), "施行状态不认识"),
 ("还没施行，没说什么时候", add(v("seats", "termYears", 4, force="notYetInForce")), "没写什么时候施行"),
 ("依据写错", setv("seats", "termYears", basis="custom"), "basis 不对"),
 ("依据是惯例，没说明", setv("seats", "termYears", basis="practice"), "没写是什么惯例"),
 ("写明了却没有主张", setv("seats", "termYears", claims=[]), "没有主张，也没有 cite"),
 ("主张编号不存在", setv("seats", "termYears", claims=["XX-99"]), "主张不存在"),
 ("cite 缺原文", setv("seats", "termYears", claims=[], cite={"article": "第1条", "src": "x"}), "cite 要写全"),
 # 5% 线要用的席数
 ("席位组没写几席", drop("seats", "seatCount"), "要补 seatCount"),
 ("不能多选的题答了两个", add(v("seats", "termYears", 4)), "起同时有两个有效值"),
 # 其他
 ("手填推导属性", add(v("state", "lowerHouseElection", "chamberMajority")), "推导属性，不能手填"),
 ("不该问的题填了值", allof(setv("seats", "selectionRoute", value="appointmentBy")), "在这种情形下不问"),
 ("有效的“其他”没写说明", setv("seats", "winningFormula", value="otherWinningRule"), "note 没写原文意思"),
 ("门槛写成 0", allof(setv("seats", "winningFormula", value="dHondt"), setv("seats", "seatsPerDistrict", value=10), add(v("seats", "listThreshold", {"num": 0, "den": 100, "of": "validVotes"}))), "没有门槛的不要写 0"),
 ("一席选区按比例分", setv("seats", "winningFormula", value="dHondt"), "一席选区不可能按比例分席"),
 ("两个第一院", lambda t: t["objects"].append(o("house2", "firstChamber", "parliament")), "只能有一个"),
 ("partOf 成环", lambda t: next(x for x in t["objects"] if x["id"] == "parliament").update(partOf="house"), "成环"),
 ("有立法权却没答中央能不能改", setv("provinces", "unitRulePower", value="makesLaws"), "要补 centreMayChangeDivision"),
 ("英文里有汉字", setv("seats", "termYears", note={"zh": "说明", "en": "说明"}), "英文里有汉字"),
 ("没有法案退回权却填了再通过票数", add(v("lawMaking", "repassageMajority", {"num": 2, "den": 3, "of": "allSeats"})), "在这种情形下不问"),
]
def model(f):
    m = copy.deepcopy(MODEL); f({k: {x["id"]: x for x in m[k]} for k in K.KINDS}, m); return m
BADMODEL = [
 ("every 里没写属性", lambda i, m: i["rules"]["ruleAlwaysReferendum"].update(when={"every": {"is": "referendumMust"}}), "every 里要写 attr"),
 ("every 的取值不存在", lambda i, m: i["rules"]["ruleAlwaysReferendum"].update(when={"every": {"attr": "amendmentReferendum", "is": "nothing"}}), "没有取值 nothing"),
 ("same 写了不存在的类", lambda i, m: i["rules"]["ruleDivision"]["when"].update(same="region"), "写了不存在的类"),
 ("among 不是那个属性的下级", lambda i, m: i["rules"]["ruleAllDirect"]["when"]["every"].update(among="court"), "among 不是"),
 ("5% 线的席数属性写错", lambda i, m: i["schemes"]["chamberSystemKind"]["minorShare"].update(weight="seats"), "minorShare 指向不存在"),
 ("5% 写成 5", lambda i, m: i["schemes"]["chamberSystemKind"]["minorShare"].update(share=5), "比例要在 0 和 0.5 之间"),
 ("规则用到的属性没要求填", lambda i, m: i["attributes"]["successorRequired"].pop("needWhen"), "填的人不知道要填"),
 ("推导概念没有规则", lambda i, m: m["rules"].remove(i["rules"]["ruleOtherCombination"]), "有概念没有规则"),
 ("推导属性放进 core", lambda i, m: i["attributes"]["lowerHouseElection"].update(tier="core"), "推导属性的 tier"),
 ("over 指到别的分类", lambda i, m: i["rules"]["ruleReviewBarred"].update(over=["chamberMajority"]), "over 不在同一分类里"),
 ("noObject 的类不存在", lambda i, m: i["rules"]["ruleNoLawChamber"].update(when={"noObject": "house"}), "写了不存在的类"),
 ("onlyWhen 引用自己", lambda i, m: i["attributes"]["votingAge"].update(onlyWhen={"attr": "votingAge", "gt": 1}), "引用了自己"),
 ("没有例子", lambda i, m: i["concepts"]["directBallot"].pop("eg", None), "没有例子 concepts/directBallot"),
 ("关系没写不是什么", lambda i, m: i["relations"]["elects"].update(notSame=[]), "没写“不是什么” relations/elects"),
 ("长名称没有短名", lambda i, m: i["concepts"]["votedHeadLeadsAlone"].pop("short"), "要有短名"),
]
maj = dict(winningFormula="mostVotes", seatsPerDistrict=1, listThreshold=None)
prop = dict(groupLink="separateCount")
S = "state"; LH = "lowerHouseElection"
two = lambda n, m, link: allof(setv("seats", "seatCount", value=n), setv("seats", "groupLink", state="stated", value="separateCount", claims=["XX-01"]), group("lists", m, groupLink=link))
DERIVE = [
 ("一组多数制", lambda t: None, S, LH, "derived", ["chamberMajority"], None),
 ("两组各算各的", two(60, 40, "separateCount"), S, LH, "derived", ["parallelMixed"], None),
 ("选区不看别组，名单扣除选区席位", two(60, 40, "fullOffset"), S, LH, "derived", ["compensatoryMixed"], None),
 ("名单部分抵扣", two(60, 40, "partialSeatOffset"), S, LH, "derived", ["partlyLinkedMixed"], None),
 ("别组触发才启用", two(60, 40, "triggeredByOther"), S, LH, "derived", ["conditionalMixed"], None),
 ("多数制只有 5 席，正好 5%", two(5, 95, "separateCount"), S, LH, "derived", ["chamberProportional"], None),
 ("多数制 6 席，过了 5%", two(6, 94, "separateCount"), S, LH, "derived", ["parallelMixed"], None),
 ("名单席数不明，两种算法结果不同", allof(two(5, 95, "separateCount"), setv("lists", "seatCount", state="open", value=None, claims=[])), S, LH, "unknown", [], "lists.seatCount"),
 ("另一组当选办法没查，席位过了 5%", allof(two(60, 40, "separateCount"), setv("lists", "winningFormula", state="open", value=None, claims=[])), S, LH, "unknown", [], "lists.winningFormula"),
 ("另一组当选办法没查，但只有 3 席", allof(two(97, 3, "separateCount"), setv("lists", "winningFormula", state="open", value=None, claims=[])), S, LH, "derived", ["chamberMajority"], None),
 ("另一组当选办法条文没写（情形 11）", allof(two(60, 40, "separateCount"), setv("lists", "winningFormula", state="silent", value=None, claims=[])), S, LH, "unknown", [], None),
 ("两组席位由不同选民选", allof(two(60, 40, "otherArea"), setv("seats", "groupLink", value="otherArea")), S, LH, "derived", ["differentMethodsByArea"], None),
 ("多数制加奖励席（情形 07）", allof(two(34, 146, "separateCount"), setv("lists", "winningFormula", value="topListBonus")), S, LH, "derived", ["otherCombination"], None),
 ("比例加其他办法（情形 08）", allof(two(60, 40, "separateCount"), setv("seats", "winningFormula", value="otherWinningRule"), setv("seats", "seatsPerDistrict", value=5), setv("lists", "winningFormula", value="dHondt")), S, LH, "derived", ["otherCombination"], None),
 ("当选办法交给各州法律，每区一席", setv("seats", "winningFormula", state="deferred", value=None), S, LH, "derived", ["chamberMajority"], None),
 ("全部任命", allof(setv("seats", "selectionRoute", value="appointmentBy")), S, LH, "derived", ["allAppointedSeats"], None),
 ("地方代表投票选出", setv("seats", "selectionRoute", value="localRepresentativesVote"), S, LH, "derived", ["allIndirectSeats"], None),
 ("一半选举人选，一半任命", allof(setv("seats", "selectionRoute", value="bodyVote"), group("named", 20, selectionRoute="appointmentBy")), S, LH, "derived", ["notDirectlyElected"], None),
 ("没建议院", allof(gone("house"), gone("seats")), S, LH, "unknown", [], "没有建"),
 ("写明没有议院", allof(gone("house"), gone("seats"), put(noObjects=[{"class": "chamber", "claims": ["XX-01"], "note": N}])), S, LH, "derived", ["noLawChamber"], None),
 ("议院下面建了议长（情形 36）", lambda t: (t["objects"].append(o("speaker", "office", "house")), t["values"].append(v("speaker", "selectionRoute", "peerVote"))), "house", "chamberOrigin", "derived", ["allDirect"], None),
 ("只建了元首，没建政府（情形 12）", gone("government"), S, "executivePattern", "unknown", [], "没有建“政府”对象"),
 ("政府建了，没有不信任表决", lambda t: None, S, "executivePattern", "derived", ["votedHeadLeadsAlone"], None),
 ("只能让个别部长离任", setv("government", "noConfidenceEffect", state="stated", value="ministerLeaves", complete=True, claims=["XX-01"]), "government", "confidenceType", "derived", ["singleMinisterVote"], None),
 ("只能让个别部长离任，没说查全", setv("government", "noConfidenceEffect", state="stated", value="ministerLeaves", claims=["XX-01"]), "government", "confidenceType", "unknown", [], "没有标明已查全"),
 ("部长可以全体离任，首脑留任", allof(setv("government", "noConfidenceEffect", state="stated", value="ministerLeaves", complete=True, claims=["XX-01"]), add(v("government", "noConfidenceEffect", "allMinistersLeave", complete=True))), "government", "confidenceType", "derived", ["allMinistersVote"], None),
 ("同上，元首关系不变", allof(setv("government", "noConfidenceEffect", state="stated", value="allMinistersLeave", complete=True, claims=["XX-01"])), S, "executivePattern", "derived", ["votedHeadLeadsAlone"], None),
 ("一条路要公投，另一条没写（情形 31）", lambda t: (t["objects"].append(o("routeB", "amendmentRoute", "amendment")), setv("routeA", "amendmentReferendum", value="referendumMust")(t), t["values"].append(v("routeB", "amendmentReferendum", state="silent"))), S, "amendmentSummary", "unknown", [], "条文没写"),
 ("旧值写了将来的 until（情形 34）", setv("president", "maxConsecutiveTerms", until="2027-07-01"), "president", "termLimitType", "derived", ["consecutiveLimitOnly"], None),
 ("新门槛还没到日子", allof(setv("routeA", "amendmentReferendum", until="2027-04-01"), add(v("routeA", "amendmentReferendum", "referendumMust", **{"from": "2027-04-01"}))), S, "amendmentSummary", "derived", ["neverReferendum"], None),
 ("已通过没施行的不算", add(v("routeA", "amendmentReferendum", "referendumMust", force="notYetInForce", note=N)), S, "amendmentSummary", "derived", ["neverReferendum"], None),
 ("一级能立法，另一级受宪法保护（情形 37）", lambda t: (t["objects"].append(o("cities", "territorialUnit", "state")), setv("provinces", "unitRulePower", value="makesLaws")(t), t["values"].extend([v("provinces", "centreMayChangeDivision", True), v("provinces", "specialStatusUnit", False), v("cities", "unitRulePower", "makesLocalRules"), v("cities", "centreMayChangeDivision", False)])), S, "lawmakingLevels", "derived", ["lawsAtSeveralLevels"], None),
 ("只有特别地位单位能立法", allof(setv("provinces", "unitRulePower", value="makesLaws"), add(v("provinces", "centreMayChangeDivision", True), v("provinces", "specialStatusUnit", True))), S, "lawmakingLevels", "derived", ["onlySpecialUnits"], None),
 ("写明没有地方单位（情形 38）", allof(gone("provinces"), put(noObjects=[{"class": "territorialUnit", "claims": ["XX-01"], "note": N}])), S, "lawmakingLevels", "derived", ["unitsNotWritten"], None),
 ("专设机关加最高法院（情形 32）", allof(setv("state", "reviewLocus", value="separateOrganReviews"), add(v("state", "reviewLocus", "topCourtOnly", complete=True))), S, "reviewSystem", "derived", ["doubleTrackReview"], None),
 ("只记了专设机关，没说查全", lambda t: (setv("state", "reviewLocus", value="separateOrganReviews")(t), find(t, "state", "reviewLocus").pop("complete")), S, "reviewSystem", "unknown", [], "没有标明已查全"),
 ("只知道是法院", setv("state", "reviewLocus", value="courtsReview"), S, "reviewSystem", "derived", ["courtsReviewLevelUnknown"], None),
 ("可以拒绝，没写能否推翻（情形 26）", allof(setv("lawMaking", "headBillPower", state="stated", value="refuseAssent", claims=["XX-01"]), add(v("lawMaking", "repassageMajority", state="silent"))), "lawMaking", "vetoType", "derived", ["refusalUnresolved"], None),
 ("没有退回权", lambda t: None, "lawMaking", "vetoType", "derived", ["noReturnPower"], None),
 ("交选民公投（情形 30）", setv("lawMaking", "headBillPower", state="stated", value="sentToVoters", claims=["XX-01"]), "lawMaking", "vetoType", "derived", ["votersSettleRefusal"], None),
 ("上限都没写", setv("president", "maxConsecutiveTerms", state="silent", value=None, claims=[]), "president", "termLimitType", "derived", ["limitNotWritten"], None),
 ("按累计年数", allof(setv("president", "maxConsecutiveTerms", state="silent", value=None, claims=[]), setv("president", "maxTotalYears", state="stated", value=10, claims=["XX-01"])), "president", "termLimitType", "derived", ["yearsLimit"], None),
 ("王位委员会选国王（情形 41）", allof(setv("state", "regimeWording", value="wordedMonarchy"), setv("president", "selectionRoute", value="specialBodyVote")), "president", "headOrigin", "derived", ["rulerChosenHead"], None),
 ("政府集体行事，没有首脑（情形 20）", lambda t: (t["values"].remove(next(x for x in t["values"] if x["value"] == "headOfGovernmentRole")), t["values"].append(v("state", "governmentHeadExists", False))), S, "executivePattern", "derived", ["collegialGovernment"], None),
 ("总统之上另有最高职位", lambda t: (t["objects"].append(o("leader", "office", "state")), t["values"].remove(next(x for x in t["values"] if x["value"] == "headOfStateRole")), t["values"].append(v("leader", "officeRole", "highestOtherOffice", complete=True))), S, "executivePattern", "derived", ["officeAboveHead"], None),
]
M = Model(MODEL)
def errors(t):
    log = K.Log(); K.checkCountry("XX", t, M, {"XX-01"}, None, log, DAY); return log.errors

class Facts(unittest.TestCase):
    def test_small_country_is_clean(self): self.assertEqual(errors(base()), [])
    def test_broken_countries(self):
        for name, f, want in BAD:
            if want is None: continue
            with self.subTest(name):
                t = base(); f(t); self.assertTrue(any(want in e for e in errors(t)), want)
    def test_broken_model(self):
        for name, f, want in BADMODEL:
            with self.subTest(name):
                log = K.Log(); K.checkModel(model(f), log); self.assertTrue(any(want in e for e in log.errors), (want, log.errors[:3]))
    def test_derivation(self):
        for name, f, obj, attr, status, want, miss in DERIVE:
            with self.subTest(name):
                t = base(); f(t); d = Country(t, M, DAY).derive(obj, M.A[attr])
                self.assertEqual((d["status"], sorted(d["is"])), (status, sorted(want)))
                if miss is not None: self.assertTrue(any(miss in x for x in d["missing"]), d["missing"])
    def test_real_countries(self):
        log, _ = K.verify(); self.assertEqual(log.errors, [])
        self.assertEqual(read(ROOT / "exports/derived.json"), K.derived())

if __name__ == "__main__": unittest.main()
