"""Verify original product image URLs, without copying or rehosting images."""
import concurrent.futures, json, pathlib, re, time, urllib.parse, urllib.robotparser
import requests
from bs4 import BeautifulSoup
from PIL import Image
from io import BytesIO

HOSTS = ('shuclothes.com','limestore.com','grungejohn.com','novayawear.com')
ROOT = pathlib.Path('catalogs')
OUT = pathlib.Path('catalog-images')
UA = 'OutfitFinder/0.1 (public catalog reader)'
LIMIT = 8 * 1024 * 1024
ALLOWED = {'shuclothes.com': ('shuclothes.com',), 'limestore.com': ('limestore.com','lime-shine.com'), 'grungejohn.com': ('grungejohn.com',), 'novayawear.com': ('novayawear.com',)}
def allowed(url, shop):
    u = urllib.parse.urlsplit(url)
    return u.scheme == 'https' and not u.username and not u.password and not u.port and any(u.hostname == d or (u.hostname or '').endswith('.'+d) for d in ALLOWED[shop])
def robots(url):
    u=urllib.parse.urlsplit(url)
    base=f'{u.scheme}://{u.netloc}'
    rp=urllib.robotparser.RobotFileParser()
    r=requests.get(base+'/robots.txt',headers={'User-Agent':UA},timeout=12,allow_redirects=False)
    if r.status_code==404: return True
    if r.status_code!=200: return False
    rp.parse(r.text.splitlines())
    return rp.can_fetch(UA,url)
def read(url, shop, limit, check=True):
    if not allowed(url,shop) or (check and not robots(url)): return None
    with requests.get(url,headers={'User-Agent':UA},timeout=(8,15),stream=True,allow_redirects=False) as r:
        if r.status_code!=200: return None
        data=bytearray()
        for chunk in r.iter_content(65536):
            data.extend(chunk)
            if len(data)>limit: return None
        return bytes(data)
def image_ok(url,shop):
    try:
        data=read(url,shop,LIMIT)
        if not data:return False
        with Image.open(BytesIO(data)) as im:
            if min(im.size)<100:return False
            im.verify()
        return True
    except Exception:return False
def page_images(p,shop):
    try:
        raw=read(p['url'],shop,5*1024*1024)
        if not raw:return []
        soup=BeautifulSoup(raw,'html.parser')
        urls=[]
        def add(v):
            if isinstance(v,list):
                for x in v:add(x)
            elif isinstance(v,dict):add(v.get('url') or v.get('contentUrl'))
            elif isinstance(v,str) and v:
                url=urllib.parse.urljoin(p['url'],v)
                if allowed(url,shop) and not re.search(r'logo|placeholder|favicon|sprite|size.?chart|\.svg(?:$|\?)',url,re.I):urls.append(url)
        def walk(v):
            if isinstance(v,list):
                for x in v:walk(x)
            elif isinstance(v,dict):
                t=v.get('@type',[])
                if 'Product' in ([t] if isinstance(t,str) else t):
                    if v.get('url') and urllib.parse.unquote(urllib.parse.urlsplit(urllib.parse.urljoin(p['url'],v['url'])).path).rstrip('/')!=urllib.parse.unquote(urllib.parse.urlsplit(p['url']).path).rstrip('/'):return
                    add(v.get('image'))
                if '@graph' in v:walk(v['@graph'])
        for tag in soup.find_all('script',type='application/ld+json'):
            try:walk(json.loads(tag.get_text()))
            except Exception:pass
        for tag in soup.find_all('meta'):
            if (tag.get('property') or tag.get('name') or tag.get('itemprop')) in ('og:image','og:image:url','twitter:image','image'):add(tag.get('content'))
        # WooCommerce product gallery only, not recommendations or generic page images.
        for tag in soup.select('.woocommerce-product-gallery img, .woocommerce-product-gallery a, [itemprop="image"]'):
            for key in ('data-large_image','data-src','data-original','src','href','content'):add(tag.get(key))
            for part in (tag.get('srcset') or '').split(','):
                if part.strip():add(part.strip().split()[0])
        return list(dict.fromkeys(urls))[:8]
    except Exception:return []
def repair(p,shop,old,shared):
    existing=list(dict.fromkeys([x for x in [p.get('image'),*(p.get('imageAlternatives') or []),*old] if isinstance(x,str) and x and x not in shared]))
    good=[]
    for url in existing[:5]:
        if image_ok(url,shop):good.append(url)
        if len(good)>=2:break
    if not good:
        for url in page_images(p,shop):
            if url not in existing and url not in shared and image_ok(url,shop):good.append(url)
            if len(good)>=2:break
    return p['url'],good
def main():
    OUT.mkdir(exist_ok=True)
    for shop in HOSTS:
        path=ROOT/(shop+'.json')
        if not path.exists():continue
        rows=json.loads(path.read_text())['products']
        target=OUT/(shop+'.json')
        try:old=json.loads(target.read_text()).get('images',{})
        except Exception:old={}
        freq={}
        for p in rows:
            for u in set(p.get('imageAlternatives') or []):freq[u]=freq.get(u,0)+1
        shared={u for u,n in freq.items() if n>=5}
        result={}
        with concurrent.futures.ThreadPoolExecutor(max_workers=2) as pool:
            for url,good in pool.map(lambda p:repair(p,shop,old.get(p['url'],[]),shared),rows):
                if good:result[url]=good
        print(shop,len(result),'verified of',len(rows),flush=True)
        if result:
            # Keep prior verified URLs if a later request was temporarily unavailable.
            merged={**old,**result}
            current={p['url'] for p in rows}
            target.write_text(json.dumps({'schema':1,'host':shop,'images':{k:v for k,v in merged.items() if k in current}},ensure_ascii=False,indent=2)+'\n')
if __name__=='__main__':main()
