"""按 model.json 的规则推导类别。

由 atlas.py facts 和 atlas.py build 调用。写法说明见 ontology/FORMAT.md。

规则怎么算：
1. 条件 {attr, 运算} 问“有没有一个值符合”。{every:{…}} 问“是不是每一个都符合”：不适用的跳过；没写、交给法律、没核实都算还不知道。
2. 属性属于哪个类就看哪些对象：对象自己；自己没有，看它下面的（partOf），再看它上面的；国家看全国的。among 可以限定对象的类。
3. 一个对象都没建，算还不知道，并在 missing 里写“没有建”。国家文件 noObjects 里写明没有的，才算没有。
4. {same:类, all:[…]} 要求几个条件落在同一个对象上。
5. 取值按分类树算：值是下级概念，也符合上级。值只记到上级、条件问下级，是还不知道。exact 只认写的那一个概念本身。
6. open、deferred 算还不知道。silent、excluded、na 没有值，算不符合；靠 silent 才成立的列在 silentUsed，靠惯例或判决的列在 practiceUsed。
7. 可多选的属性放在 not 里，要有 complete:true（已查全）才算“没有别的”，否则算还不知道。
8. 只有今天（或 --asof 那天）有效而且已经施行的值参加计算：from ≤ 那天，并且没有 until 或 until 晚于那天；force 不是 inForce 的不算。
9. 几条规则同时成立时，只留最细的概念；规则写了 over 的，压过 over 里列的概念。
10. 分类写了 minorShare 的（整院选举方式）：同一类办法的席位合计不超过直选席位 5% 的，先不看，列进 minorSeats。席数不明、定不了过没过线的，两种都算一遍，结果一样才算推出。

每个对象都有一条结果，status 是：
derived 推出来了；unknown 缺数据（missing 列出缺什么）；noClass 数据齐了但现有几类都不合；notApplicable 这个对象不问这一题。
"""
import json
from datetime import date
from itertools import product
from .model import ONTO
T, F, U = True, False, None          # 成立、不成立、还不知道
OPS = ("is", "in", "exact", "gt", "gte", "lt", "lte")
INF = float("inf")

class Model:
    def __init__(s, m):
        s.m = m
        s.C = {c["id"]: c for c in m["concepts"]}; s.K = {c["id"]: c for c in m["classes"]}; s.A = {a["id"]: a for a in m["attributes"]}
        s.S = {x["id"]: x for x in m["schemes"]}; s.states = {x["id"] for x in m["states"]}
        s.rules = {}
        for r in m["rules"]: s.rules.setdefault(s.C[r["gives"]]["scheme"], []).append(r)
        s.derived = [a for a in m["attributes"] if a.get("scheme") in s.rules]
    def isDerived(s, a): return a.get("scheme") in s.rules
    def up(s, tab, i):
        out = []
        while i: out.append(i); i = tab[i]["parent"]
        return out
    def isa(s, cls, anc): return anc in s.up(s.K, cls)

def load(): return Model(json.loads((ONTO / "model.json").read_text(encoding="utf-8")))

def live(v, day):
    """这个值在那一天有没有效。"""
    return v.get("from", "") <= day and ("until" not in v or v["until"] > day) and v.get("force", "inForce") == "inForce"
def span(x):
    """数字或范围 → (最小, 最大)"""
    return (x["min"], x.get("max", INF)) if isinstance(x, dict) else (x, x)
def fresh(mask=None): return {"missing": set(), "silent": set(), "practice": set(), "used": set(), "mask": mask}

class Country:
    def __init__(s, t, model, day=None):
        s.t, s.m, s.day = t, model, day or date.today().isoformat()
        s.objs = {o["id"]: o for o in t["objects"]}; s.cache = {}; s.vals = {}
        s.gone = [n["class"] for n in t.get("noObjects", []) if isinstance(n, dict) and n.get("class") in model.K]
        for v in t["values"]:
            if live(v, s.day): s.vals.setdefault((v["obj"], v["attr"]), []).append(v)
    # ---- 找对象、找值
    def fits(s, o, cls): return s.m.isa(s.objs[o]["class"], cls)
    def under(s, o):
        kids = [k for k, x in s.objs.items() if x.get("partOf") == o]
        return kids + [g for k in kids for g in s.under(k)]
    def scope(s, o, cls):
        if cls == "state" or s.objs[o]["class"] == "state": return [x for x in s.objs if s.fits(x, cls)]
        if s.fits(o, cls): return [o]
        low = [x for x in s.under(o) if s.fits(x, cls)]
        if low: return low
        p = s.objs[o].get("partOf")
        while p:
            if s.fits(p, cls): return [p]
            p = s.objs[p].get("partOf")
        return []
    def none(s, cls): return any(g in s.m.up(s.m.K, cls) for g in s.gone)
    def unbuilt(s, o, cls): return f"{o}：没有建“{s.m.K[cls]['zh']}”对象"
    def asked(s, o, a): return s.ev(o, a["onlyWhen"], fresh()) if "onlyWhen" in a else T
    def needed(s, o, a): return s.ev(o, a["needWhen"], fresh()) if "needWhen" in a else F
    def get(s, o, a): return s.vals.get((o, a["id"])) or [{"state": "na" if s.asked(o, a) is F else "open", "value": None}]
    def find(s, o, l, why):
        """条件问到的对象；一个都没建时返回 None（还不知道）。"""
        a = s.m.A[l["attr"]]; cls = l.get("among") or a["of"]; objs = s.scope(o, cls)
        if not objs:
            if s.none(cls): return []
            why["missing"].add(s.unbuilt(o, cls)); return None
        if why["mask"] and a["id"] in why["mask"][0]: objs = [x for x in objs if x in why["mask"][1]]
        return objs
    # ---- 单个条件
    def mark(s, x, a, v, got, why):
        k = f"{x}.{a['id']}"
        if got is U: why["missing"].add(k)
        if got is T and v["state"] != "silent": why["used"].add(k)
        if v["state"] == "silent": why["silent"].add(k)
        if v.get("basis") in ("practice", "judgment"): why["practice"].add(k)
    def sub(s, x, a, want, why):
        """推导属性的取值：(是否符合, 推导结果)。"""
        d = s.derive(x, a); up = lambda c: s.m.up(s.m.C, c)
        got = T if any(w in up(c) for c in d["is"] for w in want) else U if any(w in up(c) for c in d["maybe"] for w in want) or (d["status"] == "unknown" and not d["maybe"]) else F
        if got is U: why["missing"] |= set(d["missing"])
        for k, n in (("silent", "silentUsed"), ("practice", "practiceUsed"), ("used", "used")): why[k] |= set(d[n])
        return got, d
    @staticmethod
    def either(a, b): return T if a is T or b is T else U if a is U or b is U else F
    def leaf(s, o, l, why, neg):
        a = s.m.A[l["attr"]]; op = next(k for k in l if k in OPS); want = l[op] if op == "in" else [l[op]]
        objs = s.find(o, l, why)
        if objs is None: return U
        res = F
        for x in objs:
            if s.m.isDerived(a): res = s.either(res, s.sub(x, a, want, why)[0]); continue
            vs = s.get(x, a); hit = F
            for v in vs:
                got = s.test(a, v, op, want); s.mark(x, a, v, got, why); hit = s.either(hit, got)
            if neg and a["many"] and hit is F and any(v["state"] == "stated" for v in vs) and not any(v.get("complete") for v in vs):
                why["missing"].add(f"{x}.{a['id']}：没有标明已查全"); hit = U
            res = s.either(res, hit)
        return res
    def test(s, a, v, op, want):
        C, up = s.m.C, lambda i: s.m.up(s.m.C, i)
        if op in ("is", "in") and any(isinstance(w, str) and w in s.m.states for w in want):
            return U if v["state"] == "open" else v["state"] in want
        if v["state"] in ("open", "deferred"): return U
        if v["state"] != "stated": return F
        x = v["value"]
        if op in ("is", "in", "exact"):
            if a["kind"] == "fraction": x = x["of"]
            if isinstance(x, str) and x in C:
                if op == "exact": return x in want
                if any(w in up(x) for w in want): return T
                return U if any(x in up(w)[1:] for w in want) else F
            if isinstance(x, dict) and "min" in x:
                lo, hi = span(x)
                return T if lo == hi and lo in want else U if any(lo <= w <= hi for w in want) else F
            return any(isinstance(x, bool) == isinstance(w, bool) and x == w for w in want)
        if a["kind"] == "fraction":
            if x["den"] is None: return U
            lo = hi = x["num"] / x["den"]
        else: lo, hi = span(x)
        w = want[0]; f = {"gt": lambda n: n > w, "gte": lambda n: n >= w, "lt": lambda n: n < w, "lte": lambda n: n <= w}[op]
        return T if f(lo) and f(hi) else U if f(lo) or f(hi) else F
    def every(s, o, l, why):
        """每一个对象都有写明的值而且都符合。"""
        a = s.m.A[l["attr"]]; op = next(k for k in l if k in OPS); want = l[op] if op == "in" else [l[op]]
        objs = s.find(o, l, why)
        if objs is None: return U
        out = []
        for x in objs:
            if s.m.isDerived(a):
                got, d = s.sub(x, a, want, why)
                if d["status"] == "notApplicable": continue
                if d["status"] == "noClass": got = U; why["missing"].add(f"{x}.{a['id']}：现有几类都不合")
                elif got is T and not all(any(w in s.m.up(s.m.C, c) for w in want) for c in d["is"]): got = F
                out.append(got); continue
            vs = [v for v in s.get(x, a) if v["state"] != "na"]
            for v in vs:
                got = U if v["state"] in ("open", "deferred", "silent") else s.test(a, v, op, want)
                s.mark(x, a, {**v, "state": "stated"}, got, why); out.append(got)
                if v["state"] == "silent": why["missing"].discard(f"{x}.{a['id']}"); why["missing"].add(f"{x}.{a['id']}：条文没写")
            if vs and a["many"] and all(v["state"] == "stated" for v in vs) and not any(v.get("complete") for v in vs):
                why["missing"].add(f"{x}.{a['id']}：没有标明已查全"); out.append(U)
        return F if F in out or not out else U if U in out else T
    # ---- 条件树
    def ev(s, o, t, why, neg=False):
        if "same" in t:
            objs = s.scope(o, t["same"]); res = F
            if not objs and not s.none(t["same"]): why["missing"].add(s.unbuilt(o, t["same"])); return U
            for x in objs: res = s.either(res, s.ev(x, {"all": t["all"]}, why, neg))
            return res
        if "all" in t: r = [s.ev(o, x, why, neg) for x in t["all"]]; return F if F in r else U if U in r else T
        if "any" in t: r = [s.ev(o, x, why, neg) for x in t["any"]]; return T if T in r else U if U in r else F
        if "not" in t: r = s.ev(o, t["not"], why, not neg); return U if r is U else not r
        if "every" in t: return s.every(o, t["every"], why)
        if "noObject" in t: return T if s.none(t["noObject"]) else F if s.scope(o, t["noObject"]) else U
        if "within" in t: p = s.objs[o].get("partOf"); return T if p and (s.fits(p, t["within"]) or s.ev(p, t, why)) else F
        return s.leaf(o, t, why, neg)
    # ---- 5% 线
    def split(s, o, spec):
        """整院：分出直选席位，再把合计不超过 5% 的办法拿开。
        返回 (几种可能留下的席位组, 拿开的, 不经直选的, 缺哪些席数)。"""
        A = s.m.A; kin = A[spec["attr"]]; other, fam, lack = [], {}, set()
        size = lambda g: next((span(v["value"]) for v in s.get(g, A[spec["weight"]]) if v["state"] == "stated"), (0, INF))
        def show(g, **k): lo, hi = size(g); return {"obj": g, "seats": lo if lo == hi else None if hi == INF else [lo, hi], **k}
        for g in s.scope(o, spec["among"]):
            keep = s.leaf(g, spec["keep"], fresh(), False)
            if keep is F: other.append(show(g, route=[v["value"] or v["state"] for v in s.get(g, A[spec["keep"]["attr"]])])); continue
            tops = {s.m.up(s.m.C, c)[-1] for c in s.derive(g, kin)["is"]}
            fam.setdefault(tops.pop() if keep is T and len(tops) == 1 else "?", []).append(g)
        if len(fam) < 2: return [{g for gs in fam.values() for g in gs}], [], other, lack
        tot = {f: (sum(size(g)[0] for g in gs), sum(size(g)[1] for g in gs)) for f, gs in fam.items()}
        minor, sure, unsure = [], set(), []
        for f, gs in fam.items():
            lo, hi = tot[f]; q = tot.get("?", (0, 0)) if f != "?" else (0, 0)          # 办法不明的席位也可能是这一类
            low = sum(tot[x][0] for x in tot if x not in (f, "?")); high = sum(tot[x][1] for x in tot if x != f); hi += q[1]
            most = 1 if hi == INF else hi / (hi + low) if hi + low else 0
            least = 0 if high == INF else lo / (lo + high) if lo + high else 0
            if most <= spec["share"]: minor += [show(g, system=s.derive(g, kin)["is"] or ["?"]) for g in gs]
            elif f == "?" or least > spec["share"]: sure |= set(gs)
            else: unsure.append(f)
            if f in unsure or f == "?" and most > spec["share"]: lack |= {f"{g}.{spec['weight']}" for x in fam.values() for g in x if size(g)[1] != size(g)[0]}
        ways = [sure | {g for f, on in zip(unsure, w) if on for g in fam[f]} for w in product((1, 0), repeat=len(unsure))]
        return [w for w in ways if w], minor, other, lack
    # ---- 推导
    def blank(s, status, **k):
        return {"status": status, "is": [], "rules": [], "maybe": [], "alsoPossible": [], "missing": [], "silentUsed": [], "practiceUsed": [], "used": [], **k}
    def derive(s, o, a):
        if (o, a["id"]) not in s.cache: s.cache[o, a["id"]] = s.takes(o, a) if "takes" in a else s.work(o, a)
        return s.cache[o, a["id"]]
    def takes(s, o, a):
        """国家一级：直接取第一院（或唯一一院）的结果；有两类时取共同上级，保证只有一类。"""
        src = s.m.A[a["takes"]["attr"]]; objs = [x for x in s.objs if any(s.fits(x, c) for c in a["takes"]["from"])]
        if not objs:
            r = next((r for r in s.m.rules[a["scheme"]] if "noObject" in r["when"]), None)
            if r and s.none(r["when"]["noObject"]): return s.blank("derived", **{"is": [r["gives"]], "rules": [r["id"]]})
            return s.blank("unknown", missing=[s.unbuilt(o, c) for c in a["takes"]["from"]])
        if len(objs) > 1: return s.blank("unknown", missing=[f"{o}：第一院只能有一个，现有 {'、'.join(objs)}"])
        d = {**s.derive(objs[0], src), "from": objs[0]}
        if len(d["is"]) > 1:
            ups = [s.m.up(s.m.C, c) for c in d["is"]]; both = [c for c in ups[0] if all(c in u for u in ups)]; d["several"] = d["is"]
            d["is"] = both[:1]
            if not both: d["status"] = "noClass"
        return d
    def work(s, o, a):
        scheme = a["scheme"]; w0 = fresh()
        if "onlyWhen" in a:
            ok = s.ev(o, a["onlyWhen"], w0)
            if ok is F: return s.blank("notApplicable")
            if ok is U: return s.blank("unknown", missing=sorted(w0["missing"]))
        spec = s.m.S[scheme].get("minorShare"); extra, masks, lack = {}, [None], set()
        if spec and s.scope(o, spec["among"]):
            ways, minor, other, lack = s.split(o, spec)
            extra = {"minorSeats": minor, "otherSeats": other}; masks = [(set(spec["on"]), w) for w in ways]
        yes, maybe, miss, whys = {}, {}, set(), {}
        for r in s.m.rules[scheme]:
            tries = []
            for mask in masks: why = fresh(mask); tries.append((s.ev(o, r["when"], why), why))
            got = {g for g, _ in tries}; c = r["gives"]
            if got == {T}: yes[c] = r; whys[c] = tries[0][1]
            elif got != {F}: maybe[c] = r; miss |= set().union(lack, *[w["missing"] for g, w in tries if g is U])
        up = lambda c: s.m.up(s.m.C, c)
        best = [c for c in yes if not any(c != d and c in up(d) for d in yes)]
        beaten = {b for c in best for b in yes[c].get("over", [])}
        best = [c for c in best if c not in beaten]; maybe = {c: r for c, r in maybe.items() if c not in beaten}
        finer = [c for c in maybe if not best or any(b in up(c) for b in best)]
        out = s.blank("derived" if best else "unknown" if maybe else "noClass", **extra)
        out.update({"is": best, "rules": [yes[c]["id"] for c in best], "maybe": finer, "alsoPossible": [c for c in maybe if c not in finer], "missing": sorted(miss) if maybe else []})
        for k, n in (("silent", "silentUsed"), ("practice", "practiceUsed"), ("used", "used")): out[n] = sorted(set().union(*[whys[c][k] for c in best])) if best else []
        return out
    def inputs(s, o, a):
        """现有几类都不合时，列出规则用到的属性现在是什么值，方便查原因。"""
        def walk(t):
            if "attr" in t: yield t["attr"], t.get("among")
            for k in ("all", "any"):
                for x in t.get(k, []): yield from walk(x)
            for k in ("not", "every"):
                if k in t: yield from walk(t[k])
        out = {}
        for at, among in dict.fromkeys(x for r in s.m.rules[a["scheme"]] for x in walk(r["when"])):
            b = s.m.A[at]
            for x in s.scope(o, among or b["of"]):
                if s.m.isDerived(b): d = s.derive(x, b); out[f"{x}.{at}"] = d["is"] or [d["status"]]
                else: out[f"{x}.{at}"] = [v["value"] if v["state"] == "stated" else v["state"] for v in s.get(x, b)]
        return out

def run(t, model, day=None, only=None):
    X = Country(t, model, day); out = []
    for a in model.derived:
        if only and a["id"] not in only: continue
        for o in X.objs:
            if not X.fits(o, a["of"]): continue
            d = {k: v for k, v in X.derive(o, a).items() if v or k in ("status", "is")}
            if d["status"] == "noClass" and "takes" not in a: d["inputs"] = X.inputs(o, a)
            out.append({"obj": o, "attr": a["id"], "derived": True, **d})
    return out

SAY = {"unknown": "还不知道", "noClass": "现有几类都不合"}
def show(cc, xs, M):
    """一国的推导结果，写成给人看的几行。"""
    n = lambda l: "、".join(M.C[c].get("short", M.C[c])["zh"] if c in M.C else c for c in l)
    out = [f"== {cc}"]
    for x in xs:
        if x["status"] == "notApplicable": continue
        t = n(x["is"]) or SAY[x["status"]]
        for k, z in (("maybe", "可能"), ("alsoPossible", "也可能")):
            if x.get(k): t += f"｜{z}：{n(x[k])}"
        for k, z in (("missing", "缺"), ("silentUsed", "靠“条文没写”成立"), ("practiceUsed", "靠惯例或判决成立")):
            if x.get(k): t += f"｜{z}：{'，'.join(x[k])}"
        for k, z in (("minorSeats", "不到 5%，没有算进去"), ("otherSeats", "不经直选")):
            if x.get(k): t += f"｜{z}：" + "，".join(f"{g['obj']} {'？' if g['seats'] is None else g['seats']} 席" for g in x[k])
        out.append(f"  {x['obj']} {M.A[x['attr']]['zh'].replace('（推出）', '')}：{t}")
        if "inputs" in x: out.append("    用到的值：" + "；".join(f"{k}={','.join(map(str, v))}" for k, v in x["inputs"].items()))
    k = [x["status"] for x in xs]
    out.append(f"  合计：推出 {k.count('derived')}，还不知道 {k.count('unknown')}，现有几类都不合 {k.count('noClass')}，不问这一题 {k.count('notApplicable')}")
    return out
