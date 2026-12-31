"""V6 supplementary benchmark: 13 reserve cards, original 100 cohort preserved."""
import argparse,collections,json,time
from pathlib import Path
from PIL import Image
from visual_v5 import manifest,digest,BASE_PRED_HASH,garment,Cache,review_files
from visual_v6 import QUOTA,VERSION,summary
from resume_visual_v6 import RetryVision,apply,read_jsonl
from visual_pilot import fetch_image
BLOCKED_STORES={"baon.ru","befree.ru","zarina.ru"} # this supplement only
EXPECTED={"manifest.json":"e3a60346cf1a7188c8abbdfab91d6180d350077a73113aa618c1ef95cd950415",
"predictions.jsonl":"475b0004a1e22340c564ae75ec200e9c1479257ee364b6a3dcbdc4258051a60f",
"models.json":"3986b6b69a692e689a3450492763b6b38b0c266a533873c248490227beec3773",
"summary.json":"371d0a3bae709e30d9f8c4da844ddacf618e01f12c850cb1d6e91229729f9c9c"}
def plan(original,base_rows,baseline):
    need=collections.Counter(r["category"] for r in original if r["status"]!="processed")
    used={r["url"] for r in original};images={r["image"] for r in original}
    prev={r["url"]:r for r in baseline if r["status"]=="processed"}
    hashes={r.get("sha256") for r in original if r.get("sha256")}
    result={}
    for c,n in need.items():
        pools=collections.defaultdict(list);seen_sha=set(hashes);seen_image=set(images)
        candidates=sorted(base_rows,key=lambda r:digest(("supplement-v6:"+r["url"]).encode()))
        for r in candidates:
            a=prev.get(r["url"],{})
            if r["category"]!=c or r["url"] in used or r["store"] in BLOCKED_STORES or r["image"] in seen_image or not a.get("sha256") or a["sha256"] in seen_sha:continue
            seen_sha.add(a["sha256"]);seen_image.add(r["image"]);pools[r["store"]].append(r)
        ordered=[]
        while any(pools.values()):
            for host in sorted(pools,key=lambda h:digest((c+h).encode())):
                if pools[host]:ordered.append(pools[host].pop(0))
        result[c]=ordered[:2*n]
        if len(result[c])<n:raise ValueError("insufficient reserve for "+c)
    return need,result
def main():
    p=argparse.ArgumentParser();p.add_argument("--baseline",default="baseline");p.add_argument("--previous",default="previous");p.add_argument("--out",default="v6-supplement-output");a=p.parse_args()
    base=Path(a.baseline);prior=Path(a.previous);out=Path(a.out);out.mkdir(exist_ok=True,parents=True)
    for name,h in EXPECTED.items():
        if digest((prior/name).read_bytes())!=h:raise ValueError("retry artifact changed: "+name)
    rows=manifest(base/"manifest.json")
    if digest((base/"predictions.jsonl").read_bytes())!=BASE_PRED_HASH:raise ValueError("V4 baseline changed")
    old=read_jsonl(base/"predictions.jsonl");original=read_jsonl(prior/"predictions.jsonl")
    initial_manifest=json.loads((prior/"manifest.json").read_text())
    assert len(original)==100 and [r["url"] for r in original]==[r["url"] for r in initial_manifest]
    assert sum(r["status"]=="processed" for r in original)==87
    assert sum(bool(r.get("heavy_attempted")) for r in original)==30
    need,pools=plan(original,rows,old)
    assert sum(need.values())==13
    (out/"original-summary.json").write_bytes((prior/"summary.json").read_bytes())
    (out/"original-predictions.jsonl").write_bytes((prior/"predictions.jsonl").read_bytes())
    (out/"reserve-plan.json").write_text(json.dumps(pools,ensure_ascii=False,indent=2))
    print("V6_SUPPLEMENT_PLAN",json.dumps(dict(need)),flush=True)
    models=json.loads((prior/"models.json").read_text());vision=RetryVision(models["revisions"]["siglip"])
    assert len(vision.fit_vectors([Image.new("RGB",(224,224),"gray")],"trousers"))==1
    print("V6_SUPPLEMENT_PREFLIGHT_OK",flush=True)
    (out/"models.json").write_text(json.dumps(models))
    from visual_v6 import metadata
    start=time.monotonic();attempted=[];accepted=[];counts=collections.Counter();errors=collections.Counter()
    seen={r.get("sha256") for r in original if r.get("sha256")}
    def checkpoint():
        (out/"supplement-predictions.jsonl").write_text("".join(json.dumps(r,ensure_ascii=False)+"\n" for r in attempted))
    # One request per candidate, max 26. No further requests to persistently unavailable stores.
    # Select reserve cards before looking at V6 predictions; never filter by fit confidence.
    while any(pools[c] and counts[c]<need[c] for c in need):
        for c in need:
            if counts[c]>=need[c] or not pools[c]:continue
            r=pools[c].pop(0);x={**r,"id":digest(r["url"].encode())[:20],"views":[],"status":"pending","declared":metadata(r["name"]),"auto_exclude":False,"supplement":True}
            try:
                im,sha=fetch_image(r["image"])
                if sha in seen:x["status"]="duplicate_bytes"
                else:
                    pred=vision.fit_vectors([im],garment(r))[0]
                    apply(x,pred,sha,"supplement_primary")
                    seen.add(sha);counts[c]+=1;accepted.append(x)
            except Exception as e:
                x["status"]="error";x["error_type"]=type(e).__name__;errors[r["store"]+":"+type(e).__name__]+=1
                if isinstance(e,(ValueError,RuntimeError,AssertionError)) and not str(e).startswith("HTTP "):print("V6_SUPPLEMENT_ERROR",type(e).__name__,str(e)[:200],flush=True)
            attempted.append(x);checkpoint()
            print("V6_SUPPLEMENT_PROGRESS",len(attempted),len(accepted),flush=True);time.sleep(.5)
    elapsed=time.monotonic()-start
    composite=[r for r in original if r["status"]=="processed"]+accepted
    assert len({r["url"] for r in composite})==len(composite)
    totals=collections.Counter(r["category"] for r in composite)
    previous=json.loads((prior/"summary.json").read_text())
    report={"scope":"Supplementary availability-adjusted sample, NOT the original fixed cohort; excluded unavailable stores only in reserve selection. No human accuracy.",
       "original_fixed_cohort":{"planned":100,"processed":87,"coverage_gate":False,"unchanged":True},
       "supplement":{"planned":13,"attempted":len(attempted),"processed":len(accepted),"category_targets":dict(need),"category_counts":dict(counts),"excluded_stores":sorted(BLOCKED_STORES),"errors":dict(errors),"seconds":round(elapsed,1),"metrics":summary(accepted,old,start,elapsed,0,0,0,0)["categories"]},
       "availability_adjusted_composite":{"processed":len(composite),"category_counts":dict(totals),"same_original_cohort":False,"metrics":summary(composite,old,start,elapsed,0,30,previous["alternate_model_calls"],0)["categories"]},
       "new_heavy_calls":0,"paid_api_calls":0,"production_write":False,"independent_labels":0}
    (out/"summary.json").write_text(json.dumps(report,ensure_ascii=False,indent=2))
    (out/"composite-predictions.jsonl").write_text("".join(json.dumps(r,ensure_ascii=False)+"\n" for r in composite))
    review_files(composite,out)
    print("V6_SUPPLEMENT_SUMMARY",json.dumps(report,ensure_ascii=False),flush=True)
    if len(accepted)!=13 or totals!=collections.Counter(QUOTA):raise SystemExit("supplement incomplete; original cohort remains incomplete")
if __name__=="__main__":main()
