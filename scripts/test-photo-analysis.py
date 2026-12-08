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

from types import SimpleNamespace
import numpy as np
points=[SimpleNamespace(x=.5,y=.5,visibility=1.,presence=1.) for _ in range(33)]
for i,x,y in [(11,.25,.20),(12,.75,.20),(23,.35,.55),(24,.65,.55),(25,.35,.85),(26,.65,.85)]:
    points[i]=SimpleNamespace(x=x,y=y,visibility=1.,presence=1.)
mask=m.pose_mask(points,(240,240),'top')
assert mask is not None and mask.sum()>400
assert mask[100,120] and not mask[15,120]
bottom=m.pose_mask(points,(240,240),'bottom')
assert bottom is not None and not bottom[100,120]
rgb=np.zeros((240,240,3),dtype=np.float32)+.10
v=m.metrics(rgb,mask,'black','pose-region')
assert v and v['method']=='pose-region'
assert m.metrics(rgb,mask,'unknown','pose-region') is None
points[11].visibility=.1
assert m.pose_mask(points,(240,240),'top') is None
print('Pose region tests passed')
