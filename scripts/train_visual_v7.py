"""Train only from verified image labels. Holdout and reference bank never overlap."""
import argparse,collections,csv,json,re
from pathlib import Path
import numpy as np
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import accuracy_score,balanced_accuracy_score,confusion_matrix
from sklearn.model_selection import StratifiedGroupKFold
CLASSES=("close","regular","roomy")
def read_labels(path,rows):
    known={r["id"]:r for r in rows};votes=collections.defaultdict(dict)
    with path.open(encoding="utf-8-sig",newline="") as f:
        for a in csv.DictReader(f):
            if a["id"] not in known or a["image_sha256"]!=known[a["id"]]["sha256"]:raise ValueError("unmatched label or changed image")
            if a["width"] not in (*CLASSES,"unknown"):raise ValueError("invalid width")
            reviewer=a.get("reviewer","").strip()
            if not reviewer:raise ValueError("missing reviewer")
            if reviewer in votes[a["id"]]:raise ValueError("duplicate reviewer vote")
            votes[a["id"]][reviewer]=a["width"]
    # Require two agreeing independent reviews; disagreement is not a training target.
    return {i:next(iter(v.values())) for i,v in votes.items() if len(v)>=2 and len(set(v.values()))==1 and next(iter(v.values())) in CLASSES}
def group_keys(r):
    h=r["store"];url=r["url"].split("?")[0].rstrip("/")
    if h=="befree.ru":
        m=re.search(r"/(BF\d+)(?:/|$)",url,re.I)
        if m:return h+":"+m[1].upper()
    if h=="baon.ru":
        m=re.search(r"-(b\d{7,})(?:/|$)",url,re.I)
        if m:return h+":"+m[1].upper()
    return h+":"+url
def features(rows):
    X=np.asarray([r["views"][0]["full_vector"] for r in rows],dtype=float)
    if X.shape!=(len(rows),768) or not np.isfinite(X).all():raise ValueError("invalid embeddings")
    norms=np.linalg.norm(X,axis=1,keepdims=True)
    if np.any(norms<1e-8):raise ValueError("zero embedding")
    return X/norms
def groups(rows,X):
    parent=list(range(len(rows)));seen={}
    def root(i):
        while parent[i]!=i:parent[i]=parent[parent[i]];i=parent[i]
        return i
    def union(a,b):parent[root(b)]=root(a)
    for i,r in enumerate(rows):
        for k in (group_keys(r),r["sha256"],r["image"]):
            if k in seen:union(i,seen[k])
            else:seen[k]=i
    for a,b in zip(*np.where(np.triu(X@X.T>=.985,1))):
        if rows[a]["category"]==rows[b]["category"]:union(int(a),int(b))
    return np.array([root(i) for i in range(len(rows))])
def model(X,y):
    return LogisticRegression(C=1.,class_weight="balanced",max_iter=1000,random_state=717).fit(X,y)
def metrics(y,p):
    return {"n":len(y),"accuracy":float(accuracy_score(y,p)),"balanced_accuracy":float(balanced_accuracy_score(y,p)),"confusion":confusion_matrix(y,p,labels=CLASSES).tolist()}
def train(rows,labels,out):
    # Group across the whole cohort before splitting labeled examples.
    X=features(rows);g=groups(rows,X);idx=np.array([i for i,r in enumerate(rows) if r["id"] in labels],dtype=int)
    y=np.array([labels[rows[i]["id"]] for i in idx])
    per=collections.Counter(y)
    if len(idx)<60 or min(per.get(c,0) for c in CLASSES)<10:raise ValueError("need >=60 consensus labels and >=10 per class; no training on pseudo-labels")
    split=StratifiedGroupKFold(n_splits=4,shuffle=True,random_state=717)
    tr0,te0=next(split.split(X[idx],y,g[idx]));tr=idx[tr0];te=idx[te0]
    yt=y[tr0];ye=y[te0]
    if set(yt)!=set(CLASSES) or set(ye)!=set(CLASSES) or set(g[tr])&set(g[te]):raise ValueError("invalid grouped split")
    m=model(X[tr],yt);pred=m.predict(X[te])
    refs=[]
    for c in ("bottom","layer","top","outer"):
        for w in CLASSES:
            ii=[i for i in tr if rows[i]["category"]==c and labels[rows[i]["id"]]==w]
            if not ii:continue
            center=X[ii].mean(axis=0);center/=max(np.linalg.norm(center),1e-12);used=set()
            for i in sorted(ii,key=lambda i:float(X[i]@center),reverse=True):
                if g[i] in used:continue
                used.add(g[i]);refs.append({"id":rows[i]["id"],"index":int(i),"category":c,"width":w,"group":int(g[i]),"sha256":rows[i]["sha256"]})
                if len(used)>=5:break
    out.mkdir(parents=True,exist_ok=True)
    np.savez_compressed(out/"candidate-model.npz",coef=m.coef_,intercept=m.intercept_,classes=m.classes_,reference_vectors=X[[r["index"] for r in refs]])
    (out/"references.json").write_text(json.dumps(refs,indent=2))
    report={"scope":"development holdout only; separate 500-item independent test required","consensus":len(idx),"train":len(tr),"holdout":len(te),"model":metrics(ye,pred),"all_regular":metrics(ye,np.repeat("regular",len(ye))),"references":len(refs),"train_groups":len(set(g[tr])),"holdout_groups":len(set(g[te])),"release_allowed":False}
    (out/"metrics.json").write_text(json.dumps(report,indent=2));return report
def main():
    p=argparse.ArgumentParser();p.add_argument("--source",required=True);p.add_argument("--labels",required=True);p.add_argument("--out",default="v7-trained");a=p.parse_args()
    rows=[json.loads(l) for l in Path(a.source).read_text().splitlines() if l.strip()]
    print(json.dumps(train(rows,read_labels(Path(a.labels),rows),Path(a.out)),ensure_ascii=False))
if __name__=="__main__":main()
