"""Read explicit retailer article codes; never infer from URLs or change catalogs."""
import json, pathlib, re, sys, time, urllib.parse
from importlib.machinery import SourceFileLoader
from bs4 import BeautifulSoup
ROOT=pathlib.Path(__file__).resolve().parents[1]
OUT=ROOT/'catalog-articles'
net=SourceFileLoader('photo_network',str(ROOT/'scripts/prefer-product-photos.py')).load_module()

def code(v):
    if not isinstance(v,(str,int)) or isinstance(v,bool):return None
    v=str(v).strip()
    return v if len(v)<=80 and re.fullmatch(r'[\w][\w ._/-]*',v) and any(c.isdigit() for c in v) else None
def label(text):
    if not isinstance(text,str):return None
    m=re.search(r'(?:^|[\s;])(?:артикул|sku|код товара)\s*[:№#]\s*([\w./-]+(?: \d[\w./-]*)?)',text,re.I)
    return code(m.group(1).rstrip('.,')) if m else None
def existing(p):
    for k in ('sku','article','articleNumber','vendorCode'):
        if c:=code(p.get(k)):return c
    for k in ('attributes','description','name'):
        if c:=label(p.get(k)):return c
def norm(name):
    return re.sub(r'\W+','',str(name).casefold())
def path(url):
    return urllib.parse.unquote(urllib.parse.urlsplit(url).path).rstrip('/')
def page_sku(p,raw):
    if not raw:return None
    soup=BeautifulSoup(raw,'html.parser')
    candidates=[]
    def walk(v):
        if isinstance(v,list):
            for x in v:walk(x)
        elif isinstance(v,dict):
            t=v.get('@type',[])
            if 'Product' in ([t] if isinstance(t,str) else t or []):
                ref=v.get('url')
                matches=path(urllib.parse.urljoin(p['url'],ref))==path(p['url']) if isinstance(ref,str) else norm(v.get('name',''))==norm(p.get('name',''))
                if matches:
                    for k in ('sku','article','articleNumber','vendorCode'):
                        if c:=code(v.get(k)):candidates.append(c);break
            for key in ('@graph','mainEntity'):
                if key in v:walk(v[key])
    for tag in soup.find_all('script',type='application/ld+json'):
        try:walk(json.loads(tag.get_text()))
        except (ValueError,TypeError):pass
    if candidates:return candidates[0] if len(set(candidates))==1 else None
    for tag in soup.select('[itemprop="sku"],meta[property="product:retailer_item_id"],[data-product-sku]'):
        # Discard retailer_item_id: it may be an internal ID, not an article.
        if tag.get('property')=='product:retailer_item_id':continue
        if c:=code(tag.get('content') or tag.get('data-product-sku') or tag.get_text(strip=True)):candidates.append(c)
    if candidates:return candidates[0] if len(set(candidates))==1 else None
    for tag in soup.select('.product-sku,.product__sku,.product-article,.product__article,.product-code,.product__code'):
        value=tag.get_text(' ',strip=True)
        if c:=label(value) or code(value):candidates.append(c)
    if candidates:return candidates[0] if len(set(candidates))==1 else None
    # Some retailers render an explicit article label and value as separate elements.
    # Limit fallback to the main product details, never search arbitrary page text.
    for scope in soup.select('.product-detail, .product__details, .product-info, .product__info, .product-information, .product-card__info, [data-product-details], [itemtype$="/Product"]'):
        for tag in scope.select('[data-article],[data-sku],[data-product-article]'):
            if c:=code(tag.get('data-article') or tag.get('data-sku') or tag.get('data-product-article')):candidates.append(c)
        for tag in scope.find_all(['dt','span','div','th','label']):
            if tag.find(['div','span','dt','dd','td','label','th']):continue
            if re.fullmatch(r'(?:артикул|sku|код товара)\s*[:№#]?',tag.get_text(' ',strip=True),re.I):
                value=tag.find_next_sibling()
                if value and (c:=code(value.get_text(' ',strip=True))):candidates.append(c)
    return candidates[0] if candidates and len(set(candidates))==1 else None

def main():
    shop=sys.argv[1]
    if not re.fullmatch(r'[a-z0-9.-]+',shop):raise ValueError('invalid host')
    file=ROOT/'catalogs'/(shop+'.json')
    rows=json.loads(file.read_text()).get('products',[])
    if not rows:return
    OUT.mkdir(exist_ok=True)
    target=OUT/(shop+'.json')
    try:old=json.loads(target.read_text()).get('articles',{})
    except (OSError,ValueError):old={}
    result={p['url']:old[p['url']] for p in rows if p['url'] in old and code(old[p['url']])}
    hosts={shop,shop.removeprefix('www.'),'www.'+shop.removeprefix('www.')}
    def save():
        tmp=target.with_suffix('.tmp');tmp.write_text(json.dumps({'schema':1,'host':shop,'articles':result},ensure_ascii=False,separators=(',',':'))+'\n');tmp.replace(target)
    for i,p in enumerate(rows,1):
        url=p['url']
        c=existing(p) or result.get(url)
        if not c:
            c=page_sku(p,net.read(url,hosts,6*1024*1024))
            time.sleep(.25)
        if c:result[url]=c
        if i%10==0:save()
    save()
    print(shop,len(result),'explicit article codes /',len(rows),flush=True)
if __name__=='__main__':main()
