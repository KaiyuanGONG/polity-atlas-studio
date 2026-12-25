"""纸模文案和国家资料是同一份事实：写出的文件没过期，故意改错的都要拦下来。"""
import copy
import sys
import tempfile
import unittest
from pathlib import Path
from unittest import mock
from engine import model, paper, release

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "tools"))
import paper_web  # noqa: E402


class PaperTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.atlas, cls.src = model.compile_atlas(), paper.inputs()
        for part in ("claims", "sources"):
            cls.atlas[part] = {k: v for k, v in cls.atlas[part].items() if v["country"] in ("FR", "DE", "CN", "US", "GB", "JP", "CH", "IR")}

    def altered(self, change, reread=True):
        """在内存里改一处。reread 表示改过的依据已经重读，只看别的规则拦不拦得住"""
        a = dict(self.atlas, claims=copy.deepcopy(self.atlas["claims"]), sources=copy.deepcopy(self.atlas["sources"]))
        src = copy.deepcopy(self.src)
        change(a["claims"], src["docs"], src)
        for row in src.get("moved", []):
            a["sources"][row[0]].update(row[1])
        if reread:
            src["seen"] = paper.Paper(a, dict(src, seen={})).build().marks()
        return a, src

    def errors(self, change, reread=True):
        return "\n".join(paper.Paper(*self.altered(change, reread)).build().errors)

    def test_copy_matches_the_data(self):
        copy = paper.check(self.atlas)
        self.assertEqual(set(copy.zh["countries"]), set(paper.COUNTRIES))
        self.assertGreater(copy.sentences, 0)

    def test_numbers_in_both_languages(self):
        for zh, en in [("五百七十七名", "five hundred and seventy-seven"), ("三千人", "3,000 deputies"), ("三分之二", "two-thirds"),
                       ("四分之一", "a quarter of"), ("过半", "a majority of its members"), ("5%", "5 per cent"), ("第十四日", "the fourteenth day")]:
            self.assertEqual(paper.numbers(zh), paper.numbers(en), zh)
            self.assertEqual(len(paper.numbers(zh)), 1, zh)
        self.assertEqual(paper.numbers("一名议员，两院"), set())
        self.assertEqual([paper.han(n) for n in (10, 49, 101, 121)], ["十", "四十九", "一百零一", "一百二十一"])

    def test_locators(self):
        for text, num, hit in [("Art. 49, al. 2–3", "49", True), ("Art. 49, al. 2–3", "2", False), ("Arts. 20 al. 3, 49–50", "50", True),
                               ("Art. L. 126, 1°–2°", "L.126", True), ("§ 1 Abs. 1, § 4 Abs. 4", "4", True), ("Art. 54 Abs. 1–3, 6", "54", True),
                               ("第六十二条第五项", "62", True), ("第六十二条第五项", "6", False), ("序言第十自然段", "序", True)]:
            self.assertEqual(paper.cites(text, num), hit, (text, num))

    def test_facts_follow_the_country_data(self):
        def change(claims, docs, src):
            for k in ("zh", "en"):
                claims["FR-31"][k] = claims["FR-31"][k].replace("577", "600")
            src["moved"] = [("FR.constitutionInForce", {"url": "https://example.org/constitution"})]
        done = paper.Paper(*self.altered(change)).build()
        self.assertEqual(done.errors, [])
        france = done.zh["countries"]["FR"]
        self.assertEqual((france["nodes"]["assembly"]["seats"], france["goal"], france["signTo"]), (600, 301, 60))
        self.assertIn("301", france["script"]["vote"]["s"])
        self.assertIn("301", done.en["countries"]["FR"]["script"]["vote"]["s"])
        self.assertEqual(done.zh["SRC"]["FR"]["url"], "https://example.org/constitution")

    def test_lever_notes(self):
        """拉杆的说明：八国都有三句，每句两种语言、有条文可点；写错的都要拦下来"""
        def notes(change=lambda why: None):
            a, src = self.altered(lambda claims, docs, src: change(docs["JP"]["lever"]["why"]))
            done = paper.Paper(a, src).build()
            return {cc: paper_web.why(done, cc, src["docs"][cc]) for cc in paper.COUNTRIES}, "\n".join(done.errors)

        def swap(k, i, old, new):
            def change(why):
                self.assertIn(old, why[k][i])
                why[k][i] = why[k][i].replace(old, new)
            return change
        good, errors = notes()
        self.assertEqual(errors, "")
        for cc, rows in good.items():
            self.assertEqual(list(rows), ["say", "up", "down"], cc)
            self.assertTrue(all(r["t"]["zh"] and r["t"]["en"] and r["arts"] for r in rows.values()), cc)
        # 缺一句，数字对不上，没有这条主张，别的句子都没用过这条主张
        for change, found in [(lambda why: why.pop("down"), "三样都不能空"), (swap("down", 1, "ten days", "eight days"), "JP 拉杆说明 down"),
                              (swap("up", 2, "JP-01", "JP-99"), "JP-99"), (swap("up", 2, "JP-01", "JP-07"), "JP-07 不在 seen.json 里")]:
            errors = notes(change)[1]
            self.assertIn("JP 拉杆说明", errors)
            self.assertIn(found, errors)

    def test_changed_evidence_must_be_reread(self):
        def meaning(claims, docs, src):
            claims["FR-02"]["zh"] = claims["FR-02"]["zh"].replace("总统任命总理", "总统提名总理")

        def original(claims, docs, src):
            src["articles"]["CN"]["cn57"]["orig"] = src["articles"]["CN"]["cn57"]["orig"].replace("常设机关", "工作机关")

        def excerpt(claims, docs, src):
            docs["DE"]["articles"]["de65"]["cut"] = "Der Bundeskanzler bestimmt ~ die Verantwortung."
        for change, key, sentence in [(meaning, "FR-02", "FR exec 第 2 句"), (original, "cn57", "CN parl 第 1 句"), (excerpt, "de65", "DE 机构 pm")]:
            found = self.errors(change, reread=False)
            self.assertIn(f"{key}：这条依据改过了", found)
            self.assertIn(sentence, found)

        def review(claims, docs, src):
            claims["FR-02"].update(review="independent-review", observedOn="2027-01-01")
        self.assertEqual(self.errors(review, reread=False), "")

    def test_mistakes_are_caught(self):
        def words(cc, *path, old, new, at=0):
            def change(claims, docs, src):
                row = docs[cc]
                for k in path:
                    row = row[k]
                self.assertIn(old, row[at])
                row[at] = row[at].replace(old, new)
            return change

        def claim(cid, field, old, new):
            def change(claims, docs, src):
                claims[cid][field] = ([t.replace(old, new) for t in claims[cid][field]] if isinstance(claims[cid][field], list)
                                      else claims[cid][field].replace(old, new))
            return change

        def do(step):
            return lambda claims, docs, src: step(claims, docs, src)
        def pair(*path, old, new, at):
            def change(claims, docs, src):
                row = src["compare"]
                for k in path:
                    row = row[k]
                self.assertIn(old, row[at])
                row[at] = row[at].replace(old, new)
            return change
        council, vote = ("chapters", "jud", 0), ("script", "vote", "s")
        cases = {
            "中文数字写错": (words("FR", *council, old="九名", new="十名"), "“宪法委员会有十名任命成员"),
            "英文数字写错": (words("FR", *council, old="nine appointed", new="ten appointed", at=1), "里的 10 在依据里找不到"),
            "分数写错": (words("CN", "chapters", "party", 2, old="三分之二", new="四分之三"), "里的 3/4 在依据里找不到"),
            "主张里的数改了": (claim("FR-39", "zh", "60 名", "80 名"), "FR 关系 refer-law：“六十名议员可提请审查”里的 60 在依据里找不到"),
            "主张里的门槛改了": (claim("FR-03", "when", "十分之一", "八分之一"), "在依据里找不到"),
            "主张换了说法，数读不出来": (claim("DE-25", "zh", "法定基数为", "通常有"), "从 DE-25 读不出这个数"),
            "没写依据": (do(lambda c, d, s: d["FR"]["chapters"]["exec"][0].__setitem__(2, "")), "三样都不能空"),
            "主张编号写错": (words("FR", "chapters", "exec", 0, old="FR-01", new="FR-99", at=2), "没有主张 FR-99"),
            "条文编号写错": (words("FR", "chapters", "exec", 0, old="fr6", new="fr66", at=2), "依据 fr66 不是主张"),
            "条文和主张不是一回事": (words("FR", "chapters", "exec", 0, old="fr6", new="fr64", at=2), "都没有以条文 fr64 为出处"),
            "依据里只有一个数": (words("FR", "script", "done", "s", old="FR-01 FR-02", new="2", at=2), "依据里没有主张，也没有国家资料收了的条文"),
            "没有条文可点开": (words("FR", "chapters", "exec", 0, old=" fr6", new="", at=2), "至少要有一条条文"),
            "主张没了出处": (do(lambda c, d, s: c["FR-02"].update(evidence=[])), "主张 FR-02 还没核实，或者出处不全"),
            "关系画反": (do(lambda c, d, s: d["FR"]["relations"]["appoint-pm"].update({"from": "pm", "to": "president"})), "FR 关系 appoint-pm：和国家资料不一样"),
            "资料里的关系换了对象": (do(lambda c, d, s: c["FR-34"].update(object="FR.voters")), "FR 关系 local-senate：和国家资料不一样"),
            "没差别还留着说明": (do(lambda c, d, s: d["FR"]["relations"]["resign"].update(apart="旧的")), "已经和国家资料一样了"),
            "漏了英文": (do(lambda c, d, s: d["DE"]["script"]["jam"]["t"].__setitem__(1, "")), "DE 讲解 jam.t"),
            "票数直接写死": (do(lambda c, d, s: d["DE"]["figures"].update(goal=316)), "不能直接写"),
            "引用的数没有定义": (words("DE", *vote, old="{goal}", new="{gaol}"), "figures 里没有 {gaol}"),
            "操作提示里夹了数字": (words("FR", "script", "fail", "s", old="再拉一次", new="再拉三次"), "里的 3 在依据里找不到"),
            "条文译文数字写错": (do(lambda c, d, s: d["FR"]["articles"]["fr24"].update(zh=d["FR"]["articles"]["fr24"]["zh"].replace("五百七十七", "五百七十八"))), "译文里的 578"),
            "条文英文数字写错": (do(lambda c, d, s: d["CN"]["articles"]["cnE16"].update(en=d["CN"]["articles"]["cnE16"]["en"].replace("three thousand", "two thousand"))), "里的 2000 在译文里找不到"),
            "资料里的原文改了，节录对不上": (do(lambda c, d, s: s["articles"]["DE"]["de63"].update(orig="Der Bundeskanzler wird gewählt.")), "国家资料的条文里找不到"),
            "资料里删了条文": (do(lambda c, d, s: s["articles"]["FR"].pop("fr8")), "国家资料里没有这一条，这里也没有 orig"),
            "资料已经收了，纸模又存一份": (do(lambda c, d, s: d["DE"]["articles"]["de97"].update(orig=s["articles"]["DE"]["de97"]["orig"])), "请删掉这里的 orig"),
            "批注的链接和主张无关": (do(lambda c, d, s: d["FR"]["practice"][0].update(source="FR.cohabitation")), "没有用到来源 FR.cohabitation"),
            "对比页人数写死": (pair("steps", 0, "FR", "main", old="{n}", new="60", at=0), "对比页 sign.FR：“60 人签名”里的 60 在依据里找不到"),
            "对比页漏了一步": (pair("steps", 3, "FR", "main", old=" FR-05", new="", at=2), "步骤里漏了 FR-05"),
            "对比页用了别国的依据": (pair("steps", 2, "DE", "main", old="DE-05", new="DE-05 FR-03", at=2), "步骤里用了别国的主张 FR-03"),
            "对比页没写依据": (pair("script", "done", "s", old="FR-03 FR-04 FR-02 DE-05", new="", at=2), "对比页 script.done.s"),
            "对比页的条文没有收": (do(lambda c, d, s: s["compare"]["story"].append("fr99")), "没有条文 fr99"),
            "少写一项": (do(lambda c, d, s: d["CN"]["relations"]["court"].pop("say")), "写法不对，KeyError: 'say'"),
        }
        for name, (change, expected) in cases.items():
            with self.subTest(name):
                self.assertIn(expected, self.errors(change))

    def test_missing_basis_is_listed(self):
        def change(claims, docs, src):
            docs["FR"]["script"]["done"]["s"][2] = "无依据：还没查到"
        done = paper.check(*self.altered(change))
        self.assertEqual(done.notes["没有依据的句子"], ["FR 讲解 done.s：这就是法国的总统和总理。（还没查到）"])

    def test_articles_only_held_here_are_listed(self):
        def change(claims, docs, src):
            docs["DE"]["articles"]["de97"]["orig"] = src["articles"]["DE"].pop("de97")["orig"]
        done = paper.check(*self.altered(change))
        self.assertEqual(done.notes["国家资料里没有的条文"], ["de97　德国基本法第九十七条"])

    def test_hand_edited_output_is_caught(self):
        with tempfile.TemporaryDirectory() as folder, mock.patch.object(release, "ROOT", Path(folder)):
            files = {"exports/goal.js": b"const goal = 289\n"}
            release.settle(files, write=True)
            release.settle(files, write=False)
            (Path(folder) / "exports/goal.js").write_bytes(b"const goal = 290\n")
            with self.assertRaisesRegex(ValueError, "out of date"):
                release.settle(files, write=False)


if __name__ == "__main__":
    unittest.main()
