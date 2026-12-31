"""V7.5: frozen brand-excluded ratings, candidate width/shape heads, no new labels."""
import base64,collections,hashlib,html,json,re,struct
from pathlib import Path
import numpy as np
from sklearn.linear_model import Ridge,LogisticRegression
CATS=['bottom','layer','top','outer']; W=['unknown','close','regular','roomy']; S=['unknown','straight','tapered','flared','na']
REV='75de2d55ec2d0b4efc50b3e9ad70dba96a7b2fa2'
def vector(r):
 x=np.asarray(r['views'][0]['full_vector'],float)
 if x.shape!=(768,) or not np.isfinite(x).all() or np.linalg.norm(x)<1e-8:raise ValueError('bad embedding')
 return x/np.linalg.norm(x)
def attrs(r):
 n=html.unescape(r.get('name','')).lower()
 pats=[r'с принтом|принтован|graphic|print|логотип|logo|надпись',r'камуфляж|леопард|animal print|camouflage',r'рван|пот[её]ртост|distressed|washed',r'карго|cargo|накладн[а-я]* карман',r'полоск|клетк|striped|checkered',r'однотон|solid|basic|базов',r'оверсайз|oversize|baggy|wide.leg|широкие|свободного кроя',r'скинни|skinny|slim|узкого кроя|приталенн',r'прямого кроя|прямые|\bstraight\b',r'зауженн|\btapered\b',r'расклеш|кл[её]ш|\bflared\b',r'пижам|домашн|шорт|бель[её]',r'классическ|classic']
 return np.array([bool(re.search(p,n)) for p in pats],float)
def features(r,mode):
 x=vector(r);c=np.eye(4)[CATS.index(r['category'])]*.30
 if mode=='visual':return np.r_[x,c]
 v=r['views'][0];full=v.get('full_fit',{}).get('scores',[1/3]*3);crop=v.get('crop_fit') or {};cp=crop.get('scores',[1/3]*3)
 declared=[r.get('declared')==k for k in W[1:]]
 g=v.get('geometry') or {};shape=[g.get('shape')==k for k in ('straight','tapered','flared')]
 return np.r_[x,c,.35*np.asarray(full),.25*np.asarray(cp),.12*bool(crop),.23*np.asarray(declared),.20*attrs(r),.18*np.asarray(shape),.12*bool(g)]
def train(source,out):
 raw=source.read_bytes()
 if hashlib.sha256(raw).hexdigest()!='16a4dad6322024f1ba98057a20543d4a4321ec639e479a3bfb1f90d7dc1cb476':raise ValueError('training artifact changed')
 allrows=[json.loads(l) for l in raw.splitlines() if l];payload=base64.b64decode(Path(__file__).with_name('v75-training-labels.b64').read_text())
 assert hashlib.sha256(payload).hexdigest()=='f4f535e190ac1670617751823bac1e46f76df9de601ed142a7738061fdc0ef89'
 labels=list(struct.iter_unpack('>HBBBBB',payload));assert len(labels)==329 and len({l[0] for l in labels})==329
 rows=[allrows[l[0]] for l in labels];assert all(r['status']=='processed' and r['store'] not in ('stockmann.ru','kanzler-style.ru') for r in rows)
 y=np.array([l[1:4] for l in labels],float);x=np.array([features(r,'visual') for r in rows]);h=np.array([features(r,'hybrid') for r in rows])
 reg=Ridge(alpha=.1).fit(x,y);risk=LogisticRegression(C=10,max_iter=1500,random_state=717).fit(h,y[:,0]<=50)
 known=[i for i,l in enumerate(labels) if l[4]>0]
 width=LogisticRegression(C=3,class_weight='balanced',max_iter=1500,random_state=717).fit(x[known],[W[labels[i][4]] for i in known])
 legs=[i for i,l in enumerate(labels) if rows[i]['category']=='bottom' and l[5] in (1,2,3)]
 shape=LogisticRegression(C=3,class_weight='balanced',max_iter=1500,random_state=717).fit(x[legs],[S[labels[i][5]] for i in legs])
 out.mkdir(parents=True,exist_ok=True)
 d={'ratings_coef':reg.coef_,'ratings_intercept':reg.intercept_}
 for k,m in [('risk',risk),('width',width),('shape',shape)]:
  d[k+'_coef']=m.coef_;d[k+'_intercept']=m.intercept_;d[k+'_classes']=m.classes_
 np.savez_compressed(out/'v75-model.npz',**d)
 # Golden check: reproduce V7.4 ratings/risk on known diagnostic fixture; no fitting on target stores.
 r=next(r for r in allrows if r['id']=='c7ef191635c01758f1b7')
 pred=np.clip(reg.predict([features(r,'visual')])[0],0,100);rp=risk.predict_proba([features(r,'hybrid')])[0,1]
 assert np.max(np.abs(pred-[72.3,79.1,76.5]))<.15 and abs(rp-.402)<.008,(pred,rp)
 print('V75_FROZEN_MODEL_OK',json.dumps({'train':len(rows),'width':len(known),'shape':len(legs),'golden':pred.tolist(),'risk':rp}),flush=True)
class Model:
 def __init__(self,path):
  with np.load(path,allow_pickle=False) as z:self.d={k:z[k] for k in z.files}
 def prob(self,k,x):
  d=self.d;z=d[k+'_coef']@x+d[k+'_intercept'];cl=d[k+'_classes']
  if len(z)==1:
   p=1/(1+np.exp(-np.clip(z[0],-700,700)));p=np.array([1-p,p])
  else:
   p=np.exp(z-z.max());p/=p.sum()
  return {str(a):float(b) for a,b in zip(cl,p)}
 def predict(self,r,revision):
  if revision!=REV:raise ValueError('wrong model revision')
  x=features(r,'visual');h=features(r,'hybrid');d=self.d
  scores=np.clip(d['ratings_coef']@x+d['ratings_intercept'],0,100).tolist()
  risk=self.prob('risk',h).get('True',0.)
  width=self.prob('width',x);a=sorted(width,key=width.get,reverse=True);w=a[0] if width[a[0]]>=.65 and width[a[0]]-width[a[1]]>=.15 else 'unknown'
  if r.get('declared') in W[1:] and r['declared']!=w and w!='unknown':w='unknown'
  geom=r['views'][0].get('geometry') or {};gp=geom.get('shape','unknown')
  sp=self.prob('shape',x) if r['category']=='bottom' else {};a=sorted(sp,key=sp.get,reverse=True)
  shape=a[0] if len(a)>1 and sp[a[0]]>=.7 and sp[a[0]]-sp[a[1]]>=.2 else 'unknown'
  if gp in S[1:4]:shape=gp if shape in (gp,'unknown') else 'unknown'
  return {'scores':scores,'risk':risk,'width':w,'width_scores':width,'shape':shape,'shape_scores':sp,'confidence':'uncalibrated_candidate','auto_exclude':False}
if __name__=='__main__':train(Path('previous/predictions.jsonl'),Path('v75-prepared'))
