import datetime as dt
import importlib.util
import pathlib
import unittest
import urllib.parse as up
import xml.etree.ElementTree as ET

spec = importlib.util.spec_from_file_location('admitad', pathlib.Path(__file__).resolve().parents[1] / 'scripts/admitad_import.py')
a = importlib.util.module_from_spec(spec)
spec.loader.exec_module(a)
NOW = dt.datetime(2026, 12, 25, 10, tzinfo=dt.timezone.utc)
PROFILE = a.PROFILES['sela']


def xml(offers=(('men1','2','true','1000','men',''),), date='24 Dec 2026 10:00:00'):
    root = ET.Element('yml_catalog', date=date)
    shop = ET.SubElement(root, 'shop')
    cats = ET.SubElement(shop, 'categories')
    ET.SubElement(cats,'category',id='1').text='Мужчины'
    ET.SubElement(cats,'category',id='2',parentId='1').text='Рубашки'
    ET.SubElement(cats,'category',id='3').text='Женщины'
    rows=ET.SubElement(shop,'offers')
    for id, cat, available, price, path, size in offers:
        o=ET.SubElement(rows,'offer',id=id,available=available)
        link='https://kpwfp.com/g/example/?'+up.urlencode({'erid':'testErid','f_id':'123','ulp':'https://www.sela.ru/eshop/'+path+'/shirt/'})
        for k,v in {'categoryId':cat,'name':'Рубашка','price':price,'currencyId':'RUB','url':link,'picture':'https://cdn.example.test/shirt.jpg'}.items():ET.SubElement(o,k).text=v
        if size:ET.SubElement(o,'param',name='size').text=size
    return ET.tostring(root, encoding='utf-8')


class ImportTests(unittest.TestCase):
    def test_real_contract_and_dedup(self):
        snapshot, report = a.import_feed(xml((('m1','2','true','1000','men','M'),('m2','2','true','1000','men','L'),('w1','3','true','1000','women',''),('m3','2','false','1000','men',''),('m4','2','true','0','men',''))),PROFILE,NOW)
        self.assertEqual(report['maleProducts'],1)
        self.assertEqual(report['rejected'],{'duplicate_variant':1,'non_male':1,'unavailable':1,'invalid':1})
        p=snapshot['products'][0]
        self.assertEqual(p['url'],'https://www.sela.ru/eshop/men/shirt/')
        self.assertEqual(p['sizes'],['M','L'])
        self.assertIn('erid=testErid',p['affiliateUrl'])
        self.assertFalse(snapshot['publicationApproved'])
        self.assertEqual(p['audienceStatus'],'confirmed')
        self.assertEqual(p['currency'],'RUB')

    def test_empty_stale_and_invalid(self):
        for raw in (xml(()),xml(date='09 May 2026 04:22:06'),xml((('x','3','true','1000','women',''),)),b'<!ENTITY xx "test">',b'<html/>'):
            with self.subTest(raw=raw[:60]):
                with self.assertRaises((ValueError,ET.ParseError)):
                    a.import_feed(raw,PROFILE,NOW)

    def test_redirect_must_be_expected_host(self):
        for destination in ('https://evil.test/eshop/men/shirt/', 'http://www.sela.ru/eshop/men/shirt/', 'https://www.sela.ru/eshop/women/shirt/'):
            link='https://kpwfp.com/g/example/?'+up.urlencode({'erid':'test','f_id':'123','ulp':destination})
            self.assertIsNone(a.url_pair(link,PROFILE))
        self.assertIsNone(a.url_pair('https://kpwfp.com/g/example/?ulp=https://www.sela.ru/eshop/men/a',PROFILE))

    def test_refuse_repository_output(self):
        with self.assertRaises(ValueError):
            a.private_dir(a.ROOT/'catalogs')


if __name__ == '__main__':unittest.main()
