"""英文网页上的动词跟着主语变：The President elects，Voters elect。"""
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


if __name__ == "__main__":
    unittest.main()
