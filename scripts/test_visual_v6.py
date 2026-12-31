import unittest
from visual_v6 import *
def pred(a,agree=True):
    order=np.argsort(a)
    return {"scores":a,"candidate":CLASSES[order[-1]],"margin":a[order[-1]]-a[order[-2]],"prompt_agreement":agree}
class Tests(unittest.TestCase):
    def test_relaxed_gate(self):
        r=combine("top",[{"full_fit":pred([.25,.40,.35],False)}])
        self.assertEqual(r["width"],"regular")
        self.assertEqual(r["confidence"],"provisional")
    def test_unknown(self):
        self.assertEqual(combine("bottom",[{"full_fit":pred([.33,.34,.33])}])["width"],"unknown")
        self.assertEqual(combine("bottom",[])["width"],"unknown")
    def test_conflict(self):
        r=combine("bottom",[{"full_fit":pred([.80,.1,.1]),"crop_fit":pred([.1,.1,.8])}])
        self.assertEqual(r["width"],"unknown")
    def test_metadata(self):
        self.assertIsNone(metadata("Прямые брюки"))
        self.assertEqual(metadata("Брюки regular fit"),"regular")
        self.assertIsNone(metadata("slim relaxed"))
        self.assertEqual(combine("bottom",[],"roomy")["width"],"roomy")
    def test_shape_not_width(self):
        r=combine("bottom",[{"geometry":{"shape":"straight"}}])
        self.assertEqual(r["shape"],"straight");self.assertEqual(r["width"],"unknown")
    def test_no_exclusion(self):
        self.assertFalse(combine("outer",[{"full_fit":pred([.8,.1,.1])}])["auto_exclude"])
    def test_budget(self):
        rows=[{"id":f"{c}{i}","category":c,"views":[{}],"visual":{"width":"unknown","margin":.01},"hybrid":{"conflict":False}} for c,n in QUOTA.items() for i in range(n)]
        self.assertEqual(len(heavy_select(rows)),30)
    def test_sample(self):
        rows=[{"url":f"{c}{i}","category":c} for c,n in QUOTA.items() for i in range(n*5)]
        self.assertEqual(len(sample(rows)),100);self.assertEqual(sample(rows),sample(rows))
if __name__=="__main__":unittest.main()
