from importlib.machinery import SourceFileLoader
from unittest.mock import patch
m=SourceFileLoader('photos','scripts/prefer-product-photos.py').load_module()
p={'url':'https://shop.example/item','image':'https://shop.example/model.jpg','imageAlternatives':['https://shop.example/model2.jpg']}
gallery=b'<div class="product-gallery"><img src="/hanger.jpg"><img src="/detail.jpg"></div><img src="/unrelated.jpg">'
hosts={'shop.example'}
assert m.page_gallery(p,hosts,gallery)==['https://shop.example/hanger.jpg','https://shop.example/detail.jpg']
def fetch(url,hosts,limit):return gallery if url==p['url'] else url.encode()
def detect(data):return 'no-person-detected' if b'hanger' in data else 'person'
with patch.object(m,'read',fetch),patch.object(m,'person_status',detect):
    result=m.choose(p,[],hosts,set(),None)
    assert result['preferred']=='https://shop.example/hanger.jpg'
    assert result['original']==p['image'] and len(result['gallery'])==4
with patch.object(m,'read',fetch),patch.object(m,'person_status',lambda data:'person'):
    result=m.choose(p,[],hosts,set(),None)
    assert not result['preferred'] and result['checked']==4
with patch.object(m,'read',lambda *args:None):
    result=m.choose(p,[],hosts,set(),None)
    assert not result['preferred'] and result['status']=='incomplete'
print('Photo preference tests passed')

assert m.generic_photo('https://shop.example/img/og-image.jpg')
assert m.generic_photo('https://shop.example/opengraph-image?123')
assert not m.generic_photo('https://shop.example/coat.jpg')
assert m.page_gallery(p,hosts,b'<meta property="og:image" content="/banner.jpg">')==[]
assert m.page_gallery(p,hosts,b'<script type="application/ld+json">{"@type":"Product","name":"Other","image":"/wrong.jpg"}</script>')==[]
z={'url':'https://zarina.ru/catalog/product/coat','image':'https://imgcdn.zarina.ru/zr2612043302_71_1.webp'}
assert m.page_gallery(z,{'zarina.ru','imgcdn.zarina.ru'},b'<script>{"media":["https://imgcdn.zarina.ru/zr2612043302_71_2.webp","https://imgcdn.zarina.ru/zr2612043302_72_2.webp"]}</script>')==['https://imgcdn.zarina.ru/zr2612043302_71_2.webp']
with patch.object(m,'read',fetch),patch.object(m,'person_status',detect):
    assert m.choose(p,[],hosts,set(),{'original':p['image'],'preferred':'https://shop.example/img/og-image.jpg'})['preferred']=='https://shop.example/hanger.jpg'
