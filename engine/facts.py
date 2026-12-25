"""检查 ontology/model.json 和 data/facts/ 里各国的事实。由 atlas.py facts 和 build 调用，每条错误写明是哪一条。"""
import json, re
from collections import Counter, defaultdict
from datetime import date
from . import derive
from .derive import Model, Country, OPS, T, F, live
from .model import DATA, ONTO, read
FACTS = DATA / "facts"

# 用词：评价性词语、制度标签、不该出现的名称
BANNED_ZH = ["民主", "专制", "威权", "独裁", "极权", "总统制", "议会制(?!定)", "半总统", "内阁制", "混合政体", "先进", "落后", "优越", "劣等", "共产党", "傀儡", "橡皮图章"]
BANNED_EN = r"\b(democra\w*|autocra\w*|authoritarian\w*|dictator\w*|totalitarian\w*|(semi-?)?presidential (system|regime|republic)s?|parliamentary (system|regime|republic|government)s?|hybrid regime|westminster|rubber.?stamp|communist|free and fair|flawed|backward)\b"
KINDS = ["blocks", "classes", "schemes", "concepts", "attributes", "relations", "rules", "states"]
TYPES = {"concept", "number", "fraction", "duration", "bool", "ref", "text"}
TIERS = ("core", "full", "front", "derived")
BASIS = ("law", "practice", "judgment"); FORCE = ("inForce", "notYetInForce", "suspended", "notSetUp"); SEARCHED = ("fullText", "clause")
FEW = {"structureBlock", "localBlock", "rightsBlock", "oversightBlock", "emergencyBlock"}

class Log:
    def __init__(s): s.errors, s.warns = [], []
    def err(s, x): s.errors.append(x)
    def warn(s, x): s.warns.append(x)
    def words(s, where, zh, en):
        for w in BANNED_ZH:
            m = re.search(w, zh or "")
            if m: s.err(f"用词 {where}：中文出现“{m.group(0)}”")
        m = re.search(BANNED_EN, en or "", re.I)
        if m: s.err(f"用词 {where}：英文出现 “{m.group(0)}”")
    def pair(s, where, p, words=True):
        if not isinstance(p, dict) or not (p.get("zh") or "").strip() or not (p.get("en") or "").strip(): s.err(f"缺中文或英文 {where}"); return
        if words: s.words(where, p["zh"], p["en"])
        if re.search(r"[一-鿿]", p["en"]): s.err(f"英文里有汉字 {where}")

def chain(tab, i):
    seen = []
    while i:
        if i in seen: return None
        seen.append(i); i = tab[i]["parent"] if i in tab else None
    return seen

def leaves(t, neg=False):
    """逐个走条件树的叶子：(叶子, 是不是在 not 里, 种类)。写法不对就抛 ValueError。"""
    if not isinstance(t, dict): raise ValueError(f"不是条件：{t}")
    ks = set(t)
    if ks in ({"all"}, {"any"}, {"same", "all"}):
        v = t["any"] if "any" in ks else t["all"]
        if not isinstance(v, list) or not v: raise ValueError("all/any 须是非空列表")
        if "same" in ks: yield t, neg, "class"
        for x in v: yield from leaves(x, neg)
    elif ks == {"not"}: yield from leaves(t["not"], not neg)
    elif ks == {"every"}:
        x = t["every"]
        if not isinstance(x, dict) or "attr" not in x: raise ValueError("every 里要写 attr")
        yield x, neg, "every"
    elif ks in ({"noObject"}, {"within"}): yield t, neg, "class"
    elif "attr" in ks and len(ks - {"attr", "among"}) == 1: yield t, neg, "attr"
    else: raise ValueError(f"不认识的写法 {sorted(ks)}")

def checkModel(M, log, claimsOf=None):
    err, pair = log.err, log.pair
    # 1 编号唯一
    where = defaultdict(list)
    for k in KINDS:
        for x in M[k]:
            where[x["id"]].append(k)
            if not re.fullmatch(r"[a-z][A-Za-z0-9]*", x["id"]): err(f"编号不是小驼峰 {k}/{x['id']}")
    for i, ks in where.items():
        if len(ks) > 1: err(f"编号重复 {i}：{'、'.join(ks)}")
    idx = {k: {x["id"]: x for x in M[k]} for k in KINDS}
    C, S, K, A = idx["concepts"], idx["schemes"], idx["classes"], idx["attributes"]
    m = Model(M)
    # 2 名称、定义、判定标准、不是什么、例子都要有
    need = {"blocks": ["def"], "schemes": ["def"], "classes": ["def", "test"], "concepts": ["def", "test"], "attributes": ["def", "test", "ask"], "relations": ["def", "test", "inverse"], "rules": ["because"], "states": ["def", "test"]}
    for k in KINDS:
        for x in M[k]:
            pair(f"{k}/{x['id']} 名称", x)
            for f in need[k]: pair(f"{k}/{x['id']} {f}", x.get(f))
            if "block" in x and x["block"] not in idx["blocks"]: err(f"大块不存在 {k}/{x['id']} → {x['block']}")
            if k in ("classes", "concepts", "attributes", "relations"):
                if not x.get("notSame"): err(f"没写“不是什么” {k}/{x['id']}")
                for n in x.get("notSame", []):
                    pair(f"{x['id']} 易混说明", n)
                    if "id" in n and not any(n["id"] in idx[t] for t in ("concepts", "classes", "attributes", "relations")): err(f"易混概念不存在 {x['id']} → {n['id']}")
                    if n.get("id") == x["id"]: err(f"易混概念指向自己 {x['id']}")
            if k in ("concepts", "attributes", "relations") and not x.get("catchAll") and not m.isDerived(x):
                if not x.get("eg"): err(f"没有例子 {k}/{x['id']}")
                else:
                    pair(f"{x['id']} 例子", x["eg"])
                    for c in x["eg"].get("claims", []):
                        if claimsOf and c not in claimsOf(c.split("-")[0]): err(f"例子的主张不存在 {x['id']} → {c}")
            if k == "concepts":
                if len(x["zh"]) > 14 and "short" not in x: err(f"名称超过 14 字，要有短名 {x['id']}：{x['zh']}")
                if "short" in x:
                    pair(f"{x['id']} 短名", x["short"])
                    if len(x["short"]["zh"]) > 16: err(f"短名超过 16 字 {x['id']}：{x['short']['zh']}")
    # 3 上级存在、无环、同一分类
    for k, tab in (("classes", K), ("concepts", C)):
        for x in tab.values():
            q = x["parent"]
            if q and q not in tab: err(f"上级不存在 {k}/{x['id']} → {q}")
            elif chain(tab, x["id"]) is None: err(f"上级成环 {k}/{x['id']}")
            elif k == "concepts" and q and C[q]["scheme"] != x["scheme"]: err(f"上级在别的分类里 {x['id']} → {q}")
            if k == "concepts" and x["scheme"] not in S: err(f"分类不存在 {x['id']} → {x['scheme']}")
    for (s, z), n in Counter((x["scheme"], x["zh"]) for x in C.values()).items():
        if n > 1: err(f"同一分类里名称重复 {s}：{z}")
    names = {x["zh"]: x["id"] for x in K.values()}
    for x in C.values():
        if x["zh"] in names: err(f"同一个词既当类又当概念：{x['zh']}（{names[x['zh']]} 和 {x['id']}）")
    used = {a.get("scheme") for a in A.values()}
    for s in S:
        if s not in used: err(f"分类没有属性使用 {s}")
        if not any(c["scheme"] == s for c in C.values()): err(f"分类没有概念 {s}")
    # 4 属性
    for a in A.values():
        w = f"attributes/{a['id']}"
        if a["of"] not in K: err(f"{w} 的类不存在：{a['of']}")
        if a["kind"] not in TYPES: err(f"{w} 的 kind 不认识：{a['kind']}")
        if a["kind"] in ("concept", "fraction") and a.get("scheme") not in S: err(f"{w} 的 scheme 不存在：{a.get('scheme')}")
        if a["tier"] not in TIERS: err(f"{w} 的 tier 不对：{a['tier']}")
        if not isinstance(a["many"], bool): err(f"{w} 的 many 不是真假值")
        if m.isDerived(a) != (a["tier"] in ("front", "derived")): err(f"{w}：推导属性的 tier 只能是 front 或 derived，手填的只能是 core 或 full")
        if "takes" in a:
            if a["takes"].get("attr") not in A or any(c not in K for c in a["takes"].get("from", [""])): err(f"{w} 的 takes 指向不存在的属性或类")
            elif A[a["takes"]["attr"]]["scheme"] != a["scheme"]: err(f"{w} 的 takes 和它自己不是同一套分类")
    core = [a for a in A.values() if a["tier"] == "core"]
    if len(core) > 30: err(f"core 属性 {len(core)} 个，超过 30")
    few = [a["id"] for a in core if a["block"] in FEW]
    if len(few) > 7: err(f"国家结构、地方、权利、监督、紧急五块的 core 合计 {len(few)} 个，超过 7：{few}")
    # 5 条件树：规则、onlyWhen、needWhen
    def tree(w, t, deps, raw):
        try: ls = list(leaves(t))
        except ValueError as e: err(f"{w} 条件树：{e}"); return
        for l, neg, kind in ls:
            if kind == "class":
                c = l.get("same") or l.get("noObject") or l.get("within")
                if c not in K: err(f"{w} 写了不存在的类：{c}")
                continue
            ops = [k for k in l if k not in ("attr", "among")]; a = A.get(l["attr"])
            if len(ops) != 1 or ops[0] not in OPS: err(f"{w} 运算不认识：{ops}"); continue
            if not a: err(f"{w} 引用的属性不存在：{l['attr']}"); continue
            if "among" in l and (l["among"] not in K or not m.isa(l["among"], a["of"])): err(f"{w} 的 among 不是 {a['of']} 的下级：{l['among']}")
            op, v = ops[0], l[ops[0]]
            for one in (v if op == "in" else [v]):
                if op in ("gt", "gte", "lt", "lte"):
                    if a["kind"] not in ("number", "fraction") or isinstance(one, bool) or not isinstance(one, (int, float)): err(f"{w} 对 {a['id']} 不能比大小")
                elif isinstance(one, bool):
                    if a["kind"] != "bool": err(f"{w}：{a['id']} 不是真假值")
                elif isinstance(one, (int, float)):
                    if a["kind"] != "number": err(f"{w}：{a['id']} 不是数字")
                elif one in idx["states"] and op != "exact": pass
                elif one not in C or C[one]["scheme"] != a.get("scheme"): err(f"{w}：{a['id']} 没有取值 {one}")
            (deps if m.isDerived(a) else raw).add(a["id"])
    deps, given = defaultdict(set), {r["gives"] for r in M["rules"]}
    for r in M["rules"]:
        w = f"rules/{r['id']}"; dd, raw = set(), set()
        if r["gives"] not in C: err(f"{w} 推出的概念不存在：{r['gives']}"); continue
        tree(w, r["when"], dd, raw)
        for d in dd: deps[C[r["gives"]]["scheme"]].add(A[d]["scheme"])
        for a in raw:
            if A[a]["tier"] != "core" and "needWhen" not in A[a]: err(f"{w} 要用 {a}，但它不是 core，也没写 needWhen，填的人不知道要填")
        for b in r.get("over", []):
            if b not in C or C[b]["scheme"] != C[r["gives"]]["scheme"]: err(f"{w} 的 over 不在同一分类里：{b}")
    for a in A.values():
        for f in ("onlyWhen", "needWhen"):
            if f not in a: continue
            dd, raw = set(), set(); tree(f"attributes/{a['id']} {f}", a[f], dd, raw)
            if dd: err(f"attributes/{a['id']} 的 {f} 只能用手填的属性：{sorted(dd)}")
            if a["id"] in raw: err(f"attributes/{a['id']} 的 {f} 引用了自己")
            if f == "needWhen" and a["tier"] != "full": err(f"attributes/{a['id']}：needWhen 只写在 full 属性上")
    def loop(i, path=()):
        if i in path: err(f"onlyWhen 循环引用：{' → '.join(path + (i,))}"); return
        if "onlyWhen" in A.get(i, {}):
            try: nxt = {l["attr"] for l, _, k in leaves(A[i]["onlyWhen"]) if k != "class"}
            except ValueError: return
            for n in nxt: loop(n, path + (i,))
    for i in A: loop(i)
    for s in m.rules:
        n = [a["id"] for a in A.values() if a.get("scheme") == s and "takes" not in a]
        if len(n) != 1: err(f"推导分类 {s} 应当只有一个属性直接使用，实有 {n}")
        miss = [c["id"] for c in C.values() if c["scheme"] == s and c["id"] not in given]
        if miss: err(f"推导分类 {s} 有概念没有规则：{miss}")
    def cyc(s, path=()):
        if s in path: err(f"规则循环依赖：{' → '.join(path + (s,))}"); return
        for d in deps[s]: cyc(d, path + (s,))
    for s in list(deps): cyc(s)
    for s in S.values():
        q = s.get("minorShare")
        if not q: continue
        if q.get("attr") not in A or q.get("weight") not in A or q.get("among") not in K or any(x not in A for x in q.get("on", [""])): err(f"schemes/{s['id']} 的 minorShare 指向不存在的属性或类")
        elif A[q["weight"]]["kind"] != "number" or not 0 < q.get("share", 0) < 0.5: err(f"schemes/{s['id']} 的 minorShare 席数要是数字，比例要在 0 和 0.5 之间")
        elif "needWhen" not in A[q["weight"]] and A[q["weight"]]["tier"] != "core": err(f"schemes/{s['id']} 的 minorShare 要用 {q['weight']}，但没有要求填")
    if [s["id"] for s in M["states"]] != ["stated", "deferred", "silent", "excluded", "na", "open"]: err("states 不是规定的六种")
    return m, core

def checkActions(M, ACT, log):
    """关系和 170 种动作。"""
    seen = Counter(); K = {x["id"] for x in M["classes"]}
    for r in M["relations"]:
        for e in ("from", "to"):
            if r[e] not in K: log.err(f"relations/{r['id']} 的 {e} 类不存在：{r[e]}")
        seen.update(r["actions"])
    for a in ACT:
        if seen[a] == 0: log.err(f"动作没有归进任何关系：{a}（{ACT[a]['zh']}）")
        if seen[a] > 1: log.err(f"动作归了 {seen[a]} 次：{a}")
    for a in seen:
        if a not in ACT: log.err(f"关系里写了不存在的动作：{a}")
    return sum(1 for a in ACT if seen[a] == 1)

def valueOk(m, a, v, objs, w, log):
    err, C, k = log.err, m.C, a["kind"]
    num = lambda x: isinstance(x, (int, float)) and not isinstance(x, bool)
    if k == "concept":
        if not isinstance(v, str) or v not in C or C[v]["scheme"] != a["scheme"]: err(f"{w} 取值不在 {a['scheme']} 里：{v}")
    elif k == "number":
        if isinstance(v, dict):
            if set(v) not in ({"min", "max"}, {"min"}) or not all(num(x) for x in v.values()) or v["min"] > v.get("max", v["min"]): err(f"{w} 范围写法不对：{v}")
        elif not num(v): err(f"{w} 不是数字：{v}")
    elif k == "fraction":
        if not isinstance(v, dict) or not {"num", "den", "of"} <= set(v) or set(v) - {"num", "den", "of", "more"}: err(f"{w} 分数写法不对：{v}")
        elif v["of"] not in C or C[v["of"]]["scheme"] != a["scheme"]: err(f"{w} 分母不认识：{v['of']}")
        elif v["den"] is None and v["of"] != "fixedNumber": err(f"{w} 没写分母：{v}")
        elif v["den"] is not None and not 0 < v["num"] <= v["den"]: err(f"{w} 分数要在 0 和 1 之间，没有门槛的不要写 0：{v}")
    elif k == "duration":
        if not isinstance(v, dict) or set(v) != {"n", "unit"} or v["unit"] not in ("hour", "day", "week", "month", "year"): err(f"{w} 时长写法不对：{v}")
    elif k == "bool":
        if not isinstance(v, bool): err(f"{w} 不是真假值：{v}")
    elif k == "ref":
        if v not in objs: err(f"{w} 指向不存在的对象：{v}")
    elif k == "text": log.pair(w, v)

def cited(x, w, claims, log, sources=None):
    """有主张编号，或者用 cite 写明条款、原文、国家资料里的来源键；网页是来源的分页时另写 url。"""
    for c in x.get("claims") or []:
        if c not in claims: log.err(f"{w} 主张不存在：{c}")
    q = x.get("cite")
    if q is not None and (not isinstance(q, dict) or set(q) - {"url"} != {"article", "quote", "source"} or not all(isinstance(z, str) and z.strip() for z in q.values())): log.err(f"{w} 的 cite 要写全 article、quote、source")
    elif q and sources is not None and q["source"] not in sources: log.err(f"{w} 的来源不在国家资料里：{q['source']}")
    return bool(x.get("claims") or q)

def checkCountry(cc, t, m, claims, entities, log, day=None, sources=None):
    err, pair, A, C, K = log.err, log.pair, m.A, m.C, m.K
    day = day or date.today().isoformat(); objs = {}
    for o in t["objects"]:
        w = f"{cc}/{o['id']}"
        if o["id"] in objs: err(f"{w} 对象编号重复")
        objs[o["id"]] = o
        if o["class"] not in K: err(f"{w} 的类不存在：{o['class']}")
        if "entity" in o and entities is not None and o["entity"] not in entities: err(f"{w} 的实体不在国家资料里：{o['entity']}")
        pair(f"{w} 名称", o, o["class"] != "state")            # 国名照官方写法，不查用词
    for o in objs.values():
        q, seen = o.get("partOf"), [o["id"]]
        while q:
            if q not in objs: err(f"{cc}/{o['id']} 的 partOf 不存在：{q}"); break
            if q in seen: err(f"{cc}/{o['id']} 的 partOf 成环"); break
            seen.append(q); q = objs[q].get("partOf")
    if log.errors and any(x.startswith(cc) and ("的类不存在" in x or "partOf" in x) for x in log.errors): return None
    kinds = lambda c: [o["id"] for o in objs.values() if m.isa(o["class"], c)]
    if len(kinds("state")) != 1: err(f"{cc} 国家对象要正好一个")
    if len(kinds("firstChamber") + kinds("soleChamber")) > 1: err(f"{cc} 第一院（或唯一一院）只能有一个：{kinds('firstChamber') + kinds('soleChamber')}")
    # 写明没有的对象
    for n in t.get("noObjects", []):
        w = f"{cc}/noObjects {n.get('class') if isinstance(n, dict) else n}"
        if not isinstance(n, dict) or n.get("class") not in K: err(f"{w} 要写成 {{class, claims 或 cite, note}}，类要存在"); continue
        if kinds(n["class"]): err(f"{w}：写了没有，却建了对象 {kinds(n['class'])}")
        if not cited(n, w, claims, log, sources): err(f"{w} 没有依据")
        pair(f"{w} note", n.get("note"))
    # 逐个值
    got = defaultdict(list)
    for v in t["values"]:
        w = f"{cc}/{v['obj']}.{v['attr']}"; a, o = A.get(v["attr"]), objs.get(v["obj"])
        if not a: err(f"{w} 属性不存在"); continue
        if not o: err(f"{w} 对象不存在"); continue
        if m.isDerived(a): err(f"{w} 是推导属性，不能手填")
        if not m.isa(o["class"], a["of"]): err(f"{w} 属性属于 {a['of']}，对象是 {o['class']}")
        if v["state"] not in m.states: err(f"{w} 状态不认识：{v['state']}"); continue
        if v.get("basis") not in BASIS: err(f"{w} 的 basis 不对：{v.get('basis')}（只有 {'、'.join(BASIS)}）")
        if v.get("force", "inForce") not in FORCE: err(f"{w} 的施行状态不认识：{v['force']}（只有 {'、'.join(FORCE)}）")
        if v["state"] == "stated":
            if v["value"] is None: err(f"{w} 写明了却没有值")
            else: valueOk(m, a, v["value"], objs, w, log)
        elif v["value"] is not None: err(f"{w} 状态是 {v['state']}，值应当为空")
        has = cited(v, w, claims, log, sources)
        if v["state"] in ("stated", "deferred", "excluded") and not has: err(f"{w} 状态是 {v['state']}，没有主张，也没有 cite")
        if v["state"] == "silent":
            if v.get("searched") not in SEARCHED: err(f"{w} 填了条文没写，没写 searched（fullText 或 clause）；没查过的改填还没核实")
            if not v.get("note"): err(f"{w} 填了条文没写，note 没写读了哪些条")
        elif "searched" in v: err(f"{w} 只有条文没写才用 searched")
        if "complete" in v:
            if not a["many"]: err(f"{w} 不能多选，不用写 complete")
            elif not isinstance(v["complete"], bool) or v["state"] != "stated": err(f"{w} 的 complete 只能是真假值，而且只写在有值的条目上")
        if v["state"] == "stated" and a["kind"] == "concept" and C.get(v["value"], {}).get("catchAll") and not v.get("note"): err(f"{w} 填了“其他”，note 没写原文意思")
        if v.get("basis") == "practice" and v["state"] == "stated" and not v.get("note"): err(f"{w} 依据是惯例，note 没写是什么惯例")
        bad = [d for d in ("from", "until") if d in v and not re.fullmatch(r"\d{4}-\d{2}-\d{2}", str(v[d]))]
        for d in bad: err(f"{w} {d} 不是日期：{v[d]}")
        if not bad and "from" in v and "until" in v and v["from"] >= v["until"]: err(f"{w} 的 from 要早于 until")
        if v.get("force", "inForce") == "notYetInForce" and not v.get("note"): err(f"{w} 还没施行，note 没写什么时候施行")
        if "note" in v: pair(f"{w} note", v["note"])
        got[v["obj"], v["attr"]].append(v)
    # 同一题的几条放在一起看
    for (ob, at), vs in got.items():
        w = f"{cc}/{ob}.{at}"; now = [v for v in vs if live(v, day)]; real = [v for v in vs if v.get("force", "inForce") == "inForce"]
        if real and not now: err(f"{w} 只有过去或将来的值，没有现行的值")
        if not real and not any(v["state"] == "open" for v in vs): log.warn(f"{w} 的值都没有施行，推导时算还没核实")
        span = lambda v: (v.get("from", "0000-00-00"), v.get("until", "9999-99-99"))
        if not A[at]["many"]:
            xs = sorted(real, key=span)
            for x, y in zip(xs, xs[1:]):
                if span(y)[0] < span(x)[1]: err(f"{w} 不能多选，{max(span(x)[0], span(y)[0]).replace('0000-00-00', '现在')} 起同时有两个有效值")
                elif span(y)[0] > span(x)[1]: err(f"{w} 旧值到 {span(x)[1]} 为止，新值从 {span(y)[0]} 起，中间空了一段；新值的 from 要等于旧值的 until")
        if len(now) > 1 and any(v["state"] != "stated" for v in now): err(f"{w} 有值又有别的状态")
        if len({json.dumps(v["value"], sort_keys=True) for v in now}) < len(now): err(f"{w} 同一个值写了两遍")
        if A[at]["many"] and len({bool(v.get("complete")) for v in now if v["state"] == "stated"}) > 1: err(f"{w} 的 complete 要么都写，要么都不写")
    # 该答的都答了；不该问的没有乱填
    X = Country(t, m, day)
    for a in A.values():
        if m.isDerived(a) or a["tier"] == "full" and "needWhen" not in a and "onlyWhen" not in a: continue
        fit = [o for o in objs if X.fits(o, a["of"])]
        if a["tier"] == "core" and not fit and not X.none(a["of"]): err(f"{cc} 没有可以回答 core 属性 {a['id']} 的对象（{K[a['of']]['zh']}）；确实没有的写进 noObjects")
        for o in fit:
            here = got.get((o, a["id"])); ask = X.asked(o, a)
            if ask is F:
                if here and any(v["state"] not in ("na", "open") for v in here): err(f"{cc}/{o}.{a['id']} 在这种情形下不问，却填了值")
            elif not here:
                if a["tier"] == "core": err(f"{cc}/{o} 没答 core 属性 {a['id']}")
                elif X.needed(o, a) is T: err(f"{cc}/{o} 要补 {a['id']}（{a['zh']}），推导要用；没查到就填还没核实")
    # 互相矛盾的填法
    prop = lambda o, at: [v["value"] for v in X.vals.get((o, at), []) if v["state"] == "stated"]
    isa = lambda c, anc: anc in m.up(C, c)
    for o in objs:
        if 1 in prop(o, "seatsPerDistrict") and any(isa(x, "proportionalRule") for x in prop(o, "winningFormula")): err(f"{cc}/{o} 一席选区不可能按比例分席")
        if any(x in ("quotaTransfer", "rankedElimination", "pointsRule") for x in prop(o, "winningFormula")) and any(x != "rankCandidates" for x in prop(o, "ballotForm")): err(f"{cc}/{o} 当选规则要排序，选票却不是排序")
        if prop(o, "firstRoundShare") and not any(x in ("overHalf", "setShare", "topListTakesAll") for x in prop(o, "winningFormula")): err(f"{cc}/{o} 有首轮比例，当选规则却不是过线当选")
        if any(v["state"] in ("silent", "excluded") for v in X.vals.get((o, "noConfidenceEffect"), [])) and prop(o, "successorRequired"): err(f"{cc}/{o} 没有不信任表决，却填了要不要接任人")
        if "allottedToParties" in prop(o, "selectionRoute") and any(x != "noOwnVote" for x in prop(o, "votesPerVoter")): err(f"{cc}/{o} 按别组结果分给名单的席位，没有单独一票")
    roles = [x for o in objs for x in prop(o, "officeRole")]
    if kinds("office") and not any(isa(x, "headOfStateRole") or x == "highestOtherOffice" for x in roles): log.warn(f"{cc} 没有职位填国家元首")
    return objs

def tally(cc, t, m):
    A = m.A; core = [v for v in t["values"] if A.get(v["attr"], {}).get("tier") == "core"]; n = Counter(v["state"] for v in core); full = Counter(v["state"] for v in t["values"])
    wait = sum(1 for v in t["values"] if v.get("cite") and not v.get("claims"))
    return f"  {cc}：对象 {len(t['objects'])}，值 {len(t['values'])}（还没核实 {full['open']}，直接引条文 {wait}）；core 值 {len(core)}：" + "，".join(f"{s} {n[s]}" for s in ("stated", "deferred", "silent", "excluded", "na", "open"))

def countries():
    return sorted(p.stem for p in FACTS.glob("??.json"))

def verify(ccs=None, day=None):
    """检查定义和各国事实。返回（错误和提醒，各国几行统计）。"""
    M, log, claims, report, others = read(ONTO / "model.json"), Log(), {}, [], defaultdict(set)
    def claimsOf(cc):
        if cc not in claims: claims[cc] = {c["id"] for c in read(DATA / f"{cc}.json")["claims"]} if (DATA / f"{cc}.json").exists() else set()
        return claims[cc]
    m, _ = checkModel(M, log, claimsOf); checkActions(M, read(ONTO / "actions.json"), log)
    for cc in ccs or countries():
        t, d = read(FACTS / f"{cc}.json"), read(DATA / f"{cc}.json")
        checkCountry(cc, t, m, claimsOf(cc), d["entities"], log, day, d["sources"]); report.append(tally(cc, t, m))
        for v in t["values"]:
            if v["state"] == "stated" and isinstance(v["value"], str) and m.C.get(v["value"], {}).get("catchAll"): others[v["value"]].add(cc)
    for c, who in others.items():
        if len(who) > 3: log.warn(f"“其他”用得多了：{m.C[c]['scheme']} 有 {len(who)} 国（{'、'.join(sorted(who))}），考虑加一个概念")
    return log, report

def derived(ccs=None, day=None):
    """各国由规则推出的类别，写进 exports/derived.json。"""
    m = derive.load(); day = day or read(DATA / "edition.json")["observedOn"]
    return {"asOf": day, "results": {cc: derive.run(read(FACTS / f"{cc}.json"), m, day) for cc in ccs or countries()}}
