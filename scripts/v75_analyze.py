"""Analyze original catalog photos once; retain photos and evidence, no production changes."""
import argparse,collections,csv,json,time,random
from pathlib import Path
from urllib.parse import urlsplit
import requests
from PIL import Image
from visual_pilot import fetch_image
from visual_v5 import garment
from visual_v6 import FastVision,metadata,combine
from v75_model import Model,REV,CATS
def transient(e):return isinstance(e,(requests.exceptions.Timeout,requests.exceptions.ConnectionError)) and not isinstance(e,requests.exceptions.SSLError)
def run(shard):
 root=Path('prepared');out=Path('v75-shard-output');out.mkdir(exist_ok=True);photos=out/'photos';photos.mkdir(exist_ok=True)
 rows=json.loads((root/'manifest.json').read_text())[shard::5]
 model=Model(root/'v75-model.npz');vision=FastVision()
 assert vision.revisions['siglip']==REV and len(vision.fit_vectors([Image.new('RGB',(224,224),'gray')],'trousers'))==1
 print('V75_PREFLIGHT_OK',shard,len(rows),flush=True)
 done=[];images={};blocked=set();cache={};attempts=collections.Counter();errors=collections.Counter();heavy=0;cache_hits=0;start=time.monotonic()
 def save():
  (out/'predictions.jsonl').write_text(''.join(json.dumps(r,ensure_ascii=False)+'\n' for r in done))
 def process(x):
  nonlocal cache_hits
  if not x['image'].startswith('https://'):x['status']='no_valid_image';return
  host=urlsplit(x['image']).hostname
  if host in blocked:x['status']='host_stopped';return
  attempts[host]+=1
  try:im,sha=fetch_image(x['image'])
  except Exception as e:
   k=type(e).__name__
   if isinstance(e,ValueError) and str(e).startswith('HTTP '):k=str(e)
   if isinstance(e,requests.exceptions.SSLError) or k in ('HTTP 401','HTTP 403','HTTP 429'):blocked.add(host)
   x['status']='network_retry' if transient(e) else 'download_error';x['error_type']=k;errors[k]+=1;return
  x['sha256']=sha;thumb=im.copy();thumb.thumbnail((320,400));thumb.save(photos/(x['id']+'.jpg'),quality=85)
  if x['category'] not in CATS:x['status']='photo_only';return
  kind=garment(x);key=(sha,kind,'fast')
  if key not in cache:cache[key]=vision.fit_vectors([im],kind)[0]
  else:cache_hits+=1
  pred=cache[key];x['views']=[{'full_fit':pred['fit'],'full_vector':pred['vector'],'sha256':sha}];x['declared']=metadata(x['name'])
  x['hybrid']=combine(x['category'],x['views'],x['declared']);x['v75']=model.predict(x,REV);x['status']='processed';images[x['id']]=im
 for i,r in enumerate(rows):
  x={**r,'status':'pending','auto_exclude':False}
  done.append(x)
  try:process(x)
  except Exception as e:
   x['status']='inference_error';x['error_type']=type(e).__name__;print('V75_INFERENCE_ERROR',type(e).__name__,str(e)[:160],flush=True);save();raise
  if (i+1)%10==0:save();print('V75_PROGRESS',shard,i+1,dict(collections.Counter(q['status'] for q in done)),flush=True)
  time.sleep(.2)
 save()
 # One bounded retry only for transient network failures, never TLS/access denials.
 for x in [r for r in done if r['status']=='network_retry']:
  if urlsplit(x['image']).hostname in blocked:x['status']='host_stopped';continue
  time.sleep(.5);process(x);save()
 # At most 12 expensive analyses per shard. Two audit controls, then low-margin width/shape.
 ok=[r for r in done if r['status']=='processed']
 ctrl=sorted(ok,key=lambda r:r['id'])[:2]
 rest=[r for r in ok if r not in ctrl]
 rest.sort(key=lambda r:(r['v75']['width']!='unknown',r['category']!='bottom',r['v75']['shape']!='unknown',r['id']))
 for x in (ctrl+rest)[:12]:
  heavy+=1;x['heavy_attempted']=True
  try:
   key=(x['sha256'],garment(x),'heavy')
   if key not in cache:cache[key]=vision.detailed(images[x['id']],garment(x),x['category'])
   else:cache_hits+=1
   x['views'][0].update(cache[key]);x['hybrid']=combine(x['category'],x['views'],x['declared']);x['v75']=model.predict(x,REV);x['heavy_ok']=True
  except Exception as e:x['heavy_error']=type(e).__name__;print('V75_HEAVY_ERROR',type(e).__name__,str(e)[:160],flush=True)
  save()
 save()
 with (out/'blind-labels.csv').open('w',encoding='utf-8-sig',newline='') as f:
  w=csv.writer(f);w.writerow(['id','image_sha256','category','width','leg_shape','length','collar','modernity','basic','versatility','reviewer'])
  for x in done:
   if x['status']=='processed':w.writerow([x['id'],x['sha256'],x['category'],'','','','','','','',''])
 report={'shard':shard,'planned':len(rows),'status':dict(collections.Counter(r['status'] for r in done)),'heavy_calls':heavy,'heavy_errors':sum(bool(r.get('heavy_error')) for r in done),'cache_hits':cache_hits,'errors':dict(errors),'stopped_hosts':sorted(blocked),'seconds':round(time.monotonic()-start,1),'revisions':vision.revisions,'paid_api_calls':0}
 (out/'summary.json').write_text(json.dumps(report,indent=2));print('V75_SHARD_SUMMARY',json.dumps(report),flush=True)
 assert len(done)==len(rows)
if __name__=='__main__':
 p=argparse.ArgumentParser();p.add_argument('--shard',type=int,required=True);run(p.parse_args().shard)
