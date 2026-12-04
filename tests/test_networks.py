import json
import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT / 'scripts'))
from build import aggregate_rows, network_rows, OUTCOMES


class NetworkTests(unittest.TestCase):
    def test_partition_and_rejection(self):
        row = dict(measurement_start_day='2026-01-01', probe_asn=42,
                   ok_count=1, anomaly_count=2, confirmed_count=3, failure_count=4, measurement_count=10)
        window = ('2026-01-01','2026-01-02')
        totals = aggregate_rows([row],*window)
        self.assertEqual(network_rows([row],totals,*window),{'42':{'2026-01-01':[1,2,3,4]}})
        with self.assertRaises(ValueError):
            network_rows([],totals,*window)
        with self.assertRaises(ValueError):
            network_rows([row,row],totals,*window)
        with self.assertRaises(ValueError):
            aggregate_rows([row,row],*window)

    def test_saved_breakdowns_match_daily_counts(self):
        for case,snapshot in json.loads((ROOT/'data/snapshot.json').read_text()).items():
            if not snapshot.get('networks'):
                continue
            with self.subTest(case=case):
                daily = {}
                for dates in snapshot['networks'].values():
                    for day,values in dates.items():
                        self.assertEqual(len(values),len(OUTCOMES))
                        self.assertTrue(all(isinstance(v,int) and v>=0 for v in values))
                        sums = daily.setdefault(day,[0]*len(OUTCOMES))
                        for i,n in enumerate(values):
                            sums[i] += n
                self.assertEqual(daily,{r['date']:[r[k] for k in OUTCOMES] for r in snapshot['rows']})
