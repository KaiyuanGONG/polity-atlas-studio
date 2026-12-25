from copy import deepcopy
from graphlib import CycleError
import unittest
from engine import model as m
from engine.checks import check, verify_inputs

BASE = m.compile_atlas()


class Questions(unittest.TestCase):
    def test_01_signature_and_selection(self):
        rows = m.comparison(BASE)["rows"]
        self.assertEqual([r["choice"] for r in rows], ["contextDependent","boundToWinner","boundToDesignation"])
        self.assertEqual([len(r["selection"]) for r in rows], [0,2,1])
        self.assertEqual(m.resolve(BASE,"FR.entry","noMajority")["status"],"unknown")
        self.assertEqual(BASE["claims"]["JP-02"]["mode"], "duty")

    def test_02_majority_and_defence(self):
        self.assertEqual(m.final_ballot(BASE,630,315,"no")["sequence"][-1], {"oneOf":["DE-09","DE-10"]})
        self.assertEqual(m.final_ballot(BASE,630,316,"no")["sequence"][-1], "DE-08")
        self.assertEqual(m.final_ballot(BASE,630,315,"yes")["restriction"]["status"],"barred")
        self.assertEqual(m.final_ballot(BASE,630,315,"yes")["status"],"unknown")
        self.assertEqual(m.final_ballot(BASE,630,310,"no",tied=True)["status"],"unknown")
        self.assertEqual(m.final_ballot(BASE,630,310,"unknown")["status"],"unknown")
        self.assertNotIn("days",BASE["claims"]["DE-04"])
        self.assertFalse(BASE["claims"]["DE-07"]["parameters"]["intermediateBallotRequired"])
        self.assertEqual([BASE["claims"][n]["days"] for n in ("DE-08","DE-09","DE-10")], [7,7,7])
        with self.assertRaises(ValueError):
            m.final_ballot(BASE,100,101,"no")

    def test_03_deconstructive_shortcut(self):
        self.assertEqual(m.resolve(BASE,"DE.exit","constructive")["sequence"][-1], {"allOf":["DE-11","DE-12"]})
        self.assertEqual(BASE["claims"]["DE-05"]["parameters"]["waitHours"],48)
        self.assertNotIn("DE-22",m.flatten(m.resolve(BASE,"DE.exit","constructive")))

    def test_04_censure_and_resignation(self):
        self.assertEqual(m.resolve(BASE,"FR.exit","censure")["sequence"], ["FR-03","FR-04","FR-05"])
        self.assertEqual(BASE["claims"]["FR-05"]["join"],"any")
        self.assertEqual(m.resolve(BASE,"FR.exit","vacancy")["status"],"barred")
        self.assertEqual(BASE["claims"]["FR-09"]["layer"],"event")
        self.assertEqual(BASE["claims"]["FR-06"]["layer"],"practice")

    def test_05_diet_timing(self):
        conference = m.resolve(BASE,"JP.entry",given={"houses":"failedConference"})
        self.assertIn("JP-04",conference["sequence"])
        self.assertNotIn("JP-05",conference["sequence"])
        self.assertEqual(BASE["claims"]["JP-15"]["join"],"all")
        self.assertEqual(m.resolve(BASE,"JP.entry","compromise")["status"],"unknown")
        self.assertEqual(m.minimum(BASE,"twoThirdsPresent",14),10)

    def test_06_two_clocks(self):
        c = BASE["claims"]
        self.assertEqual(c["JP-05"]["days"],c["JP-06"]["days"])
        self.assertEqual(c["JP-05"]["parameters"]["exclude"],"dietRecess")
        self.assertNotIn("exclude",c["JP-06"]["parameters"])
        self.assertEqual(m.resolve(BASE,"JP.exit","dissolve")["sequence"],["JP-03","JP-07","JP-08","JP-09"])

    def test_07_collective_function(self):
        self.assertEqual(BASE["claims"]["CH-03"]["subject"],"CH.federalCouncil")
        self.assertEqual(BASE["claims"]["CH-03"]["layer"],"practice")
        self.assertEqual([BASE["claims"][k]["years"] for k in ("CH-01","CH-02")],[4,1])
        self.assertEqual(m.resolve(BASE,"CH.council","substitute")["sequence"],["CH-12","CH-13"])
        self.assertEqual(m.resolve(BASE,"CH.council","premier")["status"],"notApplicable")
        self.assertEqual(m.trace(BASE,"CH-05")["status"],"barred")

    def test_08_dual_paths(self):
        self.assertEqual(m.resolve(BASE,"IR.entry","leader")["sequence"],["IR-02","IR-03"])
        self.assertIn("IR-06",m.resolve(BASE,"IR.entry","runoff")["sequence"])
        self.assertEqual(m.trace(BASE,"IR-22")["status"],"unknown")
        self.assertEqual(m.trace(BASE,"IR-21")["status"],"supported")
        # 只剩新闻报道作依据时，仍要判为存疑
        news = deepcopy(BASE)
        c = news["claims"]["IR-21"]; c["evidence"] = c["evidence"][:1]; c["requiredCitations"] = 1
        news["sources"][c["evidence"][0]["source"]]["grade"] = "D"
        self.assertEqual(m.trace(news,"IR-21")["status"],"provisional")
        self.assertEqual(len({r["work"] for r in m.trace(BASE,"IR-01")["citations"]}),1)
        self.assertEqual(len(m.find(BASE,action="directlyElect",object="IR.leader")["matches"]),0)

    def test_09_electors(self):
        old = m.series_at(BASE,"US.noMajority","1804-06-14")
        new = m.series_at(BASE,"US.noMajority","1804-06-15")
        self.assertEqual([old["claim"]["parameters"]["maxCandidates"],new["claim"]["parameters"]["maxCandidates"]],[5,3])
        self.assertEqual(new["claim"]["parameters"]["unit"],"state")
        self.assertEqual(BASE["claims"]["US-05"]["parameters"]["unit"],"senator")
        self.assertNotIn("US-17",m.resolve(BASE,"US.entry","tie")["sequence"])
        self.assertEqual(m.minimum(BASE,"majorityOfAppointedElectors",537),269)
        self.assertEqual(m.minimum(BASE,"majorityOfAllStates",50),26)

    def test_10_text_versions(self):
        boundaries = ["1962-11-08","1962-11-09","2000-10-02","2000-10-03","2008-07-25"]
        self.assertEqual([m.series_at(BASE,"FR.article6",d)["id"] for d in boundaries],
                         ["FR-11","FR-12","FR-12","FR-13","FR-01"])
        self.assertEqual(m.series_at(BASE,"FR.article6","1900-01-01")["status"],"unknown")
        self.assertEqual(m.series_at(BASE,"FR.article6","2099-01-01")["status"],"unknown")
        self.assertEqual(m.trace(BASE,"DE-09","1949-06-01")["status"],"unknown")
        with self.assertRaises(ValueError):
            m.trace(BASE,"DE-09","20260701")

    def test_11_officeholder(self):
        def offices(day):
            return [row["claim"]["object"] for row in m.find(BASE,at=day,subject="CH.kellerSutter",
                                                              action="holdsOffice")["matches"]]
        self.assertEqual(offices("2024-12-31"),["CH.vicePresident"])
        self.assertEqual(offices("2025-01-01"),["CH.president"])
        self.assertEqual(m.trace(BASE,"US-20","1825-02-09")["status"],"outside")

    def test_12_classifications(self):
        r = m.resolve(BASE,"FR.regime","definitions")
        self.assertEqual(r["status"],"plural")
        self.assertEqual(len({BASE["claims"][i]["scheme"] for i in m.flatten(r)}),2)
        self.assertEqual(m.find(BASE,action="classifiedAs",layer="law")["status"],"unknown")


class Integrity(unittest.TestCase):
    def setUp(self):
        self.a = deepcopy(BASE)

    def test_source_schema(self):
        self.assertEqual(verify_inputs(), BASE)

    def test_french_additions(self):
        self.assertEqual([m.minimum(BASE,"threeFifthsOfVotesCast",n) for n in (5,6,852)],[3,4,512])
        self.assertEqual(m.trace(BASE,"FR-25")["status"],"barred")
        self.assertEqual(BASE["claims"]["FR-03"]["object"],"FR.government")
        self.assertEqual({r["id"] for r in m.find(BASE,action="appoints",object="FR.councilMembers")["matches"]},
                         {"FR-35","FR-36","FR-37"})
        # 同一部法律的几个网页只算一部
        self.assertEqual({r["work"] for i in ("FR-28","FR-29","FR-33") for r in m.trace(BASE,i)["citations"] if r["grade"]=="A"},
                         {"FR.constitution1958","FR.electoralCode","FR.councilTexts2026"})

    def test_missing_one_citation(self):
        self.a["claims"]["JP-02"]["evidence"].pop(0)
        self.assertEqual(m.trace(self.a,"JP-02")["status"],"unknown")
        self.assertEqual(m.resolve(self.a,"JP.entry","agreed")["status"],"unknown")
        self.assertEqual(m.comparison(self.a)["rows"][2]["choice"],"unknown")
        self.assertEqual(m.trace(self.a,"JP-01")["status"],"supported")
        with self.assertRaises(ValueError):
            check(self.a)

    def test_missing_source(self):
        del self.a["sources"]["DE.gg63"]
        self.assertEqual(m.final_ballot(self.a,630,315,"no")["status"],"unknown")
        self.assertNotIn("sequence",m.resolve(self.a,"DE.entry","finalPlurality"))
        self.assertEqual(m.resolve(BASE,"DE.entry",given={"result":"plurality"})["status"],"unknown")

    def test_wrong_role(self):
        self.a["entities"]["DE.bundestag"]["type"] = "Person"
        with self.assertRaises(ValueError):
            check(self.a)

    def test_cycle(self):
        self.a["claims"]["DE-02"]["after"] = ["DE-04"]
        with self.assertRaises(CycleError):
            check(self.a)

    def test_wrong_order(self):
        self.a["procedures"]["DE.entry"]["routes"]["window"]["sequence"].reverse()
        with self.assertRaises(ValueError):
            check(self.a)

    def test_incompatible_conditions(self):
        self.a["procedures"]["DE.entry"]["routes"]["finalMajority"]["sequence"].append("DE-10")
        with self.assertRaises(ValueError):
            check(self.a)

    def test_overlapping_versions(self):
        self.a["claims"]["FR-12"]["to"] = "2001-01-01"
        self.assertEqual(m.series_at(self.a,"FR.article6","2000-12-01")["status"],"conflict")
        with self.assertRaises(ValueError):
            check(self.a)

    def test_conflict_retained(self):
        # Artificial counterexample in memory only. Neither claim is a real-world contradiction.
        c = self.a["claims"]
        c["JP-99"] = dict(c["JP-02"],mode="bar", conflictsWith=["JP-02"])
        c["JP-02"]["conflictsWith"] = ["JP-99"]
        self.assertEqual(m.resolve(self.a,"JP.entry","agreed")["status"],"conflict")
        self.assertEqual(m.trace(self.a,"JP-99")["status"],"conflict")

    def test_shacl_missing_provenance(self):
        from engine.rdf import graph, validate_graph, D, P
        g = graph(BASE)
        g.remove((D["claim.DE-09"], P.cites, None))
        with self.assertRaisesRegex(ValueError,"DE-09"):
            validate_graph(g)

    def test_graph_queries(self):
        from engine.rdf import graph
        from engine.release import query
        g = graph(BASE)
        choices = query(g,"choice")
        self.assertEqual([s["action"].split(".")[-1] for s in choices],["appoints","dissolves"])
        self.assertTrue(all(r["locator"]=="Art. 63 Abs. 4 Satz 3" for r in choices))
        self.assertEqual([r["years"] for r in query(g,"terms")],["7","7","5","5"])
        self.assertEqual(len(query(g,"appointment")),6)
        self.assertEqual(len(query(g,"perspectives")),2)

