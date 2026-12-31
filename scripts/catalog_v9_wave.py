"""Bounded, resumable V9 catalog scoring. No model decisions or production changes."""
import argparse,collections,hashlib,json,math,os,time
from pathlib import Path
from urllib.parse import urlsplit
import numpy as np
from PIL import Image
import requests
from visual_pilot import fetch_image
from visual_v5 import prompts,distribution,garment,MODELS
from visual_v6 import metadata
from v75_model import Model,REV,features
ROOT=Path('v9-catalog')
def read(p):return json.loads(Path(p).read_text())
def write(p,x):
 tmp=Path(str(p)+'.tmp');tmp.write_text(json.dumps(x,ensure_ascii=False,separators=(',',':')));tmp.replace(p)
def key(r,model_id):
 return (r['sha256'],r['category'],r['name'],model_id)
class Fast:
 def __init__(self):
  import torch
  from transformers import AutoModel,AutoProcessor
  torch.set_num_threads(min(4,os.cpu_count() or 2))
  self.sig=AutoModel.from_pretrained(MODELS['siglip'],revision=REV,trust_remote_code=False,use_safetensors=True).eval()
  self.sp=AutoProcessor.from_pretrained(MODELS['siglip'],revision=REV,trust_remote_code=False)
  assert self.sig.config._commit_hash==REV
  self.tokens={}
 def infer(self,im,k):
  import torch
  if k not in self.tokens:self.tokens[k]=self.sp.tokenizer(prompts(k),padding='max_length',max_length=64,truncation=True,return_token_type_ids=False,return_tensors='pt')
  with torch.inference_mode():
   pix=self.sp.image_processor(images=[im],return_tensors='pt')
   out=self.sig(**dict(self.tokens[k]),**dict(pix))
  a=out.logits_per_image.cpu().numpy();v=out.image_embeds.cpu().numpy()
  assert a.shape==(1,6) and v.shape==(1,768) and np.isfinite(v).all()
  return {'full_fit':distribution(a[0]),'full_vector':v[0].tolist()}
def main(limit):
 assert 1<=limit<=600
 inv=read(ROOT/'inventory.json');source=inv['sourceCommit'];rows=inv['rows']
 modelpath=Path('prepared/v75-model.npz');model_id='v75-fast:'+REV+':'+hashlib.sha256(modelpath.read_bytes()).hexdigest()
 model=Model(modelpath);cached={};completed={};now=time.time();old=Path('resume/catalog-progress.json')
 if old.exists():
  prev=read(old)
  assert prev['sourceCommit']==source and prev['model']==model_id,'resume mismatch'
  index={r['id']:r for r in rows}
  for r in prev['records']:
   p=index.get(r['id'])
   if not p or any(r.get(k)!=p.get(k) for k in ('url','image','name','category')):continue
   if r.get('status')=='processed' and r.get('verifiedAt',0)>0 and now-r['verifiedAt']<=7*86400:
    completed[r['id']]=r;cached[key(r,model_id)]=r
 # Cached historical embeddings are used only after re-fetching and verifying actual photo bytes.
 for file in ('fresh/predictions.jsonl','previous/predictions.jsonl'):
  for line in Path(file).read_text().splitlines():
   r=json.loads(line)
   if r.get('status')!='processed' or not r.get('sha256') or not r.get('views'):continue
   try:
    v=r['views'][0];r['views']=[{'full_fit':v['full_fit'],'full_vector':v['full_vector']}]
    r['declared']=metadata(r['name']);q=model.predict(r,REV)
    cached[key(r,model_id)]={'scores':q['scores'],'risk':q['risk']}
   except (ValueError,KeyError,IndexError,TypeError):continue
 # Plan a capped wave; never let a single failed host consume the entire batch.
 todo=[r for r in rows if r['id'] not in completed][:limit]
 blocked=set();outcomes=[];vision=None;reuse=0;inferred=0;errors=collections.Counter();start=time.monotonic()
 thumbs=ROOT/'review-photos';thumbs.mkdir(exist_ok=True)
 def checkpoint():
  out={'schema':1,'sourceCommit':source,'model':model_id,'releaseAllowed':False,'records':list(completed.values()),'wave':outcomes}
  write(ROOT/'catalog-progress.json',out)
 for n,p in enumerate(todo,1):
  r={**p,'status':'pending'};host=urlsplit(p['image']).hostname
  if host in blocked:r['status']='host_stopped'
  else:
   try:
    im,digest=fetch_image(p['image']);r['sha256']=digest;cachekey=key(r,model_id);oldrow=cached.get(cachekey)
    if oldrow:
     scores=oldrow['scores'];risk=oldrow['risk'];reuse+=1
    else:
     if vision is None:vision=Fast()
     v=vision.infer(im,garment(r));x={**r,'views':[v],'declared':metadata(r['name'])};q=model.predict(x,REV);scores=q['scores'];risk=q['risk'];inferred+=1
    assert len(scores)==3 and all(math.isfinite(x) and 0<=x<=100 for x in scores) and math.isfinite(risk) and 0<=risk<=1
    r.update(status='processed',scores=[round(x,2) for x in scores],risk=round(risk,4),verifiedAt=time.time())
    completed[r['id']]=r;cached[cachekey]=r
    if n<=80:im.thumbnail((320,400));im.save(thumbs/(r['id']+'.jpg'),quality=85)
   except (requests.RequestException,ValueError,OSError) as exc:
    msg=str(exc);kind=msg if msg.startswith('HTTP ') else type(exc).__name__
    if isinstance(exc,requests.exceptions.SSLError) or kind in ('HTTP 401','HTTP 403','HTTP 429'):blocked.add(host)
    r.update(status='download_or_inference_error',error=kind);errors[kind]+=1
  outcomes.append({k:r[k] for k in ('id','store','status')})
  if n%10==0:checkpoint();print('V9_CATALOG_PROGRESS',n,len(todo),len(completed),flush=True)
  time.sleep(.25)
 checkpoint()
 stats={'planned':len(todo),'processedWave':sum(r['status']=='processed' for r in outcomes),'totalEligible':len(rows),'verifiedProcessed':len(completed),'reuse':reuse,'newInference':inferred,'errors':dict(errors),'stoppedHosts':sorted(blocked),'seconds':round(time.monotonic()-start,1),'paidApiCalls':0,'releaseAllowed':False}
 write(ROOT/'summary.json',stats);print('V9_CATALOG_WAVE',json.dumps(stats),flush=True)
 # Compact per-store export, explicit experimental mode. No embeddings or URLs of private user items.
 dest=ROOT/'sidecars';dest.mkdir(exist_ok=True)
 stores=collections.defaultdict(dict)
 for r in completed.values():
  stores[r['store']][r['id']]=[hashlib.sha256(r['image'].encode()).hexdigest()[:32],r['sha256'],r['category'],[round(x) for x in r['scores']],round(r['risk']*1000),round(r['verifiedAt'])]
 for store,data in stores.items():write(dest/(store+'.json'),{'schema':1,'model':model_id,'sourceCommit':source,'releaseAllowed':False,'rows':data})
if __name__=='__main__':
 p=argparse.ArgumentParser();p.add_argument('--limit',type=int,default=300);main(p.parse_args().limit)
