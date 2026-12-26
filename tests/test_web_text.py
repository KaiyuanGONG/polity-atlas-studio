"""网页上的文字：英文动词跟着主语变（The President elects，Voters elect）；还没有资料的国家每国都写了原因。"""
import json
import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "tools"))
import web_data as W  # noqa: E402


class VerbTests(unittest.TestCase):
    def test_subject(self):
        for name in ("Voters", "Members of Parliament", "The people", "Persons eligible for President", "Those who may introduce bills", "City, town and district councils",
                     "50,000 voters or eight cantons requesting a vote", "Bishop of Urgell and President of the French Republic", "Prime Minister and members of Parliament"):
            self.assertTrue(W.plural(name), name)
        for name in ("President", "National Congress", "Council of Ministers", "Judicial and Legal Services Commission", "Party with the most seats in the National Assembly",
                     "King and iNgwenyama", "Government (King and ministers)", "Committee supervising the integrity of referendums and elections"):
            self.assertFalse(W.plural(name), name)

    def test_verb(self):
        for one, many in {"directly elects": "directly elect", "is elected to": "are elected to", "has the deciding voice in": "have the deciding voice in", "dismisses": "dismiss",
                          "exercises": "exercise", "qualifies for seats in": "qualify for seats in", "vetoes": "veto", "authorizes proceedings against": "authorize proceedings against",
                          "advises and approves": "advise and approve", "may stand in": "may stand in", "elected": "elected"}.items():
            self.assertEqual(W.base(one), many)

    def test_every_verb_loses_its_s(self):
        for key, act in json.loads((ROOT / "ontology/actions.json").read_text(encoding="utf-8")).items():
            word = next(w for w in W.base(act["en"]).split() if not w.endswith("ly"))
            self.assertNotRegex(word, r"[^s]s$|^is$", key)


class PendingTests(unittest.TestCase):
    """会员国要么有资料，要么写明为什么没有"""
    def setUp(self):
        self.pending = json.loads((ROOT / "data/pending.json").read_text(encoding="utf-8"))
        self.members = {m["id"]: m for m in json.loads((ROOT / "data/members.json").read_text(encoding="utf-8"))["members"]}

    def test_every_member_is_here_or_explained(self):
        have = {p.stem for p in (ROOT / "data").glob("??.json")}
        self.assertEqual(len(self.members), 193)
        self.assertEqual(have | set(self.pending["countries"]), set(self.members))
        self.assertFalse(have & set(self.pending["countries"]))

    def test_reasons_in_both_languages_with_a_source(self):
        self.assertRegex(self.pending["checked"], r"^20\d\d-\d\d-\d\d$")
        kinds = {k["id"] for k in self.pending["kinds"]}
        self.assertEqual({why["kind"] for why in self.pending["countries"].values()}, kinds)
        for cc, why in [*self.pending["countries"].items(), *((k["id"], k["then"]) for k in self.pending["kinds"])]:
            if "zh" in why or "en" in why or cc in kinds:
                self.assertRegex(why["zh"], r"[\u4e00-\u9fff].*。$", cc)
                self.assertRegex(why["en"], r"^[^\u4e00-\u9fff]+\.$", cc)
                # 只写文本找不找得到、是不是过渡期，不写人物、党派和冲突
                self.assertNotRegex(why["zh"], "总统|主席|当局|军|政变|违宪|冲突|制裁|认可|反对", cc)
        for cc, why in self.pending["countries"].items():
            self.assertTrue(why["sources"], cc)
            for s in why["sources"]:
                self.assertTrue(s["zh"] and s["en"] and s["url"].startswith("https://"), cc)

    def test_row_for_the_site(self):
        row = W.lack_row("KP", self.members["KP"], self.pending["countries"]["KP"])
        self.assertEqual((row["zh"], row["full"]["zh"]), ("朝鲜", "朝鲜民主主义人民共和国"))
        self.assertIn("North Korea", row["alias"].split("|"))
        self.assertEqual((row["kind"], row["why"]["zh"]), ("text", self.pending["countries"]["KP"]["zh"]))
        self.assertNotIn("why", W.lack_row("AF", self.members["AF"], self.pending["countries"]["AF"]))


if __name__ == "__main__":
    unittest.main()
