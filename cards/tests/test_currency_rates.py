import importlib.util
from pathlib import Path
import tempfile
import json
import unittest

script = Path(__file__).resolve().parents[1] / 'scripts' / 'update_currency_rates.py'
spec = importlib.util.spec_from_file_location('bb_rates', script)
mod = importlib.util.module_from_spec(spec)
spec.loader.exec_module(mod)

HTML = '''<html><body><h3>Exchange Rate of Taka (Dec 09, 2026)</h3>
A. USD/BDT Exchange Rate<table><tr><th>Currency</th><th>Bid Rate</th><th>Ask Rate</th><th>WAR</th></tr>
<tr><td>USD</td><td>123.7500</td><td>124.7500</td><td>124.6100</td></tr></table>
B. Cross Rates<table><tr><th>Currency</th><th>Bid Rate</th><th>Ask Rate</th></tr>
<tr><td>EUR</td><td>134.4296</td><td>135.5409</td></tr>
<tr><td>GBP</td><td>161.0359</td><td>162.4120</td></tr>
<tr><td>JPY</td><td>0.7697</td><td>0.7760</td></tr></table><h3>Contact</h3></body></html>'''

class RatesTests(unittest.TestCase):
    def test_official_page(self):
        day, values = mod.parse_official_page(HTML)
        self.assertEqual(day, '2026-12-09')
        self.assertEqual(len(values), 3)
        self.assertEqual(values[0], {'currency':'USD','buy':123.75,'sell':124.75,'source_date':'2026-12-09'})
    def test_december_tenth_source_date(self):
        updated = HTML.replace('Dec 09, 2026', 'Dec 10, 2026').replace('123.7500', '124.7300')
        day, values = mod.parse_official_page(updated)
        self.assertEqual(day, '2026-12-10')
        self.assertEqual(values[0]['buy'], 124.73)
        self.assertEqual(values[0]['source_date'], '2026-12-10')

    def test_older_snapshot_never_overwrites_newer(self):
        with tempfile.TemporaryDirectory() as d:
            target = Path(d)/'fx.json'
            target.write_text(json.dumps({'source':'Bangladesh Bank','source_date':'2026-12-10'}))
            with self.assertRaises(ValueError):
                mod.refresh(target, html=HTML)
            self.assertEqual(json.loads(target.read_text())['source_date'],'2026-12-10')

    def test_partial_fails(self):
        with self.assertRaises(ValueError):
            mod.parse_official_page(HTML.replace('GBP', 'XYZ'))
    def test_date_missing_fails(self):
        with self.assertRaises(ValueError):
            mod.parse_official_page(HTML.replace('(Dec 09, 2026)', ''))
    def test_atomic_publish_and_keep_snapshot(self):
        with tempfile.TemporaryDirectory() as d:
            target=Path(d)/'fx.json'
            mod.refresh(target, html=HTML)
            value=json.loads(target.read_text())
            self.assertEqual(value['source'],'Bangladesh Bank')
            with self.assertRaises(ValueError):
                mod.refresh(target, html=HTML.replace('GBP','XYZ'))
            self.assertEqual(value,json.loads(target.read_text()))

if __name__ == '__main__':
    unittest.main()
