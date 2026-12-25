"""主张的出处提到哪几条，对上条文库里的条文。纸模文案的核对（paper.py）、国家页和自动拼的纸模（tools/）共用。只用标准库。"""
import collections
import re
import unicodedata


def digits(text):
    """各种文字的数字都写成 0–9"""
    return "".join(str(unicodedata.decimal(c)) if not c.isascii() and unicodedata.decimal(c, None) is not None else c for c in text)


# 各国出处里“款、项、页”和“条”的写法。只有跟着“条”的数才是条号，“第 104 条第 5 款”挂不到第 5 条
BELOW = set("""al alin alinéa alinéas alínea alíneas abs absatz satz z nr lit ч часть части п пункт пункты подп тач точка т p pp ص c khoản điểm párr párrs párrafo
    par para paras paragraph paragraphs odst ods ust pkt inc incs lid leden aanhef παρ δ num nums núm n nº no os lett lits pika pikat stk stav st став
    ставови алинеја ал فقرة الفقرة والفقرة فقرات فقرتان بند البند البنود ord oración item items rr r rule bek pont momentti ledd stycket angka huruf ayat
    kupu dalis d cl cls clause clauses hlm pct prop apartado sch schedule disp lg punkt písm note""".split())
SHELF = set("""art arts article articles artikel artículo artigo artigos airt s ss sec secs section sections pasal điều ст статья статьи чл член čl član neni md
    maddə المادة والمادة المواد والمواد المادتان الفصل والفصل الفصول والفصول الفصلان άρθρο άρθρα άρθρον סעיף סעיפים มาตรา ມາດຕາ моддаи моддаҳои ibara
    ingingo modda""".split())
AND = set("and e et y i и og och und en ja és un a و dan".split())
AFTER_BELOW = re.compile(r"[-.]?\s*(?:[a-zəıöüğçş]{0,3}\s)?(?:bek|momentti|mom\b|ledd|qism|band|d\.(?!\w)|тармақ|бөлүк|хэсэг|мաս|կետ|մաս|항|호)")
AFTER_SHELF = re.compile(r"(?:-?(?:[a-zəıöüğçş]{1,3}))?[-.]?\s*(?:§|cikk|str\.|modda|maddə|madde|бап|берене|зүйл|հոդված|조|p\.? kap)")


def roman(text):
    v = [dict(I=1, V=5, X=10, L=50)[c] for c in text]
    return sum(-a if a < b else a for a, b in zip(v, v[1:] + [0]))


def cited(ref):
    """出处里提到哪几条，如 {"104", "106"}；几章几条、几条几节的写成 "V-7"。认不出是条还是款的，照条算"""
    t = digits(str(ref))
    out = {str(from_han(n)) if not n.isdigit() else n for n in re.findall(r"第\s*([〇零一二三四五六七八九十百]+|\d+)\s*条(?![之の])", t)}
    out |= {f"{n}-{m}" for n, m in re.findall(r"第(\d+)条の(\d+)", t)} | ({"序"} if "序言" in t else set())
    if out:
        return out
    # 法国选举法典的编号带字母，和别的法的条号可以写在一处
    letter = re.compile(r"\bL\. ?(O\. ?)?(\d++)(?!/)")
    lettered = {f"L.{'O.' if o else ''}{n}" for o, n in letter.findall(t)}
    return lettered | plain_numbers(letter.sub(" ", t) if lettered else t)


def plain_numbers(t):
    out = set()
    for m in re.finditer(r"\b([IVXL]+),? (?:Sections?|Secs?\.) ([\d(),A-Za-z –-]+)", t):
        out |= {f"{m[1]}-{n}" for n in re.findall(r"\d+", re.sub(r"\([^()]*\)", "", m[2]))}
    for m in re.finditer(r"(\d+) kap\. ([^;]*?)§", t):
        out |= {f"{m[1]}:{n}" for n in spread(re.split(r"\d+ kap\.", m[2])[0])}
    # 美国的写法。条文库里 Art. II §1 是 2-1，3 USC §15 是 3-15，Amend. XVII 是修17
    for a, b in re.findall(r"\bArts?\. ([IVXL]+) §+ ?(\d+(?:(?:, | and |–)\d+)*)", t) + re.findall(r"\b(\d+) USC §+ ?(\d+[a-z]?(?:(?:, | and |–)\d+[a-z]?\b)*)", t):
        out |= {f"={a if a.isdigit() else roman(a)}-{n}" for n in spread(b) + re.findall(r"\d+[a-z]", b)}
    out |= {f"={a}-{b}" for a, b in re.findall(r"\b(\d+) USC §\d+\((\d+)\)", t)}   # 定义条款太长，条文库只收第几项
    out |= {f"={roman(n)}" for n in re.findall(r"\bArt\. ([IVXL]+)(?=\s*(?:[·;]|$|cl\. \d))", t)}
    out |= {f"修{roman(n)}" for q in re.findall(r"\bAmends?\. ((?:[IVXL]+(?: §+ ?\d+(?:, \d+)*)?(?:, )?)+)(?![–IVXL])", t) for n in re.findall(r"[IVXL]+", q)}
    if out:
        return out
    dotted = {f"{a}-{b}" for a, b in re.findall(r"\b([IVXL]+)[.-](\d+)", t)}
    t = re.sub(r"\((?![^()]*[^\W\d_]{3})[^()]*\)", " ", t)   # （1）（a）这样的小号不看，括号里另有话的留着
    under, first, now, last, fresh, order = False, re.search(r"§|[^\W\d_]{3,}|\b(?:s|ss|ст|чл|čl|md)\b", t), 0, 0, False, []
    by_mark = bool(first and first[0] == "§")   # 第一个记号就是 § 的，§ 是条
    for m in re.finditer(r"§+|[^\W\d_]+|\d++(?:[A-Za-z](?![^\W\d_]))?|[;·,،]", t):
        w = m[0]
        if w in ";·":
            under = False
        elif w in ",،" or w.lower() in AND:   # “末款和第 132 条”：款后面没跟数，下一个数就是条
            last, fresh = (0 if fresh else last), False
        elif w[0] == "§":
            under, fresh = not (by_mark or not now), True
        elif not re.match(r"\d", w):
            k = w.lower()
            if k in BELOW:
                under, fresh = bool(now) or k not in ("cl", "cls", "clause", "clauses", "kupu", "r", "rr", "rule", "rules"), True   # 有的国家宪法的“条”就叫 clause，附表里的条叫 rule
            elif k in SHELF:
                under = False
        else:
            n, rest = int(re.match(r"\d+", w)[0]), t[m.end():]
            if AFTER_SHELF.match(rest):
                under = False
            elif now and AFTER_BELOW.match(rest):
                last = n
                continue
            if under and (fresh or n <= now or 0 < last and n - last <= 2 or re.search(r"[–-]\s*$", t[:m.start()])):
                fresh, last = False, n
                continue
            under = False
            run = re.search(r"(\d+)\s*[–-]\s*$", t[:m.start()])
            order += [str(i) for i in range(int(run[1]) + 1, n)] if run and 0 < n - int(run[1]) < 60 else []
            order.append(w)
            now = n
            if AFTER_SHELF.match(rest):   # 条号写在前面的，后面再有数就是款
                under, fresh = True, True
    return dotted | set(order)


def spread(text):
    """1–2 och 4–6 → 1 2 4 5 6"""
    out = []
    for a, b in re.findall(r"(\d+)(?:\s*[–-]\s*(\d+))?", text):
        out += range(int(a), int(b or a) + 1)
    return [str(i) for i in out]


def shelf_no(num):
    """条文库的编号 → 和 cited() 一样的写法"""
    num = str(num or "")
    own = {"=" + num} if re.fullmatch(r"\d+(?:-\d+[a-z]?)?", num) else set()
    m = re.match(r"([IVXL]+)[-.](\d+)", num)
    if m and not num.startswith("L."):
        return {f"{m[1]}-{m[2]}"}
    if ":" in num:
        return {f"{a}:{n}" for a, b in re.findall(r"(\d+):([\d–]+)", num) for n in spread(b)}
    if not re.match(r"[A-Z]?\d", num) or re.search(r"\d/\d", num):
        return {num} if num else set()
    num = re.sub(r"^[A-Z](?=\d)", "", re.sub(r"\(.*?\)|(?<=\d)\.\d+", "", num))
    return own | {w for w in re.findall(r"\d+[A-Za-z]?", num) if not re.search(rf"\d-{w}\b", num)} | (set(spread(num)) if "–" in num else set())


CONSTITUTION = re.compile(r"constitution(?!al|nel|\s*\()|კონსტიტუცი|bundes-verfassungsgesetz|constituci[oó]n(?!al)|constitui[cç][aã]o|constitu[tț]ia|costituzione|verfassung(?!sg)|grundlov|grundlag|grondwet|grunnlov|stjórnarskr|perustuslaki|põhiseadus|satversme|konstituc|konstitut|kushtetut|ústava|ustava|\bustav\b|alaptörvény|"
                          r"конституц|חוק-יסוד|\bустав\b|σύνταγμα|دستور|រដ្ឋធម្មនុញ្ញ|รัฐธรรมนูญ|संविधान|hiến pháp|katiba|anayasa|undang-undang dasar|宪法$", re.I)


def bare_law(name):
    """去掉末尾括号里的年份、编号、版本"""
    return re.sub(r"\s*(?:（[^（）]*）|\([^()]*\))\s*$", "", name)


LAW_WORD = re.compile(r"\b(?:act|acts|law|laws|code|código|loi|ley|lei|legge|legea|lov|lag|laki|act|rules|orders?|decree|decreto|charter|constitution|regulations?|reg[iu]l?a?mento?|regimento|règlement|ordonnance|zakon|zákon)\b|gesetz|lög|kanun|lagen|loven|seadus|likums|įstatym|törvény|закон|кодекс|қонун|заң|قانون|نظام|مرسوم|دستور|კოდექს|օրենսգիրք", re.I)


def also(no):
    """一份摘录含好几条的，编号只记了头一条，其余从条名里认：第六十一条、第六十二条"""
    one = r"第\s*([〇一二三四五六七八九十百]+|\d+)\s*条"
    found = re.findall(one, no) if re.fullmatch(rf"{one}(?:[、和]\s*{one})+", no) else []   # “附表三第二条、第八条”不是正文的条
    return {n if n.isdigit() else str(from_han(n)) for n in found}


def from_han(text):
    total = digit = 0
    for c in text:
        if c in "百十":
            total, digit = total + (digit or 1) * (100 if c == "百" else 10), 0
        else:
            digit = "零一二三四五六七八九".index(c.replace("〇", "零"))
    return total + digit


def cites(ref, num, nos=None):
    """出处里有没有这一条"""
    num, nos, text = str(num or ""), cited(ref) if nos is None else nos, digits(str(ref))
    if not num:
        return False
    exact = re.search(rf"(?<![\w.]){re.escape(num)}(?![\w-]|\.\w)", text)
    if re.fullmatch(r"\d+\.\d+", num) and re.search(rf"(?<![\w.]){num.split('.')[0]}\.\d", text):   # 两边都写到小数，2.8 段不是 2.11 段
        return bool(re.search(rf"(?<![\w.]){re.escape(num)}(?!\d)", text))
    if num.isdigit() and re.search(rf"(?<!\w){num}-\d", text) and not re.search(rf"(?<!\w){num}(?!\d|-\d)", text):   # 第 61-1 条不是第 61 条
        return any(int(b) > int(num) for b in re.findall(rf"(?<!\w){num}-(\d+)", text))
    return bool(shelf_no(num) & nos) or bool(exact) and not num.isdigit()


def tie(cc, data, arts):
    """主张 → 它引了哪几条条文。来源相同并且条号对得上；都是宪法、只是用了不同网站的文本，也算同一部"""
    bare = lambda k: str(k).removeprefix(cc + ".")
    main = {bare(k) for k, q in data["sources"].items() if CONSTITUTION.search(q.get("title", "")) and not LAW_WORD.search(CONSTITUTION.sub("", q["title"]))}
    pool, hang = collections.defaultdict(list), {}
    for aid, a in arts.items():
        pool[bare(a.get("source"))].append(aid)
    basic = [aid for aid, a in arts.items() if re.search(r"(?<!法)宪法$", bare_law(a["law"]))]
    same = lambda aid, ref, nos: also(arts[aid]["no"]) & nos or cites(ref, arts[aid].get("num"), nos)
    for c in data["claims"]:
        refs = [(bare(key), str(ref), cited(ref)) for key, ref in c["refs"]]
        hit = [aid for key, ref, nos in refs for aid in pool[key] if same(aid, ref, nos) or len(pool[key]) == 1 and not nos]
        hit = list(dict.fromkeys(hit or [aid for key, ref, nos in refs if key in main for aid in basic if same(aid, ref, nos)]))
        if hit:
            hang[c["id"]] = hit
    return hang
