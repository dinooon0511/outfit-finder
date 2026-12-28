#!/usr/bin/env python3
"""Private SuperStep importer. Never publishes or modifies production files."""
import argparse, collections, datetime as dt, json, os, re, urllib.parse as u
import xml.etree.ElementTree as ET
import urllib.request as ur
from pathlib import Path

HOST='superstep.ru'
TRACK='sgkaa.com'
TYPES={
 '77':('Кроссовки','shoe','sneaker'), '78':('Кеды','shoe','sneaker'),
 '79':('Ботинки','shoe','boot'), '358':('Лоферы','shoe','leather_shoe'),
 '99':('Футболка','top','tee'), '102':('Поло','top','polo'), '100':('Рубашка','top','shirt'),
 '158':('Лонгслив','top','longsleeve'), '95':('Толстовка','layer','hoodie'),
 '98':('Свитер','layer','sweater'), '331':('Кардиган','layer','cardigan'),
 '160':('Брюки','bottom','bottom'), '177':('Джинсы','bottom','denim'),
 '96':('Спортивные брюки','bottom','jogger'), '179':('Джоггеры','bottom','jogger'),
 '94':('Куртка','outer','outer'), '184':('Пуховик','outer','outer'),
 '187':('Бомбер','outer','outer'), '186':('Парка','outer','outer'),
 '188':('Анорак','outer','outer'), '185':('Пальто','outer','coat'),
 '183':('Ветровка','outer','outer'), '322':('Пиджак','layer','blazer'),
 '157':('Жилет','outer','outer')
}
COLORS={'черный':'black','белый':'white','серый':'gray','бежевый':'beige','коричневый':'brown','синий':'blue','голубой':'blue','темно_синий':'navy','зеленый':'green','хаки':'olive','красный':'red','бордовый':'red','розовый':'pink','желтый':'yellow','оранжевый':'orange','фиолетовый':'purple','бирюзовый':'blue'}
SPORT=re.compile(r'\b(?:running|trail running|training|football|soccer|basketball|tennis court|golf|volleyball|handball|weightlifting)\b|(?:бегов[а-я]*|для (?:бега|тренировок|футбола|баскетбола|тенниса|волейбола)|бутсы)',re.I)
SPORT_APPAREL=re.compile(r'\b(?:cross[- ]?training|training|running|football|soccer|swim|golf|cycling)\b|(?:для (?:бега|тренировок|футбола|баскетбола|плавания)|бегов[а-я]*|компрессионн[а-я]*)',re.I)
CHILD=re.compile(r'\b(?:kids?|junior|infant|toddler|youth|children|child)\b|детск[а-я]*|подростков[а-я]*',re.I)
def https(value,host):
    try:
        p=u.urlsplit(value)
        return p.scheme=='https' and p.hostname==host and not p.username and not p.password and not p.port and not p.fragment
    except (ValueError,TypeError):return False
def pair(link):
    if not https(link,TRACK):return None
    t=u.urlsplit(link);q=u.parse_qs(t.query)
    if not re.fullmatch(r'/g/[A-Za-z0-9]+/?',t.path) or any(len(q.get(k,[]))!=1 or not q[k][0] for k in ('erid','f_id','ulp')):return None
    dest=q['ulp'][0]
    if q['f_id'][0]!='26470' or not https(dest,HOST):return None
    p=u.urlsplit(dest)
    if p.query or not re.fullmatch(r'/product/[A-Za-z0-9_.-]+/?',p.path):return None
    return dest
def price(s):
    m=re.fullmatch(r'(\d+(?:\.\d{1,2})?)(?: RUB)?',s or '')
    return float(m[1]) if m and 0<float(m[1])<1000000 else None
def import_feed(raw,now=None):
    if len(raw)>80*1024*1024 or re.search(br'<!ENTITY\b',raw,re.I):raise ValueError('Unsafe feed')
    root=ET.fromstring(raw)
    if root.tag!='yml_catalog':raise ValueError('Invalid feed')
    now=now or dt.datetime.now(dt.timezone.utc)
    # Export clock has no explicit offset; conservatively use UTC.
    date=dt.datetime.strptime(root.attrib['date'],'%d %b %Y %H:%M:%S').replace(tzinfo=dt.timezone.utc)
    if not -4*3600 <= (now-date).total_seconds() <= 72*3600:raise ValueError('Stale feed')
    rows={};links={};reasons=collections.Counter();categories=collections.Counter();brands=collections.Counter()
    for o in root.findall('shop/offers/offer'):
        p={x.get('name'):x.text or '' for x in o.findall('param')}
        cid=o.findtext('categoryId');name=(o.findtext('name') or '').strip();brand=(o.findtext('vendor') or '').strip()
        desc=(o.findtext('description') or '').strip();sizes=list(dict.fromkeys(x.strip() for x in p.get('Размер','').split(',') if x.strip()))
        if p.get('Пол')!='Мужской':reasons['non_male']+=1;continue
        if cid not in TYPES:reasons['unsupported_category']+=1;continue
        if CHILD.search(name+' '+desc[:200]):reasons['child']+=1;continue
        label,cat,sub=TYPES[cid]
        if cat!='shoe' and SPORT_APPAREL.search(name):reasons['specialized_apparel']+=1;continue
        if cat=='shoe':
            if SPORT.search(name+' '+desc):reasons['specialized_shoe']+=1;continue
            if not any(re.fullmatch(r'\d+(?:\.\d+)?',s) and 39<=float(s)<=48 for s in sizes):reasons['shoe_no_adult_size']+=1;continue
        url=pair(o.findtext('url') or '');pr=price(o.findtext('price'))
        imgs=list(dict.fromkeys(x.text for x in o.findall('picture') if x.text and https(x.text,HOST)))
        if not (o.get('available')=='true' and url and pr and imgs and sizes and name and brand and o.findtext('currencyId') in {'RUR','RUB'}):reasons['invalid']+=1;continue
        if url in rows:
            if rows[url]['price']==pr and rows[url]['manufacturer']==brand and rows[url]['color']==p.get('Цвет',''):
                rows[url]['sizes']=list(dict.fromkeys(rows[url]['sizes']+sizes))
            reasons['duplicate_url']+=1;continue
        color=p.get('Цвет','');color_families=[COLORS[x] for x in color.lower().replace('ё','е').split('_') if x in COLORS]
        if color.lower().replace('ё','е') in COLORS:color_families=[COLORS[color.lower().replace('ё','е')]]
        title=name if re.search(label[:4],name,re.I) else label+' '+name
        row=dict(name=title,displayName=title,price=pr,currency='RUB',url=url,merchantHost=HOST,manufacturer=brand,brand=brand,available=True,image=imgs[0],imageAlternatives=imgs,description=desc,category=cat,subtype=sub,productCategory=label,audienceStatus='confirmed',color=color,color_family=color_families[0] if color_families else 'unknown',colors=list(dict.fromkeys(color_families)),sizes=sizes,sku=o.findtext('vendorCode'),source='admitad-yml')
        old=price(o.findtext('oldprice'))
        if old and old>pr:row['oldPrice']=old
        rows[url]=row;links[url]=o.findtext('url');categories[label]+=1;brands[brand]+=1
    if not rows:raise ValueError('No valid products')
    snapshot=dict(schema=1,host=HOST,generatedAt=date.isoformat(),source='admitad-yml-private',publicationApproved=False,blocked=False,partial=True,products=list(rows.values()))
    return snapshot,dict(generatedAt=date.isoformat(),links=links),dict(count=len(rows),categories=dict(categories),brands=dict(brands),rejected=dict(reasons))
def fetch_private_feed():
    url=os.environ.get('ADMITAD_SUPERSTEP_FEED_URL','')
    try:
        # Never log or put the export credential on a command line.
        parsed=u.urlsplit(url)
        if parsed.scheme=='http' and parsed.hostname=='export.admitad.com':url=u.urlunsplit(('https',parsed.netloc,parsed.path,parsed.query,''))
        if not https(url,'export.admitad.com') or not re.fullmatch(r'/ru/webmaster/websites/\d+/products/export_adv_products/',u.urlsplit(url).path):raise ValueError()
        if u.parse_qs(u.urlsplit(url).query).get('feed_id')!=['26470']:raise ValueError()
        class NoRedirect(ur.HTTPRedirectHandler):
            def redirect_request(self,*args,**kwargs):return None
        with ur.build_opener(NoRedirect).open(url,timeout=60) as r:
            if r.status!=200:raise ValueError()
            raw=r.read(80*1024*1024+1)
        if len(raw)>80*1024*1024:raise ValueError()
        return raw
    except Exception:raise ValueError('Private SuperStep export unavailable or invalid; previous catalog kept') from None
def main():
    parser=argparse.ArgumentParser();parser.add_argument('xml',help='Private XML path, or - to read the feed URL from ADMITAD_SUPERSTEP_FEED_URL');parser.add_argument('output',type=Path);args=parser.parse_args()
    os.umask(0o077);args.output.mkdir(parents=True,exist_ok=True)
    s,l,r=import_feed(fetch_private_feed() if args.xml=='-' else Path(args.xml).read_bytes())
    for name,val in [('superstep.ru.json',s),('superstep-affiliate.private.json',l),('superstep-report.json',r)]:
        (args.output/name).write_text(json.dumps(val,ensure_ascii=False,separators=(',',':')),encoding='utf-8')
    print(json.dumps({k:v for k,v in r.items() if k!='brands'},ensure_ascii=False))
if __name__=='__main__':main()
