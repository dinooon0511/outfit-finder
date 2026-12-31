import unittest
from visual_pilot import category,text_fit,old,crop_mask,leg_shape,predict
class Tests(unittest.TestCase):
    def test_category(self):
        self.assertEqual(category({"name":"Широкие брюки"}),"bottom")
        self.assertEqual(category({"name":"Джемпер"}),"layer")
        self.assertIsNone(category({"name":"Лонгслив термобелье"}))
    def test_text(self):
        self.assertEqual(text_fit("Джинсы skinny"),"close")
        self.assertEqual(text_fit("Брюки широкие"),None)
        self.assertIsNone(text_fit("Джинсы slim relaxed"))
    def test_old(self):
        self.assertTrue(old("https://befree.ru/muzhskaya/product/BF2643108006/63"))
        self.assertTrue(old("https://imgcdn.befree.ru/rest/V1/images/320/product/images/BF2643108006/BF2643108006_63_1.jpg"))
    def test_mask(self):
        import numpy as np
        a=np.zeros((100,100,3),dtype=np.uint8);m=np.zeros((100,100),bool);m[20:80,30:70]=True
        self.assertIsNotNone(crop_mask(a,m,np.ones((100,100)))[0])
        self.assertIsNone(crop_mask(a,m,np.zeros((100,100)))[0])
        self.assertIsNone(crop_mask(a,np.zeros_like(m),np.ones((100,100)))[0])
    def test_leg_shape(self):
        import numpy as np
        m=np.zeros((150,100),bool);m[10:55,20:80]=True;m[55:140,20:43]=True;m[55:140,57:80]=True
        self.assertEqual(leg_shape(m)["candidate"],"straight")
    def test_explicit_token_length_and_batch(self):
        import torch
        from types import SimpleNamespace
        from unittest.mock import Mock
        processor=SimpleNamespace(
            tokenizer=Mock(return_value={"input_ids":torch.zeros((3,64),dtype=torch.long)}),
            image_processor=Mock(return_value={"pixel_values":torch.zeros((2,3,8,8))}))
        model=Mock(return_value=SimpleNamespace(logits_per_image=torch.tensor([[0.,2.,1.],[2.,1.,0.]])))
        p=predict(model,processor,[object(),object()],"bottom")
        self.assertEqual([x["candidate"] for x in p],["regular","close"])
        self.assertEqual(processor.tokenizer.call_args.kwargs["max_length"],64)
        self.assertTrue(processor.tokenizer.call_args.kwargs["truncation"])
        processor.tokenizer.return_value={"input_ids":torch.zeros((3,12),dtype=torch.long)}
        with self.assertRaises(ValueError):predict(model,processor,[object(),object()],"bottom")
if __name__=="__main__":unittest.main()

