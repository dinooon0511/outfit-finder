"""Frozen V7.1 reconstruction, no refitting on benchmark data."""
import json,re
from pathlib import Path
import numpy as np
from visual_v5 import digest
CLASSES=["close","regular","roomy"];CATS=["bottom","layer","top","outer"];SCORES=["modernity","basic","versatility"]
REV="75de2d55ec2d0b4efc50b3e9ad70dba96a7b2fa2"
def vec(r):
    x=np.asarray(r["views"][0]["full_vector"],float)
    if x.shape!=(768,) or not np.isfinite(x).all() or np.linalg.norm(x)<1e-8:raise ValueError("invalid vector")
    return x/np.linalg.norm(x)
def feature(r,x):return np.r_[x,np.eye(4)[CATS.index(r["category"])]*.2]
def top2(p):
    a=sorted(p,key=p.get,reverse=True);return a[0],p[a[0]],p[a[0]]-p[a[1]] if len(a)>1 else 0
def route(r,p,ref):
    cat=r["category"];old=r.get("hybrid",{});v6=old.get("width","unknown");v7,prob,margin=top2(p)
    w=v6;src="v6_category";state=old.get("confidence","unknown")
    if old.get("conflict"):return dict(width="unknown",source="conflicting_visual_metadata",confidence="unknown",v6=v6,v7=v7,auto_exclude=False)
    if cat=="layer":
        w=v7;src="v7_category";state="provisional"
        if v6==v7:state="method_agreement"
        elif old.get("confidence")=="supported_candidate" and margin<.12:w="unknown";src="method_conflict";state="unknown"
    elif v6=="unknown" and ref and ref["width"]==v7 and prob>=.44 and margin>=.10 and ref["gap"]>=.015 and ref["similarity"]>=.65:
        w=v7;src="v7_reference_fallback";state="provisional"
    elif v6 in CLASSES and v6==v7:state="method_agreement"
    if w not in CLASSES:state="unknown"
    return dict(width=w,source=src,confidence=state,v6=v6,v7=v7,v7_margin=margin,reference=ref,auto_exclude=False)
def shape_predict(r,p):
    if r["category"]!="bottom":return {"shape":"na","source":"not_applicable"}
    g=[v["geometry"]["shape"] for v in r.get("views",[]) if v.get("geometry") and v["geometry"].get("shape") in ("straight","tapered","flared")]
    geo=g[0] if g and len(set(g))==1 else None
    t=r.get("name","").lower()
    hits=[k for k,pat in {"straight":r"прям(?:ые|ого кроя|ой крой)\b|\bstraight\b","tapered":r"зауженн|\btapered\b","flared":r"расклеш|кл[её]ш|\bflared\b"}.items() if re.search(pat,t)]
    title=hits[0] if len(hits)==1 else None
    if len(set(g))>1 or (geo and title and geo!=title):return {"shape":"unknown","source":"geometry_conflict"}
    if geo:return {"shape":geo,"source":"geometry_candidate"}
    if title:return {"shape":title,"source":"manufacturer_title"}
    k,_,m=top2(p)
    return {"shape":k if m>=.12 else "unknown","source":"learned_candidate" if m>=.12 else "insufficient_evidence"}
class Candidate:
    def __init__(self,path):
        with np.load(path/"model.npz",allow_pickle=False) as d:self.d={k:d[k] for k in d.files}
        self.refs=json.loads((path/"refs.json").read_text())
    def predict(self,r,revision):
        if revision!=REV:raise ValueError("wrong embedding revision")
        d=self.d;x=vec(r);f=feature(r,x);z=d["wc"]@f+d["wi"];p=np.exp(z-z.max());p/=p.sum()
        probs=dict(zip(d["classes"].tolist(),p.tolist()));similarity={}
        for c in CLASSES:
            ii=[i for i,q in enumerate(self.refs) if q["category"]==r["category"] and q["width"]==c]
            if ii:similarity[c]=float(np.mean(sorted((d["rv"][ii]@x).tolist(),reverse=True)[:2]))
        ref=None
        if len(similarity)>=2 and sum(q["category"]==r["category"] for q in self.refs)>=3:
            k,s,g=top2(similarity);ref=dict(width=k,similarity=s,gap=g)
        pred=route(r,probs,ref);v=float((d["sc"]@x+d["si"]).item());s=1/(1+np.exp(-np.clip(v,-700,700)))
        pred["leg"]=shape_predict(r,dict(zip(d["shape_classes"].tolist(),[1-s,s])))
        pred["scores"]={k:round(float(v),2) for k,v in zip(SCORES,np.clip(d["rc"]@f+d["ri"],0,100))}
        pred.update(style_match=None,rating_confidence="uncalibrated_single_review",release_allowed=False)
        return pred
def reconstruct(source,model_info,out):
    from sklearn.linear_model import LogisticRegression,Ridge
    if digest(source.read_bytes())!="9f5a8e8c1076cf67f0c6004ea12ae359cfab5b5f81458cfa71dbe43d87c2d6e9":raise ValueError("training artifact changed")
    if json.loads(model_info.read_text())["revisions"]["siglip"]!=REV:raise ValueError("training revision changed")
    rows=[json.loads(l) for l in source.read_text().splitlines()];by={r["id"]:r for r in rows}
    root=Path(__file__).parent
    labels=[l.split("|") for l in (root/"v71-labels.txt").read_text().splitlines() if l]
    assert len(labels)==75 and len({l[0] for l in labels})==75
    known=[l for l in labels if l[1] in CLASSES]
    f=lambda l:feature(by[l[0]],vec(by[l[0]]))
    cls=lambda:LogisticRegression(C=1.,class_weight="balanced",max_iter=1500,random_state=717)
    m=cls().fit([f(l) for l in known],[l[1] for l in known])
    rr=Ridge(alpha=.15).fit([f(l) for l in labels],[[float(x) for x in l[3:]] for l in labels])
    b=[l for l in labels if by[l[0]]["category"]=="bottom" and l[2] in ("straight","tapered")]
    sm=cls().fit([vec(by[l[0]]) for l in b],[l[2] for l in b])
    labelmap={l[0]:l for l in labels};ids=(root/"v71-refs.txt").read_text().split()
    assert len(ids)==45
    refs=[dict(id=i,category=by[i]["category"],width=labelmap[i][1]) for i in ids]
    out.mkdir(parents=True,exist_ok=True)
    np.savez_compressed(out/"model.npz",wc=m.coef_,wi=m.intercept_,classes=m.classes_,rc=rr.coef_,ri=rr.intercept_,sc=sm.coef_,si=sm.intercept_,shape_classes=sm.classes_,rv=[vec(by[i]) for i in ids])
    (out/"refs.json").write_text(json.dumps(refs))
    golden=[("f1e3c8d6df94a73f8d75","roomy",[93.54,88.78,89.31],"straight"),("3729732361238bdfbbf2","regular",[59.64,82.20,71.59],"tapered"),("c8a3b13450fb66c3c7aa","roomy",[88.75,78.54,77.76],"unknown"),("0835107a408785233975","unknown",[85.67,82.52,79.50],"unknown"),("7d00d575a8d709779760","regular",[67.10,86.33,79.35],"tapered")]
    candidate=Candidate(out)
    for i,w,s,leg in golden:
        p=candidate.predict(by[i],REV)
        assert p["width"]==w and p["leg"]["shape"]==leg and np.max(np.abs(np.array(list(p["scores"].values()))-s))<=.05,("golden mismatch",i,p)
    print("V71_RECONSTRUCTION_OK 75 labels, 45 references, 5 frozen golden predictions",flush=True)
    return rows
