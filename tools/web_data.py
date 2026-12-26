"""从项目数据生成新网站的数据文件 web/public/data/。只用标准库，可以反复跑。

用法：
    python -B -X utf8 tools/web_data.py                      生成全部
    python -B -X utf8 tools/web_data.py --check              不写文件，看网页数据是不是最新；过期了就列出来，退出码是 1
    python -B -X utf8 tools/web_data.py --asof 2026-12-24    按哪一天有效的条文算，默认今天。--check 默认用上次生成的那一天
    --ontology 目录    放 model.json 的地方，默认 ontology/
    --facts 目录 …     各国事实的目录，逐国找，前面的优先，默认 data/facts/

写出（都在 --out 里）：
    index.json     收了资料的国家、每国在各个分簇项上的答案、还没有资料的会员国名单（首屏）
    model.json     本体的界面版本，去掉规则细节（首屏）
    details.json   每一项问什么、怎么判断、例子（打开说明才载）
    c/<CC>.json    一国的机构、主张、对象、取值、推导（点开才载）
    a/<CC>.json    一国的条文摘录，按主张挂好（展开依据才载）
    search.json    机构和主张的文字，给搜索用（用到搜索才载）
类型见 web/src/types.ts。先在内存里全部算完、查完，再写文件；中途出错不动旧文件。
"""
import argparse
import json
import re
import sys
from datetime import date
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from engine.article_refs import digits, tie  # noqa: E402

sys.dont_write_bytecode = True
HERE = Path(__file__).resolve().parent.parent
FACTS = [HERE / "data/facts"]

REGIONS = [("africa", "非洲", "Africa"), ("americas", "美洲", "Americas"), ("asia", "亚洲", "Asia"), ("europe", "欧洲", "Europe"), ("oceania", "大洋洲", "Oceania")]

# ── 不放上网页的名字 ──
# 某一个具体的人：显示成他担任的职务。值是 None 的，主张里写着人名，整条不放。
PERSON_AS = {
    ("CH", "amherd"): None, ("CH", "kellerSutter"): None, ("JP", "aso"): None, ("JP", "ozawa"): None,
    ("DE", "electedCandidate"): "chancellor", ("FR", "premierAutumn2024"): "primeMinister", ("IR", "president2024"): "president",
    ("US", "president1801"): "president", ("US", "president1825"): "president",
}
# 条文点名的政党：统一写“宪法指明的政党”，编号也换掉
PARTY_ENTITY = {("CN", "communistParty"), ("CU", "party"), ("LA", "party"), ("VN", "communistParty")}
PARTY_ID, PARTY_NAME = "namedParty", ("宪法指明的政党", "Party named in the constitution")
PARTY_TEXT = [
    (r"中国共产党|古巴共产党|老挝人民革命党|越南共产党", "宪法指明的政党"),
    (r"([Tt]he )?Communist Party leadership", "leadership by the party named in the constitution"),
    (r"([Tt]he )?(Communist Party of (China|Cuba|Viet ?Nam)|Lao People['’]s Revolutionary Party|Communist Party(?! of))", "the party named in the constitution"),
    (r"Partido Comunista de Cuba|Đảng [Cc]ộng sản Việt Nam|ພັກປະຊາຊົນປະຕິວັດລາວ", "…"),
]
PARTY_LEFT = re.compile(r"共产党|人民革命党|Communist Party|Revolutionary Party|Partido Comunista|Đảng [Cc]ộng sản|ພັກປະຊາຊົນ")

# ── 分簇项 ──
# 挂在职位、议院上的属性，国家一级没有唯一答案，这里写明取谁的。第一个用属性本名当编号，其余是“属性.对象”。
HEAD, CHIEF, HOUSE, HOUSE2 = "headOfState", "headOfGovernment", "firstChamber", "secondChamber"
ROLES = {
    "officeRole": [(HEAD, "国家元首担任什么角色", "Role of the head of state", None)],
    "headOrigin": [(HEAD, "国家元首怎么产生", "How the head of state is chosen", None)],
    "selectionRoute": [
        (CHIEF, "政府首脑怎么产生", "How the head of government is chosen", "governmentBlock"),
        (HEAD, "国家元首由谁定人选", "Who settles the head of state", "headBlock"),
        (HOUSE, "第一院议员怎么产生", "How first-chamber members are chosen", None),
        (HOUSE2, "第二院议员怎么产生", "How second-chamber members are chosen", None)],
    "seatsPerDistrict": [(HOUSE, "第一院每个选区选几人", "First chamber: seats per district", None)],
    "winningFormula": [(HOUSE, "第一院怎样算当选", "First chamber: winning rule", None), (HEAD, "选国家元首怎样算当选", "Head of state: winning rule", None)],
    "maxRounds": [(HOUSE, "第一院最多投几轮", "First chamber: maximum rounds", None), (HEAD, "选国家元首最多投几轮", "Head of state: maximum rounds", None)],
    "listThreshold": [(HOUSE, "第一院名单得几成票才能分席位", "First chamber: threshold for list seats", None)],
    "groupLink": [(HOUSE, "第一院名单席位和选区席位挂不挂钩", "First chamber: link between list and district seats", None)],
    "votingAge": [(HOUSE, "选第一院的投票年龄", "First chamber: voting age", None)],
    "chamberElectionSummary": [(HOUSE2, "第二院选举方式", "Electoral system of the second chamber", None)],
    "termYears": [(HEAD, "国家元首一任几年", "Head of state: length of term", None), (HOUSE, "第一院一届几年", "First chamber: length of term", None), (CHIEF, "政府首脑一任几年", "Head of government: length of term", None)],
    "maxConsecutiveTerms": [(HEAD, "国家元首最多连任几届", "Head of state: consecutive terms", None), (CHIEF, "政府首脑最多连任几届", "Head of government: consecutive terms", None)],
    "maxTotalTerms": [(HEAD, "国家元首一共最多几届", "Head of state: total terms", None), (CHIEF, "政府首脑一共最多几届", "Head of government: total terms", None)],
    "appointerDiscretion": [(CHIEF, "任命政府首脑的人能不能自己挑", "Free choice in appointing the head of government", None)],
    "dismissalDiscretion": [(CHIEF, "能不能随意免去政府首脑", "Freedom to dismiss the head of government", None)],
    "removalDecider": [(HEAD, "谁能让国家元首提前离任", "Who can remove the head of state", None), (CHIEF, "谁能让政府首脑提前离任", "Who can remove the head of government", None)],
    "dissolutionDecider": [(HOUSE, "谁能让第一院提前改选", "Who can dissolve the first chamber", None)],
}
# 换一个更直白的名字
RENAME = {"confidenceType": ("不信任办法", "No-confidence procedure"), "chamberCount": ("议院数", "Number of chambers"),
          "reviewSystem": ("宪法审查集中还是分散", "Constitutional review: one place or several"), "amendmentSummary": ("修宪用不用公投", "Referendum in amendment"),
          "amendmentMajority": ("修宪时议会要多少票", "Amendment: majority in parliament"), "amendmentReferendum": ("修宪的每条路要不要公投", "Amendment: referendum by route"),
          "investitureRule": ("政府上任要不要议会表决", "Vote of parliament on a new government"), "noConfidenceEffect": ("议会表决能不能让政府离任", "Effect of a vote against the government"),
          "headBillPower": ("元首能不能退回或拒绝法案", "Head of state and bills"), "repassageMajority": ("法案退回后再通过要多少票", "Majority to pass a returned bill"),
          "unitRulePower": ("地方能制定什么规则", "What rules localities can make")}
COMMON = ["region", "lowerHouseElection", "chamberCount", "headOrigin", "selectionRoute", "confidenceType", "amendmentSummary", "reviewSystem"]

# 覆盖表的 23 个问题归到 15 块里
ANSWER_BLOCK = {"head": "headBlock", "headTerm": "headBlock", "headRemoval": "headBlock", "entry": "governmentBlock", "appoint": "governmentBlock", "exit": "governmentBlock", "executive": "governmentBlock",
                "chambers": "parliamentBlock", "mpTerm": "parliamentBlock", "accountable": "governmentBlock", "confidence": "governmentBlock", "dissolve": "parliamentBlock", "initiative": "legislationBlock",
                "veto": "legislationBlock", "promulgate": "legislationBlock", "mpElection": "electionBlock", "franchise": "electionBlock", "candidacy": "electionBlock", "review": "judiciaryBlock", "judges": "judiciaryBlock",
                "local": "localBlock", "party": "partyBlock", "amend": "amendmentBlock"}
ANSWER_STATE = {"yes": "stated", "na": "na", "none": "silent", "open": "open"}
BASIS = {None: "law", "law": "law", "practice": "practice", "event": "practice", "classification": "practice"}

# 六种状态给读者看的说法。本体里的原文是写给填表的人的
STATE_TEXT = {
    "stated": ("条文里能找到答案，旁边附着条款。", "The text answers the question; the provision is given alongside."),
    "deferred": ("宪法只说“由法律规定”，那部法律我们还没有查到或录入。", "The constitution leaves it to statute, and we have not entered that statute yet."),
    "silent": ("读过管这件事的条文，里面没有写这一项。", "We read the provisions on the matter; they do not mention it."),
    "excluded": ("条文写明没有这一项，或者写明不许。", "The text says there is no such thing, or forbids it."),
    "na": ("对这一国来说，这个问题不成立。", "The question does not arise in this country."),
    "open": ("我们还没有查清楚。不代表没有，也不代表有。", "We have not checked yet. It says nothing about whether the rule exists."),
}
UNIT = {"termYears": "年", "maxTotalYears": "年", "candidateResidenceYears": "年", "votingAge": "岁", "candidateMinAge": "岁", "ageLimit": "岁", "seatsPerDistrict": "席", "seatCount": "席", "chamberSize": "席",
        "maxRounds": "轮", "chamberCount": "院", "maxConsecutiveTerms": "届", "maxTotalTerms": "届", "passagesNeeded": "次", "voterSignatures": "人", "partyRegistrationMin": "人", "unitCount": "个", "stepNumber": "步"}
UNIT_EN = {"年": "year", "岁": "year", "席": "seat", "轮": "round", "院": "chamber", "届": "term", "次": "time", "人": "person", "个": "unit", "步": "step"}
PLURAL = {"person": "people"}
SPAN = {"hour": ("小时", "hour"), "day": ("天", "day"), "week": ("周", "week"), "month": ("个月", "month"), "year": ("年", "year")}

warnings = []


def warn(text):
    warnings.append(text)


def read(path):
    return json.loads(Path(path).read_text(encoding="utf-8"))


def bi(pair):
    return {"zh": pair[0], "en": pair[1]} if isinstance(pair, (list, tuple)) else {"zh": pair["zh"], "en": pair["en"]}


def clean(text):
    for pattern, new in PARTY_TEXT:
        text = re.sub(pattern, new, text)
    return text[:1].upper() + text[1:] if text.startswith("the party named") else text


def quote(text):
    """条文原文里的党名换成带括号的说明，让人看得出这里不是原文。"""
    for (pattern, _), new in zip(PARTY_TEXT, ("〔宪法指明的政党〕", "[leadership by the party named in the constitution]", "[the party named in the constitution]", "[…]")):
        text = re.sub(pattern, new, text)
    return text


def plain(name):
    return re.sub(r"（推出）$| ?\(derived\)$", "", name)


# ── 取值写成能直接显示的话 ──

def count(n, attr):
    zh = UNIT.get(attr, "")
    en = UNIT_EN.get(zh, "")
    if zh == "步":
        return f"第 {n} 步", f"step {n}"
    many = PLURAL.get(en, en + "s")
    return (f"{n} {zh}" if zh else str(n)), (f"{n} {en if n == 1 else many}" if en else str(n))


# 英文动词跟着主语变：The President elects，Voters elect。单复数看第一个介词前面的中心词，看不出来的在这里点名
ONE = {"Sultan and Yang Di-Pertuan", "King and iNgwenyama", "Seimas", "Cortes Generales (both Houses)", "Oireachtas (National Parliament)"}
MANY = {"The Länder", "Lords Spiritual", "House of Representatives voters", "Academic and research staff", "States and Mexico City", "The President, members and the Government",
        "Council of Ministers, Assembly members and the Supreme Council of Provinces", "Bishop of Urgell and President of the French Republic",
        "Bundestag and Bundesrat when amending the Basic Law", "Senate and House of Representatives assembled together"}
AFTER_NOUN = "aged|elected|entitled|eligible|resident|settled|seeking|qualified|registered|belonging|contesting|requesting|named|living|submitting|already"


def plural(name):
    """Members of Parliament 是复数，Judicial and Legal Services Commission 不是"""
    if name in ONE or name in MANY:
        return name in MANY
    head = re.split(r"\b(?:of|in|for|from|at|on|with|who|that|which|to|by|under|outside|within|when|as)\b|\(", name)[0]
    heads = [re.split(r",(?!\d)", head)[0].strip(), head.strip(" ,")]
    return any(re.search(r"([^sui]s|\b[Pp]eople|\bThose)$", x) for x in heads) or bool(re.search(rf"([^sui]s|Those) ({AFTER_NOUN})\b", heads[0]))


def base(verb):
    """directly elects → directly elect；advises and approves → advise and approve"""
    out, due = [], True
    for w in verb.split():
        if due and not w.endswith("ly"):
            w, due = {"is": "are", "has": "have"}.get(w) or re.sub(r"(?<=ss|sh|ch)es$|(?<=[xo])es$|(?<=[^s])s$", "", re.sub(r"(?<=[^aeiou])ies$", "y", w)), False
        due = due or w in ("and", "or")
        out.append(w)
    return " ".join(out)


def share(num, den):
    return f"{num * 100 / den:g}%" if den in (100, 1000, 10000) else f"{num}/{den}"


def facet_phrase(model, attr, values, names):
    """分簇用的短说法。要合得起来，所以比例不带分母，每选区席数只分三档；完整写法在一国的资料里。"""
    if attr["id"] == "seatsPerDistrict":
        ends = [(v["min"], v.get("max", v["min"])) if isinstance(v, dict) else (v, v) for v in values]
        if all(hi == 1 for _, hi in ends):
            return bi(("都是 1 席", "One seat everywhere"))
        return bi(("都是多席", "Several seats everywhere")) if all(lo > 1 for lo, _ in ends) else bi(("1 席和多席都有", "Some with one seat, some with several"))
    words = []
    for v in values:
        if attr["kind"] == "fraction" and v["den"] is not None:
            zh, en = ("超过", "more than") if v.get("more") else ("至少", "at least")
            text = bi((f"{zh} {share(v['num'], v['den'])}", f"{en} {share(v['num'], v['den'])}"))
        else:
            text = phrase(model, attr, v, names)[0]
        if text not in words:
            words.append(text)
    return {"zh": "；".join(w["zh"] for w in words), "en": "; ".join(w["en"] for w in words)}


def phrase(model, attr, value, names):
    """返回 (双语文字, 概念编号列表)。"""
    kind = attr["kind"]
    if isinstance(value, list):
        parts = [phrase(model, attr, v, names) for v in value]
        return {"zh": "、".join(p[0]["zh"] for p in parts), "en": ", ".join(p[0]["en"] for p in parts)}, [c for p in parts for c in p[1]]
    if kind == "concept":
        c = model.C[value]
        return bi(c), [value]
    if kind == "bool":
        return bi(("是", "Yes") if value else ("否", "No")), []
    if kind == "text":
        return bi(value), []
    if kind == "ref":
        return bi(names.get(value) or (value, value)), []
    if kind == "duration":
        zh, en = SPAN[value["unit"]]
        return bi((f"{value['n']} {zh}", f"{value['n']} {en}{'' if value['n'] == 1 else 's'}")), []
    if kind == "fraction":
        base = model.C[value["of"]]
        zh_more, en_more = ("超过", "more than") if value.get("more") else ("至少", "at least")
        if value["den"] is None:
            return bi((f"{zh_more} {value['num']} 人", f"{en_more} {value['num']} people")), []
        part, en_base = share(value["num"], value["den"]), base["en"][:1].lower() + base["en"][1:]
        return bi((f"{zh_more} {part}，按{base['zh']}算", f"{en_more} {part}, counted on {en_base}")), []
    if isinstance(value, dict):
        lo, hi = value["min"], value.get("max")
        if hi is None:
            z, e = count(lo, attr["id"])
            return bi((f"至少 {z}", f"at least {e}")), []
        if lo != hi:
            z, e = count(hi, attr["id"])
            return bi((f"{lo} 到 {z}", f"{lo} to {e}")), []
        value = lo
    return bi(count(value, attr["id"])), []


# ── 一国 ──

class Facts:
    """各国事实和推导。推导直接用 engine/derive.py。"""

    def __init__(self, project, ontology, folders, day):
        sys.path.insert(0, str(project))
        from engine import derive
        self.day, self.raw, self.folders, self.engine = day, read(ontology / "model.json"), [f for f in folders if f.is_dir()], derive
        self.model = derive.Model(self.raw)
        self.names = {i["id"]: i for key in ("classes", "schemes", "concepts", "attributes") for i in self.raw[key]}
        self.count, self.dates = {f: 0 for f in self.folders}, set()

    def up(self, table, item):
        out = []
        while item:
            out.append(item)
            item = table[item]["parent"]
        return out

    def isa(self, cls, ancestor):
        return ancestor in self.up(self.model.K, cls)

    def load(self, cc):
        folder = next((f for f in self.folders if (f / f"{cc}.json").exists()), None)
        if not folder:
            return None
        self.count[folder] += 1
        table = read(folder / f"{cc}.json")
        self.dates |= {v[k] for v in table["values"] for k in ("from", "until") if v.get(k)}
        return table

    def live(self, v):
        return self.engine.live(v, self.day)

    def derive(self, cc, table):
        try:
            return self.engine.run(table, self.model, self.day)
        except Exception as error:
            sys.exit(f"{cc}：推导出错（{type(error).__name__}: {error}）。先跑 python atlas.py facts {cc}")


def role_objects(facts, table, live, role):
    """国家一级取哪个对象的答案。返回 (对象编号, 写明没有这类对象)。"""
    objs = table["objects"]
    if role in (HEAD, CHIEF):
        want = {HEAD: ["headOfStateRole", "highestOtherOffice"], CHIEF: ["headOfGovernmentRole"]}[role]
        for concept in want:
            hit = [v["obj"] for v in live if v["attr"] == "officeRole" and v["state"] == "stated" and concept in facts.up(facts.model.C, v["value"])]
            if hit:
                return hit[:1], False
        return [], False
    classes = {HOUSE: ["soleChamber", "firstChamber"], HOUSE2: ["secondChamber"]}.get(role, [role])
    hit = [o["id"] for o in objs if any(facts.isa(o["class"], c) for c in classes)]
    gone = any(isinstance(n, dict) and n.get("class") in facts.model.K and any(n["class"] in facts.up(facts.model.K, c) for c in classes) for n in table.get("noObjects") or [])
    if role == HOUSE2 and not hit and any(facts.isa(o["class"], "soleChamber") for o in objs):
        gone = True
    return hit, gone


def under(table, top):
    kids = [o["id"] for o in table["objects"] if o.get("partOf") == top]
    return kids + [g for k in kids for g in under(table, k)]


def facet(facts, table, live, derived, names, attr, role):
    """一国在一个分簇项上的答案，和答案取自哪几个对象。
    why 说明为什么不适用、或者取的是谁的答案，文字在 web/src/ui/words.ts。"""
    if table is None:
        return {"s": "open"}, []
    model, target = facts.model, role or attr["of"]
    objs, gone = role_objects(facts, table, live, target)
    why = {}
    if role == HEAD and objs and not any("headOfStateRole" in facts.up(model.C, v["value"]) for v in live if v["obj"] in objs and v["attr"] == "officeRole" and v["state"] == "stated"):
        why = {"why": "highest"}  # 条文没有称哪个职位为国家元首
    if role == CHIEF and not objs and any("collegialGovernment" in d.get("is", []) for d in derived if d["attr"] == "executivePattern"):
        return {"s": "na", "why": "collegial"}, objs  # 政府集体行事，没有单独的首脑
    if gone and not objs:
        return ({"s": "na", "why": "oneChamber"} if role == HOUSE2 else {"s": "na"}), []
    if role in (HOUSE, HOUSE2) and not facts.isa(role, attr["of"]):  # 席位组上的属性：看这一院下面的各组席位
        cls = {o["id"]: o["class"] for o in table["objects"]}
        objs = [k for o in objs for k in under(table, o) if facts.isa(cls[k], attr["of"]) or facts.isa(cls[k], "seatGroup")]
    if not objs:
        return {"s": "open"}, objs
    if attr["tier"] in ("front", "derived"):
        rows = [d for d in derived if d["attr"] == attr["id"] and d["obj"] in objs]
        found = list(dict.fromkeys(c for d in rows for c in d.get("is", [])))
        if found:
            return {"s": "stated", "v": found, **why}, objs
        if any(d["status"] == "noClass" for d in rows):
            return {"s": "stated", "n": {"zh": "现有几类都不合", "en": "Fits none of the categories"}, **why}, objs
        return {"s": "na" if rows and all(d["status"] == "notApplicable" for d in rows) else "open", **why}, objs
    # 没有填的，问推导程序：前提不成立的算不适用，其余才是还没核实
    country = facts.engine.Country(table, model, facts.day)
    rows = [v for o in objs for v in country.get(o, model.A[attr["id"]])]
    stated = [v for v in rows if v["state"] == "stated"]
    if stated:
        concepts = list(dict.fromkeys(c for v in stated for c in phrase(model, attr, v["value"], names)[1]))
        return {"s": "stated", **({"v": concepts} if concepts else {"n": facet_phrase(model, attr, [v["value"] for v in stated], names)}), **why}, objs
    states = {v["state"] for v in rows}
    return {"s": next(s for s in ("excluded", "deferred", "open", "silent", "na") if s in states), **why}, objs


def check_groups(rows, dims, regions, model):
    """每一项分簇都要数得出全部国家：每国至少落在一簇，每一簇都有名字。返回 (问题, 有几国答案不止一个)。"""
    named, states, problems, twice = {c["id"] for c in model["concepts"]}, {s["id"] for s in model["states"]}, [], {}
    problems += [f"{r['id']} 的地区 {r['region']} 不在名单里" for r in rows if r["region"] not in regions]
    for d in dims:
        for r in rows:
            f = r["facets"].get(d["id"]) or {}
            keys = (f.get("v") or [f["n"]["en"]] if f.get("v") or f.get("n") else []) if f.get("s") == "stated" else [f.get("s")]
            lost = [k for k in keys if k not in (named if f.get("v") else [f["n"]["en"]] if f.get("n") else states)]
            if not keys or lost or len(set(keys)) != len(keys):
                problems.append(f"{r['id']} 在“{d['zh']}”里没有位置：{f}")
            twice[d["id"]] = twice.get(d["id"], 0) + (len(keys) > 1)
    return problems, twice


def missing_text(facts, names, text):
    """推导脚本写的缺项（president.termYears、state：没有建“政府”对象）换成双语。"""
    m = re.fullmatch(r"([\w]+)\.([\w]+)(?:：(.+))?", text)
    if m and m.group(2) in facts.model.A:
        obj, attr = names.get(m.group(1), (m.group(1), m.group(1))), facts.model.A[m.group(2)]
        tail = {"没有标明已查全": ("（没有标明已查全）", " (not marked complete)"), "条文没写": ("（条文没写）", " (not written)"), "现有几类都不合": ("（现有几类都不合）", " (fits none of the categories)")}.get(m.group(3) or "", ("", ""))
        return {"zh": f"{obj[0]}：{plain(attr['zh'])}{tail[0]}", "en": f"{obj[1]}: {plain(attr['en'])}{tail[1]}"}
    m = re.fullmatch(r".+：没有建“(.+)”对象", text)
    if m:
        cls = next((k for k in facts.model.K.values() if k["zh"] == m.group(1)), None)
        if cls:
            return {"zh": f"还没有录入“{cls['zh']}”", "en": f"Not entered yet: {cls['en'][:1].lower() + cls['en'][1:]}"}
    return {"zh": "资料还不全", "en": "Data incomplete"}


# 备注是填表的人写的，“本机”“本地存件”读者看不懂
NOTE_WORDS = {"zh": [("本机识别", "机器识别"), ("本地存件", "手上的材料")],
              "en": [("the local copy of", "the copy at hand of"), ("The local copy of", "The copy at hand of"), ("in the local files", "at hand"), ("among the local sources", "at hand")]}


def note_text(text, lang, names):
    for a, b in NOTE_WORDS[lang]:
        text = text.replace(a, b)
    return re.sub(r"(?<![A-Za-z])[a-z]+[A-Z][A-Za-z]*(?![A-Za-z])", lambda m: f"“{names[m[0]][lang]}”" if m[0] in names else m[0], text)


def link(url):
    """只取网址。草稿里网址前后还写着本机的文件路径，不能带上网页。"""
    found = re.search(r"https?://[^\s|；，）]+", url) if isinstance(url, str) else None
    return found[0] if found else ""


# 填表时没有记下引文那一版的网址
NO_LINK = ("来源网址没有记下来。", "The address of this source was not recorded.")
OTHER_LINK = ("引的是英文本，它的网址没有记下来。链接打开的是另一种语言的文本。", "Quoted from the English text, whose address was not recorded. The link opens the text in another language.")


def same_page(url):
    return re.sub(r"^https?://(www\.)?|#.*$|/+$", "", url or "")


def citation(cc, cite, sources):
    """直接引条文的取值。定稿写 source（国家资料里来源的键，分页的另有 url），草稿写 src（网址）。"""
    if "source" in cite and cite["source"] not in sources:
        warn(f"{cc}：引用的来源 {cite['source']} 找不到")
    url = link(cite.get("url")) or link(cite.get("src"))
    src = sources.get(cite.get("source")) or next((q for q in sources.values() if url and same_page(link(q.get("url"))) == same_page(url)), {})
    url = url or link(src.get("url"))
    out = {"article": quote(cite.get("article", "")), "quote": quote(cite.get("quote", "")), "url": url, "title": quote(src.get("title", "")) or re.sub(r"^https?://(www\.)?|/.*$", "", url)}
    for name in ("grade", "version"):
        if src.get(name):
            out[name] = quote(src[name])
    if not url or re.search(r"未记.{0,8}网址", cite.get("src", "")):
        out["note"] = bi(OTHER_LINK if url else NO_LINK)
    return out


def build_country(cc, project, facts, actions, relation_of, questions, label):
    data = read(project / f"data/{cc}.json")
    entities, sources, claims = dict(data["entities"]), dict(data["sources"]), list(data["claims"])
    table = facts.load(cc)
    cited = {c for v in (table or {}).get("values", []) for c in v.get("claims", [])}
    known = {c["id"] for c in claims}
    for lost in sorted(cited - known):
        warn(f"{cc}：填表引用的主张 {lost} 找不到")

    # 人名、党名
    swap, drop = {}, set()
    for key, e in entities.items():
        if e[0] == "Person":
            if PERSON_AS.get((cc, key)):
                swap[key] = PERSON_AS[cc, key]
            else:
                drop.add(key)
                if (cc, key) not in PERSON_AS:
                    warn(f"{cc}：新的人名实体 {key}，没有写进 PERSON_AS，先不放上网页")
        elif (cc, key) in PARTY_ENTITY:
            swap[key] = PARTY_ID
    entities.setdefault("state", ["State", *label, ""])  # 主张里的 state 指这一国本身
    if any(v == PARTY_ID for v in swap.values()):
        entities[PARTY_ID] = ["Body", *PARTY_NAME, ""]
    claims = [c for c in claims if c["s"] not in drop and c.get("o") not in drop]
    known = {c["id"] for c in claims}
    fix = lambda key: swap.get(key, key)

    out_claims, used = [], set()
    for c in claims:
        s, o = fix(c["s"]), fix(c.get("o"))
        used |= {s, o}
        verb = actions.get(c["v"])
        if not verb:
            warn(f"{c['id']}：没见过的动作 {c['v']}")
            verb = {"zh": c["v"], "en": c["v"]}
        bar = c.get("mode") == "bar" and c["v"] != "suspendedDuringVacancyOf"   # “空缺时暂停”本身就是不能用，再加“不得”意思就反了
        if bar:
            verb = {"zh": "不得：" + verb["zh"], "en": "barred: " + verb["en"]}
        elif entities[s][0] != "State" and plural(entities[s][2]):
            verb = {**verb, "en": base(verb["en"])}
        row = {"id": c["id"], "s": s, "v": c["v"], "o": o, "verb": bi(verb), "zh": clean(c["zh"]), "en": clean(c["en"]), "basis": BASIS.get(c.get("layer"), "law"), "review": c.get("review", "")}
        if c.get("layer") == "event":
            row["event"] = True
        if c["v"] in relation_of:
            row["rel"] = relation_of[c["v"]]
        if c.get("when"):
            row["when"] = {"zh": clean(c["when"][0]), "en": clean(c["when"][1])}
        for name in ("from", "to"):
            if c.get(name):
                row[name] = c[name]
        refs = []
        for key, ref in c["refs"]:
            src = sources.get(key)
            if not src:
                warn(f"{c['id']}：来源 {key} 找不到")
                continue
            one = {"key": key, "ref": ref, "title": quote(src["title"]), "url": link(src.get("url")), "grade": src.get("grade", "")}
            if src.get("version"):
                one["version"] = quote(src["version"])
            refs.append(one)
        row["sources"] = refs
        out_claims.append(row)

    # 对象、取值、推导
    objects, values, derived, names = [], [], [], {}
    if table:
        for o in table["objects"]:
            row = {k: o[k] for k in ("id", "class", "entity", "partOf") if o.get(k)}
            row["entity"] = fix(row.get("entity") or o["id"]) if (row.get("entity") or o["id"]) in entities else None
            if not row["entity"]:
                row.pop("entity")
            zh, en = o["zh"], o["en"]
            if o["class"] == "state":
                zh, en = label
            elif zh in ("第一院", "第二院", "唯一一院") and row.get("entity"):  # 换算出来的表只写了第几院，名字从国家资料取
                zh, en = entities[row["entity"]][1:3]
            row["zh"], row["en"] = clean(zh), clean(en)
            names[o["id"]] = (row["zh"], row["en"])
            used.add(row.get("entity"))
            objects.append(row)
        for v in table["values"]:
            attr = facts.model.A.get(v["attr"])
            if not attr:
                warn(f"{cc}：填表用了本体里没有的属性 {v['attr']}")
                continue
            row = {"obj": v["obj"], "attr": v["attr"], "state": v["state"], "claims": [c for c in v.get("claims", []) if c in known]}
            if v["state"] == "stated":
                try:
                    row["text"], ids = phrase(facts.model, attr, v["value"], names)
                except (KeyError, TypeError) as error:
                    warn(f"{cc} {v['obj']}.{v['attr']}：取值读不懂 {v['value']!r}（{error}）")
                    continue
                row["text"] = {k: clean(t) for k, t in row["text"].items()}
                if ids:
                    row["concepts"] = ids
                row["basis"] = v.get("basis", "law")
            if v.get("note"):
                row["note"] = {k: clean(note_text(t, k, facts.names)) for k, t in bi(v["note"]).items()}
            if v.get("cite"):
                row["cite"] = citation(cc, v["cite"], sources)
            for name in ("from", "until"):
                if v.get(name):
                    row[name] = v[name]
            if v.get("force", "inForce") != "inForce":
                row["force"] = v["force"]
            if not facts.live(v):
                row["past" if v.get("until", "9999") <= facts.day else "later"] = True
            values.append(row)
        live = [v for v in table["values"] if v["attr"] in facts.model.A and facts.live(v)]
        raw = facts.derive(cc, table)
        for d in raw:
            row = {"obj": d["obj"], "attr": d["attr"], "status": d["status"]}
            if d.get("is"):
                row["is"] = d["is"]
            if d["status"] == "unknown":
                texts = [missing_text(facts, names, t) for t in d.get("missing", [])]
                row["missing"] = [t for i, t in enumerate(texts) if t not in texts[:i]]
            if d.get("used"):
                row["used"] = d["used"]
            derived.append(row)
        lookup = lambda attr, role: facet(facts, table, live, raw, names, attr, role)
    else:
        lookup = lambda attr, role: ({"s": "open"}, [])

    out_entities = []
    for key in sorted(k for k in used if k):
        e = entities.get(key)
        if not e:
            warn(f"{cc}：主张用到的实体 {key} 找不到")
            continue
        row = {"id": key, "type": e[0], "zh": e[1], "en": e[2]}
        if len(e) > 3 and e[3] and e[3] not in (e[1], e[2]) and not PARTY_LEFT.search(e[3]):
            row["native"] = e[3]
        out_entities.append({**row, "zh": clean(row["zh"]), "en": clean(row["en"])})

    answers, cover = [], read(project / f"data/coverage/{cc}.json")
    for q in questions:
        cell = cover.get(q["id"]) or {"status": "open"}
        row = {"id": q["id"], "block": ANSWER_BLOCK.get(q["id"], "structureBlock"), "ask": bi(q), "state": ANSWER_STATE.get(cell["status"], "open"), "claims": [c for c in cell.get("claims") or [] if c in known]}
        if cell.get("zh") and cell.get("en"):
            row["zh"], row["en"] = clean(cell["zh"]), clean(cell["en"])
        answers.append(row)

    out = {"id": cc, "zh": label[0], "en": label[1], "entities": out_entities, "claims": out_claims, "objects": objects, "values": values, "derived": derived, "answers": answers}
    return out, lookup, build_articles(cc, project, data, {c["id"] for c in out_claims})


def build_articles(cc, project, data, known):
    """条文和主张挂上，规则见 article_refs.py。"""
    path = project / f"data/articles/{cc}.json"
    if not path.exists():
        return None
    articles = read(path)
    hang = {k: v for k, v in tie(cc, data, articles).items() if k in known}
    used = {a for v in hang.values() for a in v}
    out = {}
    for aid in sorted(used):
        art = articles[aid]
        out[aid] = {k: quote(art[k]) for k in ("law", "no", "para", "title", "zh", "en", "orig") if art.get(k)}
    return {"claims": hang, "articles": out}


# ── 本体 ──

# 说明文字里写给填表人看的栏目名，换成读者看得懂的
FIELD_ZH = {"basis=practice": "“惯例”这个标记", "note": "备注", "basis": "依据类型", "partOf": "“属于”这条关系", "noObjects": "“确认没有”一栏", "from": "开始日期", "more": "补充说明", "practice": "惯例", "judgment": "“判决”"}
FIELD_EN = {"basis=practice": "the “custom” mark", "partOf": "the “part of” relation", "noObjects": "the “confirmed absent” list"}


def readable(value, names):
    """说明里直接写了内部编号的，换成那一项的名字。"""
    if isinstance(value, list):
        return [readable(v, names) for v in value]
    if not isinstance(value, dict):
        return value
    out = {k: readable(v, names) if isinstance(v, (dict, list)) else v for k, v in value.items()}
    if isinstance(out.get("zh"), str) and set(out) <= {"zh", "en", "id", "claims"}:
        out["zh"] = re.sub(r"\s?(?<![A-Za-z])(basis=practice|[a-z][A-Za-z]{2,})(?![A-Za-z])\s?", lambda m: FIELD_ZH.get(m[1]) or (f"“{names[m[1]]['zh']}”" if m[1] in names else m[0]), out["zh"])
        out["en"] = re.sub(r"(?<![A-Za-z])(basis=practice|[a-z]+[A-Z][A-Za-z]*)(?![A-Za-z])", lambda m: FIELD_EN.get(m[1]) or (f"“{names[m[1]]['en']}”" if m[1] in names else m[0]), out.get("en") or "")
    return out


def example(eg, refs):
    """例子后面有主张编号，点开就是出处，所以句尾括号里的出处不再写一遍；“哪一项填什么”也去掉，页面标题就是它。"""
    out = {}
    for lang, (left, right, stop, fill) in {"zh": ("（", "）", "。", r"，“[^”]*”填“[^”]*”。依据："), "en": ("(", ")", ".", r": “[^”]*” is “[^”]*”\. Basis: ")}.items():
        text = eg[lang].strip()
        if text.endswith(right + stop):
            depth, at = 0, len(text) - 1
            while at and (depth or at == len(text) - 1):
                at -= 1
                depth += (text[at] == right) - (text[at] == left)
            tail = text[at:]
            nos = lambda t: set(re.findall(r"\d+", digits(t)))
            located = re.search(r"第 ?[\d一二三四五六七八九十百]+(?:\(\d+\))?条|\b[Aa]rts?\.|§|\bpp?\.", tail) and nos(tail) & set().union(*map(nos, refs))
            if refs and (located or any(ref and ref[:12] in tail for ref in refs) or re.match(r"[（(](?:Arts?\. |宪法 第|(?:主张|claim) [A-Z]{2}-)", tail)):
                text = text[:at].rstrip()
                text += "" if text.endswith(stop) else stop
        out[lang] = clean(re.sub(fill, "：" if lang == "zh" else ": ", text, count=1))
    return out


def build_model(raw, refs_of):
    names = {item["id"]: item for key in ("blocks", "classes", "schemes", "concepts", "attributes", "relations") for item in raw[key]}
    keep = {"blocks": "id zh en def", "classes": "id parent block zh en def test notSame", "schemes": "id block zh en def", "concepts": "id scheme parent zh en short def test notSame eg catchAll",
            "attributes": "id of block zh en def ask test notSame eg kind scheme many tier", "relations": "id from to zh en def inverse test notSame eg", "rules": "id gives zh en", "states": "id zh en def"}
    out = {"version": str(raw["version"])}
    for name, fields in keep.items():
        rows = []
        for item in raw[name]:
            row = {k: item[k] for k in fields.split() if item.get(k) not in (None, "", [], {}) or k in ("parent", "many")}
            if "zh" in row and name == "attributes":
                row["zh"], row["en"] = plain(row["zh"]), plain(row["en"])
            if "eg" in row:
                egs = [e for e in (row["eg"] if isinstance(row["eg"], list) else [row["eg"]]) if isinstance(e, dict) and not e.get("none")]
                row["eg"] = [{**example(e, [r for c in e.get("claims") or [] for r in refs_of(c)]), **({"claims": e["claims"]} if e.get("claims") else {})} for e in egs]
                if not egs:
                    del row["eg"]
            if item.get("aliases"):  # 别的译名只用来搜索
                row["aliases"] = "|".join(item["aliases"].get("zh", []) + item["aliases"].get("en", []))
            if name == "states" and item["id"] in STATE_TEXT:
                row["def"] = bi(STATE_TEXT[item["id"]])
            for key in ("def", "ask", "test", "notSame", "eg"):
                if key in row:
                    row[key] = readable(row[key], names)
            rows.append(row)
        out[name] = rows
    return out


def split_model(model):
    """“怎么判断、不是什么、例子”有一百多 KB，首屏用不上，单独放一份，点开说明才载。"""
    details = {}
    for name in ("classes", "concepts", "attributes", "relations"):
        for row in model[name]:
            if row.get("test", {}).get("zh", "").startswith("不手填"):  # 只对填表的人有用
                del row["test"]
            more = {k: row.pop(k) for k in ("ask", "test", "notSame", "eg") if k in row}
            if more and row["id"] in details:
                sys.exit(f"编号重了：{row['id']}")
            if more:
                details[row["id"]] = more
    return details


def build_dims(model):
    """分簇和筛选能选的项：全部 front 和 core 属性，挂在职位和议院上的写明取谁的。"""
    blocks = [b["id"] for b in model["blocks"]]
    dims = []
    for a in model["attributes"]:
        if a["tier"] not in ("core", "front"):
            continue
        for n, (role, zh, en, block) in enumerate(ROLES.get(a["id"], [(None, *RENAME.get(a["id"], (a["zh"], a["en"])), None)])):
            row = {"id": a["id"] if n == 0 else f"{a['id']}.{role}", "attr": a["id"], "zh": zh, "en": en, "block": block or a["block"], "kind": a["kind"], "tier": a["tier"]}
            if role:
                row["role"] = role
            if a.get("scheme") and a["kind"] == "concept":
                row["scheme"] = a["scheme"]
            dims.append(row)
    return sorted(dims, key=lambda d: (blocks.index(d["block"]), d["tier"] != "front"))


def lack_row(cc, member, why):
    """一个还没有资料的会员国：名字、属于哪种情况、查到哪一步、依据哪里"""
    full, label = bi(member), bi((member.get("short") or member["zh"], member.get("shortEn") or member["en"]))
    row = {"id": cc, **label, **({"full": full} if full != label else {}), **({"alias": member["aliases"]} if member.get("aliases") else {})}
    return {**row, "kind": why["kind"], **({"why": bi(why)} if why.get("zh") else {}), "sources": [{**bi(s), "url": s["url"]} for s in why["sources"]]}


def dump(value):
    return json.dumps(value, ensure_ascii=False, separators=(",", ":")) + "\n"


def main():
    sys.stdout.reconfigure(encoding="utf-8")
    parser = argparse.ArgumentParser(description="生成新网站的数据")
    parser.add_argument("--project", type=Path, default=HERE)
    parser.add_argument("--out", type=Path)
    parser.add_argument("--ontology", type=Path)
    parser.add_argument("--facts", type=Path, nargs="*")
    parser.add_argument("--asof")
    parser.add_argument("--check", action="store_true")
    args = parser.parse_args()
    project, out = args.project.resolve(), (args.out or args.project / "web/public/data").resolve()
    ontology, made = args.ontology or project / "ontology", out / "index.json"
    if args.check and not made.exists():
        sys.exit(f"还没有生成网页数据：{out}。跑一次 python -B -X utf8 tools/web_data.py")
    today = date.today().isoformat()
    day = args.asof or (read(made)["asOf"] if args.check else today)
    facts = Facts(project, ontology, args.facts or [project / "data/facts"], day)
    if not facts.folders:
        sys.exit("找不到各国事实的目录 data/facts/。用 --facts 指明")
    located = {c["id"]: [str(r[1]) for r in c["refs"]] for p in sorted((project / "data").glob("??.json")) for c in read(p)["claims"]}
    model = build_model(facts.raw, lambda claim: located.get(claim, []))
    dims = build_dims(model)
    attrs = {a["id"]: a for a in model["attributes"]}
    actions = read(project / "ontology/actions.json")
    relation_of = {v: r["id"] for r in facts.raw["relations"] for v in r.get("actions", [])}
    questions = [i for g in read(project / "contract/coverage.json")["groups"] for i in g["items"]]
    members = {m["id"]: m for m in read(project / "data/members.json")["members"]}
    edition = read(project / "data/edition.json")["countries"]

    files, rows, entities, claims, uses = {}, [], [], [], {}
    codes = sorted(p.stem for p in (project / "data").glob("??.json"))
    for cc in codes:
        m = members.get(cc) or {}
        full = (m.get("zh") or edition[cc][0], m.get("en") or edition[cc][1])
        label = (m.get("short") or full[0], m.get("shortEn") or full[1])
        country, lookup, articles = build_country(cc, project, facts, actions, relation_of, questions, label)
        found = {d["id"]: lookup(attrs[d["attr"]], d.get("role")) for d in dims}
        country["on"] = {k: objs for k, (_, objs) in found.items() if objs}
        row = {"id": cc, "zh": label[0], "en": label[1], "region": m.get("region", "other"), "claims": len(country["claims"]), "facets": {k: f for k, (f, _) in found.items()}}
        if full != label:
            row["full"] = bi(full)
        if edition.get(cc) and edition[cc][2] not in (*label, *full):
            row["native"] = edition[cc][2]
        if m.get("aliases"):
            row["alias"] = m["aliases"]
        rows.append(row)
        for concept in sorted({c for v in country["values"] if not v.get("past") and not v.get("later") for c in v.get("concepts", [])} | {c for d in country["derived"] for c in d.get("is", [])}):
            uses.setdefault(concept, []).append(cc)
        files[f"c/{cc}.json"] = dump(country)
        if articles:
            files[f"a/{cc}.json"] = dump(articles)
        entities += [[cc, e["id"], e["type"], e["zh"], e["en"], e.get("native", "")] for e in country["entities"]]
        claims += [[c["id"], c["zh"], c["en"]] for c in country["claims"]]
    # 联合国会员国里还没有资料的：名字、原因、依据。少写一国、多写一国都不行
    pending = read(project / "data/pending.json")
    lack = [cc for cc in sorted(members) if cc not in codes]
    if sorted(pending["countries"]) != lack:
        sys.exit("data/pending.json 要正好写齐没有资料的会员国。" + "；".join(f"{t}：{'、'.join(sorted(w))}" for t, w in (("没写原因", set(lack) - set(pending["countries"])), ("已经有资料，该删掉", set(pending["countries"]) - set(lack))) if w))
    without = [lack_row(cc, members[cc], pending["countries"][cc]) for cc in lack]
    index = {"asOf": day, "checked": pending["checked"], "kinds": pending["kinds"], "without": without, "regions": [{"id": i, "zh": z, "en": e} for i, z, e in REGIONS], "common": [c for c in COMMON if c == "region" or any(d["id"] == c for d in dims)], "dims": dims, "uses": dict(sorted(uses.items())), "countries": rows}
    details = split_model(model)
    files["index.json"], files["model.json"], files["details.json"] = dump(index), dump(model), dump(details)
    files["search.json"] = dump({"entities": entities, "claims": claims})

    # 自查：每一项分簇都数得出全部国家；人名、党名没有漏出去
    problems, twice = check_groups(rows, dims, {i for i, _, _ in REGIONS}, model)
    problems += [f"{cc} 没有事实表" for cc in codes if not any((f / f"{cc}.json").exists() for f in facts.folders)]
    people = {w for cc in codes for k, e in read(project / f"data/{cc}.json")["entities"].items() if e[0] == "Person" and (cc, k) in PERSON_AS and not PERSON_AS[cc, k] for w in e[1:4] if w}
    for name, text in files.items():
        problems += [f"{name} 里有人名 {w}" for w in people if w in text]
        if PARTY_LEFT.search(text):
            problems.append(f"{name} 里有党名：…{text[max(0, PARTY_LEFT.search(text).start() - 20):][:60]}…")
        if re.search(r"swarm/|[A-Z]:\\\\|polity-atlas-drafts", text):
            problems.append(f"{name} 里有本机路径")
    filled = sum(facts.count.values())
    print(f"按 {day} 有效的条文。本体 {model['version']}：{ontology}；事实：{'，'.join(f'{f} {n} 国' for f, n in facts.count.items())}")
    print(f"{len(codes)} 国，其中 {filled} 国有事实，另有 {len(without)} 个会员国还没有资料；主张 {len(claims)}，机构 {len(entities)}")
    print(f"分簇 {len(dims)} 项，每一项都数得出 {len(rows)} 国；其中 {sum(n > 0 for n in twice.values())} 项里有的国家有几个答案，在几簇里都算")
    for text in warnings:
        print("注意：" + text)
    if problems:
        sys.exit("\n".join(["有问题，没有写文件："] + problems))
    if args.check:
        have = {p.relative_to(out).as_posix(): p for p in out.rglob("*.json")}
        stale = [f"{n} 内容旧了" if n in have else f"{n} 还没有" for n, text in files.items() if n not in have or have[n].read_text(encoding="utf-8") != text] + [f"{n} 多出来了" for n in have if n not in files]
        turned = sorted(d for d in facts.dates if day < d <= today)
        if turned:
            stale.append(f"上次按 {day} 算，那以后有条文开始或停止生效：{'、'.join(turned)}")
        if stale:
            sys.exit("\n".join(["网页数据过期了，跑一次 python -B -X utf8 tools/web_data.py：", *stale[:20], *([f"……一共 {len(stale)} 处"] if len(stale) > 20 else [])]))
        print("网页数据是最新的。")
        return
    for name, text in files.items():
        path = out / name
        path.parent.mkdir(parents=True, exist_ok=True)
        if not path.exists() or path.read_text(encoding="utf-8") != text:
            path.write_text(text, encoding="utf-8", newline="\n")
    for path in out.rglob("*.json"):
        if path.relative_to(out).as_posix() not in files:
            path.unlink()
    import gzip
    size = lambda *names: sum(len(gzip.compress(files[n].encode(), 9)) for n in names) / 1024
    print(f"写好 {len(files)} 个文件：{out}")
    print(f"压缩后：index {size('index.json'):.0f} KB，model {size('model.json'):.0f} KB，合计 {size('index.json', 'model.json'):.0f} KB；search {size('search.json'):.0f} KB；一国最大 {max(size(n) for n in files if n.startswith('c/')):.0f} KB")


if __name__ == "__main__":
    main()
