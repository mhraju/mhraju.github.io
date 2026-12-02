import sys
import unittest
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'scripts'))
from collect import allowed_url, clean_html, offer_status, catalog_candidates

class SourceTests(unittest.TestCase):
    def test_allowlist(self):
        self.assertTrue(allowed_url('https://www.bracbank.com/en/page/example'))
        self.assertFalse(allowed_url('http://bracbank.com/x'))
        self.assertFalse(allowed_url('https://bracbank.com.attacker.org/'))
    def test_offer_missing_terms_needs_review(self):
        s={'terms':['TARA','waived'],'endDate':'2099-12-31'}
        self.assertEqual(offer_status(s,'TARA benefits changed'),'needs_review')
        self.assertEqual(offer_status(s,'TARA fee waived'),'verified')
    def test_expired(self):
        self.assertEqual(offer_status({'terms':['offer'],'endDate':'2020-01-01'},'offer'),'expired')
    def test_catalog_candidates(self):
        _,soup=clean_html('<h3>EBL Example Credit Card</h3><h3>Other</h3>')
        self.assertEqual(len(list(catalog_candidates(soup,set()))),1)
if __name__=='__main__': unittest.main()
