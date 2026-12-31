"""Freeze the production inventory and create disjoint, host-exclusive mass shards."""
import collections,hashlib,json,time
from pathlib import Path
from urllib.parse import urlsplit
from v75_model import Model,REV
from visual_v6 import metadata
from catalog_v9_wave import key
OUT=Path('mass-plan')
def read(p):return json.loads(Path(p).read_text())
def write(p,x):Path(p).write_text(json.dumps(x,ensure_ascii=False,separators=(',',':')))
def host(r):return urlsplit(r['image']).hostname
def main():
 OUT.mkdir(exist_ok=True)
 inv=read('wave/inventory.json');prev=read('wave/catalog-progress.json');summary=read('wave/summary.json')
 assert inv['sourceCommit']=='9b97ba4763df4cc08e016100b6fa9e739d811e6a' and inv['sourceCommit']==prev['sourceCommit']
 modelpath=Path('prepared/v75-model.npz');model_id='v75-fast:'+REV+':'+hashlib.sha256(modelpath.read_bytes()).hexdigest()
 assert prev['model']==model_id
 rows=inv['rows'];index={r['id']:r for r in rows};assert len(index)==len(rows)
 done=[];now=time.time()
 for r in prev['records']:
  p=index.get(r['id'])
  if p and all(p[k]==r[k] for k in ('url','image','name','category')) and r['status']=='processed' and 0<=now-r['verifiedAt']<=7*86400:done.append(r)
 completed={r['id'] for r in done}
 blocked=set(summary.get('stoppedHosts',[]))
 pending=[r for r in rows if r['id'] not in completed]
 groups=collections.defaultdict(list)
 for r in pending:groups[host(r)].append(r)
 shards={}
 stock=groups.pop('stockmann.ru',[])
 for i in range(5):shards['stock-'+str(i+1)]=stock[i*2100:(i+1)*2100]
 assert sum(len(shards['stock-'+str(i+1)]) for i in range(5))==len(stock)
 shards['superstep']=groups.pop('superstep.ru',[])
 shards['snowqueen']=groups.pop('static.snowqueen.ru',[])
 shards['other-a']=[];shards['other-b']=[]
 for h,rs in sorted(groups.items(),key=lambda x:-len(x[1])):
  k=min(('other-a','other-b'),key=lambda k:len(shards[k]));shards[k]+=rs
 allocated=[r['id'] for a in shards.values() for r in a]
 assert len(allocated)==len(set(allocated))==len(pending) and set(allocated)=={r['id'] for r in pending}
 owner=collections.defaultdict(set)
 for shard,rs in shards.items():
  for r in rs:owner[host(r)].add(shard if not shard.startswith('stock-') else 'stock-chain')
 assert all(len(s)==1 for s in owner.values()),owner
 model=Model(modelpath);cached={}
 for filename in ['fresh/predictions.jsonl','previous/predictions.jsonl']:
  for line in Path(filename).read_text().splitlines():
   r=json.loads(line)
   if r.get('status')!='processed' or not r.get('sha256') or not r.get('views'):continue
   try:
    v=r['views'][0];r['views']=[{'full_fit':v['full_fit'],'full_vector':v['full_vector']}]
    r['declared']=metadata(r['name']);q=model.predict(r,REV)
    cached[key(r,model_id)]={'scores':q['scores'],'risk':q['risk']}
   except (ValueError,KeyError,IndexError,TypeError):continue
 for r in done:cached[key(r,model_id)]={'scores':r['scores'],'risk':r['risk']}
 write(OUT/'cache.json',[[list(k),v] for k,v in cached.items()])
 write(OUT/'inventory.json',inv);write(OUT/'verified.json',done)
 plan={'schema':1,'sourceCommit':inv['sourceCommit'],'model':model_id,'initialBlockedHosts':sorted(blocked),'verified':len(done),'total':len(rows),'shards':{k:len(v) for k,v in shards.items()},'releaseAllowed':False}
 write(OUT/'plan.json',plan)
 for k,rs in shards.items():write(OUT/(k+'.json'),rs)
 print('V9_MASS_PLAN',json.dumps(plan),flush=True)
if __name__=='__main__':main()
