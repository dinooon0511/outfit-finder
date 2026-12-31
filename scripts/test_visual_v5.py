import tempfile,unittest
from pathlib import Path
import numpy as np
from visual_v5 import *
from compare_visual_v5 import evaluate
class Tests(unittest.TestCase):
    def test_prompts(self):
        self.assertEqual(len(prompts("jeans")),6)
        self.assertEqual(distribution([0,5,0,0,5,0])["candidate"],"regular")
        self.assertFalse(distribution([5,0,0,0,0,5])["prompt_agreement"])
    def test_box(self):
        self.assertEqual(select_box([[10,10,60,90],[61,10,95,90]],[.8,.77],100,100)[1],"ambiguous_target")
        self.assertEqual(select_box([[10,10,60,90]],[.8],100,100)[1],"candidate")
    def test_geometry(self):
        m=np.zeros((160,120),bool);m[10:55,20:100]=True;m[55:150,20:48]=True;m[55:150,72:100]=True
        self.assertEqual(geometry(m)["shape"],"straight")
        m[100:150,20:26]=False;m[100:150,94:100]=False
        self.assertEqual(geometry(m)["shape"],"straight") # knee and hem same width
        m[130:150,26:33]=False;m[130:150,87:94]=False
        self.assertEqual(geometry(m)["shape"],"tapered")
        self.assertIsNone(geometry(np.ones((100,100),bool)))
    def test_abstain(self):
        a={"crop_fit":{"candidate":"roomy","margin":.5,"prompt_agreement":True}}
        b={"crop_fit":{"candidate":"regular","margin":.5,"prompt_agreement":True}}
        self.assertEqual(decide([a,b])["width"],"unknown")
        self.assertEqual(decide([{"full_fit":a["crop_fit"]}])["width"],"unknown")
        self.assertEqual(decide([a])["width"],"roomy")
        self.assertFalse(decide([a])["auto_exclude"])
    def test_score(self):
        r={"category":"outer","name":"Пальто"}
        self.assertIsNone(style(r,{"width":"unknown"},[])["silhouette"])
        self.assertIsNone(style(r,{"width":"regular"},[])["modernity"])
        self.assertEqual(score_review(dict.fromkeys(("silhouette","proportions","details","versatility","restraint"),80)),80)
        self.assertIsNone(score_review({"silhouette":90}))
    def test_cache(self):
        with tempfile.TemporaryDirectory() as d:
            c=Cache(Path(d)/"c.sqlite");self.assertIsNone(c.get("a"));c.put("a",{"x":1});self.assertEqual(c.get("a"),{"x":1});c.db.close()
    def test_comparison(self):
        a={"url":"x","category":"bottom","status":"processed","sha256":"s","full_prediction":{"candidate":"regular"},"text_fit_proxy":"regular"}
        b={"url":"x","status":"processed","views":[{"sha256":"s"}],"decision":{"width":"unknown"}}
        z=evaluate([a],[b],{})["all"]["text_proxy"]
        self.assertEqual(z["paired"],1);self.assertEqual(z["v5_answered"],0);self.assertEqual(z["v4_correct_on_all"],1)
        b["views"][0]["sha256"]="changed";self.assertEqual(evaluate([a],[b],{})["all"]["text_proxy"]["paired"],0)
if __name__=="__main__":unittest.main()
