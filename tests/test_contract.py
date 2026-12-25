import json
import shutil
import subprocess
import unittest
from engine import model as m


class Contract(unittest.TestCase):
    @unittest.skipUnless(shutil.which("node"), "Node is optional for Python-only work")
    def test_javascript_matches_python(self):
        raw = subprocess.check_output(["node", str(m.ROOT / "tests" / "reader.mjs")])
        got = json.loads(raw.decode("utf-8"))
        a = m.compile_atlas()
        self.assertEqual(got["compare"],[r["choice"] for r in m.comparison(a)["rows"]])
        self.assertEqual(set(got["trace"]), set(a["claims"]))
        for key in a["claims"]:
            t = m.trace(a,key)
            self.assertEqual(got["trace"][key], [t["status"],[r["url"] for r in t["citations"]]])
        for pid, proc in a["procedures"].items():
            for route in proc["routes"]:
                r = m.resolve(a,pid,route)
                self.assertEqual(got["routes"][pid+"/"+route],[r["status"],r["sequence"]])
        for pair, actual in got["series"].items():
            key, day = pair.split("/")
            result = m.series_at(a,key,day)
            self.assertEqual(actual,[result["status"],result.get("id")])
