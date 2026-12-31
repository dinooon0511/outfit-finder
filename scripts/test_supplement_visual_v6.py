import unittest
from supplement_visual_v6 import plan
class Tests(unittest.TestCase):
    def test_reserve(self):
        orig=[{"url":"u0","image":"i0","category":"bottom","status":"error","store":"baon.ru"}]
        rows=[{"url":f"u{i}","image":f"i{i}","category":"bottom","store":s} for i,s in enumerate(["baon.ru","stockmann.ru","kanzler-style.ru","baon.ru","www.sela.ru"])]
        base=[{**r,"status":"processed","sha256":str(i)} for i,r in enumerate(rows)]
        need,p=plan(orig,rows,base)
        self.assertEqual(need["bottom"],1);self.assertEqual(len(p["bottom"]),2)
        self.assertTrue(all(r["store"]!="baon.ru" and r["url"]!="u0" for r in p["bottom"]))
        self.assertEqual(plan(orig,rows,base),(need,p))
    def test_duplicate(self):
        orig=[{"url":"u0","image":"i0","category":"bottom","status":"error","store":"baon.ru"},{"url":"u1","image":"i1","category":"bottom","status":"processed","store":"stockmann.ru","sha256":"same"}]
        rows=[{"url":"u2","image":"i2","category":"bottom","store":"stockmann.ru"},{"url":"u3","image":"i3","category":"bottom","store":"kanzler-style.ru"}]
        base=[{**rows[0],"status":"processed","sha256":"same"},{**rows[1],"status":"processed","sha256":"new"}]
        self.assertEqual([r["url"] for r in plan(orig,rows,base)[1]["bottom"]],["u3"])
if __name__=="__main__":unittest.main()
