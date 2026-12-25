"""出处里的条号认得对不对。款号、章号不能当成条号。"""
import unittest

from engine.article_refs import also, cited, cites, shelf_no, tie


class ArticleRefs(unittest.TestCase):
    def test_paragraphs_are_not_articles(self):
        for ref, want in {
            "Art. 49, al. 2–3": {"49"},
            "статья 106, часть 5; статья 97, пункт 4": {"106", "97"},
            "3. cikk (2)–(6) bek.; 55. cikk (1) bek.": {"3", "55"},
            "Pasal 6A ayat (4)": {"6A"},
            "มาตรา ๑๔๘, ๒๑๐, ๒๑๒": {"148", "210", "212"},
            "Article V, Section 1(1)–(2), (3)(c)": {"V-1"},
            "1 kap. 5 §, 5 kap. 1–2 och 4–6 §§": {"1:5", "5:1", "5:2", "5:4", "5:5", "5:6"},
            "第六十二条第一项、第六十四条第一款": {"62", "64"},
            "第86条の2第1項、第93条第1項": {"86-2", "93"},
            "Art. L. 126, al. 1": {"L.126"},
            "Sch. 1 rr. 17–18, 49": {"17", "18", "49"},
            "s. 1(1), Sch. 2 r. 1": {"1"},
            "Art. II §1 cl. 3": {"=2-1"},
            "3 USC §15(a), (e)(3)": {"=3-15"},
            "Amends. XV §1, XIX": {"修15", "修19"},
            "Amends. XI–XXVII · full-text search": set(),
        }.items():
            self.assertEqual(cited(ref), want, ref)

    def test_excerpts_with_several_articles(self):
        self.assertEqual(also("第六十一条、第六十二条"), {"61", "62"})
        self.assertEqual(also("附表三第二条、第八条"), set())
        self.assertTrue(shelf_no("2-1") & cited("Art. II §1"))
        self.assertFalse(shelf_no("1-2") & cited("Art. II §1"))

    def test_close_numbers(self):
        for ref, num, hit in [("Art. 61-1, al. 1", "61", False), ("Art. 61, al. 3–4", "61", True), ("Art. 61-1", "61-1", True), ("arts. 13-15", "13", True),
                              ("paras 2.8, 2.10", "2.8", True), ("paras 2.8, 2.10", "2.11", False), ("Art. 12.10.1°–7°", "12.10", True), ("Art. 72", "72.1", True)]:
            self.assertEqual(cites(ref, num), hit, (ref, num))

    def test_same_source_only(self):
        arts = {"c5": dict(source="XX.c", law="某国宪法", num="5", no="第五条"), "l5": dict(source="XX.l", law="选举法", num="5", no="第五条")}
        data = dict(sources={"c": {"title": "Constitution"}, "l": {"title": "Electoral Act"}},
                    claims=[dict(id="XX-1", refs=[["c", "Art. 5(2)"]]), dict(id="XX-2", refs=[["c", "Art. 12(5)"]])])
        self.assertEqual(tie("XX", data, arts), {"XX-1": ["c5"]})
