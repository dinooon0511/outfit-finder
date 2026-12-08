"""Conservative, offline pixel analysis of clearly isolated product photographs.
Only numeric metadata is published. No images are stored or rehosted."""
import collections, concurrent.futures, io, json, pathlib, re, subprocess, sys, threading, time, urllib.parse, urllib.robotparser
import numpy as np
from PIL import Image, ImageOps, ImageFilter
import requests

ROOT=pathlib.Path(__file__).resolve().parents[1]
OUT=ROOT/'catalog-visual'
UA='OutfitFinder/0.1 (public catalog reader)'
LIMIT=8*1024*1024
Image.MAX_IMAGE_PIXELS=25000000
CDNS={'limestore.com':('lime-shine.com',),'chernimcherno.com':('cdn.insales-shop.ru',)}
ROBOTS={}
LOCK=threading.Lock()
def allowed(url,shop):
    try:
        u=urllib.parse.urlsplit(url)
        domains=(shop.removeprefix('www.'),*CDNS.get(shop,()))
        return u.scheme=='https' and not u.username and not u.password and not u.port and any(u.hostname==d or (u.hostname or '').endswith('.'+d) for d in domains)
    except ValueError:return False
def permitted(url):
    u=urllib.parse.urlsplit(url);base=f'{u.scheme}://{u.netloc}'
    with LOCK:
        if base not in ROBOTS:
            try:
                r=requests.get(base+'/robots.txt',headers={'User-Agent':UA},timeout=(5,8),allow_redirects=False)
                if r.status_code==404:ROBOTS[base]=True
                elif r.status_code==200:
                    rp=urllib.robotparser.RobotFileParser();rp.parse(r.text.splitlines());ROBOTS[base]=rp
                else:ROBOTS[base]=False
            except requests.RequestException:ROBOTS[base]=False
        rp=ROBOTS[base]
    return rp if isinstance(rp,bool) else rp.can_fetch(UA,url)
def read(url,shop):
    if not allowed(url,shop) or not permitted(url):return None
    with requests.get(url,headers={'User-Agent':UA},timeout=(5,10),stream=True,allow_redirects=False) as r:
        if r.status_code!=200:return None
        data=bytearray()
        for chunk in r.iter_content(65536):
            data.extend(chunk)
            if len(data)>LIMIT:return None
        return bytes(data)
def measure(image,category,declared):
    """Reject model/lifestyle photos unless reliably isolated; no silhouette guesses."""
    image=ImageOps.exif_transpose(image).convert('RGBA')
    if min(image.size)<100:return None
    image.thumbnail((256,256))
    a=np.asarray(image);rgb=a[:,:,:3].astype(np.float32)/255;alpha=a[:,:,3]
    transparent=(alpha<20).mean()>.15
    # Only alpha-isolated images, or tightly constrained neutral studio shots.
    border=np.concatenate([rgb[0],rgb[-1],rgb[:,0],rgb[:,-1]],axis=0)
    bg=np.median(border,axis=0)
    if transparent:
        mask=alpha>235
    else:
        if np.max(bg)-np.min(bg)>.035 or bg.mean()<.86:return None
        if np.quantile(np.linalg.norm(border-bg,axis=1),.90)>.045:return None
        mask=np.linalg.norm(rgb-bg,axis=2)>.12
    if not .08<mask.mean()<.78:return None
    # Reject possible skin and people: conservative false negatives are acceptable.
    r,g,b=rgb[:,:,0],rgb[:,:,1],rgb[:,:,2]
    skin=(r>.30)&(r>g*1.12)&(g>b*1.08)&(r-b>.13)&(g>.18)
    if (skin&mask).sum()/max(1,mask.sum())>.025:return None
    # Require isolated object, not cropped body or off-frame composition.
    ys,xs=np.where(mask);h,w=mask.shape
    if xs.min()<2 or ys.min()<2 or xs.max()>w-3 or ys.max()>h-3:return None
    # Non-transparent photos require independent evidence: declared color AND packshot hint.
    # This gate is applied by the caller; never infer unknown colors from studio background alone.
    eroded=np.asarray(Image.fromarray((mask*255).astype('uint8')).filter(ImageFilter.MinFilter(5)))>0
    if eroded.sum()<200:return None
    return metrics(rgb,eroded,declared,'alpha' if transparent else 'packshot')
def metrics(rgb,eroded,declared,method):
    pixels=rgb[eroded]
    hsv=np.asarray(Image.fromarray((rgb*255).astype('uint8')).convert('HSV')).astype(float)/255
    sat=hsv[:,:,1][eroded];val=hsv[:,:,2][eroded]
    luminance=pixels@np.array([.2126,.7152,.0722])
    med=np.median(pixels,axis=0)
    chroma=float(np.median(sat));lightness=float(np.median(luminance))
    contrast=float(np.quantile(luminance,.9)-np.quantile(luminance,.1))
    # High frequency variation is a visual signal, not proof of material or fabric weight.
    gray=rgb@np.array([.2126,.7152,.0722])
    diffs=np.abs(gray[:,1:]-gray[:,:-1])[eroded[:,1:]&eroded[:,:-1]]
    texture=float(np.mean(diffs)) if diffs.size else 0
    def family(x):
        rr,gg,bb=x;v=max(x);ch=v-min(x)
        if v<.24:return 'black'
        if ch<.10:return 'white' if min(x)>.80 else 'gray'
        if bb>rr*1.13 and bb>gg*1.06:return 'navy' if v<.43 else 'blue'
        if rr>bb*1.15 and gg>bb*1.10 and rr>=gg*.95:return 'beige' if v>.65 and ch<.34 else 'brown'
        if gg>rr*1.08 and gg>bb*1.08:return 'green'
        return None
    guessed=family(med)
    compatible=guessed==declared or {guessed,declared}<={'black','gray','navy'} or {guessed,declared}<={'white','beige'} or {guessed,declared}<={'blue','navy'} or {guessed,declared}<={'brown','beige'}
    if declared!='unknown' and not compatible:return None
    # Unknown color only for isolated alpha images and recognized neutral families.
    if declared=='unknown' and (method!='alpha' or guessed not in ('black','white','gray','navy','blue')):return None
    return {'method':method,'confidence':'high' if method=='alpha' else 'medium','color_family':guessed,'rgb':[int(round(x*255)) for x in med],'lightness':round(lightness,3),'saturation':round(chroma,3),'contrast':round(contrast,3),'texture_signal':round(texture,4)}
# Pose landmarks localize a conservative interior region, not a garment segmentation.
POSE_LOCAL=threading.local()
def pose_detector():
    if not hasattr(POSE_LOCAL,'detector'):
        import mediapipe as mp
        model=ROOT/'pose_landmarker_lite.task'
        options=mp.tasks.vision.PoseLandmarkerOptions(base_options=mp.tasks.BaseOptions(model_asset_path=str(model)),num_poses=2,min_pose_detection_confidence=.65,min_pose_presence_confidence=.65,output_segmentation_masks=True)
        POSE_LOCAL.detector=mp.tasks.vision.PoseLandmarker.create_from_options(options)
    return POSE_LOCAL.detector
def pose_mask(points,shape,category):
    h,w=shape
    ids=[11,12,23,24] if category in ('top','layer','outer') else [23,24,25,26] if category=='bottom' else []
    if not ids:return None
    if any(getattr(points[i],'visibility',0)<.8 or getattr(points[i],'presence',0)<.8 for i in ids):return None
    xy=lambda i:np.array([points[i].x*w,points[i].y*h])
    a,b,c,d=[xy(i) for i in ids]
    if any(not (0<=x<w and 0<=y<h) for x,y in (a,b,c,d)):return None
    if abs(a[1]-b[1])>abs(a[0]-b[0])*.45 or abs(c[1]-d[1])>abs(a[0]-b[0])*.65:return None
    if np.linalg.norm(a-b)<w*.12 or (c[1]+d[1]-a[1]-b[1])/2<h*.13:return None
    from PIL import ImageDraw
    mask=Image.new('L',(w,h))
    draw=ImageDraw.Draw(mask)
    def quad(a,b,c,d,left,right,top,bottom):
        def at(x,y):return (a*(1-x)+b*x)*(1-y)+(c*(1-x)+d*x)*y
        polygon=[tuple(at(x,y)) for x,y in [(left,top),(right,top),(right,bottom),(left,bottom)]]
        draw.polygon(polygon,fill=255)
    if category in ('top','layer','outer'):
        quad(a,b,c,d,.23,.77,.24,.68)
    else:
        # Sample only upper thighs, not a shirt hem or shoes.
        quad(a,b,c,d,.10,.34,.45,.83)
        quad(a,b,c,d,.66,.90,.45,.83)
    return np.asarray(mask)>0
def model_measure(image,category,declared):
    if declared=='unknown' or category not in ('top','bottom','layer','outer'):return None
    import mediapipe as mp
    im=ImageOps.exif_transpose(image).convert('RGB');im.thumbnail((640,640))
    result=pose_detector().detect(mp.Image(image_format=mp.ImageFormat.SRGB,data=np.ascontiguousarray(np.asarray(im))))
    if len(result.pose_landmarks)!=1 or not result.segmentation_masks:return None
    rgb=np.asarray(im).astype(np.float32)/255
    mask=pose_mask(result.pose_landmarks[0],rgb.shape[:2],category)
    if mask is None:return None
    mask &= result.segmentation_masks[0].numpy_view()>.9
    if mask.sum()<400:return None
    # Compare sampled color with catalog evidence. Never replace declared color.
    v=metrics(rgb,mask,declared,'pose-region')
    if not v:return None
    if v['contrast']>.45:return None
    return v
def analyze(row,shop,old,overlay,shared):
    p=row['raw'];meta=row['classified'];urls=list(dict.fromkeys(x for x in [*overlay.get(p['url'],[]),p.get('image'),*(p.get('imageAlternatives') or [])] if isinstance(x,str) and x and x not in shared))
    fingerprint=urls
    if old and old.get('sources')==fingerprint and old.get('category')==meta['category'] and old.get('declared_color')==meta['color_family']:return old
    for url in urls[:3]:
        try:
            raw=read(url,shop)
            if not raw:continue
            with Image.open(io.BytesIO(raw)) as im:
                # A non-alpha image must have a positive catalog packshot marker.
                hint=bool(re.search(r'(?:packshot|flat[-_ ]?lay|ghost[-_ ]?mannequin|product[-_ ]?only|предметн[а-я]*[-_ ]?съемк)',urllib.parse.unquote(url)+' '+str(p.get('imageType','')),re.I))
                result=measure(im,meta['category'],meta['color_family']) if hint or 'A' in im.getbands() or 'transparency' in im.info else None
                if result and result['method']!='alpha' and not hint:result=None
                if not result:result=model_measure(im,meta['category'],meta['color_family'])
                if result:
                    return {'sources':fingerprint,'image':url,'category':meta['category'],'declared_color':meta['color_family'],**result}
        except Exception as exc:
            print('photo skipped',type(exc).__name__,str(exc)[:160],file=sys.stderr)
            continue
    return None
def main():
    shop=sys.argv[1]
    if not re.fullmatch(r'[a-z0-9.-]+',shop):raise ValueError('invalid host')
    target=OUT/(shop+'.json');OUT.mkdir(exist_ok=True)
    data=json.loads((ROOT/'catalogs'/(shop+'.json')).read_text())
    if data.get('blocked') or not data.get('products'):return
    rows=json.loads(subprocess.check_output(['node','scripts/visual-candidates.cjs',shop],cwd=ROOT,text=True))
    try:old=json.loads(target.read_text()).get('profiles',{})
    except (OSError,ValueError):old={}
    try:overlay=json.loads((ROOT/'catalog-images'/(shop+'.json')).read_text()).get('images',{})
    except (OSError,ValueError):overlay={}
    counts=collections.Counter(u for row in rows for u in set(x for x in [row['raw'].get('image'),*(row['raw'].get('imageAlternatives') or []),*overlay.get(row['raw']['url'],[])] if isinstance(x,str)))
    shared={u for u,n in counts.items() if n>1}
    result={}
    with concurrent.futures.ThreadPoolExecutor(max_workers=2) as pool:
        for row,profile in zip(rows,pool.map(lambda row:analyze(row,shop,old.get(row['raw']['url']),overlay,shared),rows)):
            if profile:result[row['raw']['url']]=profile
            if len(result)%20==0 and profile:target.write_text(json.dumps({'schema':1,'host':shop,'profiles':{**old,**result}},ensure_ascii=False,separators=(',',':'))+'\n')
    target.write_text(json.dumps({'schema':1,'host':shop,'profiles':result},ensure_ascii=False,separators=(',',':'))+'\n')
    print(shop,len(result),'accepted /',len(rows),'eligible',flush=True)
if __name__=='__main__':main()
