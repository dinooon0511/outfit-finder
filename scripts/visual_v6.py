"""V6 100-card research benchmark. No production writes or paid inference."""
import argparse, collections, json, math, random, re, time
from pathlib import Path
import numpy as np
from PIL import Image
from visual_v5 import (manifest, digest, BASE_PRED_HASH, Vision, CLASSES, garment, prompts,
    distribution, retry_download, Cache, gallery, geometry, crop_mask, decide as v5_decide, review_files, style)
VERSION="v6.0"
QUOTA={"bottom":40,"layer":30,"top":15,"outer":15}
HEAVY={"bottom":12,"layer":9,"top":5,"outer":4}
# Heuristic thresholds, frozen before experiment; not calibrated probabilities.
THRESHOLD={"bottom":.055,"layer":.045,"top":.045,"outer":.05}
def sample(rows):
    rng=random.Random(606)
    return [r for c,n in QUOTA.items() for r in rng.sample([r for r in rows if r["category"]==c],n)]
def metadata(name):
    t=name.lower()
    # Width and leg shape are independent; straight and tapered are not width labels.
    patterns={"close":r"\bslim(?: fit)?\b|\bskinny\b|скинни|облегающ|приталенн|узкого кроя",
              "regular":r"\bregular(?: fit)?\b|стандартной посадки|обычной посадки",
              "roomy":r"\brelaxed\b|\boversize[d]?\b|\bwide.leg\b|свободного кроя|свободный крой|оверсайз|широкие (?:брюки|джинсы)"}
    found=[k for k,p in patterns.items() if re.search(p,t)]
    return found[0] if len(found)==1 else None
def weights(p):
    # Prompt disagreement is a soft penalty, not a hard veto.
    return (.65 if not p.get("prompt_agreement") else 1.0)*(.70+.30*min(1,p["margin"]/.20))
def combine(category,views,declared=None):
    terms=[]
    if views:
        if views[0].get("full_fit"):terms.append(("full",views[0]["full_fit"],.15))
        if views[0].get("crop_fit"):terms.append(("crop",views[0]["crop_fit"],.40))
    if len(views)>1:
        p=views[1].get("crop_fit") or views[1].get("full_fit")
        if p:terms.append(("alternate",p,.05))
    probs=[];ws=[];sources=[]
    for src,p,w in terms:
        a=np.asarray(p["scores"],dtype=float)
        if a.shape!=(3,) or not np.isfinite(a).all() or a.sum()<=0:continue
        probs.append(a/a.sum());ws.append(w*weights(p));sources.append(src)
    if declared in CLASSES:
        a=np.full(3,.10);a[CLASSES.index(declared)]=.80
        probs.append(a);ws.append(.25);sources.append("manufacturer_title")
    shape_candidates=[v["geometry"]["shape"] for v in views if v.get("geometry") and v["geometry"]["shape"]!="unknown"]
    shape=shape_candidates[0] if shape_candidates and len(set(shape_candidates))==1 else "unknown"
    # Geometry is retained as shape evidence, never confused with width.
    if not probs:return {"width":"unknown","candidate":"unknown","confidence":"unknown","margin":0,"shape":shape,"sources":[],"auto_exclude":False}
    p=np.average(probs,axis=0,weights=ws);order=np.argsort(p);best=CLASSES[int(order[-1])]
    margin=float(p[order[-1]]-p[order[-2]])
    strong=[q["candidate"] for _,q,_ in terms if q["margin"]>=.18 and q.get("prompt_agreement")]
    if declared:strong.append(declared)
    conflict=len(set(strong))>1
    # Distinguish provisional classifications from supporting evidence.
    accepted=margin>=THRESHOLD[category] and not conflict
    supported=accepted and margin>=.12 and len(sources)>=2 and len(set(strong))==1 and bool(strong)
    return {"width":best if accepted else "unknown","candidate":best,"confidence":"supported_candidate" if supported else "provisional" if accepted else "unknown","margin":margin,"scores":p.tolist(),"shape":shape,"sources":sources,"conflict":conflict,"auto_exclude":False}
def heavy_select(rows):
    result=set()
    for c,n in HEAVY.items():
        rr=[r for r in rows if r["category"]==c and r.get("views")]
        # Two fixed pseudo-random controls per category; rest are uncertain.
        controls=sorted(rr,key=lambda r:digest(("audit"+r["id"]).encode()))[:2]
        result.update(r["id"] for r in controls)
        candidates=[r for r in rr if r["id"] not in result]
        candidates.sort(key=lambda r:(not (r["visual"]["width"]=="unknown" or r["hybrid"]["conflict"]),r["visual"]["margin"],r["id"]))
        result.update(r["id"] for r in candidates[:max(0,n-len(controls))])
    return result
class FastVision(Vision):
    def fit_vectors(self,images,kind):
        import torch
        with torch.inference_mode():
            tok=self.sp.tokenizer(prompts(kind),padding="max_length",max_length=64,truncation=True,return_token_type_ids=False,return_tensors="pt")
            pix=self.sp.image_processor(images=images,return_tensors="pt")
            out=self.sig(**dict(tok),**dict(pix))
        logits=out.logits_per_image.cpu().numpy()
        vectors=out.image_embeds.cpu().numpy()
        assert logits.shape==(len(images),6) and vectors.shape[0]==len(images)
        return [{"fit":distribution(a),"vector":v.tolist()} for a,v in zip(logits,vectors)]
    def detailed(self,image,kind,c):
        mask,info=self.mask(image,kind);crop=None;geo=None
        if mask is not None:
            crop,q=crop_mask(np.asarray(image),mask,np.ones(mask.shape,dtype=float));info.update(q)
            if crop is not None and c=="bottom":geo=geometry(mask)
        pred=self.fit_vectors([crop],kind)[0] if crop else None
        return {"crop_fit":pred["fit"] if pred else None,"crop_vector":pred["vector"] if pred else None,"mask":info,"geometry":geo}
def summary(rows,old,start,fast_seconds,heavy_seconds,heavy_calls,alternate_calls,cache_hits):
    ref={r["url"]:r for r in old};report={}
    for c in [*QUOTA,"all"]:
        rr=[r for r in rows if c=="all" or r["category"]==c]
        done=[r for r in rr if r.get("status")=="processed"]
        paired=[r for r in done if ref.get(r["url"],{}).get("status")=="processed" and ref[r["url"]].get("sha256")==r.get("sha256")]
        proxy=[r for r in paired if ref[r["url"]].get("text_fit_proxy") in CLASSES]
        def width(r,k):return r.get(k,{}).get("width","unknown")
        def metrics(items,predict):
            predictions=[(predict(r),ref[r["url"]]["text_fit_proxy"]) for r in items]
            return {"n":len(predictions),"answered":sum(p in CLASSES for p,_ in predictions),"matches":sum(p==t for p,t in predictions)}
        v5=[r for r in paired if r.get("heavy_ok") and ref[r["url"]].get("text_fit_proxy") in CLASSES]
        report[c]={"planned":len(rr),"processed":len(done),"same_image_v4":len(paired),"heavy_attempted":sum(bool(r.get("heavy_attempted")) for r in rr),
            "visual_width":dict(collections.Counter(width(r,"visual") for r in done)),
            "hybrid_width":dict(collections.Counter(width(r,"hybrid") for r in done)),
            "hybrid_confidence":dict(collections.Counter(r["hybrid"]["confidence"] for r in done)),
            "geometry_candidates":sum(r["hybrid"]["shape"]!="unknown" for r in done),
            "v4_proxy":metrics(proxy,lambda r:(ref[r["url"]].get("crop_prediction") or ref[r["url"]].get("full_prediction") or {}).get("candidate","unknown")),
            "v6_image_only_proxy":metrics(proxy,lambda r:width(r,"visual")),
            "v5_strict_same_heavy_subset_proxy":metrics(v5,lambda r:width(r,"v5_strict")),
            "v6_same_heavy_subset_proxy":metrics(v5,lambda r:width(r,"visual")),
            "manufacturer_title_available":sum(bool(r.get("declared")) for r in done)}
    return {"scope":"Research; proxy is not human accuracy; metadata-assisted predictions NOT evaluated against metadata; no automatic exclusion.",
       "categories":report,"errors":dict(collections.Counter(r.get("error_type","unknown") for r in rows if r.get("status")!="processed")),
       "heavy_errors":dict(collections.Counter(r["heavy_error"] for r in rows if r.get("heavy_error"))),
       "seconds":round(time.monotonic()-start,1),"fast_stage_seconds":round(fast_seconds,1),"heavy_stage_seconds":round(heavy_seconds,1),"heavy_model_calls":heavy_calls,"alternate_model_calls":alternate_calls,"cache_hits":cache_hits,"paid_api_calls":0,"production_write":False,"independent_labels":0}
def main():
    p=argparse.ArgumentParser();p.add_argument("--baseline",default="baseline");p.add_argument("--out",default="v6-output");p.add_argument("--cache",default="v6-cache.sqlite");a=p.parse_args()
    base=Path(a.baseline);out=Path(a.out);out.mkdir(parents=True,exist_ok=True)
    rows=sample(manifest(base/"manifest.json"))
    assert collections.Counter(r["category"] for r in rows)==collections.Counter(QUOTA)
    assert len({r["url"] for r in rows})==100
    raw=(base/"predictions.jsonl").read_bytes()
    if digest(raw)!=BASE_PRED_HASH:raise ValueError("V4 predictions changed")
    old=[json.loads(l) for l in raw.splitlines() if l.strip()]
    review_files(rows,out);(out/"manifest.json").write_text(json.dumps(rows,ensure_ascii=False,indent=2))
    vision=FastVision();cache=Cache(a.cache)
    (out/"models.json").write_text(json.dumps({"revisions":vision.revisions,"version":VERSION}))
    # Test real model and vector interface before downloading products.
    test=Image.new("RGB",(224,224),"gray")
    assert len(vision.fit_vectors([test,test],"trousers"))==2
    print("V6_PREFLIGHT_OK",flush=True)
    start=time.monotonic();done=[];images={};hits=0;heavy_calls=0;alternate_calls=0
    def cached(im,sha,kind,c,stage):
        nonlocal hits
        key=digest(json.dumps([VERSION,vision.revisions,sha,kind,c,stage],sort_keys=True).encode())
        val=cache.get(key)
        if val is not None:hits+=1;return val
        val=vision.fit_vectors([im],kind)[0] if stage=="fast" else vision.detailed(im,kind,c)
        cache.put(key,val);return val
    def checkpoint():
        (out/"predictions.jsonl").write_text("".join(json.dumps(r,ensure_ascii=False)+"\n" for r in done))
    def update(r):
        r["visual"]=combine(r["category"],r["views"])
        r["hybrid"]=combine(r["category"],r["views"],r["declared"])
        r["v5_strict"]=v5_decide(r["views"]) if r.get("heavy_ok") else {"width":"unknown"}
        r["style"]=style(r,r["hybrid"],r["views"]) if r["hybrid"]["confidence"]=="supported_candidate" else {"silhouette":None,"modernity":None,"basic":None,"versatility":None,"auto_exclude":False}
    fail=0
    for i,r in enumerate(rows):
        x={**r,"id":digest(r["url"].encode())[:20],"views":[],"status":"pending","declared":metadata(r["name"]),"auto_exclude":False}
        try:
            im,sha=retry_download(r["image"]);x["sha256"]=sha;images[x["id"]]=im
            fit=cached(im,sha,garment(r),r["category"],"fast")
            x["views"]=[{"full_fit":fit["fit"],"full_vector":fit["vector"],"sha256":sha}]
            update(x);x["fast_visual"]=x["visual"].copy();x["status"]="processed";fail=0
        except Exception as e:
            x["status"]="error";x["error_type"]=type(e).__name__
            if not isinstance(e,OSError):
                fail+=1
                if fail<=3:print("V6_FAST_ERROR",type(e).__name__,str(e)[:250] if isinstance(e,(ValueError,RuntimeError,AssertionError)) else "",flush=True)
        done.append(x)
        if (i+1)%10==0:checkpoint();print("V6_FAST",i+1,dict(collections.Counter(z["status"] for z in done)),flush=True)
        if fail>=5:checkpoint();raise SystemExit("repeated fast inference errors")
        time.sleep(.15)
    fast_seconds=time.monotonic()-start;heavy_start=time.monotonic();selected=heavy_select(done)
    assert len(selected)<=30
    for x in done:
        if x["id"] not in selected:continue
        x["heavy_attempted"]=True;heavy_calls+=1
        try:
            x["views"][0].update(cached(images[x["id"]],x["sha256"],garment(x),x["category"],"heavy"))
            x["heavy_ok"]=True;update(x)
            if (x["hybrid"]["width"]=="unknown" or x["visual"]["width"]=="unknown") and alternate_calls<8:
                for url in gallery(Path("catalog-photo-preferences"),x):
                    alternate_calls+=1
                    try:
                        im,sha=retry_download(url)
                        if sha==x["sha256"]:continue
                        pred=cached(im,sha,garment(x),x["category"],"fast")
                        # Additional view is fast-only; no extra heavy model calls.
                        x["views"].append({"full_fit":pred["fit"],"full_vector":pred["vector"],"sha256":sha})
                        update(x)
                    except Exception as e:x["secondary_error"]=type(e).__name__
        except Exception as e:
            x["heavy_error"]=type(e).__name__
            if isinstance(e,(ValueError,RuntimeError,AssertionError)):print("V6_HEAVY_ERROR",type(e).__name__,str(e)[:250],flush=True)
        if heavy_calls%5==0:checkpoint();print("V6_HEAVY",heavy_calls,"of",len(selected),flush=True)
    checkpoint();heavy_seconds=time.monotonic()-heavy_start
    result=summary(done,old,start,fast_seconds,heavy_seconds,heavy_calls,alternate_calls,hits)
    (out/"summary.json").write_text(json.dumps(result,ensure_ascii=False,indent=2))
    print("V6_SUMMARY",json.dumps(result,ensure_ascii=False),flush=True)
    if len(done)!=100 or result["categories"]["all"]["processed"]<90:raise SystemExit("insufficient coverage")
if __name__=="__main__":main()
