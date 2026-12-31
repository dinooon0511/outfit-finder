"""Reuse frozen embeddings; no new model training or paid API calls."""
import json,collections,shutil
from pathlib import Path
import numpy as np
from v75_model import Model,features,REV
STORES=['stockmann.ru','kanzler-style.ru','befree.ru','www.sela.ru','limestore.com','zarina.ru','all-onlineshop.ru','humanist.clothing','mere.moscow','fablestore.ru','shuclothes.com','noconcept.ru']
out=Path('v9-input');out.mkdir(exist_ok=True);photo=out/'photos';photo.mkdir(exist_ok=True)
model=Model(Path('prepared/v75-model.npz'));records=[];seen=set();errors=[]
for source in ['fresh/predictions.jsonl','previous/predictions.jsonl']:
 for line in Path(source).read_text().splitlines():
  r=json.loads(line)
  if r.get('status')!='processed' or r.get('store') not in STORES or r['url'] in seen:continue
  # The old cohort overlaps training; use for technical stress only, not accuracy claims.
  try:
   if source.startswith('fresh'):q=r['v75']
   else:
    # Same frozen ridge and risk model as V7.5; old segmentation feature schemas may differ.
    x=features(r,'visual');h=features(r,'hybrid')
    q={'scores':np.clip(model.d['ratings_coef']@x+model.d['ratings_intercept'],0,100).tolist(),'risk':model.prob('risk',h).get('True',0.)}
   if len(q['scores'])!=3 or not np.isfinite(q['scores']).all() or not np.isfinite(q['risk']):raise ValueError('bad scores')
  except Exception as e:errors.append({'id':r['id'],'type':type(e).__name__});continue
  rec={k:r[k] for k in ['url','id','image','name','category','store','sha256']}
  rec.update(scores=q['scores'],risk=q['risk'],source='v75' if source.startswith('fresh') else 'v71_replay')
  records.append(rec);seen.add(r['url'])
for root in [Path('old-shards'),Path('fresh-shards'),Path('previous')]:
 if not root.exists():continue
 for f in root.rglob('*.jpg'):
  if not (photo/f.name).exists():shutil.copyfile(f,photo/f.name)
(out/'records.json').write_text(json.dumps(records,ensure_ascii=False))
print('V9_PREPARED',json.dumps({'records':len(records),'stores':dict(collections.Counter(r['store'] for r in records)),'photos':len(list(photo.glob('*.jpg'))),'errors':errors,'paid_api_calls':0}),flush=True)
