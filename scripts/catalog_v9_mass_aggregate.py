"""Combine immutable shard checkpoints; export compact per-store scores, never deploy."""
import collections,hashlib,json,math
from pathlib import Path
P=Path('mass-plan');OUT=Path('mass-result');OUT.mkdir(exist_ok=True)
def read(p):return json.loads(Path(p).read_text())
def write(p,x):Path(p).write_text(json.dumps(x,ensure_ascii=False,separators=(',',':')))
plan=read(P/'plan.json');inv=read(P/'inventory.json');index={r['id']:r for r in inv['rows']}
seen={};summaries=[];missing=[]
def accept(r):
 p=index.get(r['id'])
 if not p or any(r.get(k)!=p[k] for k in ('url','image','name','category','store')) or r['id'] in seen:raise ValueError('wrong or duplicate row '+r['id'])
 if r['status']=='processed':
  assert len(r['sha256'])==64 and all(c in '0123456789abcdef' for c in r['sha256'])
  assert len(r['scores'])==3 and all(math.isfinite(x) and 0<=x<=100 for x in r['scores']) and 0<=r['risk']<=1 and r['verifiedAt']>0
 seen[r['id']]=r
for r in read(P/'verified.json'):accept(r)
for name,n in plan['shards'].items():
 d=Path('shards')/('v9-mass-shard-'+name)
 if not (d/'summary.json').exists() or not (d/'records.json').exists():missing.append(name);continue
 s=read(d/'summary.json');rs=read(d/'records.json')
 assert s['sourceCommit']==plan['sourceCommit'] and s['model']==plan['model'] and s['shard']==name and s['planned']==n
 assert s['accounted']==len(rs) and len(rs)<=n
 expected={r['id'] for r in read(P/(name+'.json'))}
 assert all(r['id'] in expected for r in rs)
 for r in rs:accept(r)
 summaries.append(s)
stats=collections.defaultdict(collections.Counter);sidecars=collections.defaultdict(dict);unresolved=[]
for id,p in index.items():
 r=seen.get(id);status=r['status'] if r else 'not_processed';stats[p['store']]['eligible']+=1;stats[p['store']][status]+=1
 if status!='processed':
  unresolved.append({'id':id,'store':p['store'],'status':status,'error':(r or {}).get('error')});continue
 sidecars[p['store']][id]=[hashlib.sha256(p['image'].encode()).hexdigest()[:32],r['sha256'],p['category'],[round(x) for x in r['scores']],round(r['risk']*1000),round(r['verifiedAt'])]
folder=OUT/'sidecars';folder.mkdir(exist_ok=True)
for store,rs in sidecars.items():write(folder/(store+'.json'),{'schema':1,'model':plan['model'],'sourceCommit':plan['sourceCommit'],'releaseAllowed':False,'rows':rs})
processed=sum(len(rs) for rs in sidecars.values());coverage=processed/len(index)
report={'sourceCommit':plan['sourceCommit'],'model':plan['model'],'eligible':len(index),'processed':processed,'coverage':coverage,'accounted':len(seen),'missingShards':missing,'unresolved':len(unresolved),'stores':stats,'shards':summaries,'coverageGate':coverage>=.99 and not missing and len(seen)==len(index),'releaseAllowed':False,'paidApiCalls':0,'productionWrite':False}
write(OUT/'summary.json',report);write(OUT/'unresolved.json',unresolved)
# Resume and audit use the full identity + hash records, not photos or embeddings.
write(OUT/'catalog-progress.json',{'schema':1,'sourceCommit':plan['sourceCommit'],'model':plan['model'],'releaseAllowed':False,'records':[r for r in seen.values() if r['status']=='processed']})
print('V9_MASS_SUMMARY',json.dumps({k:v for k,v in report.items() if k not in ('stores','shards')}),flush=True)
