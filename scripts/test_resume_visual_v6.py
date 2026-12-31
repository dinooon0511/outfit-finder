import json,tempfile,unittest
from pathlib import Path
from resume_visual_v6 import alternative_urls,interleave,eligible,apply
class Tests(unittest.TestCase):
    def test_gallery_exact_product(self):
        with tempfile.TemporaryDirectory() as d:
            root=Path(d);photos=root/"photos";catalogs=root/"catalogs";photos.mkdir();catalogs.mkdir()
            r={"store":"example.com","url":"https://example.com/a","image":"https://example.com/a.jpg"}
            (photos/"example.com.json").write_text(json.dumps({"photos":{r["url"]:{"gallery":[r["image"],"https://example.com/alt.jpg","http://example.com/bad.jpg"]},"other":{"gallery":["https://example.com/wrong.jpg"]}}}))
            (catalogs/"example.com.json").write_text(json.dumps({"products":[{"url":r["url"],"imageAlternatives":["https://example.com/alt.jpg","https://example.com/b.jpg"]},{"url":"other","image":"https://example.com/c.jpg"}]}))
            self.assertEqual(alternative_urls(r,photos,catalogs),["https://example.com/alt.jpg","https://example.com/b.jpg"])
    def test_interleave(self):
        rows=[{"store":x,"id":i} for i,x in enumerate(["a","a","a","b","b","c"])]
        ordered=interleave(rows,1)
        self.assertEqual([r["store"] for r in ordered[:3]],["a","b","c"])
        self.assertEqual(sorted(r["id"] for r in ordered),list(range(6)))
    def test_terminal(self):
        self.assertFalse(eligible({"status":"processed"}))
        self.assertFalse(eligible({"status":"error","terminal_http_or_tls":True}))
        self.assertTrue(eligible({"status":"error"}))
    def test_recovery(self):
        r={"category":"bottom","name":"Брюки","error_type":"ConnectTimeout","status":"error","declared":None}
        pred={"fit":{"candidate":"regular","scores":[.1,.8,.1],"margin":.7,"prompt_agreement":True},"vector":[1.]}
        apply(r,pred,"new","alternate")
        self.assertEqual(r["status"],"processed");self.assertEqual(r["sha256"],"new")
        self.assertEqual(r["recovery_source"],"alternate");self.assertEqual(r["original_error_type"],"ConnectTimeout")
        self.assertEqual(r["visual"]["width"],"regular")
        self.assertFalse(r["hybrid"]["auto_exclude"])
if __name__=="__main__":unittest.main()
