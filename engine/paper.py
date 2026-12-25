"""逐句核对 data/paper/ 的纸模文案和国家资料。只用标准库。网页用的文件由 tools/paper_web.py 写出。

data/paper/<国家>.json、common.json 和 compare.json（法德对比页）放文案，手改。写法有三种：
    名称    ["中文", "English"]，两种语言一样就只写一个字符串，中文留空表示只有英文页用
    句子    ["中文", "English", "依据"]
    数      写在 figures 里，说明从哪条主张读、怎么算，句子里用 {名字} 引用

依据是用空格隔开的编号：主张（FR-03）、条文（fr49）。第一条条文就是页面上点开的那一条。
句子里的数要在主张里找得到。主张里没有直接写出、要自己数的，也写进依据，例如 1/2，会列在清单里。
操作提示写 ui，里面不能有数字。暂时没有依据的写成“无依据：原因”，会一直列在清单里。
和国家资料不一样、但有意这样写的地方，用 apart 写明原因。

条文的原文、出处网址和数字都从国家资料取。seen.json 记着每条依据上次读到的样子，
资料改了就报错，重读相关句子以后用 atlas.py paper --seen 更新。
"""
import hashlib
import json
import re
from fractions import Fraction
from urllib.parse import urljoin
from .article_refs import cites
from .model import DATA, ROOT, evidence_status, minimum, read

FOLDER = DATA / "paper"
COUNTRIES = ("FR", "DE", "CN", "US", "GB", "JP", "CH", "IR")
# 主张里和意思有关的字段。复核标记、查阅日变了不用重读句子
MEANING = ("subject", "action", "object", "mode", "layer", "zh", "en", "when", "from", "to",
           "threshold", "parameters", "evidence")
MONTHS = "January February March April May June July August September October November December".split()
NONE = "无依据："


# ── 数字 ──

DIGIT = {**{c: n for n, c in enumerate("零一二三四五六七八九")}, "〇": 0, "两": 2}
SCALE = {"十": 10, "百": 100, "千": 1000}
HAN = "[零〇一二两三四五六七八九十百千万]+"
ONES = {w: n for n, w in enumerate("zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen "
                                  "fifteen sixteen seventeen eighteen nineteen".split())}
TENS = {w: 10 * n for n, w in enumerate("twenty thirty forty fifty sixty seventy eighty ninety".split(), 2)}
ORDINAL = {w: n for n, w in enumerate("second third fourth fifth sixth seventh eighth ninth tenth eleventh twelfth thirteenth fourteenth".split(), 2)}
PART = {"half": 2, "third": 3, "quarter": 4, "fourth": 4, "fifth": 5, "sixth": 6, "tenth": 10}
WORD = "|".join(sorted([*ONES, *TENS, "hundred", "thousand", "million"], key=len, reverse=True))
NUMBER = re.compile(
    rf"(?P<whole>{HAN})分之(?P<part>{HAN})|(?P<percent>\d+(?:\.\d+)?) ?(?:%|per cent)|(?P<plain>\d+)"
    r"|(?P<half>过半|半数|一半|绝对多数|\bhalf\b|(?<!relative )(?<!fifths )(?<!age of )\bmajority\b(?! vote))"
    rf"|(?P<han>{HAN})"
    r"|\b(?P<top>a|one|two|three|four)[ -](?P<bottom>third|quarter|fourth|fifth|sixth|tenth)s?\b"
    rf"|\b(?P<words>(?:{WORD})(?:(?:[ -]|[ -]and[ -])(?:{WORD}))*)\b|\b(?P<ordinal>{'|'.join(ORDINAL)})\b", re.I)


def spoken(words):
    """三百四十八 → 348"""
    total = section = digit = 0
    for ch in words:
        if ch in DIGIT:
            digit = DIGIT[ch]
        elif ch == "万":
            total, section, digit = total + (section + digit) * 10000, 0, 0
        else:
            section, digit = section + (digit or 1) * SCALE[ch], 0
    return total + section + digit


def written(words):
    """three hundred and forty-eight → 348"""
    total = section = 0
    for w in re.split(r"[ -]", words.lower()):
        if w == "hundred":
            section *= 100
        elif w in ("thousand", "million"):
            total, section = total + section * (1000 if w == "thousand" else 10 ** 6), 0
        else:
            section += ONES.get(w, TENS.get(w, 0))
    return total + section


def numbers(text):
    """句子里的数，中英文写法都认。单独的“一”太常见，不算；“两院”是叫法，列举用的序号也不是数。"""
    out = set()
    text = re.sub(r"(?<=\d),(?=\d{3})|两院|two chambers|(?<=[：；…])[一二三四五六]、|(?<=[:;\]] )\d\. ", "", text).replace("次轮", "第二轮")
    for m in NUMBER.finditer(text):
        g = m.groupdict()
        if g["whole"]:
            out.add(Fraction(spoken(g["part"]), spoken(g["whole"])))
        elif g["percent"]:
            out.add(Fraction(g["percent"]) / 100)
        elif g["half"]:
            out.add(Fraction(1, 2))
        elif g["bottom"]:
            out.add(Fraction(1 if g["top"].lower() == "a" else ONES[g["top"].lower()], PART[g["bottom"].lower()]))
        else:
            out.add(int(g["plain"]) if g["plain"] else spoken(g["han"]) if g["han"] else
                    written(g["words"]) if g["words"] else ORDINAL[g["ordinal"].lower()])
    return out - {1}


def han(n):
    """348 → 三百四十八，只用来写条号"""
    out = ""
    for unit, name in ((100, "百"), (10, "十"), (1, "")):
        d, n = divmod(n, unit)
        if d:
            out += ("" if unit == 10 and d == 1 and not out else "零一二三四五六七八九"[d]) + name
        elif out and n:
            out += "零"
    return out


# ── 核对 ──

def digest(value):
    return hashlib.sha256(json.dumps(value, ensure_ascii=False, sort_keys=True).encode()).hexdigest()[:12]


class Paper:
    def __init__(self, atlas, src):
        self.a, self.src, self.common = atlas, src, src["common"]
        self.errors, self.cited = [], {}
        self.notes = {k: [] for k in ("没有依据的句子", "国家资料里没有的条文", "有意和国家资料不同的地方",
                                      "没有给链接的实践批注", "没有句子用到的条文", "资料里没有直接写出的数", "操作提示")}
        self.zh = {"SRC": {}, "ARTICLES": {}}
        self.en = {"SRC": {}, "ARTICLES": {}}
        self.sentences = 0

    def fail(self, where, text):
        self.errors.append(f"{where}：{text}")

    def claim(self, where, cid):
        c = self.a["claims"].get(cid)
        if not c:
            self.fail(where, f"没有主张 {cid}")
        elif evidence_status(self.a, c) != "linked":
            self.fail(where, f"主张 {cid} 还没核实，或者出处不全")
        else:
            self.cited.setdefault(cid, []).append(where)
            return c

    def label(self, where, value):
        """返回（中文，英文）。只写一个字符串表示两种语言一样"""
        if isinstance(value, str):
            return value, None
        if not (isinstance(value, list) and len(value) == 2 and value[1]):
            self.fail(where, "名称要写成 [中文, 英文]")
            return None, None
        return value[0] or None, value[1]

    def put(self, zh, en, key, pair):
        for side, text in zip((zh, en), pair):
            if text is not None:
                side[key] = text

    def sentence(self, where, value, figures=None):
        """返回（中文，英文，条文编号，主张）"""
        if not (isinstance(value, list) and len(value) == 3 and value[1] and value[2]):
            self.fail(where, "句子要写成 [中文, 英文, 依据]，三样都不能空")
            return None, None, [], []
        self.sentences += 1
        used, figures = set(), figures or {}

        def fill(m):
            if not figures.get(m[1]):
                self.fail(where, f"figures 里没有 {m[0]}")
                return m[0]
            used.add(figures[m[1]])
            return str(figures[m[1]])
        zh, en = (re.sub(r"\{(\w+)\}", fill, t) for t in value[:2])
        basis = value[2]
        arts, claims, pool = [], [], set(used)
        if basis.startswith(NONE):
            self.notes["没有依据的句子"].append(f"{where}：{zh or en}（{basis[len(NONE):]}）")
            return zh or None, en, arts, claims
        if basis == "ui":
            self.notes["操作提示"].append(f"{where}：{zh or en}")
        else:
            for key in basis.split():
                if key[0].isdigit():
                    pool.add(Fraction(key))
                    self.notes["资料里没有直接写出的数"].append(f"{where}：{key}（{zh or en}）")
                elif re.fullmatch(r"[A-Z]{2}-[A-Z]?\d+", key):
                    c = self.claim(where, key)
                    if c:
                        claims.append(c)
                elif key in self.held:
                    arts.append(key)
                else:
                    self.fail(where, f"依据 {key} 不是主张，也不是纸模里的条文")
            if not claims and not any(self.held[key][2] for key in arts):
                self.fail(where, "依据里没有主张，也没有国家资料收了的条文")
        # 中文句子对主张的中文，英文句子对主张的英文或者中文句子
        said = [pool | numbers(" ".join([c[lang] for c in claims] + [c["when"][n] for c in claims if c.get("when")]))
                for n, lang in enumerate(("zh", "en"))]
        for key in arts:
            law, num, data, _ = self.held[key]
            for known in said:
                known |= numbers(num if claims else f"{num} {data['zh'] if data else ''}")
            self.cited.setdefault(key, []).append(where)
            if claims and not any(self.a["sources"][r["source"]]["work"] == self.a["sources"][law["source"]]["work"]
                         and cites(r["locator"], num) for c in claims for r in c["evidence"]):
                self.fail(where, f"引用的主张都没有以条文 {key} 为出处")
        for text, allowed in ((zh, said[0]), (en, said[1] | numbers(zh))):
            extra = numbers(text) - allowed
            if extra:
                self.fail(where, f"“{text}”里的 {'、'.join(map(str, sorted(extra)))} 在依据里找不到")
        return zh or None, en, arts, claims

    # ── 条文和来源 ──

    def original(self, where, art, data, own):
        """从国家资料取原文。cut 用省略号分段，每段可以只写“开头 ~ 结尾”"""
        text = re.sub(r"\(\d+\) ", "", data["orig"])
        if "cut" not in art:
            return text if own else re.sub(r" ?…… ?", " […] ", text).strip()
        out = []
        for n, part in enumerate(re.split(r"( ?\[…\]\.? ?|……)", art["cut"])):
            if n % 2:
                out.append(part)
                continue
            head, tilde, tail = part.partition(" ~ ")
            start = text.find(head)
            end = text.find(tail, start + len(head)) if tilde else start
            if start < 0 or end < 0 or tilde and text.count(head) > 1:
                self.fail(where, f"国家资料的条文里找不到“{part}”，或者开头不止出现一次")
                continue
            piece = text[start:end + len(tail)] if tilde else head
            if "……" in piece:
                self.fail(where, f"“{part}”中间跨过了省略的地方")
            out.append(piece)
        return "".join(out)

    def article(self, key, art, articles):
        where = f"条文 {key}"
        prefix = max((p for p in self.common["laws"] if key.startswith(p)), key=len, default=None)
        if not prefix:
            return self.fail(where, "不知道是哪部法")
        law = self.common["laws"][prefix]
        num = self.label(where, art["num"]) if "num" in art else (law.get("num", "{}").format(key[len(prefix):]), None)
        source = self.a["sources"][law["source"]]
        data = {k.lower(): v for k, v in articles.items()}.get(key.lower())
        own = law.get("own", False)
        zh, en = {}, {}
        self.put(zh, en, "law", (law["name"][0], None))
        no = self.label(where, art["no"]) if "no" in art else tuple(
            t and t.format(num=num[0], han=han(int(num[0])) if num[0].isdigit() else "") or None for t in law["no"])
        self.put(zh, en, "no", no)
        self.put(zh, en, "num", num)
        if "cite" in law:
            self.put(zh, en, "cite", (law["cite"][0] + no[0], f"{law['cite'][1]}, {no[1] or 'Article ' + num[0]}"))
        self.put(zh, en, "title", self.label(where, art["title"]))
        self.put(zh, en, "gist", self.label(where, art["gist"]))

        if data and data["num"] != num[0]:
            self.fail(where, f"国家资料里这一条的条号是 {data['num']}")
        if "orig" in art:
            if data and "apart" not in art:
                self.fail(where, "国家资料已经收了这一条，请删掉这里的 orig，改用 cut")
            if not data:
                self.notes["国家资料里没有的条文"].append(f"{key}　{law['name'][0]}{no[0]}")
            orig = art["orig"]
        elif data:
            orig = self.original(where, art, data, own)
        else:
            return self.fail(where, "国家资料里没有这一条，这里也没有 orig")
        self.held[key] = law, num[0], data, orig
        self.apart(where, art, bool(data and "orig" in art))
        self.put(zh, en, "zh", (orig if own else art.get("zh"), art.get("en")))
        zh["orig"] = "" if own else orig
        if "para" in art:
            zh["para"] = art["para"]
            if art["para"] not in self.common["words"]:
                self.fail(where, f"words 里没有“{art['para']}”的英文")
        if art.get("official"):
            en["by"] = law["official"]
        if not zh.get("zh") or not en.get("zh"):
            return self.fail(where, "缺中文或者英文")
        # 译文里的数要和原文对得上：中文对国家资料的译文，英文对中文
        known = numbers(zh["zh"])
        if data and not own and "orig" not in art and known - numbers(data["zh"]):
            self.fail(where, f"译文里的 {'、'.join(map(str, sorted(known - numbers(data['zh']))))} 在国家资料的译文里找不到")
        # 英文和官方英文原文一字不差的，不用再比：majority 在英国条文里是得票最多，不是过半数
        for text in ("" if en["zh"] == orig else en["zh"], *(self.label(where, art["gist"])), *(self.label(where, art["title"]))):
            extra = numbers(text or "") - known - numbers(num[0])
            if extra:
                self.fail(where, f"“{text}”里的 {'、'.join(map(str, sorted(extra)))} 在译文里找不到")

        sid = art.get("src", law["src"].format(num=num[0]))
        zh["src"] = sid
        self.zh["ARTICLES"][key], self.en["ARTICLES"][key] = zh, en
        if sid not in self.zh["SRC"]:
            self.source(sid, law, num[0], source, art)

    def source(self, sid, law, num, source, art):
        where = f"来源 {sid}"
        y, m, d = map(int, source["accessed"].split("-"))
        dates = f"核对于 {y} 年 {m} 月 {d} 日", f"checked {d} {MONTHS[m - 1]} {y}"
        url = urljoin(source["url"], law.get("page", "").format(num=num))
        self.apart(where, law, law.get("url", url) != url)
        name = [t.format(num=num) for t in law["site"]]
        note = [t.replace("{checked}", when) for t, when in zip(law["note"], dates)]
        if "note" in art:
            more = self.sentence(where, art["note"])
            note = [a + (b or "") for a, b in zip(note, more)]
        # 说明里写的修订日期，要能在国家资料记的版本里找到。月份的写法各国不同，只比年和日
        stated = numbers(re.sub(r"\d+ 月", "", law["note"][0]))
        if stated - numbers(source["version"]):
            self.fail(where, f"“{law['note'][0]}”和国家资料记的版本“{source['version']}”对不上")
        self.zh["SRC"][sid] = dict(name=name[0], url=law.get("url", url), note=note[0], **({"own": True} if law.get("own") else {}))
        self.en["SRC"][sid] = dict(name=name[1], note=note[1])

    def apart(self, where, record, differs):
        """有差别要写原因，没差别就不该留着原因"""
        if differs and record.get("apart"):
            self.notes["有意和国家资料不同的地方"].append(f"{where}：{record['apart']}")
        elif differs:
            self.fail(where, "和国家资料不一样。要改成一样，或者用 apart 写明原因")
        elif record.get("apart"):
            self.fail(where, "已经和国家资料一样了，请删掉 apart")

    # ── 国家 ──

    def figures(self, cc, rows):
        """从主张里读数。read 里的 {} 是要读的数，of 表示再按哪个数折算，进位取整"""
        out = {}
        for name, row in rows.items():
            where = f"{cc} 的数 {name}"
            if not isinstance(row, dict):
                out[name] = row
                if row not in (None, 0):
                    self.fail(where, "数要从主张里读，不能直接写")
                continue
            c = self.claim(where, row["from"])
            if not c:
                continue
            base = out.get(row.get("of"))
            if "read" in row:
                left, right = map(re.escape, row["read"].split("{}"))
                m = re.search(rf"{left}\s*({HAN}分之{HAN}|\d+|{HAN})\s*{right}", " ".join([c["zh"], *(c.get("when") or [])]))
                value = next(iter(numbers(m[1])), None) if m else None
                if base and isinstance(value, Fraction):
                    value = -(-base * value.numerator // value.denominator)
            else:
                value = base and c.get("threshold") and minimum(self.a, c["threshold"], base)
            if type(value) is not int:
                self.fail(where, f"从 {row['from']} 读不出这个数")
            out[name] = value
        return out

    def relation(self, cc, rid, row, nodes, claims):
        where = f"{cc} 关系 {rid}"
        ends = []
        for side in ("from", "to"):
            if row[side] not in nodes:
                return self.fail(where, f"没有机构 {row[side]}")
            ends.append({f"{cc}.{k}" for k in nodes[row[side]].get("is", [])})
        same = any(c["subject"] in ends[0] and c["object"] in ends[1] for c in claims)
        self.apart(where, row, not same)

    def guard(self, where, step, *args):
        """少写了一项，或者写法不对，也要说清是哪里"""
        try:
            return step(*args)
        except (KeyError, TypeError, IndexError, AttributeError, ValueError) as e:
            self.fail(where, f"写法不对，{type(e).__name__}: {e}")

    def country(self, cc, doc):
        zh, en = {"id": cc}, {}
        nums = self.figures(cc, doc["figures"])
        self.put(zh, en, "zh", self.label(cc, doc["name"]))
        zh["native"] = doc["native"]
        zh.update({k: nums[k] for k in ("goal", "signTo", "hours") if k in nums})
        zh.update(nodes={}, relations=[], chapters={}, practice=[], story=doc["story"], lever={}, script={})
        en.update(nodes={}, relations={}, chapters={}, practice=[], lever={}, script={})
        for key, row in doc["nodes"].items():
            where = f"{cc} 机构 {key}"
            for k in row.get("is", []):
                if f"{cc}.{k}" not in self.a["entities"]:
                    self.fail(where, f"国家资料里没有 {k}")
            z, e = zh["nodes"].setdefault(key, {}), en["nodes"].setdefault(key, {})
            for k in ("name", "native", "tag", "wall"):
                if k in row:
                    self.put(z, e, "zh" if k == "name" else k, self.label(where, row[k]))
            *line, z["arts"], _ = self.sentence(where, row["line"], nums)
            self.put(z, e, "line", line)
            for k in ("seats", "seatsMax"):
                if k in row:
                    z[k] = nums.get(row[k])
        for rid, row in doc["relations"].items():
            where = f"{cc} 关系 {rid}"
            z, e = {"id": rid, "from": row["from"], "to": row["to"]}, {}
            *verb, arts, claims = self.sentence(where, row["verb"], nums)
            self.put(z, e, "verb", verb)
            self.shown(where, z, arts)
            self.put(z, e, "say", self.sentence(where, [*row["say"], row["verb"][2]], nums)[:2])
            self.relation(cc, rid, row, doc["nodes"], claims)
            zh["relations"].append(z)
            en["relations"][rid] = e
        for ch, rows in doc["chapters"].items():
            zh["chapters"][ch], en["chapters"][ch] = [], []
            for n, row in enumerate(rows, 1):
                z, e, arts, _ = self.sentence(f"{cc} {ch} 第 {n} 句", row, nums)
                zh["chapters"][ch].append({"t": z})
                en["chapters"][ch].append({"t": e})
                self.shown(f"{cc} {ch} 第 {n} 句", zh["chapters"][ch][-1], arts)
        for n, row in enumerate(doc["practice"], 1):
            where = f"{cc} 实践批注第 {n} 条"
            z, e = {"ch": row["ch"]}, {}
            *t, _, claims = self.sentence(where, row["t"], nums)
            self.put(z, e, "t", t)
            self.put(z, e, "src", self.label(where, row["src"]))
            if "source" in row:
                if not any(r["source"] == row["source"] for c in claims for r in c["evidence"]):
                    self.fail(where, f"引用的主张没有用到来源 {row['source']}")
                z["url"] = self.a["sources"].get(row["source"], {}).get("url")
            else:
                self.notes["没有给链接的实践批注"].append(f"{where}：{t[0]}")
            zh["practice"].append(z)
            en["practice"].append(e)
        for key in doc["story"]:
            if key not in self.held:
                self.fail(f"{cc} story", f"没有条文 {key}")
            self.cited.setdefault(key, []).append(f"{cc} story")
        self.put(zh["lever"], en["lever"], "zh", self.label(f"{cc} 拉杆", doc["lever"]["name"]))
        zh["lever"]["native"] = doc["lever"]["native"]
        for step, row in doc["script"].items():
            zh["script"][step], en["script"][step] = {}, {}
            for k in ("t", "s"):
                self.put(zh["script"][step], en["script"][step], k, self.sentence(f"{cc} 讲解 {step}.{k}", row[k], nums)[:2])
        zh.update(doc.get("motion", {}))
        if "chapterNames" in doc:
            zh["chapterNames"], en["chapterNames"] = self.names(f"{cc} 章名", doc["chapterNames"])
        return zh, en

    def shown(self, where, row, arts):
        if arts:
            row["art"] = arts[0]
        else:
            self.fail(where, "依据里至少要有一条条文，页面上要点得开")

    def names(self, where, rows):
        zh, en = {}, {}
        for key, row in rows.items():
            zh[key], en[key] = {}, {}
            for k, v in row.items():
                self.put(zh[key], en[key], k, self.label(f"{where} {key}", v))
        return zh, en

    # ── 对比页 ──

    def compare(self, doc):
        """两国回答同一个问题。人数取各国自己的 figures，步骤要盖住 procedures.json 里那条路的每一步"""
        zh, en = {"countries": doc["countries"], "story": doc["story"]}, {}
        self.put(zh, en, "name", self.label("对比页 name", doc["name"]))
        nums = {cc: self.figures(cc, self.src["docs"][cc]["figures"]) for cc in doc["countries"]}

        def group(key, rows, step):
            zh[key], en[key] = {}, {}
            for k, v in rows.items():
                self.put(zh[key], en[key], k, step(f"对比页 {key}.{k}", v)[:2])
        group("labels", doc["labels"], self.label)
        group("leaves", doc["leaves"], self.sentence)
        group("seat", doc["seat"], self.sentence)
        for key in ("script", "scriptStuck"):
            zh[key], en[key] = {}, {}
            for step, row in doc[key].items():
                zh[key][step], en[key][step] = {}, {}
                for k in ("t", "s"):
                    self.put(zh[key][step], en[key][step], k, self.sentence(f"对比页 {key}.{step}.{k}", row[k])[:2])
        zh["steps"], en["steps"], walked = [], {}, {cc: set() for cc in doc["countries"]}
        for row in doc["steps"]:
            z, e = {"id": row["id"]}, {}
            for k in ("title", "counting"):
                if k in row:
                    self.put(z, e, k, self.label(f"对比页 {row['id']}.{k}", row[k]))
            for cc in doc["countries"]:
                where, cell = f"对比页 {row['id']}.{cc}", row[cc]
                z[cc], e[cc] = {}, {}
                count = nums[cc].get(cell.get("n"))
                *_, arts, _ = self.sentence(where, cell["main"], {"n": count})
                self.put(z[cc], e[cc], "main", cell["main"][:2])
                self.put(z[cc], e[cc], "note", self.sentence(where, cell["note"])[:2])
                self.shown(where, z[cc], arts)
                if count:
                    z[cc]["n"] = count
                walked[cc].update(re.findall(r"[A-Z]{2}-[A-Z]?\d+", cell["main"][2]))
            zh["steps"].append(z)
            en["steps"][row["id"]] = e
        for cc in doc["countries"]:
            name, route = doc["route"][cc]
            need = [k for step in self.a["procedures"][name]["routes"][route]["sequence"]
                    for k in ([step] if isinstance(step, str) else step.get("allOf") or step.get("oneOf"))]
            for k in need:
                if k not in walked[cc]:
                    self.fail(f"对比页 {cc}", f"步骤里漏了 {k}，{name} 的 {route} 这条路有它")
            for k in walked[cc]:
                if not k.startswith(cc + "-"):
                    self.fail(f"对比页 {cc}", f"步骤里用了别国的主张 {k}")
        zh["stuck"], en["stuck"] = {"art": doc["stuck"]["art"]}, {}
        for step in zh["steps"]:
            cells = [self.sentence(f"对比页 stuck.{step['id']}", v)[:2] for v in doc["stuck"][step["id"]]]
            zh["stuck"][step["id"]], en["stuck"][step["id"]] = ([c[n] for c in cells] for n in (0, 1))
        for key in [*doc["story"], doc["stuck"]["art"]]:
            if key not in self.held:
                self.fail("对比页", f"没有条文 {key}")
            self.cited.setdefault(key, []).append("对比页")
        return zh, en

    # ── 全部 ──

    def build(self):
        self.held = {}
        for cc in COUNTRIES:
            for key, art in self.src["docs"][cc]["articles"].items():
                self.guard(f"条文 {key}", self.article, key, art, self.src["articles"][cc])
        c, zh, en = self.common, self.zh, self.en
        chapters, en["CHAPTERS"] = self.names("章", {k: {x: v[x] for x in ("zh", "short", "q")} for k, v in c["chapters"].items()})
        zh["CHAPTERS"] = [{"id": k, **chapters[k], "nodes": c["chapters"][k]["nodes"]} for k in c["chapters"]]
        zh["countries"], en["countries"] = {}, {}
        for cc in COUNTRIES:
            zh["countries"][cc], en["countries"][cc] = self.guard(cc, self.country, cc, self.src["docs"][cc]) or ({}, {})
        zh["COMPARE"], en["COMPARE"] = self.guard("对比页", self.compare, self.src["compare"]) or ({}, {})
        zh["UI"], en["UI"] = {}, {}
        for k, v in c["ui"].items():
            self.put(zh["UI"], en["UI"], k, self.label(f"界面 {k}", v))
        en["words"] = {**{law["name"][0]: law["name"][1] for law in c["laws"].values()}, **c["words"]}
        self.notes["没有句子用到的条文"] = [k for k in self.held if k not in self.cited]
        self.reread()
        return self

    def marks(self):
        """每条依据现在的样子。条文记两份：国家资料里的原文，页面上用的那一段"""
        out = {k: digest({f: self.a["claims"][k].get(f) for f in MEANING}) for k in self.cited if k in self.a["claims"]}
        out.update({k: digest([data and data["orig"], shown]) for k, (_, _, data, shown) in self.held.items()})
        return dict(sorted(out.items()))

    def reread(self):
        now, seen = self.marks(), self.src["seen"]
        for key, mark in now.items():
            if seen.get(key) != mark:
                what = "改过了" if key in seen else "是新用到的"
                where = "；".join(dict.fromkeys(self.cited.get(key, ["暂时没有句子用到"])))
                self.fail(key, f"这条依据{what}，请重读：{where}。读过以后运行 atlas.py paper --seen")
        for key in seen.keys() - now.keys():
            self.fail(key, "seen.json 里记着，现在已经不用了。运行 atlas.py paper --seen")


# ── 入口 ──

def inputs():
    seen = FOLDER / "seen.json"
    return dict(common=read(FOLDER / "common.json"),
                compare=read(FOLDER / "compare.json"),
                docs={cc: read(FOLDER / f"{cc}.json") for cc in COUNTRIES},
                articles={cc: read(DATA / "articles" / f"{cc}.json") for cc in COUNTRIES},
                seen=read(seen) if seen.exists() else {})


def check(atlas, src=None):
    """有一处对不上就报错，列出全部"""
    paper = Paper(atlas, src or inputs()).build()
    if paper.errors:
        raise ValueError("纸模文案和国家资料对不上：\n  " + "\n  ".join(paper.errors))
    return paper


def record(atlas):
    """重读过以后，记下每条依据现在的样子。别的问题没解决不记"""
    src = inputs()
    now = Paper(atlas, dict(src, seen={})).build().marks()
    check(atlas, dict(src, seen=now))
    (FOLDER / "seen.json").write_bytes((json.dumps(now, ensure_ascii=False, indent=1) + "\n").encode())
    return sorted(k for k in {**now, **src["seen"]} if src["seen"].get(k) != now.get(k))


def report(paper):
    claims = sorted(k for k in paper.cited if k in paper.a["claims"])
    once = [k for k in claims if paper.a["claims"][k].get("review") == "single-pass"]
    return {"句子": paper.sentences, "用到的主张": len(claims), "条文": len(paper.held),
            "只核过一遍的主张": f"{len(once)} 条：{' '.join(once)}", **paper.notes}
