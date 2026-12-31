"""Zero-shot research only: footwear, garment-role mismatch, visible decoration.
These predictions are not independent labels, and must not be used by production.
"""
import json,os,math,time,collections
from pathlib import Path
from urllib.parse import urlsplit
import numpy as np
import requests
from visual_pilot import fetch_image
from catalog_v9_wave import Fast
ROOT=Path('v91-pilot');photos=ROOT/'photos';photos.mkdir(exist_ok=True)
groups={
 'role':{
 'bottom':'a product photo primarily displaying mens trousers or jeans, waist to ankles',
 'top':'a product photo primarily displaying a mens T shirt, polo shirt or lightweight shirt',
 'layer':'a product photo primarily displaying a mens sweater, cardigan or sweatshirt',
 'outer':'a product photo primarily displaying a mens coat or outerwear jacket',
 'shoe':'a product photo primarily displaying mens shoes or boots',
 'ambiguous':'a full outfit on a person, with several different garments equally prominent'},
 'shoe_type':{'boot':'mens ankle boots or winter boots','sneaker':'mens athletic or casual sneakers','loafer':'mens loafers or moccasins','laceup':'mens formal lace up derby or oxford shoes','sandal':'mens open sandals','other':'another type of footwear'},
 'shoe_volume':{'compact':'mens shoes with a slim low profile and thin sole','regular':'mens shoes with a balanced medium thickness sole','chunky':'mens shoes with a chunky bulky thick sole and massive silhouette'},
 'decor':{'plain':'a mens garment with plain solid fabric and no conspicuous graphic or lettering','small':'a mens garment with a small discreet embroidered logo','large':'a mens garment with a prominent large graphic, big lettering, or repeated logo pattern'}
}
class Probe(Fast):
 def __init__(self):
  super().__init__();self.prompt_sets={}
 def classify(self,im,shoe):
  import torch
  keys=['role','shoe_type','shoe_volume'] if shoe else ['role','decor']
  if shoe not in self.prompt_sets:
   prompts=[v for k in keys for v in groups[k].values()]
   self.prompt_sets[shoe]=self.sp.tokenizer(prompts,padding='max_length',max_length=64,truncation=True,return_token_type_ids=False,return_tensors='pt')
  with torch.inference_mode():
   pix=self.sp.image_processor(images=[im],return_tensors='pt')
   logits=self.sig(**dict(self.prompt_sets[shoe]),**dict(pix)).logits_per_image[0].cpu().numpy()
  if not np.isfinite(logits).all():raise ValueError('bad logits')
  result={};i=0
  for k in keys:
   labels=list(groups[k]);z=logits[i:i+len(labels)];z=np.exp(z-z.max());z=z/z.sum();order=np.argsort(-z);i+=len(labels)
   result[k]={'candidate':labels[int(order[0])],'relativeScore':round(float(z[order[0]]),4),'gap':round(float(z[order[0]]-z[order[1]]),4),'scores':dict(zip(labels,[round(float(x),4) for x in z]))}
  return result
rows=json.loads((ROOT/'plan.json').read_text());model=None;blocked=set();results=[];cache={}
def checkpoint():
 (ROOT/'predictions.json').write_text(json.dumps(results,ensure_ascii=False))
for i,p in enumerate(rows):
 h=urlsplit(p['image']).hostname;r={**p}
 if h in blocked:r['status']='host_stopped'
 else:
  try:
   im,digest=fetch_image(p['image']);r['sha256']=digest;k=(digest,p['category']=='shoe')
   if k not in cache:
    if model is None:model=Probe()
    cache[k]=model.classify(im,k[1])
   r.update(status='processed',prediction=cache[k]);im.thumbnail((320,400));im.save(photos/(p['id']+'.jpg'),quality=85)
  except (requests.RequestException,ValueError,OSError) as exc:
   msg=str(exc);kind=msg if msg.startswith('HTTP ') else type(exc).__name__
   if isinstance(exc,requests.exceptions.SSLError) or kind in ('HTTP 401','HTTP 403','HTTP 429'):blocked.add(h)
   r.update(status='error',error=kind)
  time.sleep(.25)
 results.append(r)
 if (i+1)%25==0:checkpoint();print('V91_PILOT_PROGRESS',i+1,len(rows),flush=True)
checkpoint()
summary={'planned':len(rows),'processed':sum(r['status']=='processed' for r in results),'status':dict(collections.Counter(r['status'] for r in results)),'model':'siglip2 frozen zero-shot','humanLabels':0,'releaseAllowed':False,'productionWrite':False,'paidApiCalls':0}
(ROOT/'summary.json').write_text(json.dumps(summary));print('V91_PILOT_SUMMARY',json.dumps(summary),flush=True)
# Blind manual-review sheet deliberately contains no predicted labels.
import csv,html
with (ROOT/'labels.csv').open('w',newline='') as f:
 w=csv.writer(f);w.writerow(['id','role','shoe_type','shoe_volume','decor','ambiguous']);w.writerows([[r['id'],'','','','',''] for r in results if r['status']=='processed'])
(ROOT/'review.html').write_text('<!doctype html><meta charset="utf-8"><title>P:CLO V9.1 — слепая разметка</title><style>body{font:16px system-ui}main{display:grid;grid-template-columns:repeat(auto-fill,minmax(170px,1fr));gap:10px}img{width:100%;height:220px;object-fit:contain}small{word-break:break-all}</style><main>'+''.join('<article><img src="photos/'+r['id']+'.jpg"><small>'+r['id']+'</small></article>' for r in results if r['status']=='processed')+'</main>')
