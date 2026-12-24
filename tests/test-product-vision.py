import copy
import io
import json
import os
import pathlib
import sys
import tempfile
import unittest

import numpy as np
from PIL import Image, ImageDraw

sys.path.insert(0,str(pathlib.Path(__file__).resolve().parents[1]/'scripts'))
import product_vision as v


class Detector:
    signature='fake-detector-for-unit-tests'
    def __init__(self,status='no-person-detected'):
        self.status=status
        self.calls=0
    def __call__(self,image):
        self.calls+=1
        return {'status':self.status}


def photo(color,shape='tee',bg='transparent',other=None):
    im=Image.new('RGBA',(320,360),(255,255,255,0) if bg=='transparent' else bg)
    d=ImageDraw.Draw(im)
    if shape=='tee':
        d.polygon([(100,62),(135,48),(185,48),(220,62),(280,135),(225,170),
                   (216,145),(216,307),(104,307),(104,145),(95,170),(40,135)],fill=color)
    elif shape=='folded':
        d.polygon([(80,80),(245,80),(245,284),(80,284),(58,140)],fill=color)
    elif shape=='clipped':
        d.rectangle((30,0,290,300),fill=color)
    else:
        d.rectangle((75,55,245,305),fill=color)
    if other:
        d.rectangle((112,180,207,306),fill=other)
    buf=io.BytesIO();im.save(buf,format='PNG');return buf.getvalue()


def snapshot(color=None):
    return {'host':'shop.example','products':[{'name':'Футболка', 'price':1000, 'currency':'RUB',
        'url':'https://shop.example/men/tee-1/', 'audienceStatus':'confirmed','available':True,
        'image':'https://shop.example/model.png','imageAlternatives':[
        'https://shop.example/front.png','https://shop.example/back.png'],
        'color':color}]}


class VisionTests(unittest.TestCase):
    def test_palette(self):
        samples={'black':'202020','white':'f5f5f2','gray':'888888','brown':'694936','beige':'b9a58a',
                 'navy':'24334b','blue':'446eaa','olive':'74764b','green':'45694b','red':'b43d38',
                 'pink':'d6a1ac','purple':'745c91','yellow':'d8bd4f','orange':'c87940'}
        for family,h in samples.items():
            with self.subTest(family=family):
                px=np.array([[int(h[i:i+2],16) for i in [0,2,4]]])
                self.assertEqual(v.family_labels(px)[0],family)

    def test_foreground_excludes_background(self):
        detector=Detector()
        for bg in ['transparent','white']:
            value=v.inspect_photo(photo('#24334b',bg=bg),'top',detector)
            self.assertTrue(value['isolated'])
            self.assertEqual(value['color']['family'],'navy')
            self.assertEqual(value['color']['palette'][0]['hex'],'#24334b')
        white=v.inspect_photo(photo('#f5f5f2'),'top',detector)
        self.assertEqual(white['color']['family'],'white')
        self.assertNotIn('isolated',v.inspect_photo(photo('#f5f5f2',bg='white'),'top',detector))
        self.assertNotIn('isolated',v.inspect_photo(photo('#24334b',shape='clipped'),'top',detector))
        self.assertNotIn('isolated',v.inspect_photo(photo('#24334b',bg='#446eaa'),'top',detector))
        self.assertNotIn('isolated',v.inspect_photo(photo('#24334b'),'top',Detector('unknown')))

    def test_person_never_preferred_and_fallback_unchanged(self):
        row=snapshot()['products'][0]
        sources=v.gallery(row,{'shop.example'})
        data=photo('#24334b')
        result=v.analyze_product(row,'top',sources,lambda url:data,Detector('person'))
        self.assertIsNone(result['preferred'])
        self.assertEqual(result['photoState'],'original-retained')
        self.assertEqual(result['color']['state'],'unknown')
        result=v.analyze_product(row,'top',sources,lambda url:None,Detector())
        self.assertIsNone(result['preferred'])
        self.assertTrue(result['retry'])

    def test_pose_region_only_candidate(self):
        image=v.open_image(photo('#24334b'))
        points=[(.5,.5,1.,1.)]*33
        for i,point in {11:(.33,.26),12:(.67,.26),23:(.36,.70),24:(.64,.70)}.items():
            points[i]=(*point,1.,1.)
        seg=np.ones((image.height,image.width),np.float32)
        state={'status':'person','points':points,'segmentation':seg}
        inspected=v.inspect_photo(photo('#24334b'),'top',lambda _:state)
        self.assertEqual(inspected['method'],'pose-region')
        self.assertEqual(inspected['color']['family'],'navy')
        self.assertEqual(v.choose_color([inspected])['state'],'review')
        self.assertNotIn('isolated',inspected)

    def test_consensus_and_duplicate_protection(self):
        detector=Detector()
        front=v.inspect_photo(photo('#24334b'),'top',detector)
        back=v.inspect_photo(photo('#24334b','folded'),'top',detector)
        self.assertGreater((front['dhash']^back['dhash']).bit_count(),4)
        self.assertEqual(v.choose_color([front,back])['state'],'auto')
        self.assertEqual(v.choose_color([front,front])['state'],'review')
        reencoded={**front,'pixel_hash':'another_hash'}
        self.assertEqual(v.choose_color([front,reencoded])['state'],'review')
        wrong=v.inspect_photo(photo('#b43d38','folded'),'top',detector)
        self.assertEqual(v.choose_color([front,back,wrong])['state'],'review')
        self.assertEqual(v.choose_color([front])['state'],'review')

    def test_multicolor(self):
        value=v.inspect_photo(photo('#b43d38',other='#24334b'),'top',Detector())
        self.assertEqual(set(value['color']['families']),{'red','navy'})

    def test_never_select_wrong_declared_color(self):
        row=snapshot('blue')['products'][0]
        result=v.analyze_product(row,'top',v.gallery(row,{'shop.example'}),
                                 lambda url:photo('#b43d38'),Detector(),declared='blue')
        self.assertIsNone(result['preferred'])

    def test_private_pipeline_cache_and_preservation(self):
        src=snapshot()
        original=copy.deepcopy(src)
        detector=Detector()
        count=[]
        def reader(url):
            count.append(url)
            if 'model' in url:return None
            return photo('#24334b', 'tee' if 'front' in url else 'folded')
        with tempfile.TemporaryDirectory() as d:
            output, report=v.run_snapshot(src,d,detector,reader=reader)
            self.assertEqual(src,original)
            self.assertEqual(output['products'][0]['color_family'],'navy')
            self.assertEqual(output['products'][0]['colorSource'],'vision-two-isolated-views')
            self.assertEqual(v.classify_snapshot(output)[0]['color'],'navy')
            self.assertNotEqual(output['products'][0]['image'],src['products'][0]['image'])
            self.assertTrue(report['counts']['incompletePhotoChecks'])
            # Failed image checks are retried instead of being cached forever.
            v.run_snapshot(src,d,detector,reader=reader)
            self.assertEqual(len(count),6)
            def complete_reader(url):
                return photo('#24334b', 'tee' if 'front' in url else 'folded')
            v.run_snapshot(src,d,detector,reader=complete_reader)
            cached,report=v.run_snapshot(src,d,detector,reader=lambda _:self.fail('cache missed'))
            self.assertEqual(report['counts']['cacheHits'],1)
            self.assertEqual(cached['products'][0]['color_family'],'navy')
            declared=snapshot('красный')
            output,report=v.run_snapshot(declared,d,detector,reader=complete_reader)
            self.assertEqual(output['products'][0]['color'],'красный')
            self.assertNotIn('color_family',output['products'][0])
            self.assertEqual(output['products'][0]['image'],declared['products'][0]['image'])
            self.assertEqual(report['counts']['existingColorPreserved'],1)
            changed=copy.deepcopy(src)
            changed['products'][0]['imageAlternatives'].append('https://shop.example/new.png')
            _,report=v.run_snapshot(changed,d,detector,reader=complete_reader)
            self.assertEqual(report['counts']['analyzed'],1)

    def test_shared_generic_unapproved_gallery(self):
        src=snapshot()
        other=copy.deepcopy(src['products'][0])
        other['url']='https://shop.example/men/tee-2/'
        other['imageAlternatives']=['https://other.example/unique.jpg','https://shop.example/logo.png']
        src['products'].append(other)
        entries,report,_=v.plan(src,[])
        self.assertEqual(report['sharedImagePathsSkipped'],1)
        self.assertEqual(report['unapprovedImageHosts'],{'other.example':1})
        self.assertEqual(report['uniqueGalleryCandidates'],2)
        self.assertTrue(all('model.png' not in u for _,urls in entries for u in urls))
        self.assertIsNone(v.url_key('https://shop.example@evil.example/a',{'shop.example'}))
        self.assertIsNone(v.url_key('https://127.0.0.1/a'))

    @unittest.skipUnless(os.environ.get('PCLO_VISION_MODELS'), 'real weights not installed')
    def test_actual_mediapipe_backend(self):
        backend=v.LocalVision(os.environ['PCLO_VISION_MODELS'])
        try:
            self.assertEqual(backend(Image.new('RGBA',(320,360),'white'))['status'],'no-person-detected')
            fixture=os.environ.get('PCLO_VISION_PERSON_SAMPLE')
            if fixture:
                result=v.inspect_photo(pathlib.Path(fixture).read_bytes(),'top',backend)
                self.assertEqual(result['status'],'person')
                self.assertNotIn('isolated',result)
        finally:
            backend.close()

    def test_plan_and_output_guard(self):
        with tempfile.TemporaryDirectory() as d:
            _,report=v.run_snapshot(snapshot(),d,plan_only=True)
            self.assertEqual(report['eligible'],1)
            self.assertEqual(report['eligibleWithTwoImages'],1)
            self.assertTrue((pathlib.Path(d)/'shop.example-vision-plan.json').exists())
        with self.assertRaises(ValueError):
            v.private_path(v.ROOT/'catalogs')


if __name__=='__main__':unittest.main()
