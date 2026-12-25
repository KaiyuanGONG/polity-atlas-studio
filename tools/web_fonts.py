"""给新网站裁字体：只留用得到的字，按 unicode-range 分片，页面用到哪片才载哪片。可以反复跑。

用法：python -B -X utf8 tools/web_fonts.py
先跑 tools/web_data.py、tools/paper_web.py、tools/paper_auto.py，因为要从 web/public/data/ 和 web/public/paper/ 里数用到了哪些字。
读：原始字体（路径在下面，可以用 --wenkai、--xiaowei 改），界面源码，生成的数据
写：web/public/fonts/*.woff2 和 web/src/ui/fonts.css
需要 fontTools 和 brotli（Anaconda 的 Python 3.11 自带）。
霞鹜文楷有保留字体名，裁过的不能再叫原名，所以文件内部的名字换成 PA 开头；样式里仍写通行的名字，画布和面板都认它。许可全文在 web/public/fonts/LICENSES.txt。
"""
import argparse
import hashlib
import json
import re
import sys
from collections import Counter
from pathlib import Path

from fontTools import subset
from fontTools.ttLib import TTFont

HERE = Path(__file__).resolve().parent.parent
SOURCE = HERE / ".local/fonts"  # 两套原始字体共 31 MB，不进仓库；换电脑要先放好
HAN = lambda c: "\u3400" <= c <= "\u9fff"
SLICE = 230  # 一片多少个汉字：太小请求多，太大白载


def headings(x, key=""):
    """纸模文案里用标题字体的：名字、题目、拉杆每一步的第一句"""
    if isinstance(x, list):
        return "".join(headings(v, key) for v in x)
    if not isinstance(x, dict):
        return ""
    own = x["zh"] if key in ("name", "title", "t") and isinstance(x.get("zh"), str) else ""
    return own + "".join(headings(v, k) for k, v in x.items())


def ranges(chars):
    """一串字 → U+4E00-4E05,U+4E10"""
    codes, out = sorted(map(ord, chars)), []
    for c in codes:
        if out and out[-1][1] == c - 1:
            out[-1][1] = c
        else:
            out.append([c, c])
    return ",".join(f"U+{a:X}" if a == b else f"U+{a:X}-{b:X}" for a, b in out)


def cut(source, chars, family, target):
    font = TTFont(source, lazy=True)
    options = subset.Options(flavor="woff2", layout_features=["kern", "liga", "calt", "ccmp", "locl", "mark", "mkmk"], hinting=False, name_IDs=[0, 1, 2, 3, 4, 5, 6, 13, 14], notdef_outline=True, glyph_names=False)
    job = subset.Subsetter(options)
    job.populate(text="".join(chars))
    job.subset(font)
    for record in font["name"].names:
        text = {1: family, 3: f"{family} {target.stem}", 4: family, 6: family.replace(" ", "")}.get(record.nameID)
        if text:
            record.string = text.encode(record.getEncoding())
    font["head"].modified = font["head"].created  # 同样的字裁出来的文件逐字节一样
    font.recalcTimestamp = False
    subset.save_font(font, str(target), options)


def main():
    sys.stdout.reconfigure(encoding="utf-8")
    parser = argparse.ArgumentParser(description="裁字体")
    parser.add_argument("--wenkai", type=Path, default=SOURCE / "LXGWWenKai-Regular.ttf")
    parser.add_argument("--xiaowei", type=Path, default=SOURCE / "ZCOOLXiaoWei-Regular.ttf")
    parser.add_argument("--sans", type=Path, default=HERE / "web/fonts-src/NotoSansSC-400.woff2")
    parser.add_argument("--serif", type=Path, default=HERE / "web/fonts-src/NotoSerifSC-500.woff2")
    args = parser.parse_args()
    web = HERE / "web"
    data, out = web / "public/data", web / "public/fonts"
    read = lambda p: json.loads(p.read_text(encoding="utf-8"))
    index, model = read(data / "index.json"), read(data / "model.json")

    # 首屏会出现的字：外壳文字、国名、分簇项和取值的名字
    quoted = lambda p: "".join(m[0] for m in re.finditer(r"""'[^'\n]*'|"[^"\n]*"|`[^`]*`""", re.sub(r"/\*.*?\*/|(?<!:)//[^\n]*", "", p.read_text(encoding="utf-8"), flags=re.S)))  # 注释里的字不算
    shell = "".join(quoted(p) for p in [web / "src/ui/words.ts", *sorted((web / "src/graph").glob("*.ts"))])
    names = lambda rows: "".join(r["zh"] + (r.get("short") or {}).get("zh", "") for r in rows)
    schemes = {d.get("scheme") for d in index["dims"]}
    first = Counter(shell + names(index["countries"]) + names(index["dims"]) + names(index["regions"]) + names(model["states"]) + names(model["blocks"]) + names(c for c in model["concepts"] if c["scheme"] in schemes)
                    + "".join(f["n"]["zh"] for c in index["countries"] for f in c["facets"].values() if "n" in f))
    titles = Counter(names(index["countries"]) + names(index["dims"]) + names(index["regions"]) + names(model["blocks"]) + "政体星图概念体系纸模关于按什么分簇筛选列表没有这一页单独画的按资料拼的还没有法德对比载入")
    rest, heads = Counter(), Counter("".join(names(model[k]) for k in ("classes", "schemes", "concepts", "attributes", "relations")) + quoted(web / "src/ui/about.ts") + quoted(web / "src/ui/words.ts"))
    for path in sorted((web / "src").rglob("*.ts")):
        rest.update(quoted(path))
    for path in [*sorted(data.rglob("*.json")), *sorted((web / "public/paper").rglob("*.json"))]:
        text = path.read_text(encoding="utf-8")
        rest.update(text)
        if path.parent.name == "c":
            heads.update(names(json.loads(text)["entities"]))
        elif "paper" in path.parts:
            heads.update(headings(json.loads(text)))

    def split(have, lead, more):
        """先是首屏的字，其余按出现次数从多到少，每片 SLICE 个。"""
        a = sorted(c for c in lead if HAN(c) and ord(c) in have)
        b = [c for c, _ in sorted(more.items(), key=lambda x: (-x[1], x[0])) if HAN(c) and ord(c) in have and c not in lead]
        n = max(1, round(len(a) / 400))  # 平分，免得剩下一小片
        return [a[len(a) * i // n:len(a) * (i + 1) // n] for i in range(n)] + [sorted(b[i:i + SLICE]) for i in range(0, len(b), SLICE)]

    maps = {k: set(TTFont(p, lazy=True).getBestCmap()) for k, p in (("wenkai", args.wenkai), ("xiaowei", args.xiaowei), ("sans", args.sans), ("serif", args.serif))}
    ascii_, digits = [chr(c) for c in range(0x20, 0x7F)], "0123456789"
    marks = lambda have, top: sorted(set(ascii_) | {c for c in rest if not HAN(c) and c.isprintable() and ord(c) in have and ord(c) < top} | set("·—–…“”‘’、。，：；？！（）《》〈〉「」〔〕→←↗×−%№°"))
    plain = [c for c in marks(maps["wenkai"], 0x250) if ord(c) in maps["wenkai"]]
    other = sorted(c for c in rest if not HAN(c) and c.isprintable() and ord(c) >= 0x250 and ord(c) in maps["wenkai"] and c not in plain)
    jobs = [("PA Song", args.serif, "song", [list(digits + "“”")]),
            ("PA Latin", args.sans, "latin", [[c for c in marks(maps["sans"], 0x2100) if ord(c) in maps["sans"] and ord(c) < 0x2E80 and c not in "·…‘’“”×→←"]]),
            ("ZCOOL XiaoWei", args.xiaowei, "wei", [[c for c in ascii_ if ord(c) in maps["xiaowei"]]] + split(maps["xiaowei"], titles, heads)),
            ("LXGW WenKai", args.wenkai, "kai", [plain, other] + split(maps["wenkai"], first, rest))]

    out.mkdir(parents=True, exist_ok=True)
    css, kept, total = ["/* 由 tools/web_fonts.py 生成，不要手改 */"], set(), {}
    for family, source, stem, slices in jobs:
        for n, chars in enumerate(slices):
            if not chars:
                continue
            tag = hashlib.sha1((family + "".join(chars)).encode()).hexdigest()[:8]
            target = out / f"{stem}-{n}-{tag}.woff2"  # 字变了文件名就变，浏览器不会用旧的
            if not target.exists():
                cut(source, chars, f"PA {stem.title()}", target)
            kept.add(target.name)
            total[target.name] = target.stat().st_size
            css.append(f'@font-face{{font-family:"{family}";src:url("/fonts/{target.name}") format("woff2");font-weight:400;font-display:swap;unicode-range:{ranges(chars)}}}')
    for path in out.glob("*.woff2"):
        if path.name not in kept:
            path.unlink()
    (web / "src/ui/fonts.css").write_text("\n".join(css) + "\n", encoding="utf-8", newline="\n")
    lost = sorted(c for c in rest if HAN(c) and ord(c) not in maps["wenkai"])
    print(f"{len(total)} 片，共 {sum(total.values()) / 1024:.0f} KB")
    for name, size in total.items():
        print(f"  {name}  {size / 1024:.1f} KB")
    print("正文字体缺的汉字：" + ("".join(lost) or "没有"))


if __name__ == "__main__":
    main()
