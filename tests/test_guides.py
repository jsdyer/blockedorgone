import json
from pathlib import Path
import sys
import tempfile
import unittest
from xml.etree import ElementTree

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "scripts"))
from domain_guides import BASE, write_guides


class DomainGuideTests(unittest.TestCase):
    def test_same_host_shares_a_guide_and_gaps_are_preserved(self):
        sample = {
            "domain": "example.org", "country": "Canada", "code": "CA", "description": "A & B",
            "since": "2024-01-01", "until": "2024-01-03", "capturedAt": "2024-01-05T00:00:00Z",
            "rows": [{"date": "2024-01-01", "ok": 3, "anomaly": 0, "confirmed": 1, "failure": 0}],
        }
        cases = [dict(sample, id="first"), dict(sample, id="second", country="Brazil", code="BR"),
                 dict(sample, id="missing", domain="missing.example.org", rows=[])]
        with tempfile.TemporaryDirectory() as temporary:
            dist = Path(temporary)
            (dist / "index.html").write_text("<!-- coverage-summary --> <!-- domain-guides -->")
            write_guides(dist, cases)
            guide = (dist / "domains/example.org/index.html").read_text()
            self.assertEqual(guide.count("No measurements</td>"), 2)
            self.assertIn("4 measurements", guide)
            self.assertIn("Historical case", guide)
            self.assertIn("cannot tell you whether a site works today", guide)
            self.assertIn("A &amp; B", guide)
            self.assertIn("probe_cc=BR", guide)
            self.assertIn("case=first#cases", guide)
            self.assertIn("through 2024-01-02", guide)
            self.assertFalse((dist / "domains/missing.example.org").exists())
            routes = [n.text for n in ElementTree.parse(dist / "sitemap.xml").iterfind(".//{*}loc")]
            self.assertCountEqual(routes, [BASE, BASE + "domains/", BASE + "domains/example.org/",
                                           BASE + "countries/", BASE + "countries/ca/", BASE + "countries/br/"])
            country = (dist / "countries/ca/index.html").read_text()
            self.assertIn("Compare with Brazil", country)
            self.assertIn("1 of 2 days", country)
            directory = (dist / "domains/index.html").read_text()
            self.assertIn('href="./example.org/"', directory)
            self.assertIn('Brazil · 2024-01-01 through 2024-01-02 UTC', directory)
            self.assertIn('href="./domains/"', (dist / "index.html").read_text())

    def test_configured_cases_have_source_measurements_and_correct_dates(self):
        cases = json.loads((ROOT / "data/cases.json").read_text())
        saved = json.loads((ROOT / "data/snapshot.json").read_text())
        self.assertEqual(len(cases), len({c["id"] for c in cases}))
        for case in cases:
            with self.subTest(case=case["id"]):
                sample = saved[case["id"]]
                self.assertTrue(sample["rows"])
                self.assertTrue(all(sample["since"] <= r["date"] < sample["until"] for r in sample["rows"]))
                self.assertEqual(len(sample["rows"]), len({r["date"] for r in sample["rows"]}))
