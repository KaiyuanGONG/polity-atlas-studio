"""给没有手工纸模的国家写文字数据：web/public/paper/auto/<国家>.json，每国一份。只用标准库，可以反复跑。

句子全部由句子模板（data/paper/auto/templates.json）套事实表得出，这里不写任何一国的话。
场景（web/src/paper/auto.ts）要的取值也写在同一份文件的 auto 里，所以事实表改了只要重跑这个程序。
另写一份 levers.json：全部国家（手工画的也在内）的拉杆各属于哪一型。拉杆的说明、两国对比和引导页用。

    python -B -X utf8 tools/paper_auto.py                 生成全部
    python -B -X utf8 tools/paper_auto.py ES IN           只生成这几国
    python -B -X utf8 tools/paper_auto.py --check         不写文件，只检查：句子有没有毛病，网页数据过期没有，模板和本体对不对得上
    python -B -X utf8 tools/paper_auto.py --stat          另外列出每种取值有哪几国，哪几国的机构资料里没有名字
    python -B -X utf8 tools/paper_auto.py --seal          本体改过、模板里的说法也核对过以后，把现在的本体版本和概念名字记进模板

先跑 tools/web_data.py。按哪一天有效的条文算，默认跟网页数据用同一天。

资料没写的不补：条文没写（silent）、交给普通法律（deferred）、还没核实（open）三种情况各有各的句子和零件。
"""
import argparse
import collections
import hashlib
import itertools
import json
import re
import sys
from pathlib import Path

sys.dont_write_bytecode = True
HERE = Path(__file__).resolve().parent.parent
sys.path[:0] = [str(HERE / "tools"), str(HERE)]
import web_data as W  # noqa: E402
from engine.article_refs import CONSTITUTION, LAW_WORD, bare_law, cited, digits, tie  # noqa: E402

OUT = HERE / "web/public/paper/auto"
TEMPLATES, MODEL = HERE / "data/paper/auto/templates.json", HERE / "ontology/model.json"
HAN = re.compile("[\u4e00-\u9fff，。；：、？！「」《》]")
LANGS = ("zh", "en")


def read(path):
    return json.loads(Path(path).read_text(encoding="utf-8"))


def low(text):
    return text[:1].lower() + text[1:]


# ───────── 模板引擎：取值 → 句子 ─────────

OPS = ("only", "sameAs", "is", "in", "exact", "gte", "gt", "lte", "lt")
STATES = {"stated", "deferred", "silent", "excluded", "na", "open", "noClass", "known"}
FIXED = ("state", "legislature", "legislativeProcedure")
ZH_NUM = "零一二三四五六七八九十"
EN_NUM = "zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen twenty".split()
EN_ORD = {2: "half", 3: "third", 4: "quarter", 5: "fifth", 6: "sixth", 7: "seventh", 8: "eighth", 9: "ninth", 10: "tenth"}


def zh_number(n):
    if n <= 10:
        return ZH_NUM[n]
    if n < 20:
        return "十" + ZH_NUM[n - 10]
    return ZH_NUM[n // 10] + "十" + (ZH_NUM[n % 10] if n % 10 else "")


class Sentences:
    """一国的事实表 + 句子模板。role 是角色 → 对象编号；lead 是领导政府的那个角色。"""

    def __init__(self, T, model, facts, derived, live):
        self.T = T
        self.parent = {c["id"]: c["parent"] for c in model["concepts"]}
        self.A = {a["id"]: a for a in model["attributes"]}
        self.F = [v for v in facts["values"] if live(v)]
        self.D = derived or []
        self.o = {o["id"]: o for o in facts["objects"]}
        self.role, self.miss, self.unknown = {}, [], set()
        roles = collections.defaultdict(list)
        for v in self.F:
            if v["attr"] == "officeRole" and v["state"] == "stated":
                roles[v["obj"]].append(v["value"])
        for name, x in T["roles"].items():
            for f in x["find"]:
                for o in self.o.values():
                    if f["class"] == "post" or o["class"] != f["class"]:
                        continue
                    if "officeRole" in f and not any(self.isa(z, f["officeRole"]) for z in roles[o["id"]]):
                        continue
                    self.role.setdefault(name, o["id"])
        self.merged = "headOfGovernment" in self.role and self.role.get("headOfState") == self.role["headOfGovernment"]
        self.lead = "headOfGovernment" if "headOfGovernment" in self.role else "headOfState"
        self.fixed = {c: next((o["id"] for o in self.o.values() if o["class"] == c), None) for c in FIXED}

    # ── 取值 ──
    def isa(self, c, anc):
        while c:
            if c == anc:
                return True
            c = self.parent.get(c)
        return False

    def groups(self, chamber):
        return [o["id"] for o in self.o.values() if o["class"] == "seatGroup" and o.get("partOf") == self.role.get(chamber)]

    def objs(self, role, attr):
        if role == "lead":
            role = self.lead
        if self.A[attr]["of"] in FIXED:
            return [self.fixed[self.A[attr]["of"]]]
        if role == "voters":
            return [x for r in self.T["roles"]["voters"]["from"]["votingAge"] for x in [self.role.get(r), *self.groups(r)]]
        return [self.role.get(role, role if role in self.o else None)]

    def raw(self, i, attr):
        """[(状态, 取值, 依据, 说明)]"""
        got = [(v["state"], v["value"], v.get("basis", "law"), v.get("note")) for v in self.F if v["obj"] == i and v["attr"] == attr]
        if got:
            return got
        d = next((d for d in self.D if d["obj"] == i and d["attr"] == attr), None)
        if not d:
            return []
        if d["status"] != "derived":
            return [({"unknown": "open", "noClass": "noClass", "notApplicable": "na"}[d["status"]], None, "law", None)]
        custom = d.get("practiceUsed", [])
        kinds = {v.get("basis") for k in custom for v in self.F if v["obj"] + "." + v["attr"] == k}
        basis = "practice" if "practice" in kinds else "judgment" if "judgment" in kinds else "law"
        if basis != "law" and set(d.get("used", [])) - set(custom):
            basis = "part:" + basis
        return [("stated", x, basis, None) for x in (d["is"] if isinstance(d["is"], list) else [d["is"]])]

    def get(self, role, attr):
        if attr in ("appointer", "elector", "dismisser", "otherOffice"):
            x = self.who(role, attr)
            return [("known" if x else "open", x, "law", None)]
        for i in self.objs(role, attr):
            got = self.raw(i, attr)
            if got:
                return got
            if role in ("firstChamber", "secondChamber"):
                gs = self.groups(role)
                vote = [k for k in gs if self.isa(self.val(k, "selectionRoute"), "voteByElectorate")]
                g = [self.raw(k, attr)[0] for k in vote or gs if self.raw(k, attr)]
                g = [x for x in g if x[0] == "stated"]
                if g and all(x[1] == g[0][1] for x in g):
                    return [g[0]]
        return [("open", None, "law", None)]

    def val(self, obj, attr):
        return next((v["value"] for v in self.F if v["obj"] == obj and v["attr"] == attr and v["state"] == "stated"), None)

    def who(self, role, what):
        i = role if role in self.o and role not in self.T["roles"] else self.role.get(self.lead if role == "lead" else role)
        if what == "appointer":
            x = next((v["value"] for v in self.F if v["obj"] == i and v["attr"] == "appointer" and v["state"] == "stated"), None)
            return x if x in self.o else None
        if what == "elector" and any(v[1] == "electoralAssemblyVote" for v in self.raw(i, "selectionRoute")):
            return next((o["id"] for o in self.o.values() if o["class"] == "electoralAssembly"), None)
        return None

    def ok(self, c, me=None):
        if c is None:
            return True
        if isinstance(c, list):
            return all(self.ok(x, me) for x in c)
        if "all" in c:
            return all(self.ok(x, me) for x in c["all"])
        if "any" in c:
            return any(self.ok(x, me) for x in c["any"])
        if "not" in c:
            return not self.ok(c["not"], me)
        if "onlyOne" in c:
            return sum(o["class"] == c["onlyOne"] for o in self.o.values()) == 1
        role = me if c["role"] == "self" else c["role"]
        op = next(k for k in OPS if k in c)
        want = c[op]
        if op == "sameAs":
            return [g[:2] for g in self.get(role, c["attr"])] == [g[:2] for g in self.get(role, want)]
        if op == "only":
            return all(g[0] == "stated" and g[1] in want for g in self.get(role, c["attr"]))
        for state, v, *_ in self.get(role, c["attr"]):
            for w in want if op == "in" else [want]:
                if isinstance(w, str) and w in STATES:
                    if state == w:
                        return True
                elif state != "stated":
                    continue
                elif op in ("is", "in") and isinstance(w, str) and isinstance(v, str):
                    if self.isa(v, w):
                        return True
                elif op in ("is", "exact") and v == w and type(v) is type(w):
                    return True
                elif op == "gte" and not isinstance(v, str) and (v.get("max", v.get("min")) if isinstance(v, dict) else v) >= w:
                    return True
        return False

    # ── 名字和空位 ──
    def nm(self, i, l):
        o = self.o.get(i)
        if not o:
            return None
        n = re.sub(r"\s*（[^（）]*）\s*$|\s+\([^()]*\)\s*$", "", o[l])
        if o["class"] == "office":
            n = re.sub(r"^共和国(?=.)", "", n) if l == "zh" else re.sub(r" of the Republic$", "", n)
        return n

    def two(self, i):
        return (self.nm(i, "zh"), self.nm(i, "en"))

    def slot(self, l, k, extra):
        if k in extra:
            return extra[k][l == "en"]
        r = self.lead if k == "lead" else next((r for r, x in self.T["roles"].items() if x.get("slot") == k), None)
        if r:
            label = self.T["roles"][r]["label"]
            return self.nm(self.role.get(r), l) or (label[0] if l == "zh" else low(label[1]))
        self.miss.append(k)
        return "〔缺 " + k + "〕"

    def the(self, n):
        if n[:4] == "The ":
            return "the " + n[4:]
        return n if " and the " in n or n in self.T["english"]["bare"] or re.match(r"(the|a|an) ", n, re.I) else "the " + n

    def fill(self, pair, l, **extra):
        def one(m):
            k = m[1]
            if k[:4] == "the ":
                return self.the(self.slot(l, k[4:], extra))
            if k[:4] == "The ":
                x = self.the(self.slot(l, k[4:], extra))
                return x[0].upper() + x[1:]
            if k[0].isupper():
                x = self.slot(l, low(k), extra)
                return x[0].upper() + x[1:]
            x = str(self.slot(l, k, extra))
            return "the " + x[4:] if l == "en" and x[:4] == "The " and m.start() > 0 else x
        t = pair[l == "en"]
        for _ in range(3):
            t = re.sub(r"\{([^{}]+)\}", one, t)
        return re.sub(r" +(?=[，。；、]|$)", "", t) if l == "zh" else t

    def need(self, v, l):
        """多数的写法：{"num":2,"den":3,"of":"allSeats"} → 全体议员的至少三分之二"""
        F, en = self.T["fraction"], l == "en"
        if not v.get("den"):
            return F["fixed"][l].replace("{num}", str(v["num"]))
        a, b = v["num"], v["den"]
        if b == 100:
            fr = f"{a}%" if en else f" {a}% "
        elif b > 20 or (en and b not in EN_ORD):
            fr = f"{a}/{b}" if en else f" {a}/{b} "
        elif en:
            fr = f"{'a' if a == 1 else EN_NUM[a]}{' ' if a == 1 else '-'}{EN_ORD[b]}{'s' if a > 1 else ''}"
        else:
            fr = f"{zh_number(b)}分之{zh_number(a)}"
        k = "half" if v.get("more") and a * 2 == b else "more" if v.get("more") else "atLeast"
        base = F["base"].get(v.get("of"))
        return (F[k][l] if base else F["noBase"][k][en]).replace("{base}", base[en] if base else "").replace("{f}", fr)

    def needs(self, v):
        return (self.need(v, "zh"), self.need(v, "en"))

    def join(self, xs, l, how):
        a, b = self.T["join"][l][how]
        return xs[0] if len(xs) == 1 else a.join(xs[:-1]) + b + xs[-1]

    def mark(self, t, basis, form, l, attr=None):
        """惯例、判决的取值加上说明"""
        B = self.T["basis"]
        form = "tag" if form == "part" else form
        if basis == "law" or attr in B["noPrefix"]:
            return t
        if basis[:5] == "part:":
            return B["derived"][basis[5:]][form][l == "en"].replace("{s}", t)
        bare = l == "en" and any(t.startswith(x) for x in self.T["english"]["bare"] if x.lower() != "parliament")
        return B[basis][form][l == "en"].replace("{s}", t if l == "zh" or bare or form == "tag" else low(t))

    def base(self, rid, obj=None):
        i, label = obj or self.role.get(rid), self.T["roles"][rid]["label"]
        extra = {"name": self.two(i) if i in self.o else (label[0], low(label[1]))}
        for w in ("elector", "appointer", "dismisser", "otherOffice"):
            x = self.who(obj or rid, w)
            if x:
                extra[w] = self.two(x)
        return extra

    # ── 一条属性 → 句子 ──
    def say(self, rid, attr, form, l, obj=None, many=False, indirect=False, name=None, only=None):
        """返回 [(状态, 句子, 依据)]。form：fact 整句，tag 名签，part 席位组里的一段；only 只要这几个取值"""
        E = self.T["roles"][rid]["attrs"].get(attr)
        if not E:
            return []
        extra = self.base(rid, obj)
        if name:
            extra["name"] = name
        out, lists = [], {}
        for state, v, basis, note in self.raw(obj, attr) if obj else self.get(rid, attr):
            if only and state == "stated" and v not in only:
                continue
            x2 = dict(extra)
            x2["note"] = (note["zh"].rstrip("。"), note["en"].rstrip(".")) if note else ("〔资料里的说明〕", "[note]")
            if state != "stated":
                x = E["s"].get(state)
                if x and x["show"] and x.get(form):
                    out.append((state if not x.get("own") else "stated", self.fill(x[form], l, **x2), basis))
                continue
            if "num" in E:
                n, k = E["num"], "n"
                if isinstance(v, dict):
                    k = "noCap" if v.get("min") == 0 and "max" not in v else "upTo" if v.get("min") == 0 and "upTo" in n else "range" if "max" in v else "min"
                    if k not in n:
                        self.miss.append(f"{rid}.{attr} 的 {k}")
                        continue
                    x2.update({a: (str(c),) * 2 for a, c in v.items()})
                else:
                    k = "one" if v == 1 and "one" in n else "two" if v == 2 and "two" in n else "n"
                    x2["n"] = (str(v),) * 2
                    if attr == "seatsPerDistrict" and obj and v > 1 and self.val(obj, "seatCount") == v:
                        k = "all"
                    if attr == "seatsPerDistrict" and indirect:
                        k = "indirect"
                    if attr == "chamberCount" and v == 1 and self.slot(l, "house", {}) in ("议会", "Parliament"):
                        k = "oneSame"
                t = n[k].get("plain" if form == "fact" and basis in ("practice", "judgment") and "plain" in n[k] else form)
                if t:
                    out.append(("stated", self.mark(self.fill(t, l, **x2), basis, form, l, attr), basis))
            elif "frac" in E:
                out.append(("stated", self.mark(self.fill(E["frac"][form], l, need=self.needs(v), **x2), basis, form, l, attr), basis))
            else:
                x = E["v"].get(v)
                if x is None:  # 本体后来加的概念，模板里还没有
                    self.unknown.add((rid, attr, v))
                    continue
                w, with_form = x.get("with"), "with" + form.capitalize()
                if form == "part" and many and "partMany" in x:
                    t = x["partMany"]
                elif w and w in extra and with_form in x:
                    t = x[with_form]
                elif form == "tag" and "tag" in x:
                    t = x["tag"]
                elif "item" in x and form != "tag" and form not in x:
                    lists.setdefault(basis, []).append(self.fill(x["item"], l, **x2))
                    continue
                else:
                    t = x.get(form)
                if form == "fact" and basis in ("practice", "judgment") and "plain" in x:
                    t = x["withPlain"] if w and w in extra and "withPlain" in x else x["plain"]
                if t:
                    b = "law" if v in self.T["basis"]["noPrefixConcepts"] else basis
                    out.append(("stated", self.mark(self.fill(t, l, **x2), b, form, l, attr), basis))
        order = ("law", "practice", "judgment")
        for k, (b, xs) in enumerate(sorted(lists.items(), key=lambda e: order.index(e[0].replace("part:", "")))):
            frame = E["framePlain"] if b in ("practice", "judgment") and "framePlain" in E else E["frame"]
            text = self.fill(frame, l, list=[self.join(xs, l, "and" if attr == "oversightBodies" else "or")] * 2, **extra)
            out.insert(k, ("stated", self.mark(text, b, form, l, attr), b))
        return out

    def line(self, obj, l, rid="seatGroup"):
        """一组席位写成一行"""
        parts, rest = [], {}
        per = self.val(obj, "seatsPerDistrict")
        many = isinstance(per, dict) or (per or 1) > 1
        indirect = any(self.isa(self.val(obj, "selectionRoute"), x) for x in ("bodyVote", "delegatedByUnits"))
        chamber = next((r for r in ("firstChamber", "secondChamber") if self.o[obj].get("partOf") == self.role.get(r)), "firstChamber")
        for a in self.T["roles"][rid]["line"]:
            if a in self.T["seatOmit"]["attrs"] and self.val(obj, a) is not None and self.get("voters" if a == "votingAge" else chamber, a)[0][1] == self.val(obj, a):
                continue
            for state, t, _ in self.say(rid, a, "part", l, obj, many, indirect) if self.raw(obj, a) else []:
                if state == "stated":
                    parts.append(t)
                else:
                    rest.setdefault(state, []).append(self.T["roles"][rid]["attrs"][a]["noun"][l == "en"])
        for state in ("silent", "deferred", "excluded", "open"):
            if state in rest and state in self.T["seatStates"]:
                parts.append(self.T["seatStates"][state][l == "en"].replace("{list}", ("、" if l == "zh" else ", ").join(rest[state])))
        if not parts:
            return ""
        return self.o[obj][l] + ("：" if l == "zh" else ": ") + self.T["join"][l]["line"].join(parts) + ("。" if l == "zh" else ".")

    def total(self, rid):
        """一院一共几席。没有写明合计的，各组都写明了就相加"""
        w = self.val(self.role.get(rid), "seatCount")
        if isinstance(w, int):
            return w
        n = [self.val(g, "seatCount") for g in self.groups(rid)]
        return sum(n) if n and all(isinstance(x, int) for x in n) else None

    # ── 六章：返回 [((中文, 英文), [(对象或角色, 属性)])] ──
    def dropped(self, role, attr):
        return any(d["role"] == role and d["attr"] == attr and self.ok(d["when"]) for d in self.T["drop"]["rules"])

    def basis(self, role, attr):
        return {g[2] for g in self.get(role, attr) if g[0] == "stated"}

    def same(self, attr):
        if attr not in self.T["sameChamber"]["attrs"] or "secondChamber" not in self.role:
            return False
        a, b = ([x[:3] for x in self.get(r, attr)] for r in ("firstChamber", "secondChamber"))
        return a[0][0] == "stated" and a == b and not any(x[1] in ("byFirstChamber", "bySecondChamber") for x in a)

    def says(self, *args, **kw):
        """同一条属性两种语言一起写：[(状态, (中文, 英文))]"""
        a, b = (self.say(*args[:3], l, *args[3:], **kw) for l in LANGS)
        return [(x[0], (x[1], y[1])) for x, y in zip(a, b)]

    def chapter(self, ch):
        out, done, opens = [], set(), {"deferred": [], "open": []}
        for role, attr in self.T["chapters"][ch]:
            if attr == "*":
                if role == "amendment":
                    for o in self.o.values():
                        if o["class"] != "amendmentRoute":
                            continue
                        at = [(o["id"], a) for a in ("amendmentMajority", "amendmentReferendum") if self.raw(o["id"], a)]
                        q = [t for i, a in at for _, t in self.says("amendment", a, "fact", i)]
                        if q:
                            name = self.two(o["id"])
                            out.append(((re.sub(r"[：:]\s*", "，", name[0]) + "：" + "".join(x[0] for x in q),
                                         re.sub(r"[：:]\s*", ", ", name[1]) + ": " + " ".join(x[1] for x in q)), at))
                elif role == "seatGroup":
                    for c in ("firstChamber", "secondChamber"):
                        for g in self.groups(c):
                            pair = (self.line(g, "zh"), self.line(g, "en"))
                            if all(pair):
                                out.append((pair, [(g, a) for a in self.T["roles"]["seatGroup"]["line"]]))
                continue
            if (role, attr) in done or role not in ("voters", "state", "topCourt") and role not in self.role or role == "headOfGovernment" and self.merged:
                continue
            if role != "voters" and self.dropped(role, attr):
                continue
            pair = self.pair(role, attr, done)
            if pair:
                p, me, cover, kinds = pair
                extra = self.base(me) if me else {}
                for k, a in (("term", "termYears"), ("row", "maxConsecutiveTerms"), ("total", "maxTotalTerms")):
                    v = self.get(me, a)[0][1] if me else None
                    if v is not None:
                        extra[k] = (str(v.get("min")) if isinstance(v, dict) else str(v),) * 2
                r = self.get("headOfState", "repassageMajority")[0]
                if r[0] == "stated":
                    extra["repass"] = self.needs(r[1])
                b = next(iter(kinds), "law")
                form = p.get("plain", p["fact"]) if b != "law" else p["fact"]
                out.append((tuple(self.mark(self.fill(form, l, **extra), b, "fact", l) for l in LANGS), list(cover)))
                done |= set(cover)
                continue
            if self.same(attr) and role in ("firstChamber", "secondChamber"):
                if role == "firstChamber":
                    out += [(t, [(role, attr), ("secondChamber", attr)]) for _, t in self.says(role, attr, "fact", name=self.T["sameChamber"]["name"])]
                continue
            for state, t in self.says(role, attr, "fact"):
                if state in opens:
                    topic = self.T["roles"][role]["attrs"][attr]["topic"]
                    opens[state].append((tuple(self.fill(topic, l, **self.base(role)) for l in LANGS), t, (role, attr)))
                else:
                    out.append((t, [(role, attr)]))
        for k, L in opens.items():
            if len(L) == 1:
                out.append((L[0][1], [L[0][2]]))
            elif L:
                G = self.T["groupLine"]
                out.append((tuple(G[k][n].replace("{list}", G[("zhJoin", "enJoin")[n]].join(o[0][n] for o in L)) for n in (0, 1)), [o[2] for o in L]))
        return out

    def pair(self, role, attr, done):
        """两三条属性合成一句的写法"""
        for p in self.T["pairs"]:
            both = ["headOfState", "headOfGovernment"] if any(c[0] == "self" for c in p["covers"]) else [None]
            me = next((m for m in both if (m == role or m is None) and (m or role) in self.role and self.ok(p["when"], m)), "no")
            cover = [(me if r == "self" else r, a) for r, a in p["covers"]]
            if me == "no" or (role, attr) not in cover or done & set(cover):
                continue
            kinds = set().union(*[self.basis(*c) for c in cover if self.A[c[1]]["tier"] != "front"])
            if len(kinds) <= 1:
                return p, me, cover, kinds
        return None

    # ── 关系线：[{from, to, verb, me, attr}]，两头是对象编号或 voters ──
    def lines(self):
        rows = []
        for x in self.T["lines"]["list"]:
            me, attr = x["when"]["role"], x["when"]["attr"]
            if me == "headOfGovernment" and self.merged or not self.ok(x["when"]) or me in ("judges", "seatGroup") or self.dropped(me, attr):
                continue
            if "fromClass" in x and self.o.get(self.role.get(x["from"]), {}).get("class") != x["fromClass"]:
                continue
            ends = [self.who(me, e[1:-1]) if e[0] == "{" else "voters" if e == "voters" else self.role.get(e) for e in (x["from"], x["to"])]
            if None in ends or ends[0] == ends[1]:
                continue
            want = x["when"].get("is") or x["when"].get("exact")
            basis = next((g[2] for g in self.get(me, attr) if g[0] == "stated" and isinstance(g[1], str) and isinstance(want, str) and self.isa(g[1], want)), "law")
            two = "verbTwo" in x and "secondChamber" in self.role and not (attr == "selectionRoute" and self.who(me, "elector"))
            verb = x["verbTwo" if two else "verb"]
            rows.append({"from": ends[0], "to": ends[1], "verb": tuple(self.mark(verb[n], basis, "part", LANGS[n], attr) for n in (0, 1)), "me": me, "attr": attr, "want": want})
        out = []
        for a in rows:
            finer = any(b["from"] == a["from"] and b["to"] == a["to"] and b["attr"] == a["attr"] and b["want"] != a["want"]
                        and isinstance(b["want"], str) and isinstance(a["want"], str) and self.isa(b["want"], a["want"]) for b in rows)
            if not finer and not any((a["from"], a["to"], a["verb"]) == (b["from"], b["to"], b["verb"]) for b in out):
                out.append(a)
        return out

    # ── 拉杆 ──
    def text(self, x, l, kind):
        if isinstance(x, list) and isinstance(x[0], dict):
            x = next(y["say"] for y in x if self.ok(y.get("if")))
        if isinstance(x, dict):
            r, a, f = x["use"]
            return ("" if l == "zh" else " ").join(t for _, t, _ in self.say(self.lead if r == "lead" else r, a, f, l))
        extra = self.base(self.lead)
        m = self.val(self.role.get("government"), "noConfidenceMajority")
        if m:
            extra["nc"] = self.needs(m)
        t = self.val(self.role.get(self.lead), "termYears")
        if t is not None:
            extra["term"] = (str(t),) * 2
        note = next((v[3] for v in (self.get("lead", "selectionRoute") if kind == "up" else self.get("government", "noConfidenceEffect")) if v[3]), None)
        extra["note"] = (note["zh"].rstrip("。"), note["en"].rstrip(".")) if note else ("〔资料里的说明〕", "[note]")
        return self.fill(x, l, **extra)

    def texts(self, x, kind):
        return tuple(self.text(x, l, kind) for l in LANGS)

    def attrs(self, c):
        """条件里成立的 (角色, 属性)"""
        if isinstance(c, list):
            return [a for x in c for a in self.attrs(x)]
        if not c:
            return []
        if "role" in c:
            return [(c["role"], c["attr"])] if self.ok(c) else []
        return [a for v in c.values() if isinstance(v, (dict, list)) for a in self.attrs(v)]

    def typed(self, kind):
        """拉杆的这一半属于哪一型：上任或离任"""
        return next(x for x in self.T["lever"][kind] if self.ok(x["when"]))

    def office(self, role):
        """职位的名称，去掉后面的说明：Federal Council, acting collectively… → Federal Council"""
        label = self.T["roles"][role]["label"]
        return tuple(re.sub(r", acting .*$", "", self.nm(self.role.get(role), l) or label[l == "en"]) for l in LANGS)

    def leads(self):
        """领导政府的是哪个职务，和国家元首是不是同一个"""
        pair = next(y["say"] for y in self.T["lever"]["who"] if self.ok(y.get("if")))
        if "{head}" in pair[0] and self.office("headOfState")[0] == self.T["roles"]["headOfState"]["label"][0]:
            pair = self.T["lever"]["whoPlain"]
        return tuple(self.fill(pair, l, lead=self.office(self.lead)) for l in LANGS)

    def rule(self, kind):
        """定下这一型的那几条规则，照条文说的写成句子。表决有几种后果的，只写定型的那种和针对个别部长的。
        表决换不掉领导政府的人的，再说一句谁能让这个人提前离任"""
        x, got = self.typed(kind), []
        for role, attr in self.play(kind)["used"] + self.also(kind):
            for only in ({x["id"]}, {"ministerLeaves"}) if attr == "noConfidenceEffect" else (None,):
                got += [t for _, t in self.says(self.lead if role == "lead" else role, attr, "fact", only=only) if t not in got]
        return ("".join(t[0] for t in got), " ".join(t[1] for t in got))

    def also(self, kind):
        return [tuple(a.split(".")) for a in self.typed(kind).get("also", [])]

    def brief(self, kind):
        """对比页用的半句：“政府首相要先经议会表决同意，再由国王任命”。前面接国名，后面接标点。按惯例的写明按惯例"""
        x = self.typed(kind)
        say = x["brief"] if isinstance(x["brief"][0], str) else next(y["say"] for y in x["brief"] if self.ok(y.get("if")))
        used = [(a, g) for r, a in self.attrs(x["when"]) if a != "appointer" for g in self.get(r, a) if kind == "up" or a != "noConfidenceEffect" or g[1] == x["id"]]
        front = next((g[2] for a, g in used if g[2] in self.T["basis"] and (kind == "down" or a == "selectionRoute")), None)
        middle = next((g[2] for a, g in used if g[2] in self.T["basis"]), None)
        word = lambda k, l: self.T["basis"][k]["fact"][l == "en"].split("，" if l == "zh" else ",")[0]
        extra = {**self.base(self.lead), "lead": self.office(self.lead), "custom": (word(middle, "zh"), " " + low(word(middle, "en"))) if middle and not front else ("", "")}
        zh, en = (self.fill(say, l, **extra) for l in LANGS)
        if front and kind == "up":
            lead = extra["lead"][0]
            zh, en = lead + word(front, "zh") + zh[len(lead):], f"{low(word(front, 'en'))}, {en}"
        elif front:
            zh, en = f"{word(front, 'zh')}，{zh}", f"{low(word(front, 'en'))}, {en}"
        return zh, en

    def play(self, kind):
        x = self.typed(kind)
        steps = [{"id": p["id"], "at": p["at"], "t": self.texts(p["say"], kind)} for p in x["steps"] if self.ok(p.get("if"))]
        steps = [p for p in steps if all(p["t"])]
        jam = next((j for j in x["jam"] if self.ok(j.get("if"))), None)
        used = [a for a in self.attrs(x["when"]) if a[1] != "appointer"]
        end = self.texts(x["end"], kind)
        kinds = {g[2].replace("part:", "") for r, a in used for g in self.get(r, a)}
        for k in ("practice", "judgment"):
            if k in kinds:
                extra = self.T["basis"]["lever"][k]
                end = (end[0] + extra[0], end[1] + " " + extra[1])
        return {"id": x["id"], "title": self.texts(x["title"], kind), "steps": steps, "end": end, "used": used,
                "jam": jam and {"at": jam["at"], "why": self.texts(jam["why"], kind), "fix": self.texts(jam["fix"], kind) if jam["fix"] else None,
                                "used": [("lead" if a in ("winningFormula", "maxRounds", "selectionRoute", "appointerDiscretion") else "government", a) for a in jam["basis"].split() if a in self.A]},
                "noJam": self.texts(x["noJam"], kind) if x.get("noJam") and not jam else None}


# ───────── 条文 ─────────

MONTHS = "January February March April May June July August September October November December".split()


def checked(day):
    m = re.fullmatch(r"(\d{4})-(\d\d)-(\d\d)", day or "")
    if not m:
        return {"zh": "核对日期没有记下来", "en": "date checked not recorded"}
    y, mo, d = map(int, m.groups())
    return {"zh": f"核对于 {y} 年 {mo} 月 {d} 日", "en": f"checked {d} {MONTHS[mo - 1]} {y}"}


def from_han(text):
    """一百二十一 → 121"""
    total = here = 0
    for c in text:
        if c in "百十":
            total, here = total + (here or 1) * (100 if c == "百" else 10), 0
        else:
            here = "〇一二三四五六七八九".index(c) if c in "〇一二三四五六七八九" else here
    return total + here


def to_han(n):
    """121 → 一百二十一"""
    d = "零一二三四五六七八九"
    if n < 100:
        return zh_number(n)
    rest = n % 100
    return d[n // 100] + "百" + ("" if not rest else "零" + d[rest] if rest < 10 else d[rest // 10] + "十" + (d[rest % 10] if rest % 10 else ""))


HAN_NUM = "〇零一二三四五六七八九十百"


def arabic(text):
    """汉字数字 → 0–9"""
    return re.sub(rf"[{HAN_NUM}]+", lambda q: str(from_han(q[0])), text or "")


def plain(no):
    """第十四条、第 14 条、第14条 → 14条。只用来比是不是同一条"""
    return re.sub(rf"[{HAN_NUM}]+", lambda m: str(from_han(m[0])), no).replace("第", "").replace(" ", "").replace("点", ".")


def number_en(no, num, kind="Article"):
    """第二十八至三十条、28–30 → Articles 28–30"""
    t = arabic(no).replace(" ", "")
    m = re.fullmatch(r"(?:主文|决定部分)(?:第(\d+)点)?第(\d+)项", t)
    if m:
        return "Operative part, " + (f"point {m[1]}, " if m[1] else "") + f"item {m[2]}"
    m = re.fullmatch(r"第(.+?)号法律第(.+)条", t)
    if m:
        return f"Law {m[1]}, {number_en(f'第{m[2]}条', m[2])}"
    m = re.fullmatch(r"附表(\d+)(?:第(\d+)(条|式))?", t)
    if m:
        return f"Schedule {m[1]}" + (f", {kind.lower() if m[3] == '条' else 'form'} {m[2]}" if m[2] else "")
    m = re.fullmatch(r"第([\d.]+)([章点])", t)
    if m:
        return f"{'Chapter' if m[2] == '章' else 'Point'} {m[1]}"
    if t.endswith("号决定"):
        return f"Decision {num}"
    m = re.fullmatch(r"第(\d+)条(?:第(\d+)款)?", t)
    if m and re.fullmatch(rf"{m[1]}(?:[.(-].*)?", str(num)) and not (m[2] and str(num) != m[1]):   # 款号写在后面，不写进条号
        return f"{kind} {m[1]}" + (f", paragraph {m[2]}" if m[2] else "")
    if str(num).startswith("WP "):
        return "Writ Petition " + num[3:]
    num = re.sub(r"\s*[、，]\s*", ", ", str(num)).strip()
    text = re.sub(r"[〇一二三四五六七八九十百]+(?=[条、至段]|$)", lambda m: str(from_han(m[0])), no)
    many = "、".join(re.findall(r"(\d+(?:[、至]\d+)*)条", text))
    if len(re.findall(r"\d+", many)) > 1 and len(re.findall(r"\d+", re.sub(r"\(\d+\)", "", num))) < 2:
        num = many.replace("、", ", ").replace("至", "–")
    m = re.fullmatch(r"([IVXLC]+)-(\d+)", num)
    if m:
        return f"Article {m[1]}, Section {m[2]}"
    m = re.fullmatch(r"(\d+):(\d+(?:–\d+)?)", num)
    if m:
        return f"Chapter {m[1]}, Article{'s' if '–' in m[2] else ''} {m[2]}"
    kind = "Section" if re.search(r"节$", no) else "Paragraph" if re.search(r"[款段]$", no) and "条" not in no else "Item" if re.search(r"项$", no) and "条" not in no else kind
    m, own = re.search(r"(\d+)([条段])(?:之(\d+))?", text.replace(" ", "")), re.match(r"\[|[A-Z](?=\d)", num)
    if m and own and own[0] not in no:   # K3、[240] 这类是条文库自己加的记号，照条号重写
        return f"{kind if m[2] == '条' else 'Paragraph'} {m[1]}" + (f"-{m[3]}" if m[3] else "")
    if HAN.search(num) or not num or num == "0":
        m = re.search(r"\d+[A-Za-z]?", re.sub(rf"[{HAN_NUM}]+", lambda q: str(from_han(q[0])), no))
        num = m[0] if m else ""
    if not num:
        return "Preamble" if re.search("前言|序言", no) else "Introduction" if "引言" in no else "Passage cited"
    if re.match(r"[A-Za-z§]", num) and not re.match(r"[IVXLC]+\b", num):
        return num
    return f"{kind}{'s' if re.search('[–,]', num) or '-' in num and re.search('[至、]', no) else ''} {num}"


# 各种文字里“条”的写法。写在数字前面的、写在数字后面的
MARK = ("arts?|articles?|artículos?|artigos?|artikel|article|čl|članak|član|člen|член|члан|чл|статья|статьи|ст|neni|nenet|madde|md|pasal|ibara|المادتان|المادة|مادة|الفصل|"
        "άρθρον|άρθρο|άρθρα|มาตรา|មាត្រា|धारा|סעיף|sections?|secs?|ss?|clauses?|cl|§+")
AFTER = r"cikk|modda|člen|straipsnis|pants|gr|§+"
BASE = r"(?:LO?\. ?)?\d++(?:[A-Za-zа-яא-ת]{1,2}(?![A-Za-zа-яא-ת])| (?:bis|ter|quater)\b)?(?:-(?:\d++|[A-Za-z]\b)|/\d++)?(?:\.(?:\d++(?:[a-z](?![a-z]))?|[IVX]++\b|[a-z]\b))*+(?!°)"
ONE = rf"{BASE}(?:\([\dA-Za-z]+\))*"
MANY = {k: re.compile(rf"{ONE}(?:(?:, |–|-){k}{ONE}|(?:, |–)\([\dA-Za-z]+\)(?:\([\dA-Za-z]+\))*)*") for k in ("", "(?:§ ?)?")}
PARA = r"paragraphs?|paras?|par|παρ|часть|ч|ал|alin|al|Abs|c|stk|odst|ods|ust|st|став|lid|ayat|bek|momentti|mom|n\.?º|n|fk|فقرة|الفقرة|วรรค|§"
ITEM = r"points?|point|пункт|п|т|pkt|num|N°|inc|Nr|fr|frac|lit|písm|letra|στοιχ|bod|Bst|bokstav|onder|huruf|angka|ap|base|pont|البند"
ORDINAL = {"eerste": 1, "tweede": 2, "derde": 3, "vierde": 4, "vijfde": 5, "zesde": 6}
SPELLED = {"المادة الأولى": 1, "المادة الثانية": 2, "المادة السادسة عشرة": 16, "المادة السابعة عشرة": 17, "الفصل الثاني": 2, "الفصل الرابع": 4, "الفصل الخامس والخمسون": 55, "الفصل الثّامن والثّمانون": 88,
           "الفصل السادس والتسعون": 96, "الفصل المائة وثلاثة عشر": 113, "الفصل المائة وتسعة عشر": 119, "الفصل المائة وأربعة وثلاثون": 134}
NTH = {"أولاً": 1, "ثانياً": 2, "ثالثاً": 3, "رابعاً": 4, "خامساً": 5, "سادساً": 6, "سابعاً": 7, "ثامناً": 8, "تاسعاً": 9, "วรรคหนึ่ง": 1, "วรรคสอง": 2, "วรรคสาม": 3, "วรรคสี่": 4, "วรรคห้า": 5}
SCHEDULE = {"First": 1, "Second": 2, "Third": 3, "Fourth": 4, "Fifth": 5}


def locate(text):
    """条文出处 → (前面写的法名, 哪一种条号, 条号, 几条吗, 后面的款项)。认不出条号就返回 None"""
    t = digits(text.strip())
    m = re.fullmatch(rf"(.*?)第\s*([{HAN_NUM}]+|[\dA-Za-z.–-]+)((?:[、至–](?:[{HAN_NUM}]+|\d+))*)\s*条(?:之([{HAN_NUM}]+|\d+))?(.*)", t)
    if m:
        more = arabic(m[3]).replace("、", ", ").replace("至", "–")
        return m[1].strip("《》，, "), "", arabic(m[2]) + more + (f"-{arabic(m[4])}" if m[4] else ""), bool(m[3]), m[5]
    if re.match("序言|前言", t) or re.fullmatch(r"Pre[aá]mb\w+|Préambule", t):
        return "", "preamble", "", False, ""
    if HAN.search(t):
        return None
    m = re.fullmatch(r"(.*?)(\d+) kap\. (\d+(?:[–-]\d+)?) ?§+(.*)", t)
    if m:
        return m[1].strip(" ,"), "chapter", f"{m[2]}:{m[3].replace('-', '–')}", False, m[4]
    m = re.fullmatch(r"(.*?)\bArt\. ([IVXLC]+(?:-[A-D])?),? Sec\. (\d+)(.*)", t)
    if m:
        return m[1].strip(" ,"), "section", f"{m[2]}-{m[3]}", False, m[4]
    m = re.fullmatch(r"(?:Член|Član) ([IVX]+)(?:\.(\d+))?(.*)", t)
    if m:
        return "", "roman", m[1] + (f".{m[2]}" if m[2] else ""), False, m[3]
    m = re.fullmatch(r"([IVXLC]+|[A-Z]\)?)\.? cikk(.*)", t)
    if m:
        return "", "", m[1], False, m[2]
    m = re.fullmatch(r"(?:Amandman|Амандман) ([IVXL]+)(.*)", t)
    if m:
        return "", "amendment", m[1], False, m[2]
    if t in SPELLED:
        return "", "", str(SPELLED[t]), False, ""
    m = re.fullmatch(r"(?:(First|Second|Third|Fourth|Fifth) Sch(?:edule|\.)|Schedule (\d+)),? para\. (\d+)(.*)", t)
    if m:
        return "", "schedule", f"{m[2] or SCHEDULE[m[1]]}:{m[3]}", False, m[4]
    m = re.fullmatch(r"(.+), preamble", t)
    if m:
        return m[1], "preamble", "", False, ""
    m = re.fullmatch(r"(.*?)(\d+) § (\d+ momentti.*)", t)
    if m:
        return m[1].strip(" ,"), "", m[2], False, m[3]
    m = re.fullmatch(r"(.+?) Introduction, p\. (\d+)", t)
    if m:
        return m[1], "intro", m[2], False, ""
    m = re.fullmatch(r"(.*?),? ?\bparas?\.? \[?(\d+(?:\.\d+)*(?:\]–\[\d+)?)\]?(.*)", t)
    if m and not re.search(r"\b(?:Sch|Schedule|arts?|ss?)\b", m[1], re.I):
        return m[1].strip(" ,"), "paragraph", m[2].replace("]–[", "–"), False, m[3]
    t = re.sub(r"(?<=\d)\.?º-(?=[A-Z]\b)", "-", t)
    t = re.sub(r"(?<=\d)(?:\.?º|er\b)", "", t)
    t = re.sub(r"(?<=^)(\D+\d+)°(?!\w)|(\d+\.\d+\.\d+)°", r"\1\2", t)
    t = re.sub(r"(?<=[\d)]) *(?:à|al|to) *(?=\d)", "–", t)
    t = re.sub(r"(?<=[\d)°]) (?:y|e|et|en|og|and|و) ?(?=\d|§)", ", ", t)
    m = re.search(rf"(?<![\w.])({MARK})\.?(?: ?no\.?)?\s*(?=\d|LO?\.)", t, re.I)
    if m:
        if m[1] == "neni":
            t = re.sub(r"(neni \d+)/([a-z])", r"\1-\2", t)
        whole = MANY["(?:§ ?)?" if "§" in m[1] else ""].match(t, m.end())
        law = t[:m.start()].strip(" ,،")
        if not whole or ";" in law or re.search(r"\b(?:към|al)$", law):
            return None
        nums, tail = re.sub("§ ?", "", whole[0]), t[whole.end():]
        first = re.match(BASE, nums)[0]
        more = re.search(r"(?:, |–|-)(?=\d)", nums[len(first):])
        return law, "", nums if more else first, bool(more), tail if more else nums[len(first):] + tail
    m = re.search(rf"(?<![\w.-])(\d+(?:-\d+)?)\.? ?([a-z]\b)?\.?[ -]?(?:{AFTER})(?!\w)\.?", t)
    if m:
        return t[:m.start()].strip(" ,"), "", m[1] + (m[2] or ""), False, t[m.end():]
    return ("", "", t, False, "") if re.fullmatch(r"\d+[A-Z]?", t) else None


STEMS = "甲乙丙丁戊己庚辛"
PLACE = [("首句", "first sentence"), ("末句", "last sentence"), ("前两句", "first two sentences"), ("末两句", "last two sentences"), ("首段", "opening passage"), ("末段", "last paragraph"), ("末款", "last paragraph"), ("前两款", "first two paragraphs"), ("独款", "sole paragraph"),
         ("唯一款", "sole paragraph"), ("前段", "first part"), ("前半", "first part"), ("后段", "second part"), ("但书", "proviso"), ("开头", "opening words"), ("引言", "opening words"), ("引句", "opening words"), ("过渡条款", "transitional provision"), ("两条全文", "both in full"),
         ("全文", "in full"), ("正文", "main text"), ("节录", ", excerpt"), ("节选", ", excerpt"), ("摘录", ", excerpt"), ("另读", "see also"), ("另见", "see also"), ("连同", "with"), ("及", "and"), ("和", "and"), ("、", ","), ("，", ","), ("；", ";"), ("（", "("), ("）", ")")]


# 只有一两国用到的说法，逐条写
PART_EN = {
    "全文，略去小标题": "full text, subheadings omitted", "第1、2款，略去小标题": "paragraphs 1, 2, subheadings omitted",
    "第2款节录，旧称依2021年第22号法第30条替换": "paragraph 2, excerpt; former titles replaced under section 30 of Act No. 22 of 2021",
    "第1款节录，旧称依2021年第22号法第30条替换": "paragraph 1, excerpt; former titles replaced under section 30 of Act No. 22 of 2021",
    "节录 2024 年 12 月 17 日判决第 137 页（丙）项；上诉庭 2026 年 7 月 9 日驳回上诉": "excerpt from page 137, item (c), of the judgment of 17 December 2024; the Appellate Division dismissed the appeal on 9 July 2026",
    "节录，按官方网上文本": "excerpt, from the official online text", "第二款但书节录（2025 年改写）": "proviso to paragraph 2, excerpt (rewritten in 2025)",
    "第一款、第一之一款、第二款": "paragraphs 1, 1A, 2", "第一款后句、第二款": "latter sentence of paragraph 1, paragraph 2", "第一款第二句起、第二款末句": "paragraph 1 from its second sentence, last sentence of paragraph 2",
    "新第94条第2、3款": "new section 94, paragraphs 2, 3", "“political party” 定义": "definition of “political party”", "末三段": "last three paragraphs", "2009年合并文本": "consolidated text of 2009",
    "附款": "supplementary paragraph", "末两款节选": "last two paragraphs, excerpt", "第二款（乙）、第六款原文": "paragraphs 2(b), 6, original text", "宣告 2.1 至 2.3": "declarations 2.1 to 2.3",
    "第二款、末两款节选": "paragraph 2 and the last two paragraphs, excerpt", "第一款首句、违宪判决效力段": "first sentence of paragraph 1, and the passage on the effect of rulings of unconstitutionality",
    "第一款（2026年9月合并文本），连同第107次修正案第四条（a）项": "paragraph 1 (consolidated text of September 2026), with section 4(a) of the 107th Amendment",
    "第二款节录；依 2015 年判决恢复的文字，录自判决所引原文": "paragraph 2, excerpt; wording restored by the 2015 judgment, as quoted there", "第5款（1962年原文）": "paragraph 5 (original wording of 1962)",
    "第一款；2026年修改的过渡规定": "paragraph 1; transitional provision as amended in 2026", "理由部分": "from the reasoning", "各第1款节录": "paragraph 1 of each, excerpt",
    "第一款，节录（替换第九十一条第二款）": "paragraph 1, excerpt (replaces Article 91, paragraph 2)", "第一点（替换第八十一条第五款）": "point 1 (replaces Article 81, paragraph 5)", "正文，但书略": "main text, proviso omitted",
    "第一、三款及第三A款节录": "paragraphs 1, 3, 3A, excerpt", "第四、四A及第五款": "paragraphs 4, 4A, 5", "开头、第二和第三项": "opening words, items 2, 3", "第五款（甲）": "paragraph 5(a)",
    "全文，用到2027年3月31日": "full text, in force until 31 March 2027", "全文，2027年4月1日起": "full text, in force from 1 April 2027", "第（三）、（六）、（八）项节录": "items 3, 6, 8, excerpt", "第 2 至 5 款": "paragraphs 2–5", "第 1 至 3 款": "paragraphs 1–3",
    "2009年第1号修正": "Amendment No. 1 of 2009", "第一款、第二款（甲）": "paragraphs 1, 2(a)", "第二款（乙）节录": "paragraph 2(b), excerpt", "第二款节录（按 2025 年修宪）": "paragraph 2, excerpt (under the 2025 amendment)",
    "第3款，2025年修正法第8条": "paragraph 3, section 8 of the 2025 amending Act", "第2款，2025年修正法第2条": "paragraph 2, section 2 of the 2025 amending Act"}


def part_en(zh):
    """第一、二款节录 → paragraphs 1, 2, excerpt。认不出的写 excerpt、full text 或 in part，英文页不露中文"""
    if zh in PART_EN:
        return PART_EN[zh]
    t = re.sub(r"款至第(.+?)款", r"至\1款", zh).replace("款之一", "款-1").replace("（", "(").replace("）", ")")
    t = re.sub(rf"[{STEMS}](?=[款项、])", lambda m: "abcdefgh"[STEMS.index(m[0])], re.sub(r"\((?=[甲乙丙丁戊己庚辛])|(?<=[甲乙丙丁戊己庚辛])\)", "", t))
    t = re.sub(rf"(?<=[第、至及和各])[{HAN_NUM}]+(?=[条款项句段节目、至])|^[{HAN_NUM}]+(?=[、至])", lambda m: str(from_han(m[0])), t)
    t = re.sub(r"(\d{4}) ?年修[正订]", r" as amended in \1 ", t)
    one = r"(?:\([\da-zA-Z]+\)|\d+(?:\.\d+)*[a-zA-Z]{0,2}|[a-zA-Z](?![a-z]))"
    low = "段" if re.search("款.*段", zh) else "款" if re.search("段.*款", zh) else ""   # 款和段都有的，后面那个小一级
    t = t.replace("末段", " last subparagraph ") if low == "段" else t
    for word, en in (("条", "Article"), ("款", "subparagraph" if low == "款" else "paragraph"), ("项", "item"), ("句", "sentence"), ("段", "subparagraph" if low == "段" else "paragraph"), ("节", "section"), ("目", "point")):
        t = re.sub(rf"第? ?({one}(?:(?:、|至|–|—){one})*) ?{word}(?!录|选)", lambda m: f" {en}{'s' if re.search('[、至–—]', m[1]) else ''} {m[1].replace('、', ', ').replace('至', '–').replace('—', '–')} ", t)
    for word, en in PLACE:
        t = t.replace(word, f" {en} ")
    t = re.sub(r" +(?=[,;)])|(?<=\() +", "", re.sub(r"\s+", " ", t))
    t = re.sub(r"(?:, ?)+,", ",", t).strip(" ,").replace("; ,", ";").replace(";,", ";")
    t = re.sub(r"^excerpt (.+)", r"\1, excerpt", t.replace("(, ", "("))
    return t if not HAN.search(t) else "full text" if zh.startswith("全") else "excerpt" if re.search("节[录选]", zh) else "in part"


STEP = re.compile(rf"[\s,/.]*(?:(?P<w>{PARA}|{ITEM})(?![A-Za-zа-я])\.?\s*(?P<n>[(«]?(?:\d+(?:\.\d+)?|[IVXL]+\b|[A-Za-zα-ωа-я](?:\.\d+)?(?!\w))[)»]?(?:(?:, |–)\(?\d+\)?)*)|\(?(?P<m>\d+|[a-z](?=\)))\)?\.?\s*(?P<v>{PARA}|{ITEM})(?![A-Za-zа-я])\.?|(?P<o>{'|'.join(ORDINAL)}) lid|(?P<d>\d+(?:°, \d+)*)°|(?P<i>[IVXL]+)\b|(?P<l>[a-zα-ωа-яء-يא-ת])ـ?(?:\)|΄|(?!\w)))[.º)΄]*")


def part(rest):
    """条号后面的款、项 → (中文, 英文)"""
    r = rest.strip(" ,;.،、；，·°")
    if not r:
        return None
    if re.match(r"\s*[;；·]", rest) and not HAN.search(r):
        return f"另见 {r}", f"see also {r}"
    if r in NTH:
        return f"第 {NTH[r]} 款", f"paragraph {NTH[r]}"
    if r == "(texto anterior)":
        return "修改前的条文", "earlier wording"
    if HAN.search(r):
        return r, part_en(r)
    if re.fullmatch("nouveaux?|thmey|ថ្មី", r):
        return "修订后的条文", "as amended"
    if r == "caput":
        return "首段", "opening paragraph"
    if re.fullmatch(r"\([^() ]{1,4}\)(?:(?:, |–)?\([^() ]{1,4}\))*", r):
        return f"第 {r.replace(', ', '、')} 款", f"paragraph{'s' if re.search('[,–]', r) else ''} {r}"
    at, zh, en, body = 0, "", [], rest.rstrip(" ,;.،")
    while at < len(body):
        m = STEP.match(body, at)
        if not m or m.end() == at:
            return r, r
        n = (m["n"] and m["n"].strip("«»") or m["m"] or m["o"] and str(ORDINAL[m["o"]]) or m["d"] or m["i"] or m["l"]).strip("()").replace("°", "").replace("(", "").replace(")", "")
        para = (m["w"] or m["v"] or m["o"]) and not re.fullmatch(ITEM, m["w"] or m["v"] or "") and not re.fullmatch("[A-Za-zα-ωа-я]", n)
        zh += f"第 {n.replace(', ', '、')} {'款' if para else '项'}"
        en.append(f"{'paragraph' if para else 'item'}{'s' if re.search('[,–]', n) else ''} {n}")
        at = m.end()
    return zh, ", ".join(en)


CONSTITUTION_ZH = re.compile(r"(?:宪法|基本法|基本法：.+|根本法|宪法法|宪制法|^瑞典政府组织法)》?$")


# 出处里用中文写的法名，英文页上用这个
CITED_EN = {"公职选举法": "Public Official Election Act", "宪法法院法": "Constitutional Court Act", "国会法": "National Assembly Act", "选举法": "Election Act", "选举法典": "Election Code", "人民法院组织法": "Law on People’s Courts",
          "国会议事规则": "National Assembly Rules", "国会代表选举法": "Law on Election of Deputies", "国会组织法": "Law on the National Assembly", "法规制定法": "Law on Making Legal Documents",
          "国会2023年第96号决议": "National Assembly Resolution 96/2023", "议会选区和席位令": "Constituencies and Seats Order"}
# 条文库里的法，来源的标题不能当英文名的：标题只有中文，或者是合订本，或者是引用这部法的判决
LAW_EN = {"1867 年宪法法": "Constitution Act, 1867", "1982 年宪法法": "Constitution Act, 1982", "基本法：议会": "Basic Law: The Knesset", "基本法：政府": "Basic Law: The Government", "基本法：总统": "Basic Law: The President", "基本法：司法": "Basic Law: The Judiciary",
          "חוק-יסוד: מבקר המדינה": "Basic Law: The State Comptroller", "חוק-יסוד: ישראל – מדינת הלאום של העם היהודי": "Basic Law: Israel, the Nation State",
          "新西兰权利法案法（1990 年）": "New Zealand Bill of Rights Act 1990", "地方政府法（2002 年）": "Local Government Act 2002", "文莱王位继承与摄政公告": "Succession and Regency Proclamation",
          "阿曼国家根本法": "Basic Statute of the State", "阿曼议会法": "Council of Oman Law", "阿曼司法权法": "Judicial Authority Law", "阿曼市政委员会法": "Municipal Councils Law", "阿曼社团法": "Associations Law",
          "沙特阿拉伯治国基本法": "Basic Law of Governance", "沙特阿拉伯效忠委员会法": "Allegiance Commission Law", "沙特阿拉伯大臣会议法": "Council of Ministers Law", "沙特阿拉伯协商会议法": "Shura Council Law", "沙特阿拉伯司法法": "Law of the Judiciary",
          "沙特阿拉伯王室命令 أ/61（2022 年）": "Royal Order A/61 (2022)", "沙特阿拉伯王室命令 أ/256（2017 年）": "Royal Order A/256 (2017)", "沙特阿拉伯市政委员会法": "Municipal Councils Law",
          "卡塔尔最高宪法法院法": "Supreme Constitutional Court Law", "卡塔尔中央市政委员会选举法令": "Central Municipal Council Elections Decree", "2023 年联邦国民议会选举实施细则": "Federal National Council Election Rules 2023"}


def cut_short(text, most=44):
    text = text.strip(" .,،")
    return text if len(text) <= most else re.sub(r"\s*\([^)]*$", "", text[:most].rsplit(" ", 1)[0]).rstrip(" ,.;:—–") + "…"


def law_name(title):
    """来源的标题里去掉网站名和收录编号，只留法名。完整的标题写在来源那一行"""
    parts = [re.sub(r"\s*[（(][^()（）]*WIPO Lex[^()（）]*[)）]", "", q).strip() for q in title.split(" · ")]
    return next((q for q in parts if CONSTITUTION.search(q)), None) or next((q for q in parts if LAW_WORD.search(q)), title)


def title_short(title):
    """来源的标题常把网站名和法名写在一起，按钮上只要法名"""
    parts = [re.sub(r",? (?:sections?|ss?\.|art\.) ?\d[\d–, ]*$", "", bare_law(q), flags=re.I) for q in title.split(" · ")]
    return cut_short(next((q for q in parts if LAW_WORD.search(q)), max(parts, key=len)))


class Evidence:
    """一条取值用到哪几条条文。有主张的取主张挂着的条文；直接引条文的，把引文当成一条。"""

    def __init__(self, cc, r, public):
        self.cc, self.r = cc, r
        self.data = read(HERE / f"data/{cc}.json")
        path = HERE / f"data/articles/{cc}.json"
        self.arts = read(path) if path.exists() else {}
        self.shown = {k: {q: W.quote(a[q]) for q in ("law", "no", "para", "title", "zh", "en", "orig") if a.get(q)} for k, a in self.arts.items()}
        self.claims = {c["id"]: c for c in self.data["claims"]}
        self.hang = tie(cc, self.data, self.arts)
        self.used, self.sources, self.quotes = {}, {}, {}
        self.shelve()

    def shelve(self):
        """条文库里有几部法，各叫什么，条号怎么写。直接引条文的取值照这个写，同一条才合得到一起"""
        self.law, self.of_source, self.of_title, self.at, first = {}, {}, {}, {}, {}
        names = [a["law"] for a in self.arts.values()]
        plain_basic = [n for n in names if re.search(r"(?<!法)宪法$", bare_law(n))]   # 同一部宪法写了全名又写了简称的，用全名
        for n in names:
            same = first.setdefault(re.sub(r"\s", "", n), n)   # “1918 年”和“1918年”是同一部
            self.law[n] = max(plain_basic, key=len) if n in plain_basic else same
        for a in self.arts.values():
            key = str(a.get("source")).removeprefix(self.cc + ".")
            for box, k in ((self.of_source, key), (self.of_title, W.quote(self.data["sources"].get(key, {}).get("title", "")))):
                if self.law[a["law"]] not in box.setdefault(k, []):
                    box[k].append(self.law[a["law"]])
        for aid, a in self.arts.items():
            same = self.at.setdefault((self.law[a["law"]], plain(a["no"])), [])
            same.append(aid)
            if a["no"] != self.arts[same[0]]["no"]:   # 同一条，有的写第四十三条，有的写第43条
                self.arts[aid] = {**a, "no": self.arts[same[0]]["no"]}
        basic = list(dict.fromkeys(n for n in self.law.values() if CONSTITUTION_ZH.search(bare_law(n))))
        self.basic = basic[0] if len(basic) == 1 else None
        nos = [a["no"] for a in self.arts.values()]
        self.style = "han" if sum(bool(re.match(rf"第[{HAN_NUM}]", n)) for n in nos) * 2 > len(nos) > 0 else "tight" if sum(bool(re.match(r"第\d", n)) for n in nos) * 2 > len(nos) > 0 else "space"
        cited = [v["cite"].get("article", "") for v in self.r.F if v.get("cite")]
        count = lambda p: sum(bool(re.match(p, c, re.I)) for c in cited)
        self.kind = "Section" if count(r"s(s|ections?)?\.? ?\d") * 2 > len(cited) > 0 else "Clause" if count(r"cl\. ?\d") * 2 > len(cited) > 0 else "Article"

    def number(self, how, num):
        """条号 → (中文, 英文)。中文照条文库的写法：第十四条、第14条或者第 14 条"""
        n = lambda x: to_han(int(x)) if self.style == "han" else x
        one = lambda x, unit: f"第{x}{unit}" if self.style != "space" else f"第 {x} {unit}"
        if how == "preamble":
            return "序言", "Preamble"
        if how == "amendment":
            return f"修正案 {num}", f"Amendment {num}"
        if how == "paragraph":
            return f"第 {num} 段", f"Paragraph{'s' if '–' in num else ''} {num}"
        if how == "intro":
            return "引言", "Introduction"
        if how == "schedule":
            a, b = num.split(":")
            return f"附表{zh_number(int(a))}第 {b} 段", f"Schedule {a}, paragraph {b}"
        if how == "chapter":
            a, b = num.split(":")
            return one(n(a), "章") + one("至".join(n(x) for x in b.split("–")), "条"), f"Chapter {a}, Article{'s' if '–' in b else ''} {b}"
        if how in ("section", "roman"):
            a, b = num.rsplit("-", 1) if how == "section" else (num.split(".") + [""])[:2]
            part_, r = (re.match(r"[IVXLC]+", a)[0], a.partition("-")[2])
            value = sum((-v if v < w else v) for v, w in zip(*(lambda q: (q, q[1:] + [0]))([dict(I=1, V=5, X=10, L=50, C=100)[c] for c in part_])))
            zh = f"第{to_han(value)}条" + (f" {r} 部分" if r else "") + ((f"第 {b} 款" if how == "section" else f"第{to_han(int(b))}款") if b else "")
            return zh, f"Article {a}, Section {b}" if how == "section" else f"Article {num}"
        plain_, many_ = re.fullmatch(r"\d+(?:(?:, |–)\d+)*", num), bool(re.search(", |–", num))
        text = re.sub(r"\d+", lambda m: n(m[0]), num) if plain_ else num
        return one(text.replace(", ", "、").replace("–", "至"), "条"), f"{self.kind}{'s' if many_ else ''} {num}"

    def source(self, key):
        key = str(key).removeprefix(self.cc + ".")
        s = self.data["sources"].get(key, {})
        title = W.quote(s.get("title", "")) or "—"
        self.sources[key] = {"name": {"zh": title, "en": self.latin(title, "Official text")}, "note": checked(s.get("accessed")), "url": W.link(s.get("url")) or f"#/c/{self.cc}"}
        return key, title

    @staticmethod
    def latin(text, other):
        t = re.sub(r"\s*（[^（）]*）", "", text).strip()   # 外文标题后面括注的中文不要
        return t if t and not HAN.search(t) else other

    def article(self, aid):
        if aid not in self.used:
            raw = self.arts.get(aid, {})
            a = {**self.shown[aid], "no": raw.get("no", self.shown[aid]["no"])}
            key, title = self.source(raw.get("source"))
            para = a.get("para") if a.get("para") not in (None, "", "全文", "全条", "全款") else None
            para = re.sub(r"（[^（）]*卡）|，跨页续排", "", para) if para else None   # 整理资料时留的话，不是款项
            para = re.sub(r"^\d+$", lambda m: f"第 {m[0]} 款", re.sub(r"^\d+\.\d+$", lambda m: f"第 {m[0]} 段", para)) if para else None
            law, main = self.law.get(a["law"], a["law"]), CONSTITUTION_ZH.search(bare_law(a["law"]))
            en = LAW_EN.get(law) or law_name(self.latin("" if main and re.search("Amendment", title) else title, "Constitution" if main else "Official text"))
            no = number_en(a["no"], raw.get("num", ""), "Section" if re.search(r"\bActs?\b", en) else self.kind if main else "Article")
            self.used[aid] = {
                "law": {"zh": law, "en": en}, "no": {"zh": a["no"], "en": no}, "num": str(raw.get("num", "")),
                "title": {"zh": a["title"], "en": no}, "gist": {"zh": (raw.get("gist") or a["title"]).rstrip("。"), "en": self.gist_en(aid, raw) or no},
                **({"para": bi((para, part_en(para)))} if para else {}),
                "text": {"zh": a["zh"], "en": a.get("en") or a.get("orig") or a["zh"]}, "orig": a.get("orig", ""), "own": True, "src": key,
                **({} if main else self.beside(bare_law(law), title_short(en), a["no"], no))}
        return aid

    def gist_en(self, aid, raw):
        """条文库的大意只有中文。英文从引了这一条的主张里挑，只留说到这一条的句子，对不上就不放"""
        pairs = lambda t: (lambda q: {q[i:i + 2] for i in range(len(q) - 1)})(re.sub(r"\W", "", t))
        have, best = pairs(raw.get("zh", "") + raw.get("gist", "") + raw.get("title", "")), (0, "")
        for k, c in self.claims.items():
            if aid not in self.hang.get(k, []):
                continue
            zh, en = [q for q in re.split(r"(?<=[。；])", W.clean(c["zh"])) if q.strip()], re.split(r"(?<=[.;])\s+(?=[A-Z0-9a-z])", W.clean(c["en"]).strip())
            if len(zh) != len(en):   # 两种语言断句不一样，整段一起比
                zh, en = ["".join(zh)], [" ".join(en)]
            rate = [len(pairs(q) & have) / max(1, len(pairs(q))) for q in zh]
            keep = [i for i, r in enumerate(rate) if r >= GIST]
            for i in keep:   # 以 It、This 开头的，把前一句也带上，不然不知道说谁
                while i and i - 1 not in keep and re.match(r"(?:It|Its|They|Their|This|That|These|Those|He|His|She|Both|Such|Otherwise|Then)\b", en[i]):
                    i -= 1
                    keep = sorted({*keep, i})
            if keep and max(rate) > best[0]:
                t = " ".join(en[i] for i in keep)
                best = max(rate), re.sub(r";$", ".", t[0].upper() + t[1:])
        return best[1]

    @staticmethod
    def beside(zh, en, no_zh, no_en):
        """宪法以外的法，按钮上写短法名加条号"""
        return {"other": True, "cite": {"zh": zh + ("" if HAN.match(zh[-1]) or zh[-1] in "》…" else " ") + no_zh, "en": f"{en}, {no_en}"}}

    def quoted(self, cite):
        text = W.quote(cite.get("quote", "")).strip()
        if not text:
            return None
        mark = (cite.get("article", ""), text)
        if mark not in self.quotes:
            aid = f"q{len(self.quotes) + 1}"
            c = W.citation(self.cc, cite, self.data["sources"])
            src = next((k for k, s in self.data["sources"].items() if k == cite.get("source") or c["url"] and W.same_page(W.link(s.get("url"))) == W.same_page(c["url"])), None)
            if src:
                key, title = self.source(src)
            else:
                key, title = "u" + aid, c["title"] or "—"
                self.sources[key] = {"name": {"zh": title, "en": self.latin(title, "Official text")}, "note": c.get("note") or {"zh": "引文按这份文本", "en": "quoted from this text"}, "url": c["url"] or f"#/c/{self.cc}"}
            place, basic = c["article"].strip(), lambda n: bool(CONSTITUTION_ZH.search(bare_law(n)))
            name, how, num, _, rest = locate(place) or ("", None, "", False, "")
            solid = lambda t: re.sub(r"[\W_]+", "", t).lower()
            # 是哪部法。出处没写法名的，来源是宪法就是宪法；写了法名的，先在条文库里找同一份来源的那部，找不到再用出处自己写的名字
            laws, year = self.of_source.get(key) or self.of_title.get(title, []), re.search(r"\b(?:1[89]|20)\d\d\b", name)
            found = next((v for k, v in self.of_title.items() if solid(name) in solid(k)), []) if len(solid(name)) > 7 and solid(name) not in solid(title) else []
            laws = found or laws
            here = not name or found or HAN.search(name) or len(name) <= 12 or solid(name) in solid(title)
            named = bool(CONSTITUTION.search(name)) or not name
            law = next(iter([n for n in laws if year and year[0] in n] or [n for n in laws if here and how != "paragraph" and len(laws) == 1 and (not name or basic(n) == named)] or [n for n in laws if not name and basic(n)][:1]), None)
            main = basic(law) if law else named and here and bool(CONSTITUTION.search(bare_law(title)) or CONSTITUTION.search(title.split(" · ")[0]))
            if main and not law and not name:
                law = self.basic or self.__dict__.setdefault("only", title)
            m = re.fullmatch(r"(\d+)\.(\d+|[IVX]+)(?:\.(\d+))?", num) if main and how == "" else None
            if m:   # 222.3 是第 222 条第 3 款
                num, more = m[1], (f"第 {m[2]} 款" + (f"第 {m[3]} 项" if m[3] else ""), f"paragraph {m[2]}" + (f", item {m[3]}" if m[3] else ""))
            filed, law = bool(law), law or (name if name and (HAN.search(name) or not here) else title)
            en = LAW_EN.get(law) or (CITED_EN.get(law) if not filed and not re.search(r"\bAct\b", title) else None) or law_name(law if not HAN.search(law) else self.latin(title, "Constitution" if main else "Official text"))
            no = self.number(how, num) if how is not None else (place or "原文", self.latin(place, "Original text") or "Original text")
            twin = self.at.get((law, plain(no[0])), [])
            kept = next((a for a in twin if a in self.shown and solid(text) in solid(self.shown[a].get("orig", ""))), None)
            if kept:   # 条文库里已经有这一段，连译文都有
                self.quotes[mark] = self.article(kept)
                return self.quotes[mark]
            act = re.search(r"\bActs?\b", en) or not main and re.search(r"(?:^|[ ,])(?:ss?|sections?)\.? ?\d", place, re.I)
            if twin:
                no = self.arts[twin[0]]["no"], number_en(self.arts[twin[0]]["no"], self.arts[twin[0]].get("num", ""), "Section" if act else self.kind if main else "Article")
            else:
                no = no[0], re.sub(r"^(?:Article|Section|Clause)(?=s? \d)", "Section" if act else self.kind if main else "Article", no[1])
            said = tuple(x + ("" if l == "zh" else ", ") + y for l, x, y in zip(LANGS, more, part(rest))) if m and part(rest) else more if m else part(rest) if how != "intro" else (f"第 {num} 页", f"p. {num}")
            short = (bare_law(law), title_short(en)) if filed or name and not here else (name, title_short(en)) if name and HAN.search(name) else (cut_short(name),) * 2 if name and not name.endswith(" við") else (title_short(title), title_short(en))
            aside = {} if main else self.beside(*short, *no) if how is not None else {"other": True, "cite": bi(no)}
            aid = self.quotes[mark] = f"q{len(self.quotes) + 1}" if aid in self.used else aid
            self.used[aid] = {"law": {"zh": law if filed else law_name(law), "en": en}, "no": bi(no), "num": "", "title": bi(("原文", "Original text")), "gist": bi(("原文", "Original text")), **({"para": bi(said)} if said else {}),
                              "text": {"zh": text, "en": text}, "src": key, **aside}
        return self.quotes[mark]

    def actor(self, role, attr, verbs=None, among=None):
        """事实表里没有登记机构的，看这一项依据的主张说的是谁。返回那个机构的名字"""
        for v in self.r.F:
            if v["attr"] != attr or v["state"] != "stated" or v["obj"] not in (role, *self.r.objs(role, attr)):
                continue
            for c in (self.claims[k] for k in v.get("claims", []) if k in self.claims):
                e = self.data["entities"].get(c["s"])
                if e and e[1] and e[2] and (c["v"] in verbs if verbs else c["v"] not in OTHER_ACTS) and (not among or re.search(among, e[2], re.I)):
                    return e[1], e[2]
        return None

    def near(self, aid, say):
        """这一条和这句话有多少两字词相同，标题里的算三倍。一条主张挂着几条条文时，把说得最近的放前面"""
        a, pair = self.shown[aid], lambda t: {t[i:i + 2] for i in range(len(t) - 1) if HAN.match(t[i]) and HAN.match(t[i + 1])}
        q = pair(say)
        return 3 * len(q & pair(a["title"])) + len(q & pair(a["zh"]))

    def of(self, pairs, most=4, say=""):
        """[(对象或角色, 属性)] → 条文编号，最多 most 条。say 是要挂条文的那句中文"""
        r, out, todo, seen = self.r, [], list(pairs), set()
        while todo:
            who, attr = todo.pop(0)
            for i in r.objs(who, attr) if who not in r.o or who in r.T["roles"] else [who]:
                if (i, attr) in seen or i is None:
                    continue
                seen.add((i, attr))
                for v in r.F:
                    if v["obj"] != i or v["attr"] != attr or v["state"] in ("open", "na"):
                        continue
                    hit = [a for c in v.get("claims", []) for a in self.hang.get(c, [])]
                    if say:
                        hit.sort(key=lambda a: -self.near(a, say))
                    out += [("a", a) for a in hit] or ([("c", v["cite"])] if v.get("cite") else [])
                d = next((d for d in r.D if d["obj"] == i and d["attr"] == attr), None)
                todo += [tuple(u.rsplit(".", 1)) for u in (d or {}).get("used", []) if "." in u]
        keys = []
        for kind, x in out:
            if len(keys) >= most:
                break
            k = self.article(x) if kind == "a" else self.quoted(x)
            if k and k not in keys:
                keys.append(k)
        return keys


# ───────── 一国 ─────────

OTHER_ACTS = {"appoints", "votesOn", "supervises", "nominates", "elects", "dismisses", "proposes"}   # 法院做的别的事，不是审查法律
CHAPTERS = [("exec", ("元首与政府", "Head of state and government"), ("元首", "Leaders"), ("怎么产生，怎么下台", "How they take office, how they leave")),
            ("parl", ("议会", "Parliament"), ("议会", "Parliament"), ("几个院，各有多少席", "How many chambers, and how many seats")),
            ("elec", ("选举", "Elections"), ("选举", "Elections"), ("选票怎么变成席位", "How votes become seats")),
            ("jud", ("司法", "Judiciary"), ("司法", "Judiciary"), ("谁来判断法律是否违宪", "Who decides whether a law is constitutional")),
            ("local", ("中央与地方", "Central and local"), ("地方", "Local"), ("权力怎么分层", "How power is divided between levels")),
            ("party", ("政党与修宪", "Parties and amendments"), ("修宪", "Parties"), ("只收法律写明的内容", "Only what the law states"))]
CHAPTER_NODES = {"exec": ["head", "hog", "gov", "rep", "college"], "parl": ["house", "senate"], "elec": ["voters", "ballot"], "jud": ["court"], "local": ["local"], "party": ["amend"]}
ROLE_NODE = {"headOfState": "head", "headOfGovernment": "hog", "government": "gov", "firstChamber": "house", "secondChamber": "senate", "topCourt": "court", "local": "local", "crownRepresentative": "rep"}
# 讲到这一步时哪几个机构亮着。没写的步骤全亮
FOCUS = {"vote": ["house"], "count": ["house"], "seats": ["house"], "motion": ["house"], "successor": ["house"], "name": ["house"], "programme": ["gov", "house"], "confirmed": ["lead", "gov", "house"],
         "propose": ["from", "house"], "pick": ["from"], "appoint": ["from", "lead"], "line": ["head"], "office": ["lead", "gov"], "voteUnknown": ["house"], "noVote": ["house"], "consent": ["from", "lead"],
         "electors": ["college", "lead"], "again": ["voters", "lead"], "people": ["voters", "gov"], "swap": ["lead", "gov", "house"], "leave": ["gov", "lead", "house"], "fork": ["gov", "lead", "house"], "mark": ["house", "gov"],
         "try": ["house", "gov", "lead"], "table": ["lead", "gov"], "turn": ["lead", "gov"], "together": ["lead", "gov"], "gather": ["college", "lead"]}
BALLOT_UP = {"directBallot", "specialElectors", "withParliamentBallot"}
UP, PAUSE, DOWN = 0.58, (0.585, 0.635), 0.64   # 行程：上任占前面 58%，中间停一下写“在任”，后面演离任


def bi(pair):
    return {"zh": pair[0], "en": pair[1]}


TAG = {"zh": 8, "en": 24}   # 名签上最多几个字


def tag_en(name, land, most=TAG["en"]):
    """名签放不下时，把正式名称截短：先去掉国名，再去掉后面的说明。不换成“第一院”这类叫法"""
    if len(name) <= most:
        return name
    t = re.sub(rf" of (?:the (?:Republic|Kingdom) of .+|the (?:Republic|Union|Federation|State|Nation|Russian Federation|United Mexican States)|Türkiye|{re.escape(land)})$", "", name)
    if len(t) > most:
        t = re.sub(r"^(?:Plenary of the|The) ", "", t)
        t = re.split(r" (?:of the Supreme (?:Court|Tribunal)|(?:headed|led|chaired|run) by|on the Constitutionality|or Head|for the) ?|, run by ", t)[0]
        t = re.sub(r"^((?:President|Chair) of the Council) of Ministers$", r"\1", t)
    if len(t) <= 28:
        return t[0].upper() + t[1:]
    cut = t[:most + 3].rsplit(" ", 1)[0]
    if " " not in cut or cut.startswith("Assembly of"):   # 只剩一个词，或者只剩“什么会议”，看不出是哪个机构
        cut = t[:33].rsplit(" ", 1)[0]
    return re.sub(r"(?:[,\s]+(?:of|the|and|under|with|by|in|set|up|for))*[,\s]*$", "", cut[0].upper() + cut[1:]) + "…"


def tag_zh(name, land, most=TAG["zh"]):
    t = re.sub(rf"^{re.escape(land)}(?:共和国|王国|联邦)?(?=.)", "", name) if len(name) > most else name
    if len(t) <= 10:
        return t
    tail = t.rsplit("的", 1)[-1]
    if "的" in t and 2 < len(tail) <= most and "、" not in t:
        return tail
    cut = max(t.rfind(c, 0, most + 1) for c in "、和")
    return t[:cut if cut > 1 else most] + "…"


def many(text):
    """两位、三人 → 2、3。只用来知道几个人并列担任"""
    m = re.search(r"([两二三四五六七八九])(?:人|位|名)", text or "")
    return {"两": 2}.get(m[1]) or ZH_NUM.index(m[1]) if m else None


def together(r):
    """元首由几个人并列担任"""
    if concepts(r, "headOfState", "holderStructure")[0] != "jointHolders":
        return 1
    note = next((v[3] for v in r.get("headOfState", "holderStructure") if v[3]), None)
    return many(r.o[r.role["headOfState"]]["zh"]) or many(note and note["zh"])


# ── 印在纸上的短字 ── 每种取值一句，英文不超过 26 个字符。没有列出的取值用模板里的名签写法
STATE_SIGN = {"silent": ("条文没写", "Not in the text"), "deferred": ("交给普通法律", "Left to ordinary law"), "open": ("还没核实", "Not checked yet"), "excluded": ("条文排除", "Ruled out by the text"),
              "na": ("不适用", "Does not apply"), "noClass": ("归不进现有类别", "Fits no category yet")}
SIGNS = {
    "head": {"directBallot": ("选民直选", "Elected by voters"), "specialElectors": ("选举人选出", "Chosen by electors"), "withParliamentBallot": ("随议会选举产生", "With parliament’s ballot"), "chosenByParliament": ("议会选出", "Elected by parliament"),
             "electoralAssemblyVote": ("选举会议选出", "Elected by an assembly"), "specialBodyVote": ("专门会议选出", "Elected by a council"), "peerVote": ("成员互选", "Chosen by peers"), "heirByLaw": ("按法定顺序世袭", "Fixed line of succession"),
             "heirNamed": ("世袭，先指定继承人", "Heir named in advance"), "heirByCouncil": ("世袭，会议定人", "Heir settled by council"), "heredity": ("世袭", "Hereditary"), "byOffice": ("由别的职务兼任", "Held with another office"), "appointmentBy": ("任命", "Appointed")},
    "lead": {"directBallot": ("选民直选", "Elected by voters"), "specialElectors": ("选举人选出", "Chosen by electors"), "withParliamentBallot": ("随议会选举产生", "With parliament’s ballot"), "approvedBefore": ("议会先同意", "Approved first"),
             "votedAfter": ("先任命，后表决", "Appointed, then a vote"), "electedInParliament": ("议会选出", "Elected by parliament"), "criterionBound": ("任命多数支持的人", "Majority’s choice"), "consentNeeded": ("经同意才任命", "Named with consent"),
             "boundByProposal": ("按提名任命", "Named on a proposal"), "hereditaryHead": ("世袭元首任命", "Named by the monarch"), "appointmentBy": ("直接任命", "Appointed"), "heredity": ("世袭", "Hereditary"), "byOffice": ("由别的职务兼任", "Held with another office"),
             "specialBodyVote": ("专门会议选出", "Elected by a council"), "peerVote": ("成员互选", "Chosen by peers"), "otherRoute": ("别的办法", "Another way"), "open": ("还没核实", "Not checked yet")},
    "exit": {"constructiveVote": ("先定接任的人", "Successor first"), "referendumAfterVote": ("还要公民投票", "Voters decide too"), "wholeGovernmentLeaves": ("整个政府离任", "All leave together"), "eitherLeaveOrDissolve": ("离任或解散议会", "Leave or dissolve"),
             "allMinistersLeave": ("只有部长离任", "Only ministers leave"), "ministerLeaves": ("一次一名部长", "One minister at a time"), "censureOnly": ("只能谴责", "Censure only"), "resultNotWritten": ("后果没写", "Result not written"),
             "noVoteWritten": ("没有这种表决", "No such vote"), "otherNoConfidenceResult": ("另有后果", "Another result"), "open": ("还没核实", "Not checked yet")},
    "ballot": {"chamberMajority": ("各选区得票领先者", "Winner in each district"), "chamberProportional": ("按得票比例分席", "Seats by vote share"), "parallelMixed": ("两种办法，各算各的", "Two methods, kept apart"), "compensatoryMixed": ("两种办法，互相补足", "Two methods, balanced"),
               "partlyLinkedMixed": ("两种办法，部分相连", "Two methods, part linked"), "chamberBonus": ("领先者另加席位", "Extra seats for the leader"), "allAppointedSeats": ("全部任命", "All appointed"), "allIndirectSeats": ("由别的机构选出", "Elected by other bodies"),
               "notDirectlyElected": ("不由选民直接选", "Not elected directly"), "differentMethodsByArea": ("各地办法不同", "Differs by area"), "otherCombination": ("别的搭配", "Another mix"), "mixedSystem": ("两种办法并用", "Two methods"), "conditionalMixed": ("看情形才补席", "Balanced in some cases"),
               "chamberOther": ("别的办法", "Another way")},
    "amend": {"neverReferendum": ("修宪不用公投", "No referendum"), "sometimesReferendum": ("有的修宪要公投", "Referendum at times"), "alwaysReferendum": ("修宪都要公投", "Always a referendum")},
    "review": {"separateOrganReviews": ("专设机关审查", "A separate body"), "topCourtOnly": ("只有最高法院审查", "Top court only"), "everyCourt": ("各级法院都能审查", "Every court"), "fromHigherCourts": ("高级法院以上审查", "Higher courts up"),
               "courtsReview": ("法院审查", "Courts review"), "legislatureReviews": ("议会自己审查", "Parliament itself"), "otherReviewLocus": ("别的办法", "Another way")},
    "local": {"lawsAtCentreOnly": ("法律只由中央定", "Laws made at the centre"), "divisionInConstitution": ("宪法给地方立法权", "Units make laws too"), "lawsAtSeveralLevels": ("几级都能立法", "Several levels make laws"), "onlySpecialUnits": ("只有特别地区能立法", "Special areas make laws"),
              "unitsNotWritten": ("没写地方单位", "No units in the text")}}
WORDS = {"appoint": ("任命", "Appointed"), "next": ("下一位", "Next"), "motion": ("不信任", "No confidence"), "censure": ("谴责", "Censure"), "law": ("宪法", "Constitution"), "noVote": ("不经表决", "No vote"), "vote": ("公投", "Referendum"), "none": ("不公投", "No vote"),
         "unknown": ("还没核实", "Not checked yet"), "noText": ("条文没写", "Not in the text"), "programme": ("施政纲领", "Programme"), "how": ("办法", "How it works"), "note": ("后果", "Result"), "seatsUnknown": ("席数还没核实", "Seats not checked yet"), "both": ("同一个人", "Same person")}


def sign(r, kind, value, role=None, attr=None):
    if value in SIGNS[kind]:
        return bi(SIGNS[kind][value])
    if value in STATE_SIGN:
        return bi(STATE_SIGN[value])
    got = [x[1] for x in r.says(role, attr, "tag")] if role else []
    return bi(got[0] if got else STATE_SIGN["noClass"])


def seat_sign(c):
    lo, hi = c["min"], c["max"]
    if c["seats"]:
        return bi((f"{c['seats']} 席", f"{c['seats']} seats"))
    if lo and hi:
        return bi((f"{lo} 至 {hi} 席", f"{lo} to {hi} seats"))
    if hi:
        return bi((f"最多 {hi} 席", f"Up to {hi} seats"))
    return bi((f"至少 {lo} 席", f"At least {lo} seats") if lo else WORDS["seatsUnknown"])


def concepts(r, role, attr):
    """给场景用的取值：写明的给概念编号，别的给状态"""
    return [str(v) if state == "stated" else state for state, v, *_ in r.get(role, attr)]


def chamber(r, role, E):
    i = r.role.get(role)
    if not i:
        return None
    size = r.val(i, "chamberSize")
    total = r.total(role)
    lo, hi = (size["min"], size.get("max")) if isinstance(size, dict) else (size, size)
    groups = [{"n": n if isinstance(n := r.val(g, "seatCount"), int) else None, "way": concepts(r, g, "selectionRoute")[0]} for g in r.groups(role)]
    return {"seats": total or (lo if lo == hi else None), "min": lo, "max": hi, "groups": groups, "system": concepts(r, role, "chamberElectionSummary")[0]}


def build(cc, r, names, native, public):
    E, T = Evidence(cc, r, public), r.T
    node_of, plain_names = {}, []
    for role, node in ROLE_NODE.items():
        if role in r.role and not (role == "headOfGovernment" and r.merged):
            node_of.setdefault(r.role[role], node)
    lead = "head" if r.merged or r.lead == "headOfState" else "hog"
    way = concepts(r, "headOfState", "selectionRoute")[0]
    elector = r.who("headOfState", "elector")
    if way in ("electoralAssemblyVote", "specialBodyVote", "specialElectors"):
        node_of[elector or "college"] = "college"

    def fact(role, *attrs):
        got = [t for a in attrs if a in T["roles"][role]["attrs"] and not (role in r.role and r.dropped(role, a)) for _, t in r.says(role, a, "fact")]
        got = [t for i, t in enumerate(got) if t not in got[:i]]
        return ("".join(t[0] for t in got), " ".join(t[1] for t in got))

    not_yet = ("这一项还没核实。", "This has not been checked yet.")

    def node(name, line, pairs, seats=None, tag=None):
        q = {"name": bi(name), "line": bi(line if all(line) else not_yet), "arts": E.of(pairs, say=line[0])}
        tag = tuple(t if t and len(n) > TAG[l] else cut(n, land) for l, n, t, cut, land in zip(LANGS, name, tag or ("", ""), (tag_zh, tag_en), names))
        if tag != tuple(name):  # 名签上放不下，写短一点
            q["tag"] = bi(tag)
        if seats:
            q["seats"] = seats
        return q

    nodes = {}
    A1, A2 = chamber(r, "firstChamber", E), chamber(r, "secondChamber", E)
    spec = {"headOfState": ("selectionRoute", "termYears"), "headOfGovernment": ("selectionRoute", "appointerDiscretion", "termYears"), "government": ("investitureRule", "noConfidenceEffect"),
            "firstChamber": ("chamberCount", "chamberElectionSummary", "termYears"), "secondChamber": ("chamberElectionSummary", "termYears"), "local": ("lawmakingLevels", "unitRulePower")}
    for role, attrs in spec.items():
        if role not in r.role or role == "headOfGovernment" and r.merged:
            continue
        seats = (A1 if role == "firstChamber" else A2 if role == "secondChamber" else {}) or {}
        nodes[ROLE_NODE[role]] = node(r.two(r.role[role]), fact(role, *attrs), [(role, a) for a in attrs], seats.get("seats"))
    if "crownRepresentative" in r.role:
        nodes["rep"] = node(r.two(r.role["crownRepresentative"]), ("代替君主在这个国家行使职权。", "Acts for the monarch in this country."), [(r.role["crownRepresentative"], "officeRole"), (r.role["crownRepresentative"], "selectionRoute")])
    if "college" in node_of.values():
        label = r.two(elector) if elector else E.actor("headOfState", "selectionRoute", {"elects", "selects", "chooses"})
        plain_names += [] if label else ["选举元首的会议"]
        nodes["college"] = node(label or ("负责选举的会议", "Electing assembly"), fact("headOfState", "selectionRoute"), [("headOfState", "selectionRoute")])
    court = r.two(r.role["topCourt"]) if "topCourt" in r.role else E.actor("topCourt", "reviewLocus", among=r"court|tribunal")
    plain_names += [] if court else ["宪法审查"]
    nodes["court"] = node(court or ("宪法审查", "Constitutional review"), fact("topCourt", "reviewLocus", "reviewSystem"), [("topCourt", "reviewLocus")])
    nodes["voters"] = node(T["roles"]["voters"]["label"], fact("voters", "votingAge"), [("voters", "votingAge")])
    nodes["ballot"] = node((lambda z, e: (f"{z}怎么选", "Electing " + ("Parliament" if e == "Parliament" else e if re.search("[ÁÉáéíóú]", e) else "the " + e.removeprefix("The "))))(*r.two(r.role["firstChamber"])), fact("firstChamber", "chamberElectionSummary"), [("firstChamber", "chamberElectionSummary")], tag=("选举办法", "Elections"))
    nodes["amend"] = node(("修宪", "Amendment"), fact("state", "amendmentSummary"), [("state", "amendmentSummary")])
    if "local" not in nodes:
        plain_names += ["地方单位"]
        nodes["local"] = node(("地方单位", "Local units"), fact("state", "structureSelfDescription"), [("state", "structureSelfDescription")])

    node_of["voters"] = "voters"
    relations = []
    for x in r.lines():
        a, b = node_of.get(x["from"]), node_of.get(x["to"])
        if not a or not b or a == b or a not in nodes or b not in nodes:
            continue
        na, nb = nodes[a]["name"], nodes[b]["name"]
        row = {"id": f"r{len(relations) + 1}", "from": a, "to": b, "verb": bi(x["verb"]), "say": {"zh": f"{na['zh']} → {nb['zh']}：{x['verb'][0]}", "en": f"{na['en']} → {nb['en']}: {x['verb'][1]}"}}
        art = E.of([(x["me"], x["attr"])], 1, row["say"]["zh"])
        if art:
            row["art"] = art[0]
        relations.append(row)

    chapters = []
    for cid, name, short, ask in CHAPTERS:
        rows = []
        for t, pairs in r.chapter(cid):
            art = E.of(pairs, 1, t[0])
            rows.append({"t": bi(t), **({"art": art[0]} if art else {})})
        chapters.append({"id": cid, "name": bi(name), "short": bi(short), "ask": bi(ask), "nodes": [n for n in CHAPTER_NODES[cid] if n in nodes], "rows": rows})

    # ── 拉杆：两段剧本接成一根 ──
    up, down = r.play("up"), r.play("down")
    appointer = node_of.get(r.who("lead", "appointer"))
    script, steps, gates = {}, [], []

    def focus(sid, step):
        if sid == "directBallot" and step in ("vote", "count"):
            return ["voters", lead]
        if sid in BALLOT_UP and step == "vote":
            return ["voters", "college" if sid == "specialElectors" else "house"]
        if sid == "specialBodyVote" and step == "vote":
            return ["college", lead]
        names_ = [{"lead": lead, "from": appointer}.get(n, n) for n in FOCUS.get(step, [])]
        return list(dict.fromkeys(n for n in names_ if n in nodes)) or None

    def add(play, prefix, a, b):
        used = play["used"] + ((play["jam"] or {}).get("used") or [])
        for p in play["steps"]:
            key = prefix + p["id"]
            script[key] = {"t": bi(p["t"]), "s": bi(("", "")), "arts": E.of(used, 3, p["t"][0])}
            f = focus(play["id"], p["id"])
            steps.append({"id": key, "at": [round(a + (b - a) * v, 4) for v in p["at"]], **({"focus": f} if f else {})})
        j = play["jam"]
        if j:
            key = prefix + "jam"
            script[key] = {"t": bi(j["why"]), "s": bi(("", "")), "arts": E.of(j["used"], 3, j["why"][0])}
            gate = {"at": round(a + (b - a) * j["at"], 4), "say": key, "then": "-"}
            gates.append({**gate, "name": bi(j["fix"])} if j["fix"] else {**gate, "by": "wait", "wait": 2.6})

    add(up, "u_", 0, UP)
    steps.append({"id": "pause", "at": list(PAUSE), "focus": [n for n in (lead, "gov") if n in nodes]})
    script["pause"] = {"t": bi(T["lever"]["pause"]), "s": bi(tuple(a + (gap + b if b else "") for a, b, gap in zip(up["end"], up["noJam"] or ("", ""), ("", " ")))), "arts": []}
    add(down, "d_", DOWN, 1)
    script["ready"] = {"t": bi(up["title"]), "s": bi(("拉一次，先看怎么上任，再看怎么离任：" + down["title"][0] + ("" if down["title"][0][-1] in "？。" else "。"),
                                                       "One pull shows how office begins, then how it ends: " + down["title"][1] + ("" if down["title"][1][-1] in "?." else "."))), "arts": E.of(up["used"] + down["used"], say=up["title"][0] + down["title"][0])}
    script["done"] = {"t": bi(down["end"]), "s": bi(up["end"]), "arts": E.of(down["used"], 3, down["end"][0])}
    why = {k: {"t": bi(r.rule(k)), "arts": list(dict.fromkeys(E.of(p["used"], 3, r.rule(k)[0]) + E.of(r.also(k), 2, r.rule(k)[0])))} for k, p in (("up", up), ("down", down))}
    runs = {"main": {"steps": steps, "gates": gates}}
    if down["id"] == "eitherLeaveOrDissolve":
        choices = [{"run": "leave", "name": {"zh": "政府离任", "en": "The government leaves"}}, {"run": "dissolve", "name": {"zh": "解散议会", "en": "Parliament is dissolved"}}]
        fork = [g if g["say"] != "d_jam" else {**{k: v for k, v in g.items() if k != "name"}, "choices": choices} for g in gates]
        runs = {c["run"]: {"steps": steps, "gates": fork, "name": c["name"]} for c in choices}

    holders = concepts(r, "headOfState", "holderStructure")[0]
    majority = lambda a: next((v[1] for v in r.get("government", a) if v[0] == "stated" and isinstance(v[1], dict)), None)
    part = lambda v: v["num"] / v["den"] if v and v.get("den") else None
    pick = lambda role: bi(tuple(r.nm(r.role[role], l) for l in LANGS))
    leader = pick(r.lead)
    leader = bi((tag_zh(leader["zh"], names[0]), tag_en(leader["en"], names[1])))  # 印在名牌上的字要短
    auto = {
        "lead": lead, "leadName": leader, "merged": lead == "head", "holders": {"kind": holders, "n": together(r)},
        "head": {"way": way, "origin": concepts(r, "headOfState", "headOrigin")[0]},
        "from": appointer, "winning": concepts(r, "lead", "winningFormula")[0], "discretion": concepts(r, "lead", "appointerDiscretion")[0],
        "investiture": concepts(r, "government", "investitureRule")[0],
        "voteUp": part(majority("investitureMajority")), "voteDown": part(majority("noConfidenceMajority")),
        "removal": sorted({x for a in ("removalDecider",) for x in concepts(r, "lead", a)}), "dismissal": concepts(r, "lead", "dismissalDiscretion")[0],
        "house": A1, "senate": A2, "review": sorted(set(concepts(r, "topCourt", "reviewLocus"))), "amend": concepts(r, "state", "amendmentSummary")[0],
        "signs": {"head": sign(r, "head", way, "headOfState", "selectionRoute"), "lead": sign(r, "lead", up["id"]), "exit": sign(r, "exit", down["id"]), "ballot": sign(r, "ballot", A1["system"], "firstChamber", "chamberElectionSummary"),
                  "amend": sign(r, "amend", concepts(r, "state", "amendmentSummary")[0], "state", "amendmentSummary"), "local": sign(r, "local", concepts(r, "state", "lawmakingLevels")[0], "state", "lawmakingLevels"),
                  "review": [sign(r, "review", x, "topCourt", "reviewLocus") for x in sorted(set(concepts(r, "topCourt", "reviewLocus")))], "house": seat_sign(A1), "senate": seat_sign(A2) if A2 else None},
        "words": {k: bi(v) for k, v in WORDS.items()},
        "local": {"levels": concepts(r, "state", "lawmakingLevels")[0], "rule": concepts(r, "local", "unitRulePower")[0] if "local" in r.role else "open", "words": concepts(r, "state", "structureSelfDescription")},
        **{k: {"id": x["id"], "steps": [p["id"] for p in x["steps"]], "gate": n, "tap": bool(x["jam"] and x["jam"]["fix"] and x["jam"]["fix"][0].startswith("点一下"))} for k, x, n in (("up", up, 0 if up["jam"] else -1), ("down", down, len(gates) - 1 if down["jam"] else -1))},
        "lever": {"runs": runs}}
    doc = {"id": cc, "name": bi(names), "native": native, "figures": {}, "nodes": nodes, "relations": relations, "chapters": chapters, "practice": [], "story": [],
           "lever": {"name": {"zh": "上任和离任", "en": "Into office and out"}, "native": "", "why": why}, "script": script, "motion": {}, "articles": E.used,
           "sources": {k: E.sources[k] for k in dict.fromkeys(a["src"] for a in E.used.values())}, "auto": auto}
    doc = tidy(bind(doc))
    doc["sources"] = {k: v for k, v in doc["sources"].items() if k in {a["src"] for a in doc["articles"].values()}}
    return (agree(doc, nodes["head"]["name"]["en"]) if (auto["holders"].get("n") or 1) > 1 else doc), plain_names


def bind(doc):
    """同一部法同一条里引了几段的：重复的去掉，其余按款排好。网页按键名把它们排成一组"""
    arts, move, groups = doc["articles"], {}, {}
    for k, a in arts.items():
        groups.setdefault((a["law"]["zh"], a["no"]["zh"]), []).append(k)
    solid = lambda t: re.sub(r"[\W_]+", "", t).lower()
    whole = lambda a: solid(a.get("orig") or a["text"]["zh"])
    order = lambda k: [int(x) for x in re.findall(r"\d+", arabic((arts[k].get("para") or {"zh": ""})["zh"]))]
    for ks in groups.values():
        for k in list(ks):   # 一段包在另一段里，只留长的
            over = next((q for q in ks if q != k and "own" not in arts[k] and whole(arts[k]) in whole(arts[q]) and (whole(arts[k]) != whole(arts[q]) or "own" in arts[q] or ks.index(q) < ks.index(k))), None)
            if over:
                ks.remove(k)
                move[k] = over
        if len(ks) > 1:
            base = ks[0]
            for i, k in enumerate(sorted(ks, key=order), 1):
                move[k] = f"{base}-{i}"

    def to(k):
        while k in move and move[k] != k:
            k, was = move[k], k
            if was not in arts or k not in arts:
                break
        return k

    def walk(x):
        if isinstance(x, list):
            return [walk(v) for v in x]
        if not isinstance(x, dict):
            return x
        return {k: list(dict.fromkeys(to(a) for a in v)) if k == "arts" else to(v) if k == "art" else walk(v) for k, v in x.items()}

    gone = {k for k, v in move.items() if v in arts}
    laws = {a["law"]["zh"] for a in arts.values() if "other" not in a}
    if len(laws) > 1:   # 有几部宪法性法律的国家，条号前都写上是哪一部
        for a in arts.values():
            if "other" not in a:
                a.update(Evidence.beside(bare_law(a["law"]["zh"]) if HAN.search(a["law"]["zh"]) else title_short(a["law"]["zh"]), title_short(a["law"]["en"]), a["no"]["zh"], a["no"]["en"]))
    kept = {to(k): a for k, a in arts.items() if k not in gone}
    return {**{k: walk(v) if k not in ("sources", "auto") else v for k, v in doc.items() if k != "articles"}, "articles": kept}


# 星空里筛这几项，找得出“上任和离任都是这两型”的国家。数字越小越先用：先用定出这两型的那几项
SIFT = {"investitureRule": 1, "selectionRoute": 1, "appointerDiscretion": 1.5, "confidenceType": 1, "noConfidenceEffect": 1, "headOrigin": 3, "executivePattern": 3}


def sift(ids, facets, parent):
    """星空里用哪几个条件能正好筛出这几国。条件少的、说得清楚的先试；网页的筛法见 web/src/data/query.ts"""
    def keys(cc, dim):
        f = facets[cc][dim]
        return ["~" + f["s"]] if f["s"] != "stated" else f.get("v") or [f["n"]["en"]]

    def above(k):
        out = {k}
        while parent.get(k):
            k = parent[k]
            out.add(k)
        return out
    tries = []
    for dim, first in SIFT.items():
        have = sorted((keys(cc, dim) for cc in ids), key=len)
        shared = [[k] for k in have[0] if all(k in h for h in have)]   # 几国共有的取值；没有共有的，就把各国的都选上
        for want in shared or [list(dict.fromkeys(h[0] for h in have))]:
            lit = {cc for cc in facets if any(q in want for k in keys(cc, dim) for q in above(k))}
            tries.append((dim, want, lit, first + 0.5 * len(want) + sum(k[0] == "~" for k in want)))
    enter, leave = {"investitureRule", "selectionRoute", "appointerDiscretion"}, {"confidenceType", "noConfidenceEffect"}
    sets = [D for n in range(1, len(SIFT) + 1) for D in itertools.combinations(tries, n) if len({x[0] for x in D}) == n]
    sets.sort(key=lambda D: sum(x[3] for x in D) + 3 * (not enter & {x[0] for x in D}) + 3 * (not leave & {x[0] for x in D}))
    D = next((D for D in sets if set.intersection(*(x[2] for x in D)) == set(ids)), None)
    return D and {"by": D[0][0], "filters": [{"dim": x[0], "keys": x[1]} for x in D]}


def levers(T, rs, index):
    """全部国家的拉杆归成几型，手工画的几国也在内：每型的说明和国数，每国是哪两型，同一组合的有哪几国、星空里怎么筛出来"""
    of, sets, facets = {}, collections.defaultdict(list), {c["id"]: c["facets"] for c in index["countries"]}
    for cc, r in rs.items():
        up, down, name = r.typed("up")["id"], r.typed("down")["id"], r.office("headOfState")[1]
        row = {"up": up, "down": down, "lead": bi(r.office(r.lead)), "who": bi(r.leads()), "in": bi(r.brief("up")), "out": bi(r.brief("down"))}
        of[cc] = agree(row, name) if (together(r) or 1) > 1 else row
        sets[up, down].append(cc)
    types = {k: [{"id": x["id"], "zh": x["zh"], "en": x["en"], "what": bi(x["what"]), "n": sum(q[k] == x["id"] for q in of.values())} for x in T["lever"][k]] for k in ("up", "down")}
    parent = next(iter(rs.values())).parent
    return tidy({**{k: [x for x in L if x["n"]] for k, L in types.items()}, "of": of,
                 "same": [{"up": u, "down": d, "ids": ids, "sky": sift(ids, facets, parent)} for (u, d), ids in sorted(sets.items(), key=lambda e: (-len(e[1]), e[0]))]})


PLURAL = {"is": "are", "has": "have", "was": "were", "does": "do"}


def agree(x, name):
    """几个人并列当元首的，英文名字是复数，后面的动词跟着变（句子模板按一个人写的）"""
    if isinstance(x, dict):
        return {k: v if k in ("articles", "sources") else agree(v, name) for k, v in x.items()}
    if isinstance(x, list):
        return [agree(v, name) for v in x]
    verb = "is|has|was|does|serves|appoints|picks|puts|makes|leaves|takes|names|inherits|chooses|stays|signs"
    return re.sub(rf"({re.escape(name)}(?: then| alone| also)?) ({verb})\b", lambda m: f"{m[1]} {PLURAL.get(m[2], m[2].removesuffix('s'))}", x) if isinstance(x, str) else x


def tidy(x, key=""):
    """条文点名的政党统一写“宪法指明的政党”。条文原文里的已经用 quote 换过"""
    if isinstance(x, dict):
        return {k: tidy(v, k) for k, v in x.items()}
    if isinstance(x, list):
        return [tidy(v, key) for v in x]
    return W.clean(x) if isinstance(x, str) and W.PARTY_LEFT.search(x) else x


# ───────── 检查 ─────────

SKIP = {"orig", "native", "num", "url", "src", "id"}
BAD = [(r"[{}]|〔(?!宪法指明)|\bNone\b|\[note\]|undefined", "空位没填上"), (r"。。|，。|，，|：。|  |\. \.|: \.|\bthe the \b|\ba a \b|(?<!\.)\.\.(?!\.)", "标点或词重复"),
       (r"按(惯例|法院判决)[^。]*条文|(By convention|Under court rulings)[^.]*the text", "惯例句里又写条文")]
GIST = 0.5   # 主张里的一句话，有一半的字对得上条文，才算在说这一条
# 内部编号：引文、条文、主张的编号，本机的文件夹，数据里的状态词
LEAK = re.compile(r"引文 ?\d|[Pp]assage \d+\)|(?:Passage|Provision) cited|\b[A-Z]{2}-\d+\b|\bq\d+\b|swarm|scratchpad|[A-Za-z]:[\\/]|\bnoClass\b|判决卡|事实表|主张库")
CODE = re.compile(r"(?<![A-Za-z.@/])[a-z]+[A-Z][A-Za-z]*(?![A-Za-z])")


def check(doc, ids):
    """返回这一国的问题。原文照抄的（articles 的 text、来源名称）只查空不空"""
    out, cc, keyed = [], doc["id"], set(doc["articles"]) | set(doc["sources"])

    def see(where, x, original=False):
        if isinstance(x, dict) and {"zh", "en"} <= set(x) and all(isinstance(x[k], str) for k in LANGS):
            for l in LANGS:
                t = x[l]
                if not t.strip():
                    if not (where.startswith("script") and where.endswith(".s")):
                        out.append((cc, l, where, "空句"))
                    continue
                got = LEAK.search(t) or next((m for m in re.finditer(r"[A-Za-z]\w*\d\w*|\w+-\d+", t) if m[0] in keyed), None)
                if got and not where.endswith(".text"):
                    out.append((cc, l, where, f"露出内部编号 {got[0]}：{t[:80]}"))
                if original:
                    continue
                if l == "en" and HAN.search(t):
                    out.append((cc, l, where, "英文里有汉字：" + t))
                out.extend((cc, l, where, f"{why}：{t}") for p, why in BAD if not where.startswith("articles.") and re.search(p, t))
                out.extend((cc, l, where, f"露出编号 {m}：{t}") for m in CODE.findall(t) if m in ids)
            return
        for k, v in x.items() if isinstance(x, dict) else enumerate(x) if isinstance(x, list) else []:
            if k not in SKIP or isinstance(v, dict):
                see(f"{where}.{k}" if where else str(k), v, original or where.startswith("articles.") and k in ("text", "law") or where.startswith("sources"))
    see("", {k: v for k, v in doc.items() if k != "auto"})
    see("auto", doc["auto"])
    arts = doc["articles"]
    keys = [a for n in doc["nodes"].values() for a in n["arts"]] + [q["art"] for q in doc["relations"] if "art" in q] + [q["art"] for c in doc["chapters"] for q in c["rows"] if "art" in q] + [a for q in (*doc["script"].values(), *doc["lever"].get("why", {}).values()) for a in q["arts"]]
    out += [(cc, "", "条文", f"找不到 {k}") for k in set(keys) - set(arts)]
    out += [(cc, "", "来源", f"找不到 {a['src']}") for a in arts.values() if a["src"] not in doc["sources"]]
    for c in doc["chapters"]:
        if not c["nodes"]:
            out.append((cc, "", c["id"], "这一章没有机构"))
        seen = collections.Counter(row["t"]["zh"] for row in c["rows"])
        out += [(cc, "zh", c["id"], "同一章重复：" + t) for t, n in seen.items() if n > 1]
    return out


def used_names(T, model):
    """模板里写到的本体概念 → 现在的名字。概念编号出现在句子模板的键上"""
    names, found = {c["id"]: [c["zh"], c["en"]] for c in model["concepts"]}, {}

    def walk(x):
        for k, v in x.items() if isinstance(x, dict) else ((None, q) for q in x) if isinstance(x, list) else ():
            if k in names:
                found[k] = names[k]
            walk(v)
    walk(T["roles"])
    return dict(sorted(found.items()))


def sealed(T):
    """模板是照哪一版本体写的，和现在的对不对得上。返回问题"""
    raw = MODEL.read_bytes()
    now, was = hashlib.sha256(raw).hexdigest(), T["model"]
    if now == was["sha256"]:
        return []
    have = {c["id"]: [c["zh"], c["en"]] for c in json.loads(raw)["concepts"]}
    out = [f"模板用到的 {k} 本体里没有了（原来叫{v[0]}）" if k not in have else f"模板用到的 {k} 改了名：{' / '.join(v)} → {' / '.join(have[k])}" for k, v in was.get("names", {}).items() if have.get(k) != v]
    return ["本体改过，模板还是照旧版写的。核对下面这些和新增的概念，改好模板再跑 --seal" + ("" if out else "（模板用到的概念都在，名字也没变）")] + out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("codes", nargs="*")
    ap.add_argument("--check", action="store_true")
    ap.add_argument("--stat", action="store_true")
    ap.add_argument("--seal", action="store_true")
    ap.add_argument("--asof", help="默认跟网页数据用同一天")
    ap.add_argument("--data", default=str(HERE / "web/public/data"), help="tools/web_data.py 写出的文件夹")
    ap.add_argument("--out", default=str(OUT))
    o = ap.parse_args()
    T, public = read(TEMPLATES), Path(o.data)
    if o.seal:
        raw = MODEL.read_bytes()
        model = json.loads(raw)
        T["model"] = {"version": model["version"], "sha256": hashlib.sha256(raw).hexdigest(), "concepts": len(model["concepts"]), "names": used_names(T, model)}
        text, line = TEMPLATES.read_text(encoding="utf-8"), json.dumps(T["model"], ensure_ascii=False)
        TEMPLATES.write_text(re.sub(r'(?m)^  "model": .*$', lambda m: f'  "model": {line},', text, count=1), encoding="utf-8", newline="\n")
        print(f"记下本体 {model['version']}，{len(T['model']['names'])} 个用到的概念")
        return
    index = read(public / "index.json")
    facts = W.Facts(HERE, HERE / "ontology", W.FACTS, o.asof or index["asOf"])
    listed = {c["id"]: c for c in index["countries"]}
    hand = {p.stem for p in (HERE / "data/paper").glob("??.json")} | {p.stem for p in OUT.parent.glob("??.json")} | {p.stem for p in (HERE / "web/src/paper/countries").glob("??.ts")}
    codes = [c for c in (o.codes or sorted(listed)) if c in listed and (o.codes or c not in hand)]
    ids = set(facts.names) | {"headOfState", "headOfGovernment", "firstChamber", "secondChamber", "reviewBody", "topCourt", "seatGroup", "governmentBody"}
    docs, rs, left, bad, unknown, nameless, stat = {}, {}, [], [("", "", "模板", x) for x in sealed(T)], set(), {}, collections.defaultdict(lambda: collections.defaultdict(list))
    for cc in codes if o.codes else sorted(listed):
        table = facts.load(cc)
        if not table:
            left.append(cc)
            continue
        r = Sentences(T, facts.raw, table, facts.derive(cc, table), facts.live)
        rs[cc] = r
        if cc not in codes:   # 手工画的，只算它是哪一型
            continue
        need = [x for x in ("headOfState", "government", "firstChamber") if x not in r.role]
        if need:
            left.append(f"{cc}（缺 {'、'.join(need)}）")
            continue
        c = listed[cc]
        docs[cc], plain_names = build(cc, r, (c["zh"], c["en"]), c.get("native") or c["en"], public)
        for x in plain_names:
            nameless.setdefault(x, []).append(cc)
        bad += check(docs[cc], ids) + [(cc, "", "模板", f"没有空位 {k}") for k in set(r.miss)]
        unknown |= {(cc, *u) for u in r.unknown}
        a = docs[cc]["auto"]
        for k, v in (("上任", a["up"]["id"]), ("离任", a["down"]["id"]), ("元首", a["head"]["way"]), ("第一院", a["house"]["system"]), ("席数", "知道" if a["house"]["seats"] else "不知道"), ("第二院", bool(a["senate"])),
                     ("修宪", a["amend"]), ("审查", "+".join(a["review"])), ("地方", a["local"]["levels"]), ("自称", "+".join(a["local"]["words"]))):
            stat[k][str(v)].append(cc)
    pack = lambda x: json.dumps(x, ensure_ascii=False, separators=(",", ":"))
    out, texts = Path(o.out), {cc: pack(doc) for cc, doc in docs.items()}
    if not o.codes:   # 每一型的说明、每一国的半句话，和国家文件查一样的毛病
        kinds = levers(T, rs, index)
        bad += check({"id": "levers", **{k: {} for k in ("articles", "sources", "nodes", "script", "lever")}, "relations": [], "chapters": [], "auto": kinds}, ids)
        bad += [("levers", "", f"{q['up']} + {q['down']}", "星空里没有一组条件能正好筛出这几国") for q in kinds["same"] if not q["sky"]]
        texts["levers"] = pack(kinds)
    if o.check:
        have = {p.stem: p for p in (*out.glob("??.json"), *out.glob("levers.json"))}
        stale = [f"{cc} 还没有" if cc not in have else f"{cc} 内容旧了" for cc, text in texts.items() if cc not in have or have[cc].read_text(encoding="utf-8") != text] + ([] if o.codes else [f"{cc} 多出来了" for cc in sorted(set(have) - set(texts))])
    else:
        out.mkdir(parents=True, exist_ok=True)
        for cc, text in texts.items():
            (out / f"{cc}.json").write_text(text, encoding="utf-8", newline="\n")
        if not o.codes:
            for p in out.glob("??.json"):
                if p.stem not in docs:
                    p.unlink()
        size = [len(t.encode()) for cc, t in texts.items() if cc in docs]
        print(f"写出 {len(docs)} 国，每国平均 {sum(size) // max(1, len(size)) // 1024} KB，最大 {max(size, default=0) // 1024} KB → {out}")
    if o.stat:
        for k, rows in stat.items():
            print("##", k)
            for v, L in sorted(rows.items(), key=lambda e: -len(e[1])):
                print(f"   {v}：{len(L)}　{' '.join(L)}")
        print("## 资料里没有机构名称，用一般叫法的")
        for k, L in nameless.items():
            print(f"   {k}：{len(L)}　{' '.join(L)}")
    print(f"检查 {len(docs)} 国，问题 {len(bad)} 处；资料不够拼不出的：{'、'.join(left) or '没有'}")
    for x in bad[:60]:
        print("  ", *x)
    if unknown:
        print("模板里没有写的概念：", sorted(unknown)[:20])
    if o.check:
        print("网页数据过期了，跑一次 python -B -X utf8 tools/paper_auto.py：" + "、".join(stale[:20]) + (f"……一共 {len(stale)} 处" if len(stale) > 20 else "") if stale else "网页数据是最新的。")
    if bad or o.check and stale:
        sys.exit(1)


if __name__ == "__main__":
    main()
