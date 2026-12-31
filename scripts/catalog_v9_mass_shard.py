"""Process one immutable shard with checkpoints, host stop propagation, no retries."""
import argparse,collections,hashlib,json,math,time
from pathlib import Path
from urllib.parse import urlsplit
import requests
from catalog_v9_wave import Fast,key
from visual_pilot import fetch_image
from visual_v5 import garment
from visual_v6 import metadata
from v75_model import Model,REV
PLAN=Path('mass-plan')
def read(p):return json.loads(Path(p).read_text())
def write(p,x):
 tmp=Path(str(p)+'.tmp');tmp.write_text(json.dumps(x,ensure_ascii=False,separators=(',',':')));tmp.replace(p)
def main(name,previous):
 plan=read(PLAN/'plan.json');rows=read(PLAN/(name+'.json'));assert len(rows)==plan['shards'][name]
 modelpath=Path('prepared/v75-model.npz');model_id='v75-fast:'+REV+':'+hashlib.sha256(modelpath.read_bytes()).hexdigest()
 assert plan['model']==model_id
 blocked=set(plan['initialBlockedHosts']);cached={tuple(k):v for k,v in read(PLAN/'cache.json')}
 if previous:
  p=read('prior/summary.json');assert p['sourceCommit']==plan['sourceCommit'] and p['model']==model_id and p['shard']==previous
  blocked.update(p['stoppedHosts'])
  for r in read('prior/records.json'):
   if r['status']=='processed':cached[key(r,model_id)]={'scores':r['scores'],'risk':r['risk']}
 model=Model(modelpath);vision=None;records=[];errors=collections.Counter();reuse=0;inferred=0;start=time.monotonic();fatal=None
 out=Path('mass-shard');out.mkdir(exist_ok=True)
 def checkpoint():
  write(out/'records.json',records)
  counts=collections.Counter(r['status'] for r in records)
  report={'shard':name,'sourceCommit':plan['sourceCommit'],'model':model_id,'planned':len(rows),'accounted':len(records),'processed':counts['processed'],'status':dict(counts),'reuse':reuse,'newInference':inferred,'errors':dict(errors),'stoppedHosts':sorted(blocked),'elapsedSeconds':round(time.monotonic()-start,1),'fatal':fatal,'paidApiCalls':0,'releaseAllowed':False}
  write(out/'summary.json',report);return report
 checkpoint()
 for i,p in enumerate(rows,1):
  r={**p,'status':'pending'};h=urlsplit(p['image']).hostname
  if time.monotonic()-start>190*60:
   r['status']='time_budget';fatal='time_budget'
  elif fatal:r['status']='shard_stopped'
  elif h in blocked:r['status']='host_stopped'
  else:
   try:im,digest=fetch_image(p['image']);r['sha256']=digest
   except (requests.RequestException,ValueError,OSError) as exc:
    msg=str(exc);kind=msg if msg.startswith('HTTP ') else type(exc).__name__
    if isinstance(exc,requests.exceptions.SSLError) or kind in ('HTTP 401','HTTP 403','HTTP 429'):blocked.add(h)
    r.update(status='download_error',error=kind);errors[kind]+=1
   else:
    try:
     k=key(r,model_id);hit=cached.get(k)
     if hit:q=hit;reuse+=1
     else:
      if vision is None:vision=Fast()
      view=vision.infer(im,garment(r));q=model.predict({**r,'views':[view],'declared':metadata(r['name'])},REV);inferred+=1
     scores=q['scores'];risk=q['risk']
     if len(scores)!=3 or not all(math.isfinite(x) and 0<=x<=100 for x in scores) or not math.isfinite(risk) or not 0<=risk<=1:raise ValueError('bad scores')
     r.update(status='processed',scores=[round(x,2) for x in scores],risk=round(risk,4),verifiedAt=time.time())
     cached[k]={'scores':scores,'risk':risk}
    except Exception as exc:
     # Stop inference failures rather than running thousands of failed requests.
     fatal=type(exc).__name__;r.update(status='inference_error',error=fatal);errors[fatal]+=1
   time.sleep(.25)
  records.append(r)
  if i%50==0:
   report=checkpoint();print('V9_MASS_PROGRESS',name,i,len(rows),report['processed'],report['status'],flush=True)
 report=checkpoint();print('V9_MASS_SHARD',json.dumps(report),flush=True)
 # Account for incomplete work explicitly. The final gate is separate.
if __name__=='__main__':
 p=argparse.ArgumentParser();p.add_argument('--shard',required=True);p.add_argument('--previous',default='');a=p.parse_args();main(a.shard,a.previous)
