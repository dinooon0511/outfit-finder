from PIL import Image,ImageDraw
from importlib.machinery import SourceFileLoader
m=SourceFileLoader('photo','scripts/analyze-product-photos.py').load_module()
im=Image.new('RGBA',(240,240),(0,0,0,0))
ImageDraw.Draw(im).rectangle((50,35,190,205),fill=(24,26,28,255))
v=m.measure(im,'top','black')
assert v and v['color_family']=='black' and v['method']=='alpha'
assert m.measure(im,'top','red') is None
assert m.measure(Image.new('RGB',(240,240),'white'),'top','white') is None
assert not m.allowed('https://example.org/a.jpg','limestore.com')
print('Photo analysis tests passed')
