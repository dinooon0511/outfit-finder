import csv,tempfile,unittest
from pathlib import Path
import numpy as np
from train_visual_v7 import read_labels,groups,features,train
class Tests(unittest.TestCase):
    def test_labels(self):
        rows=[{"id":"a","sha256":"s"}]
        with tempfile.TemporaryDirectory() as d:
            p=Path(d)/"labels.csv";p.write_text("id,image_sha256,width,reviewer\na,s,regular,A\na,s,regular,B\n")
            self.assertEqual(read_labels(p,rows),{"a":"regular"})
            p.write_text("id,image_sha256,width,reviewer\na,s,regular,A\na,s,close,B\n")
            self.assertEqual(read_labels(p,rows),{})
            p.write_text("id,image_sha256,width,reviewer\na,x,regular,A\n")
            with self.assertRaises(ValueError):read_labels(p,rows)
    def test_group_variants(self):
        rows=[{"store":"befree.ru","url":"https://befree.ru/muzhskaya/product/BF123/1","sha256":"a","image":"a","category":"bottom"},{"store":"befree.ru","url":"https://befree.ru/muzhskaya/product/BF123/2","sha256":"b","image":"b","category":"bottom"}]
        self.assertEqual(len(set(groups(rows,np.eye(2)))),1)
    def test_training_synthetic(self):
        rng=np.random.default_rng(42);rows=[];labels={}
        for i in range(96):
            c=i%3;v=rng.normal(0,.1,768);v[c]+=6
            r={"id":str(i),"sha256":str(i),"url":str(i),"image":str(i),"store":"test","category":"bottom","views":[{"full_vector":v.tolist()}]}
            rows.append(r);labels[str(i)]=("close","regular","roomy")[c]
        with tempfile.TemporaryDirectory() as d:
            self.assertGreater(train(rows,labels,Path(d))["model"]["accuracy"],.9)
            with self.assertRaises(ValueError):train(rows,{},Path(d))
if __name__=="__main__":unittest.main()
