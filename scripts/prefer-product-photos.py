"""Prefer original photos without people. Never write catalogs or download/rehost photos."""
import collections, concurrent.futures, io, json, pathlib, re, sys, threading, urllib.parse
from bs4 import BeautifulSoup
from PIL import Image, ImageOps
import numpy as np
import requests
import urllib.robotparser

ROOT=pathlib.Path(__file__).resolve().parents[1]
OUT=ROOT/'catalog-photo-preferences'
UA='OutfitFinder/0.1 (public catalog reader)'
LOCK=threading.Lock()
ROBOTS={}
LOCAL=threading.local()
Image.MAX_IMAGE_PIXELS=25000000

def unique(values):
    return list(dict.fromkeys(x for x in values if isinstance(x,str) and x))
def photo_key(url):
    u=urllib.parse.urlsplit(url)
    return (u.hostname or '',urllib.parse.unquote(u.path))
def generic_photo(url):
    return bool(re.search(r'(?:^|[/_.-])(?:og[-_]?image|open[-_]?graph(?:[-_]?image)?|placeholder|logo|favicon|sprite|size[-_]?chart)(?:$|[/_.-])',urllib.parse.unquote(urllib.parse.urlsplit(url).path),re.I))
def existing(p):
    return unique([p.get('image'),*(p.get('imageAlternatives') or [])])
def domain(url):
    try:
        u=urllib.parse.urlsplit(url)
        return u.hostname if u.scheme=='https' and not u.username and not u.password and not u.port else None
    except ValueError:return None
def allowed(url,hosts):
    return domain(url) in hosts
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
def read(url,hosts,limit):
    if not allowed(url,hosts) or not permitted(url):return None
    try:
        with requests.get(url,headers={'User-Agent':UA},timeout=(5,10),stream=True,allow_redirects=False) as r:
            if r.status_code!=200:return None
            data=bytearray()
            for chunk in r.iter_content(65536):
                data.extend(chunk)
                if len(data)>limit:return None
            return bytes(data)
    except requests.RequestException:return None
def path(url):
    return urllib.parse.unquote(urllib.parse.urlsplit(url).path).rstrip('/')
def page_gallery(p,hosts,raw):
    if not raw:return []
    soup=BeautifulSoup(raw,'html.parser');urls=[]
    def add(v):
        if isinstance(v,list):
            for x in v:add(x)
        elif isinstance(v,dict):add(v.get('contentUrl') or v.get('original') or v.get('url') or v.get('src'))
        elif isinstance(v,str) and v:
            u=urllib.parse.urljoin(p['url'],v)
            if allowed(u,hosts) and not generic_photo(u) and not re.search(r'\.svg(?:$|\?)',u,re.I):urls.append(u)
    def walk(v):
        if isinstance(v,list):
            for x in v:walk(x)
        elif isinstance(v,dict):
            t=v.get('@type',[])
            if 'Product' in ([t] if isinstance(t,str) else t or []):
                ref=v.get('url')
                if (isinstance(ref,str) and path(urllib.parse.urljoin(p['url'],ref))==path(p['url'])) or (not ref and v.get('name') and re.sub(r'\W+','',str(v['name']).casefold())==re.sub(r'\W+','',str(p.get('name','')).casefold())):
                    add(v.get('image'))
            if '@graph' in v:walk(v['@graph'])
            if 'mainEntity' in v:walk(v['mainEntity'])
    for tag in soup.find_all('script',type='application/ld+json'):
        try:walk(json.loads(tag.get_text()))
        except (ValueError,TypeError):pass
    # Open Graph can be a store-wide banner; never use it as an independent product photo.
    # Product-specific galleries, not generic page images, recommendations or unrelated products.
    selectors='.woocommerce-product-gallery, .product-gallery, .product__gallery, .product-images, .product__images, .product-photo, .product__photos, .product-detail-gallery, .product-detail__gallery, .product-slider, .product__slider, .product-gallery-slider, .t-store__prod-popup__slider, [data-product-gallery], [data-product-images], .product-detail__images, .product-card__gallery, .product-gallery__slider, .product-media-gallery, .product__media, .product-main-image, .product-photo-gallery, .product-images-slider, .product-gallery-main'
    for gallery in soup.select(selectors):
        for tag in gallery.select('img, source, a, [data-original], [data-img-zoom-url]'):
            for key in ('data-large_image','data-zoom-image','data-img-zoom-url','data-original','data-src','data-lazy','data-image','src','href'):
                v=tag.get(key)
                if key=='href' and not re.search(r'\.(?:jpg|jpeg|png|webp|avif)(?:$|\?)',v or '',re.I):continue
                add(v)
            for key in ('srcset','data-srcset'):
                variants=[x.strip().split()[0] for x in (tag.get(key) or '').split(',') if x.strip()]
                if variants:add(variants[-1])
    # Only photos of the same style and color explicitly present in Zarina's page.
    if domain(p['url'])=='zarina.ru' and p.get('image'):
        old=urllib.parse.urlsplit(p['image'])
        prefix=re.match(r'(zr\d+_\d+_)\d+\.',old.path.rsplit('/',1)[-1],re.I)
        if prefix and old.hostname in hosts:
            decoded=raw.decode('utf-8','replace').replace(r'\/','/')
            for v in re.findall(r"https?://[^\s\"'<>\\]+",decoded):
                if domain(v)==old.hostname and re.fullmatch(re.escape(prefix.group(1))+r'\d+\.(?:webp|jpe?g|png)',urllib.parse.urlsplit(v).path.rsplit('/',1)[-1],re.I):add(v)
    return unique(urls)
def detector():
    if not hasattr(LOCAL,'detector'):
        import mediapipe as mp
        options=mp.tasks.vision.ObjectDetectorOptions(base_options=mp.tasks.BaseOptions(model_asset_path=str(ROOT/'efficientdet.tflite')),score_threshold=.20,category_allowlist=['person'])
        LOCAL.detector=mp.tasks.vision.ObjectDetector.create_from_options(options)
    return LOCAL.detector
def person_status(data):
    if not data:return 'unknown'
    try:
        import mediapipe as mp
        with Image.open(io.BytesIO(data)) as original:
            im=ImageOps.exif_transpose(original).convert('RGB')
            if min(im.size)<120:return 'unknown'
            im.thumbnail((768,768))
            # Full frame and overlapping halves improve detection of cropped people.
            w,h=im.size
            crops=[im]
            if h>w*1.25:crops += [im.crop((0,0,w,int(h*.75))),im.crop((0,int(h*.25),w,h))]
            for crop in crops:
                arr=np.ascontiguousarray(np.asarray(crop))
                result=detector().detect(mp.Image(image_format=mp.ImageFormat.SRGB,data=arr))
                if result.detections:return 'person'
        return 'no-person-detected'
    except Exception as exc:
        print('image analysis unavailable',type(exc).__name__,str(exc)[:100],file=sys.stderr)
        return 'unknown'
def choose(p,overlay,hosts,shared,prior):
    urls=unique([*existing(p),*overlay])
    original=p.get('image')
    # Cached preferences remain usable only for same original product and source photo.
    if prior and prior.get('original')==original and prior.get('preferred') and not generic_photo(prior['preferred']) and photo_key(prior['preferred']) not in shared:
        return prior
    checked={}
    def test(url):
        if photo_key(url) in shared or generic_photo(url) or not allowed(url,hosts):return 'unknown'
        if url not in checked:checked[url]=person_status(read(url,hosts,8*1024*1024))
        return checked[url]
    selected=None
    for url in urls:
        if test(url)=='no-person-detected':
            selected=url;break
    raw=None
    if not selected:
        raw=read(p['url'],hosts,6*1024*1024)
        urls=unique([*urls,*page_gallery(p,hosts,raw)])
        for url in urls:
            if test(url)=='no-person-detected':
                selected=url;break
    return {'original':original,'preferred':selected,'gallery':[u for u in urls if allowed(u,hosts) and not generic_photo(u) and photo_key(u) not in shared],
            'checked':len(checked),'status':'preferred' if selected else ('not-found-in-accessible-gallery' if raw and checked and all(x=='person' for x in checked.values()) else 'incomplete')}
def main():
    shop=sys.argv[1]
    if not re.fullmatch(r'[a-z0-9.-]+',shop):raise ValueError('invalid host')
    data=json.loads((ROOT/'catalogs'/(shop+'.json')).read_text())
    rows=data.get('products',[])
    if not rows:return
    OUT.mkdir(exist_ok=True)
    file=OUT/(shop+'.json')
    try:old=json.loads(file.read_text()).get('photos',{})
    except (OSError,ValueError):old={}
    try:overlay=json.loads((ROOT/'catalog-images'/(shop+'.json')).read_text()).get('images',{})
    except (OSError,ValueError):overlay={}
    hosts={shop,shop.removeprefix('www.'),'www.'+shop.removeprefix('www.')}
    for p in rows:
        hosts.update(domain(u) for u in unique([*existing(p),*overlay.get(p['url'],[])]))
    hosts.discard(None)
    freq=collections.Counter(k for p in rows for k in {photo_key(u) for u in [*existing(p),*old.get(p['url'],{}).get('gallery',[])] if u})
    shared={k for k,n in freq.items() if n>=2}
    output={}
    def save():
        combined={**old,**output}
        entries={p['url']:combined[p['url']] for p in rows if p['url'] in combined}
        counts=collections.Counter(k for v in entries.values() for k in {photo_key(u) for u in [v.get('original'),*v.get('gallery',[])] if u})
        for v in entries.values():
            v['gallery']=[u for u in v.get('gallery',[]) if not generic_photo(u) and (u==v.get('original') or counts[photo_key(u)]<2)]
            selected=v.get('preferred')
            if selected and (generic_photo(selected) or (selected!=v.get('original') and counts[photo_key(selected)]>=2)):
                v.update(preferred=None,status='incomplete')
        payload={'schema':1,'host':shop,'photos':entries}
        tmp=file.with_suffix('.tmp');tmp.write_text(json.dumps(payload,ensure_ascii=False,separators=(',',':'))+'\n');tmp.replace(file)
    with concurrent.futures.ThreadPoolExecutor(max_workers=2) as pool:
        for i,(p,result) in enumerate(zip(rows,pool.map(lambda p:choose(p,overlay.get(p['url'],[]),hosts,shared,old.get(p['url'])),rows)),1):
            output[p['url']]=result
            if i%10==0:save()
    save()
    print(shop,len(rows),'products unchanged;',collections.Counter(x['status'] for x in output.values()),flush=True)
if __name__=='__main__':main()
