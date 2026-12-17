"""Small deterministic tests; no network or paid API calls."""
import importlib.util
import pathlib
import json
import unittest

spec = importlib.util.spec_from_file_location("review", pathlib.Path(__file__).with_name("photo-vision-review.py"))
review = importlib.util.module_from_spec(spec)
spec.loader.exec_module(review)

class TestPhotoReview(unittest.TestCase):
    def decision(self, **kw):
        return dict(person="no", mannequin="no", whole="yes", same_item="yes", view="front", background="plain", **{}) | kw

    def test_false_detector_not_a_veto(self):
        c = dict(url="front", person="person", margin=.0224, vision=self.decision())
        self.assertEqual(review.choose_verified([c])["url"], "front")

    def test_front_before_back(self):
        front = dict(url="20", margin=.0224, vision=self.decision())
        back = dict(url="21", margin=.0293, vision=self.decision(view="back"))
        self.assertEqual(review.choose_verified([back, front])["url"], "20")

    def test_reject_cropped_person_wrong_color_mannequin_uncertain(self):
        for v in (self.decision(person="yes"), self.decision(person="uncertain"),
                  self.decision(mannequin="yes"), self.decision(whole="no"),
                  self.decision(same_item="no"), self.decision(view="detail")):
            self.assertFalse(review.eligible(v))
        self.assertTrue(review.eligible(self.decision()))

    def test_bad_json_reject(self):
        for value in ({"images": []}, {"images": [dict(id=2, **self.decision())]},
                      {"images": [dict(id=1, **self.decision(person="maybe"))]}):
            with self.assertRaises(ValueError):
                review.validate(json.dumps(value), {1})
        self.assertEqual(review.validate(json.dumps({"images": [dict(id=1, **self.decision())]}), {1})[1], self.decision())

    def test_zarina_same_variant_and_front_hint(self):
        url = next(iter(review.KNOWN))
        front, back = review.KNOWN[url]["url"], review.KNOWN[url]["back"]
        item = {"image": front.replace("_20.webp", "_1.webp")}
        wrong = front.replace("_50_20", "_27_20")
        resized = front.replace("900_9999", "300_9999")
        rows = [dict(url=back, margin=.0293), dict(url=front, margin=.0224), dict(url=wrong, margin=.25),
                dict(url=resized, margin=.01)]
        result = review.unique_candidates("zarina.ru", item, rows, set(), set())
        self.assertEqual([x["url"] for x in result], [front, back])
    
    def test_shared_nonproduct_image_excluded(self):
        img = "https://shop.example/images/banner.jpg"
        c = {"url": img, "margin": .2}
        shared = {review.canonical("shop.example", img)}
        self.assertEqual(review.unique_candidates("shop.example", {}, [c], shared, set()), [])

if __name__ == "__main__":
    unittest.main()
