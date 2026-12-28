#!/usr/bin/env python3
"""Download a GdeSlon export privately and normalize eligible adult menswear."""
import collections, datetime as dt, io, json, os, re, sys, urllib.parse as u, urllib.request as rq, xml.etree.ElementTree as ET, zipfile
from pathlib import Path
STORES={'zarina':{'host':'zarina.ru','mid':'110385','name':'ZARINA','secret':'GDESLON_ZARINA_FEED_URL','images':{'imgng.gdeslon.ru','imgcdn.zarina.ru','zarina.ru','www.zarina.ru'}}}
TRACK={'xf.gdeslon.ru','f.gdeslon.ru'}
MAX=80*1024*1024

def secure(url,hosts):
    try:
        p=u.urlsplit(url);return p.scheme=='https' and p.hostname in hosts and not(p.username or p.password or p.port or p.fragment)
    except (ValueError,TypeError):return False

def download(url):
    try:
        assert secure(url,{'export.gdeslon.ru'}) and re.fullmatch(r'/uploads/exports/[a-f0-9]+\.xml\.zip',u.urlsplit(url).path) and not u.urlsplit(url).query
        class NoRedirect(rq.HTTPRedirectHandler):
            def redirect_request(self,*a,**kw): return None
        with rq.build_opener(NoRedirect).open(url,timeout=60) as res: raw=res.read(30*1024*1024+1)
        assert len(raw)<=30*1024*1024
        with zipfile.ZipFile(io.BytesIO(raw)) as z:
            entries=[x for x in z.infolist() if not x.is_dir() and x.filename.lower().endswith('.xml')]
            assert len(entries)==1 and entries[0].file_size<=MAX
            xml=z.read(entries[0])
        assert not re.search(br'<!ENTITY\b',xml,re.I)
        return ET.fromstring(xml)
    except Exception:raise SystemExit('GdeSlon export unavailable or invalid; existing catalog kept') from None

def normalize(root,cfg):
    host=cfg['host']; offers=root.findall('.//offer'); rows={}; links={}; reasons=collections.Counter(); sex=collections.Counter()
    for o in offers:
        p={x.get('name'):(x.text or '').strip() for x in o.findall('param')};gender=p.get('Пол','').casefold();sex[gender]+=1
        if gender not in {'мужской','мужчина','мужчины'} or p.get('Возраст','').casefold()!='взрослый':reasons['not_male_adult']+=1;continue
        name=(o.findtext('name') or '').strip();color=p.get('Цвет','');url=(o.findtext('destination-url-do-not-send-traffic') or '').strip();link=(o.findtext('url') or '').strip()
        if not secure(url,{host}) or not secure(link,TRACK):reasons['invalid_url']+=1;continue
        t=u.urlsplit(link);q=u.parse_qs(t.query);c=u.urlsplit(url)
        if not re.fullmatch(r'/[A-Za-z0-9_-]+/[A-Za-z0-9_-]+/?',t.path) or any(len(q.get(k,[]))!=1 or not q[k][0] for k in ('mid','goto','erid','sub_id')) or q['mid'][0]!=cfg['mid'] or q['goto'][0]!=url or q['sub_id'][0]!='pclo' or not re.fullmatch(r'[A-Za-z0-9_-]+',q['erid'][0]) or c.query or not c.path.startswith('/catalog/product/'):reasons['invalid_affiliate']+=1;continue
        try: price=float(o.findtext('price'));assert 0<price<1000000
        except (ValueError,TypeError,AssertionError):reasons['invalid_price']+=1;continue
        images=list(dict.fromkeys(x for x in [o.findtext('original_picture'),*[(x.text or '') for x in o.findall('picture')]] if secure(x,cfg['images'])))
        if not(name and color and images and o.findtext('currencyId') in {'RUB','RUR'} and o.get('available')!='false'):reasons['missing_fields']+=1;continue
        if re.search(r'бель[её]|трус|носк|пижам|купаль|плавк|шапк|шарф|ремень|сумк|перчат|шорт',name,re.I):reasons['unsupported']+=1;continue
        if url in rows:reasons['duplicate']+=1;continue
        row=dict(name=name,url=url,price=price,currency='RUB',image=images[0],imageAlternatives=images,color=color,description=p.get('Материал','')[:1000],material=p.get('Материал','')[:300],sku=o.get('article'),audienceStatus='confirmed',merchantHost=host,source='gdeslon-yml',brand=cfg['name'],availabilityStatus='unconfirmed' if o.get('available')!='true' else 'confirmed')
        if o.get('available')=='true':row['available']=True
        rows[url]=row;links[url]=link
    stamp=dt.datetime.fromisoformat(root.attrib['date']);stamp=stamp.replace(tzinfo=dt.timezone(dt.timedelta(hours=3))) if stamp.tzinfo is None else stamp;stamp=stamp.astimezone(dt.timezone.utc)
    if not 0 <= (dt.datetime.now(dt.timezone.utc)-stamp).total_seconds() <= 72*3600:raise ValueError('Feed date stale or in future')
    return {'products':list(rows.values()),'links':links,'report':{'offers':len(offers),'gender':dict(sex),'candidates':len(rows),'rejected':dict(reasons)},'generatedAt':stamp.isoformat()}

if __name__=='__main__':
    os.umask(0o077);cfg=STORES[sys.argv[1]];out=Path(sys.argv[2]);out.parent.mkdir(parents=True,exist_ok=True)
    root=download(os.environ.get(cfg['secret'],''));result=normalize(root,cfg)
    print(json.dumps(result['report'],ensure_ascii=False))
    if not result['products']:raise SystemExit('No validated male products; existing catalog kept')
    out.write_text(json.dumps(result,ensure_ascii=False),encoding='utf-8')
