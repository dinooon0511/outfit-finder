#!/usr/bin/env python3
"""Private GdeSlon import for approved P:CLO sources; logs aggregate counts only."""
import collections as C
import datetime as dt
import io, json, os, re, sys, urllib.parse as u, urllib.request as rq, xml.etree.ElementTree as ET, zipfile
from pathlib import Path
STORES={
 'SELA':('www.sela.ru','108540','SELA','eshop',{'cdn01.sela.ru'}),
 'BAON':('baon.ru','111158','BAON','catalog',{'baon.ru'}),
 'SNOW':('snowqueen.ru','115770','Снежная Королева','product',{'static.snowqueen.ru'}),
 'STOCKMANN':('stockmann.ru','112667','СТОКМАНН','product',{'stockmann.ru'}),
}
TRACK={'xf.gdeslon.ru','f.gdeslon.ru'}
TYPE_PATTERNS=[
 ('outer','outer',r'куртк|пуховик|бомбер|ветровк|парка|дубленк|дублёнк|анорак|плащ|тренч|шуб[аы]|жилет'),
 ('outer','coat',r'пальто'),
 ('layer','blazer',r'пиджак|блейзер'),
 ('layer','cardigan',r'кардиган'),
 ('layer','hoodie',r'худи|толстовк'),
 ('layer','sweatshirt',r'свитшот'),
 ('layer','sweater',r'свитер'),
 ('layer','jumper',r'джемпер|пуловер'),
 ('top','turtleneck',r'водолазк'),
 ('top','longsleeve',r'лонгслив'),
 ('top','tee',r'футболк'),
 ('top','polo',r'поло'),
 ('top','shirt',r'рубашк|сорочк'),
 ('bottom','denim',r'джинс'),
 ('bottom','jogger',r'джоггер|спортивн[а-я]* (?:брюк|штан)'),
 ('bottom','bottom',r'брюк|штан|чинос|карго'),
 ('shoe','sneaker',r'кроссовк|кед[ыаов]'),
 ('shoe','boot',r'ботинк|челси|полуботинк'),
 ('shoe','leather_shoe',r'лофер|мокасин|дерби|туфл|оксфорд|монк'),
 ('shoe','sandal',r'сандал'),
]
REJECT=re.compile(r'^(?:мужск[а-я]*\s+)?(?:носк|гольф[ыов]|трус|бель[её]|майк|борцовк|пижам|халат|плавк|купаль|шорт|бермуд|шапк|шарф|перчат|вареж|сумк|рюкзак|рем[ен]|кошель|портмон|галстук|бабочк|бейсбол|кепк|панам|тапк|шлепан|сланц|чехол|комбинезон|термобель|костюм|комплект|набор|обувь для|бутс)',re.I)
SPORT=re.compile(r'для (?:бега|футбола|баскетбола|тренировок|волейбола|тенниса|плавания)|бегов[а-я]*|\b(?:running|trail running|football|soccer|basketball|training|tennis court)\b',re.I)
KIDS=re.compile(r'детск[а-я]*|подростков[а-я]*|для мальчик|для девоч|\b(?:kids?|junior|infant|toddler)\b',re.I)
def secure(url,hosts):
 try:
  p=u.urlsplit(url);return p.scheme=='https' and p.hostname in hosts and not(p.username or p.password or p.port or p.fragment)
 except (ValueError,TypeError):return False
def download(url):
 p=u.urlsplit(url)
 if not secure(url,{'export.gdeslon.ru'}) or p.query or not re.fullmatch(r'/uploads/exports/[a-f0-9]+\.xml\.zip',p.path):raise ValueError('bad export address')
 class NoRedirect(rq.HTTPRedirectHandler):
  def redirect_request(self,*a,**kw):return None
 with rq.build_opener(NoRedirect).open(url,timeout=100) as r:raw=r.read(64*1024**2+1)
 if len(raw)>64*1024**2:raise ValueError('archive limit')
 with zipfile.ZipFile(io.BytesIO(raw)) as z:
  entries=[x for x in z.infolist() if not x.is_dir() and x.filename.lower().endswith('.xml')]
  if len(entries)!=1 or entries[0].file_size>256*1024**2:raise ValueError('xml limit')
  xml=z.read(entries[0])
 if re.search(br'<!ENTITY\b',xml,re.I):raise ValueError('xml entity')
 return ET.fromstring(xml)
def category(name, hint):
 n=name.lower()
 if REJECT.search(n) or KIDS.search(n) or SPORT.search(n):return None
 # Match first product noun, not a feature later in the title.
 matches=[]
 for cat,sub,pat in TYPE_PATTERNS:
  m=re.search(r'(?<![а-яa-z])(?:'+pat+r')',n)
  if m:matches.append((m.start(),cat,sub))
 if matches:return sorted(matches,key=lambda x:x[0])[0][1:]
 # Feed category only when specific, never generic "other".
 if hint and not re.search(r'прочее|аксессуар|спорт|белье',hint,re.I):
  for cat,sub,pat in TYPE_PATTERNS:
   if re.search(r'^(?:'+pat+r')',hint,re.I):return cat,sub
 return None
def valid_link(dest,link,host,mid,prefix):
 if not secure(dest,{host}) or not secure(link,TRACK):return False
 c=u.urlsplit(dest);t=u.urlsplit(link);q=u.parse_qs(t.query)
 return (c.path.startswith('/'+prefix+'/') and len(c.path.strip('/').split('/'))>=2
  and re.fullmatch(r'/[A-Za-z0-9_-]+/[A-Za-z0-9_-]+/?',t.path)
  and all(len(q.get(k,[]))==1 and q[k][0] for k in ('mid','goto','erid','sub_id'))
  and q['mid']==[mid] and q['goto']==[dest] and q['sub_id']==['pclo'] and re.fullmatch(r'[A-Za-z0-9_-]+',q['erid'][0]))
def erid_probe(o,link,stats):
 # Only record shape and occurrence; never reveal tokens, URL values or credentials.
 t=u.urlsplit(link);q=u.parse_qs(t.query,keep_blank_values=True)
 fields=q.get('erid',[])
 stats['query_exact_present' if fields else 'query_exact_absent']+=1
 if fields:
  if len(fields)!=1:stats['query_duplicate']+=1
  elif not fields[0]:stats['query_blank']+=1
  elif re.fullmatch(r'[A-Za-z0-9_-]+',fields[0]):stats['query_valid_shape']+=1
  else:stats['query_invalid_shape']+=1
 if any(k.casefold()=='erid' and k!='erid' for k in q):stats['query_alternate_case']+=1
 found=False
 for x in o.iter():
  tag=str(x.tag).split('}')[-1].casefold()
  if tag in {'erid','er_id','ad_token','adtoken'} or (tag=='param' and x.get('name','').casefold() in {'erid','er_id','ad_token','adtoken','токен рекламы','идентификатор рекламы'}):
   if re.fullmatch(r'[A-Za-z0-9_-]+',(x.text or '').strip()):found=True
  for k,v in x.attrib.items():
   if k.casefold() in {'erid','er_id','ad_token','adtoken'} and re.fullmatch(r'[A-Za-z0-9_-]+',v):found=True
 if found:stats['separate_token_field']+=1
def direct_valid(dest,host,prefix):
 if not secure(dest,{host}):return False
 p=u.urlsplit(dest)
 return p.path.startswith('/'+prefix+'/') and len(p.path.strip('/').split('/'))>=2
def stamp(root):
 if root.tag!='yml_catalog':raise ValueError('invalid root')
 d=dt.datetime.fromisoformat(root.attrib['date']);d=d.replace(tzinfo=dt.timezone(dt.timedelta(hours=3))) if d.tzinfo is None else d
 d=d.astimezone(dt.timezone.utc)
 if not 0 <= (dt.datetime.now(dt.timezone.utc)-d).total_seconds() <= 72*3600:raise ValueError('stale export')
 return d.isoformat()
def normalize(root,store):
 host,mid,brand,prefix,imgs=STORES[store];generated=stamp(root)
 cats={x.get('id'):(x.text or '') for x in root.findall('.//categories/category')}
 rows={};links={};seen=set();reject=C.Counter();stats=C.Counter();probe=C.Counter()
 for o in root.findall('.//offer'):
  stats['offers']+=1
  p={x.get('name'):(x.text or '').strip() for x in o.findall('param')}
  g=p.get('Пол','').casefold();age=p.get('Возраст','').casefold()
  if g not in {'мужской','мужчина','мужчины'} or (store!='SELA' and age not in {'взрослый','взрослые'}):reject['non_adult_male']+=1;continue
  if store=='SELA' and re.search(r'дет|подрост|мальчик',p.get('Возраст потребителя',''),re.I):reject['non_adult_male']+=1;continue
  stats['adult_male']+=1
  name=(o.findtext('name') or ' '.join(x for x in [o.findtext('typePrefix'),o.findtext('model')] if x)).strip();color=p.get('Цвет','');hint=cats.get(o.findtext('categoryId'),'')
  c=category(name,hint)
  if not c or not name:reject['unsupported']+=1;continue
  dest=(o.findtext('destination-url-do-not-send-traffic') or '').strip();link=(o.findtext('url') or '').strip()
  if store=='SNOW':erid_probe(o,link,probe)
  verified=bool(valid_link(dest,link,host,mid,prefix))
  if not verified:
   reject['invalid_link']+=1
   try:
    cc=u.urlsplit(dest);tt=u.urlsplit(link);qq=u.parse_qs(tt.query)
    if cc.scheme!='https':reject['dest_scheme_'+('http' if cc.scheme=='http' else 'other')]+=1
    if tt.scheme!='https':reject['track_scheme_'+('http' if tt.scheme=='http' else 'other')]+=1
    if cc.fragment:reject['dest_fragment']+=1
    if cc.port:reject['dest_port']+=1
    if cc.username or cc.password:reject['dest_credentials']+=1
    if not cc.path.startswith('/'+prefix+'/'):reject['dest_prefix']+=1
    if len(cc.path.strip('/').split('/'))<2:reject['dest_path_depth']+=1
    if tt.fragment or tt.port or tt.username or tt.password:reject['track_extra']+=1
    if qq.get('goto')!=[dest]:reject['goto_mismatch']+=1
    if qq.get('mid')!=[mid]:reject['mid_mismatch']+=1
    if qq.get('sub_id')!=['pclo']:reject['sub_mismatch']+=1
    if cc.hostname!=host:reject['dest_host_mismatch']+=1
    if tt.hostname not in TRACK:reject['track_host_mismatch']+=1
    if not secure(dest,{host}):reject['dest_secure_fail']+=1
    if not secure(link,TRACK):reject['track_secure_fail']+=1
    if not re.fullmatch(r'/[A-Za-z0-9_-]+/[A-Za-z0-9_-]+/?',tt.path):reject['track_path_fail']+=1
    if not all(len(qq.get(k,[]))==1 and qq[k][0] for k in ('mid','goto','erid','sub_id')):reject['required_query_fail']+=1
    if not re.fullmatch(r'[A-Za-z0-9_-]+',qq.get('erid',[''])[0]):reject['erid_format_fail']+=1

   except ValueError:reject['malformed_url']+=1
   # Explicit owner-authorized preview: never retain unverified affiliate links.
   if store!='SNOW' or not direct_valid(dest,host,prefix):continue
   stats['preview_direct_candidates']+=1
  try:price=float(o.findtext('price'));assert 0<price<1000000
  except (TypeError,ValueError,AssertionError):reject['invalid_price']+=1;continue
  photos=list(dict.fromkeys(x for x in [o.findtext('original_picture'),*[y.text for y in o.findall('picture')]] if secure(x,imgs|{'imgng.gdeslon.ru'})))
  if not photos or not color or o.findtext('currencyId') not in {'RUB','RUR'} or o.get('available')=='false':reject['missing_fields']+=1;continue
  if p.get('Количество','').strip()=='0':reject['zero_stock']+=1;continue
  manufacturer=(o.findtext('vendor') or '').strip() if store=='STOCKMANN' else brand
  if not manufacturer or len(manufacturer)>120 or re.search(r'[:<>/\\]',manufacturer) or manufacturer in {'__proto__','constructor','prototype'}:reject['invalid_brand']+=1;continue
  sku=(o.get('article') or o.findtext('vendorCode') or p.get('Артикул') or '').strip()
  # Distinct colors kept; identical variants are represented by one exact official URL.
  k=(manufacturer.casefold(),sku.casefold(),color.casefold()) if sku else None
  if dest in rows or (k and k in seen):reject['duplicate']+=1;continue
  if k:seen.add(k)
  material=p.get('Состав') or p.get('Материал') or p.get('Верхний материал') or ''
  attr='; '.join(k+': '+p[k] for k in ('Сезон','Крой','Узор','Силуэт','Вид застежки','Застежка','Капюшон','Воротник','Тип посадки','Длина','Длина рукава','Стиль') if p.get(k))
  row=dict(name=name,url=dest,merchantHost=host,price=price,currency='RUB',image=photos[0],imageAlternatives=photos[:5],color=color,category=c[0],subtype=c[1],productCategory=hint,brand=manufacturer,manufacturer=manufacturer,source='gdeslon-yml',audienceStatus='confirmed',availabilityStatus='unconfirmed' if o.get('available')!='true' else 'confirmed',description=(o.findtext('description') or material)[:1200],material=material[:300],attributes=attr[:700],sku=sku or None)
  if o.get('available')=='true':row['available']=True
  rows[dest]=row
  if verified:links[dest]=link
 stats['candidates']=len(rows)
 stats['verified_affiliate_candidates']=len(links)
 return dict(host=host,mid=mid,name=brand,generatedAt=generated,products=list(rows.values()),links=links,report={'counts':dict(stats),'rejected':dict(reject),'erid_probe':dict(probe)})
if __name__=='__main__':
 os.umask(0o077);out=Path(sys.argv[1]);out.mkdir(parents=True,exist_ok=True)
 for store in STORES:
  try:
   root=download(os.environ.get('GDESLON_'+store+'_FEED_URL',''))
   date=root.get('date','');print(json.dumps({'store':store,'feed_date':date if re.fullmatch(r'[0-9T: +Z.\-]{8,40}',date) else '[different-format]','name_count':sum(bool(o.findtext('name')) for o in root.findall('.//offer')),'model_count':sum(bool(o.findtext('model')) for o in root.findall('.//offer'))}),flush=True)
   data=normalize(root,store)
   if not data['products']:
    print(json.dumps({'store':store,**data['report']},ensure_ascii=False),flush=True);raise ValueError('empty catalog')
   (out/(store+'.json')).write_text(json.dumps(data,ensure_ascii=False),encoding='utf-8')
   print(json.dumps({'store':store,**data['report']},ensure_ascii=False),flush=True)
  except Exception as exc:
   print(json.dumps({'store':store,'status':'kept_previous','error_type':type(exc).__name__,'reason':str(exc) if str(exc) in {'bad export address','archive limit','xml limit','xml entity','invalid root','stale export','empty catalog'} else 'unrecognized format'}),flush=True)
