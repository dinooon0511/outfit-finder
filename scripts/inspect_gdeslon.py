#!/usr/bin/env python3
"""Read-only aggregate inspection of partner exports. Never log URLs or affiliate tokens."""
import collections as C
import io, json, os, re, sys, urllib.parse as u, urllib.request as rq, xml.etree.ElementTree as ET, zipfile
from pathlib import Path

STORES = ('SELA', 'BAON', 'SNOW', 'STOCKMANN')
def fetch(url):
    p = u.urlsplit(url)
    if p.scheme != 'https' or p.netloc != 'export.gdeslon.ru' or p.query or p.fragment or not re.fullmatch(r'/uploads/exports/[a-f0-9]+\.xml\.zip', p.path):
        raise ValueError('Unexpected export address')
    class NoRedirect(rq.HTTPRedirectHandler):
        def redirect_request(self, *args, **kwargs): return None
    with rq.build_opener(NoRedirect).open(url, timeout=100) as response:
        raw = response.read(64 * 1024**2 + 1)
    if len(raw) > 64 * 1024**2: raise ValueError('Archive limit')
    with zipfile.ZipFile(io.BytesIO(raw)) as archive:
        entries = [e for e in archive.infolist() if not e.is_dir() and e.filename.lower().endswith('.xml')]
        if len(entries) != 1 or entries[0].file_size > 256 * 1024**2: raise ValueError('XML limit')
        content = archive.read(entries[0])
    if re.search(br'<!ENTITY\b', content, re.I): raise ValueError('XML entity')
    return ET.fromstring(content)

def clean(value):
    v = str(value or '').strip()
    if '://' in v or '@' in v or len(v)>120: return '[other]'
    return v

def key(url):
    p=u.urlsplit(url)
    return (p.hostname or '').removeprefix('www.'), p.path.rstrip('/').casefold()

def inspect(root, store, old_path):
    categories = {x.get('id'): clean(x.text) for x in root.findall('.//categories/category')}
    domains=C.Counter(); tracks=C.Counter(); mids=C.Counter(); fields=C.Counter(); gender=C.Counter(); age=C.Counter(); male_categories=C.Counter(); male_brands=C.Counter(); image_hosts=C.Counter(); path_shapes=C.Counter(); coverage=C.Counter()
    old=[]
    if store=='SELA' and old_path.exists(): old=json.loads(old_path.read_text())['products']
    old_urls={key(p['url']) for p in old}
    old_skus={str(p.get('sku') or '').strip().casefold() for p in old}-{''}
    male_urls=set(); overlapping_urls=set(); overlapping_skus=set(); variants=set()
    for offer in root.findall('.//offer'):
        coverage['offers']+=1
        params={x.get('name',''):(x.text or '').strip() for x in offer.findall('param')}
        fields.update(clean(x) for x in params)
        g=next((v for k,v in params.items() if k.casefold() in {'пол','gender','sex'}),'')
        a=next((v for k,v in params.items() if k.casefold() in {'возраст','age','age_group'}),'')
        gender[clean(g)]+=1; age[clean(a)]+=1
        dest=offer.findtext('destination-url-do-not-send-traffic') or ''
        track=offer.findtext('url') or ''
        d=u.urlsplit(dest); t=u.urlsplit(track); q=u.parse_qs(t.query)
        domains[clean(d.hostname)]+=1; tracks[clean(t.hostname)]+=1
        mid=q.get('mid',[''])[0]; mids[mid if re.fullmatch(r'\d{1,12}',mid) else '[missing/other]']+=1
        if q.get('goto')==[dest]: coverage['exact_destination']+=1
        if q.get('sub_id')==['pclo']: coverage['sub_id_pclo']+=1
        if len(q.get('erid',[]))==1 and re.fullmatch(r'[A-Za-z0-9_-]+',q['erid'][0]): coverage['erid_present']+=1
        if re.fullmatch(r'/[A-Za-z0-9_-]+/[A-Za-z0-9_-]+/?',t.path): coverage['tracking_path_valid']+=1
        name=offer.findtext('name') or ''
        cat=categories.get(offer.findtext('categoryId'),'')
        if not (g.casefold() in {'мужской','мужчина','мужчины','male','man','муж','мужское'}): continue
        coverage['male_explicit']+=1
        male_categories[cat]+=1; male_brands[clean(offer.findtext('vendor'))]+=1
        if a.casefold() in {'взрослый','взрослые','adult'}: coverage['male_adult_explicit']+=1
        if not a: coverage['male_age_missing']+=1
        if offer.get('available')=='false': coverage['male_unavailable']+=1
        if any(v for k,v in params.items() if k.casefold() in {'цвет','color','цвет товара'}): coverage['male_color_present']+=1
        if offer.findtext('currencyId') in {'RUB','RUR'}: coverage['male_rubles']+=1
        images=[offer.findtext('original_picture'),*[x.text for x in offer.findall('picture')]]
        image_hosts.update({clean(u.urlsplit(x).hostname) for x in images if x})
        if images and any(images): coverage['male_image_present']+=1
        first=d.path.strip('/').split('/')[0]
        if re.fullmatch(r'[a-zA-Z_-]{1,40}',first): path_shapes[first]+=1
        if dest: male_urls.add(key(dest))
        if key(dest) in old_urls: overlapping_urls.add(key(dest))
        skus={str(offer.get('article') or '').casefold(),str(offer.findtext('vendorCode') or '').casefold(),str(params.get('Артикул','')).casefold()}-{''}
        overlapping_skus.update(skus&old_skus)
        if dest and offer.get('available')!='false': variants.add(key(dest))
    report=dict(store=store,coverage=dict(coverage),old_catalog=len(old),unique_male_urls=len(male_urls),available_or_unconfirmed_unique_male_urls=len(variants),overlap_urls=len(overlapping_urls),overlap_skus=len(overlapping_skus),merchant_domains=dict(domains),tracking_domains=dict(tracks),merchant_ids=dict(mids),gender=dict(gender.most_common(30)),age=dict(age.most_common(30)),param_names=dict(fields.most_common(30)),male_categories=dict(male_categories.most_common(45)),male_manufacturers=dict(male_brands.most_common(35)),male_image_domains=dict(image_hosts.most_common(30)),destination_prefix=dict(path_shapes.most_common(15)))
    return report

if __name__=='__main__':
    failed=False
    for store in STORES:
        url=os.environ.get('GDESLON_'+store+'_FEED_URL','')
        if not url:
            print(json.dumps({'store':store,'status':'secret_missing'})); failed=True; continue
        try:
            print(json.dumps(inspect(fetch(url),store,Path(sys.argv[1])),ensure_ascii=False),flush=True)
        except Exception as exc:
            print(json.dumps({'store':store,'status':'inspection_failed','error_type':type(exc).__name__}),flush=True); failed=True
    sys.exit(1 if failed else 0)
