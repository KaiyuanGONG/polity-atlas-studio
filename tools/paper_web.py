"""把 data/paper/ 的纸模文案写成网页用的 web/public/paper/<国家>.json，每国一份，另有一份法德对比 compare.json。只用标准库。

核对全部交给 engine/paper.py：有一处对不上就报错，不写文件。这里只负责换个样子写出去。
拉杆的说明（lever.why）在这里核对：say 演哪一段、为什么选这一段，up 和 down 是上任和离任各依据哪条规则。
它只用这一国别的句子已经用到的主张，这样 seen.json 照样管得到。
data/paper/ 里有几份国家文案，就写几份。新国家用到的法律要先写进 common.json 的 laws，
读过依据以后运行 atlas.py paper --seen 更新 seen.json。

    python tools/paper_web.py            全部
    python tools/paper_web.py --check    只核对，看看写好的文件是不是最新
    python tools/paper_web.py --draft <文件夹>    试看还没并进来的文案：文件夹里的 <国家>.json 和 common-*.json。
                                                 对不上的地方只列出来，照样写，文件里记着 "draft": true
"""
import argparse
import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))
from engine import paper as P  # noqa: E402
from engine.model import DATA, compile_atlas, read  # noqa: E402

OUT = ROOT / "web/public/paper"
OTHER = {"common", "compare", "seen"}
ADJ = {"DE": "German ", "FR": "French "}  # 英文法名里放在最前面的国名


def bi(zh, en):
    """两种语言各取各的，只有一种就两边都用它"""
    return None if zh is None and en is None else {"zh": zh if zh is not None else en, "en": en if en is not None else zh}


def flat(text):
    return text.replace("\n", " ") if isinstance(text, str) else text


def join(zh, en, keys):
    out = {}
    for name, key in keys.items():
        pair = bi(zh.get(key), flat(en.get(key)))
        if pair:
            out[name] = pair
    return out


def counted(pair):
    """中文条号统一写汉字：第 86 条 → 第八十六条。段号、带字母的和一千以上的照旧"""
    if pair and pair.get("zh"):
        pair["zh"] = re.sub(r"第 ?([1-9]\d{0,2}) ?(条|编)", lambda m: f"第{P.han(int(m[1]))}{m[2]}", pair["zh"])
    return pair


def short(cc, name, art):
    """本国页的按钮上，法名不重复国名：日本国会法 → 国会法。另写了 cite 的照用"""
    law = {"zh": art["law"]["zh"].removeprefix(name["zh"]), "en": art["law"]["en"].removeprefix(ADJ.get(cc, " ")).removesuffix(f" of {name['en']}")}
    if "cite" not in art and art.get("other") and law != art["law"]:
        art["cite"] = {"zh": law["zh"] + art["no"]["zh"], "en": f"{law['en']}, {art['no']['en']}"}


def basis(paper, *sentences):
    """这一步的讲解用到哪几条条文。只写了主张的，看主张的出处定位里有哪几条"""
    keys = [k for s in sentences if not s[2].startswith(P.NONE) for k in s[2].split()]
    arts = [k for k in keys if k in paper.held]
    for c in (paper.a["claims"][k] for k in keys if k in paper.a["claims"]):
        for r in c["evidence"]:
            work = paper.a["sources"][r["source"]]["work"]
            arts += [k for k, (law, num, *_) in paper.held.items()
                     if paper.a["sources"][law["source"]]["work"] == work and P.cites(r["locator"], num)]
    return list(dict.fromkeys(arts))


def why(paper, cc, doc):
    """拉杆的说明，和别的句子一样核对依据和数字"""
    out, rows = {}, doc["lever"].get("why", {})
    for k in ("say", "up", "down"):
        where, row = f"{cc} 拉杆说明 {k}", rows.get(k)
        zh, en, *_ = paper.sentence(where, row, paper.figures(cc, doc["figures"]))
        if zh and en:
            keys = row[2].split()   # 依据里点名了条文的，就列这几条
            out[k] = {"t": bi(zh, en), "arts": [x for x in keys if x in paper.held] or basis(paper, row)}
            for key in keys:
                if key in paper.a["claims"] and key not in paper.src["seen"]:
                    paper.fail(where, f"依据 {key} 不在 seen.json 里，换成这一国别的句子也用到的主张")
    return out


def article(paper, key):
    zh, en, words = paper.zh["ARTICLES"][key], paper.en["ARTICLES"][key], paper.en["words"]
    own = paper.zh["SRC"][zh["src"]].get("own", False)
    num = zh.get("num", "")
    out = {"law": {"zh": zh["law"], "en": words.get(zh["law"], zh["law"])}, "num": num,
           "no": counted({"zh": zh["no"], "en": en.get("no") or f"Article {num}"}),
           "title": bi(zh.get("title"), en.get("title")), "gist": bi(zh.get("gist"), en.get("gist")),
           "text": {"zh": zh["zh"], "en": en["zh"]}, "src": zh["src"]}
    if zh.get("para"):
        out["para"] = {"zh": zh["para"], "en": words[zh["para"]]}
    if zh.get("cite") or en.get("cite"):
        out["cite"] = counted(bi(zh.get("cite"), en.get("cite")))
    if zh.get("orig"):
        out["orig"] = zh["orig"]
    if own:
        out["own"] = True
    if not zh["law"].endswith(("宪法", "基本法")):  # 不是本国宪法的，按钮上要带法名
        out["other"] = True
    if en.get("by"):
        out["by"] = en["by"]
    return out


def country(paper, cc):
    zh, en, doc = paper.zh["countries"][cc], paper.en["countries"][cc], paper.src["docs"][cc]
    out = {"id": cc, "name": bi(zh.get("zh"), en.get("zh")), "native": zh["native"]}
    out.update({k: zh[k] for k in ("goal", "signTo", "hours") if k in zh})
    out["figures"] = {k: v for k, v in paper.figures(cc, doc["figures"]).items() if v}
    out["nodes"] = {}
    for k, z in zh["nodes"].items():
        n = out["nodes"][k] = join(z, en["nodes"][k], {"name": "zh", "native": "native", "tag": "tag", "wall": "wall", "line": "line"})
        if "tag" in n and not z.get("tag"):  # 短名多半只有英文要，中文没写就用全名
            n["tag"]["zh"] = n["name"]["zh"]
        n["arts"] = z["arts"]
        n.update({x: z[x] for x in ("seats", "seatsMax") if x in z})
    out["relations"] = [{**{x: r[x] for x in ("id", "from", "to", "art") if x in r},
                         **join(r, en["relations"][r["id"]], {"verb": "verb", "say": "say"})} for r in zh["relations"]]
    for r, z in zip(out["relations"], zh["relations"]):
        if not z.get("say"):
            ends = [out["nodes"][r[k]]["name"]["zh"] for k in ("from", "to")]
            r["say"]["zh"] = f"{ends[0]} → {ends[1]}：{r['verb']['zh']}"
    names, enames = paper.zh["CHAPTERS"], paper.en["CHAPTERS"]
    own, eown = zh.get("chapterNames", {}), en.get("chapterNames", {})
    out["chapters"] = []
    for c in names:
        z, e = {**c, **own.get(c["id"], {})}, {**enames[c["id"]], **eown.get(c["id"], {})}
        rows = [{"t": bi(a["t"], b["t"]), **({"art": a["art"]} if "art" in a else {})}
                for a, b in zip(zh["chapters"].get(c["id"], []), en["chapters"].get(c["id"], []))]
        out["chapters"].append({"id": c["id"], **join(z, e, {"name": "zh", "short": "short", "ask": "q"}),
                                "nodes": [n for n in c["nodes"] if n in zh["nodes"]], "rows": rows})
    out["practice"] = [{"ch": a["ch"], **join(a, b, {"t": "t", "src": "src"}), **({"url": a["url"]} if a.get("url") else {})}
                       for a, b in zip(zh["practice"], en["practice"])]
    out["story"] = zh["story"]
    out["ui"] = {"keep": bi(paper.zh["UI"]["keep"], paper.en["UI"]["keep"])}
    out["lever"] = {"name": bi(zh["lever"].get("zh"), en["lever"].get("zh")), "native": zh["lever"]["native"], "why": why(paper, cc, doc)}
    out["script"] = {}
    for k, z in zh["script"].items():
        e, row = en["script"][k], doc["script"][k]
        arts = basis(paper, row["t"], row["s"])
        out["script"][k] = {"t": bi(z.get("t"), flat(e.get("t"))), "s": bi(z.get("s"), flat(e.get("s"))), "arts": arts}
    out["motion"] = doc.get("motion", {})
    out["articles"] = {k: article(paper, k) for k in doc["articles"] if k in paper.zh["ARTICLES"]}
    for a in out["articles"].values():
        short(cc, out["name"], a)
    used = {a["src"] for a in out["articles"].values()}
    out["sources"] = {k: {**join(paper.zh["SRC"][k], paper.en["SRC"][k], {"name": "name", "note": "note"}),
                          "url": paper.zh["SRC"][k]["url"]} for k in paper.zh["SRC"] if k in used}
    for s in out["sources"].values():
        counted(s.get("name"))
    return out


def compare(paper, doc):
    """法德对比页。字取核对过的，{n} 留给网页填；每一格、每一步讲解用到哪几条条文也写上"""
    zh, en = paper.zh["COMPARE"], paper.en["COMPARE"]
    pairs = lambda key, rows: {k: {**bi(zh[key][k], en[key][k]), **({"arts": a} if (a := basis(paper, v)) else {})} for k, v in rows.items()}
    says = lambda key: {k: {"t": bi(zh[key][k].get("t"), flat(en[key][k].get("t"))), "s": bi(zh[key][k].get("s"), flat(en[key][k].get("s"))),
                            "arts": basis(paper, row["t"], row["s"])} for k, row in doc[key].items()}
    out = {"name": bi(zh["name"], en["name"]), "countries": doc["countries"], "story": doc["story"],
           "labels": {k: bi(zh["labels"][k], en["labels"][k]) for k in doc["labels"]}, "steps": []}
    for row, z in zip(doc["steps"], zh["steps"]):
        e, step = en["steps"][z["id"]], {"id": z["id"]}
        step.update(join(z, e, {k: k for k in ("title", "counting") if k in z}))
        for cc in doc["countries"]:
            step[cc] = {**join(z[cc], e[cc], {"main": "main", "note": "note"}), **({"n": z[cc]["n"]} if "n" in z[cc] else {}),
                        "arts": basis(paper, row[cc]["main"], row[cc]["note"])}
        out["steps"].append(step)
    out["leaves"], out["seat"] = pairs("leaves", doc["leaves"]), pairs("seat", doc["seat"])
    out["stuck"] = {z["id"]: {"rows": [bi(a, b) for a, b in zip(zh["stuck"][z["id"]], en["stuck"][z["id"]])],
                              "arts": basis(paper, *doc["stuck"][z["id"]])} for z in zh["steps"]}
    out["script"], out["scriptStuck"] = says("script"), says("scriptStuck")
    return out


def load(draft=None):
    codes = sorted(p.stem for p in P.FOLDER.glob("*.json") if p.stem not in OTHER)
    extra = []
    src_common = read(P.FOLDER / "common.json")
    if draft:
        extra = sorted(p.stem for p in Path(draft).glob("*.json") if re.fullmatch(r"[A-Z]{2}", p.stem))
        for p in sorted(Path(draft).glob("common-*.json")):
            more = read(p)
            for k in ("laws", "words"):
                src_common[k].update(more.get(k, {}))
    codes = sorted(set(codes) | set(extra))
    seen = P.FOLDER / "seen.json"
    # 有几份收几份
    P.COUNTRIES = tuple(codes)
    return dict(common=src_common, compare=read(P.FOLDER / "compare.json"),
                docs={cc: read((Path(draft) if cc in extra else P.FOLDER) / f"{cc}.json") for cc in codes},
                articles={cc: read(DATA / "articles" / f"{cc}.json") for cc in codes},
                seen=read(seen) if seen.exists() else {}), codes, extra


def stop(errors, draft):
    """有对不上的就列出来，不再往下走。试看的稿子只列出来"""
    if errors:
        text = "纸模文案和国家资料对不上：\n  " + "\n  ".join(errors)
        if not draft:
            sys.exit(text)
        print(text)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--check", action="store_true")
    ap.add_argument("--draft")
    o = ap.parse_args()
    src, codes, extra = load(o.draft)
    paper = P.Paper(compile_atlas(), src).build()
    stop(paper.errors, o.draft)
    old, docs, known = [], {}, len(paper.errors)
    for cc in [*codes, "compare"]:
        if not (paper.zh["COMPARE"] if cc == "compare" else paper.zh["countries"].get(cc)):
            print(f"{cc} 没有写出，先改上面列的问题")
            continue
        docs[cc] = compare(paper, src["compare"]) if cc == "compare" else country(paper, cc)
        if cc in extra:
            docs[cc]["draft"] = True
    stop(paper.errors[known:], o.draft)
    OUT.mkdir(parents=True, exist_ok=True)
    for cc, doc in docs.items():
        body, path = json.dumps(doc, ensure_ascii=False, separators=(",", ":")), OUT / f"{cc}.json"
        if o.check:
            if not path.exists() or path.read_text(encoding="utf-8") != body:
                old.append(cc)
        else:
            path.write_text(body, encoding="utf-8", newline="\n")
            print(f"{path.relative_to(ROOT)}　{len(body.encode()) // 1024} KB")
    if old:
        sys.exit("这几份要重新写：" + "、".join(old))


if __name__ == "__main__":
    main()
