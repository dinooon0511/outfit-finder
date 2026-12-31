"""Recover only transient network failures from frozen V7.1 benchmark."""
import collections,csv,json,os,time
from pathlib import Path
import numpy as np
from PIL import Image
import requests
from visual_v5 import digest,garment
from visual_v6 import combine
from visual_pilot import fetch_image
from resume_visual_v6 import RetryVision,alternative_urls,interleave
from v71_frozen import Candidate,REV,vec
NETWORK={"ConnectTimeout","ConnectionError","ReadTimeout","Timeout"}
FROZEN="1f9ffcdfce2a3ddc9551ad4c150b6b54aa4130a656b14b116854a620ecbed5b6"
def eligible(r):
    return r.get("status")=="error" and r.get("error_type") in NETWORK
def recoverable_error(e):
    return isinstance(e,(requests.exceptions.Timeout,requests.exceptions.ConnectionError)) and not isinstance(e,requests.exceptions.SSLError)
def validate(rows,manifest):
    if len(rows)!=500 or len({r["id"] for r in rows})!=500 or len(manifest)!=500:raise ValueError("invalid cohort size")
    by={r["id"]:r for r in manifest}
    if any(r["id"] not in by or any(r[k]!=by[r["id"]][k] for k in ("category","url","image","store")) for r in rows):raise ValueError("changed cohort")
    if sum(r["status"]=="processed" for r in rows)!=418:raise ValueError("unexpected prior coverage")
    if sum(eligible(r) for r in rows)!=55:raise ValueError("unexpected retry set")
def report(rows):
    done=[r for r in rows if r["status"]=="processed"]
    assert len({r["sha256"] for r in done})==len(done)
    result={"scope":"original fixed cohort, recovery of transient failures; no expert labels or verified accuracy","planned":500,"original_processed":418,"unique_processed":len(done),"coverage":len(done)/500,"coverage_gate":len(done)>=450,"recovered":dict(collections.Counter(r["recovery_source"] for r in done if r.get("recovery_source"))),"unresolved":dict(collections.Counter(r["store"] for r in rows if r["status"]!="processed")),"statuses":dict(collections.Counter(r["status"] for r in rows)),"heavy_total":sum(bool(r.get("heavy_attempted")) for r in rows),"new_heavy_calls":0,"independent_labels":0,"paid_api_calls":0,"release_allowed":False,"production_write":False,"categories":{}}
    for c in ("bottom","layer","top","outer","all"):
        rr=[r for r in done if c=="all" or r["category"]==c]
        result["categories"][c]={"n":len(rr),"v6":dict(collections.Counter(r["hybrid"]["width"] for r in rr)),"v71":dict(collections.Counter(r["v71"]["width"] for r in rr)),"agreement":sum(r["hybrid"]["width"]==r["v71"]["width"] for r in rr),"v71_leg":dict(collections.Counter(r["v71"]["leg"]["shape"] for r in rr))}
    return result
def main():
    root=Path("prepared");out=Path("v71-recovery");out.mkdir(exist_ok=True);photos=out/"photos";photos.mkdir(exist_ok=True)
    raw=Path("previous/predictions.jsonl").read_bytes()
    if digest(raw)!=FROZEN:raise ValueError("previous benchmark changed")
    rows=[json.loads(l) for l in raw.splitlines() if l];manifest=json.loads((root/"manifest.json").read_text())
    validate(rows,manifest)
    original={r["id"]:json.dumps(r,sort_keys=True) for r in rows if r["status"]=="processed"}
    (out/"original-summary.json").write_bytes(Path("previous/summary.json").read_bytes())
    prior=set(json.loads((root/"prior-hashes.json").read_text()));dev=np.load(root/"development-vectors.npy",allow_pickle=False)
    seen={r["sha256"] for r in rows if r["status"]=="processed"}
    candidate=Candidate(root);vision=RetryVision(REV)
    assert len(vision.fit_vectors([Image.new("RGB",(224,224),"gray")],"trousers"))==1
    print("V71_RECOVERY_PREFLIGHT_OK",flush=True)
    attempts=collections.Counter();errors=collections.Counter();blocked=set();start=time.monotonic()
    def checkpoint():
        (out/"predictions.jsonl").write_text("".join(json.dumps(r,ensure_ascii=False)+"\n" for r in rows))
    def attempt(r,url,source):
        attempts[source]+=1
        try:im,sha=fetch_image(url)
        except Exception as e:
            name=type(e).__name__
            if isinstance(e,ValueError) and str(e).startswith("HTTP "):name=str(e)
            errors[r["store"]+":"+name]+=1;r["retry_last_error"]=name
            if isinstance(e,requests.exceptions.SSLError) or name in ("HTTP 401","HTTP 403","HTTP 429"):
                blocked.add(r["store"])
            return recoverable_error(e)
        if sha in prior or sha in seen:r["retry_last_error"]="duplicate_bytes";return False
        # Inference errors are real technical failures, not swallowed as network errors.
        pred=vision.fit_vectors([im],garment(r))[0]
        x={**r,"views":[{"full_fit":pred["fit"],"full_vector":pred["vector"],"sha256":sha}],"sha256":sha}
        if float(np.max(dev@vec(x)))>=.985:r["retry_last_error"]="near_development_duplicate";return False
        x["visual"]=combine(x["category"],x["views"]);x["hybrid"]=combine(x["category"],x["views"],x["declared"])
        x["v71"]=candidate.predict(x,REV);x["status"]="processed";x["recovery_source"]=source
        x["original_error_type"]=x.pop("error_type");seen.add(sha)
        thumb=im.copy();thumb.thumbnail((320,400));thumb.save(photos/(x["id"]+".jpg"),quality=85)
        r.clear();r.update(x)
        return False
    checkpoint()
    pending=interleave([r for r in rows if eligible(r)],741)
    for i,r in enumerate(pending):
        if r["store"] in blocked:continue
        again=attempt(r,r["image"],"primary")
        if again and r["store"] not in blocked:
            for url in alternative_urls(r,Path("catalog-photo-preferences"),Path("catalogs"))[:1]:
                time.sleep(.5);attempt(r,url,"alternate")
        checkpoint()
        if (i+1)%5==0:print("V71_RECOVERY",i+1,"of",len(pending),"processed",sum(q["status"]=="processed" for q in rows),flush=True)
        time.sleep(.5)
    assert all(json.dumps(r,sort_keys=True)==original[r["id"]] for r in rows if r["id"] in original)
    assert sum(bool(r.get("heavy_attempted")) for r in rows)==150
    result=report(rows);result.update(retry_seconds=round(time.monotonic()-start,1),attempts=dict(attempts),retry_errors=dict(errors),stopped_stores=sorted(blocked))
    checkpoint();(out/"summary.json").write_text(json.dumps(result,indent=2))
    with (out/"recovered-blind-labels.csv").open("w",encoding="utf-8-sig",newline="") as f:
        w=csv.writer(f);w.writerow(["id","image_sha256","category","width","leg_shape","modernity","basic","versatility","reviewer"])
        for r in rows:
            if r.get("recovery_source"):w.writerow([r["id"],r["sha256"],r["category"],"","","","","",""])
    print("V71_RECOVERY_SUMMARY",json.dumps(result),flush=True)
    if os.environ.get("GITHUB_STEP_SUMMARY"):
        with open(os.environ["GITHUB_STEP_SUMMARY"],"a") as f:
            f.write(f"## V7.1 recovery\nOriginal 418/500; now {result['unique_processed']}/500.\n\nCoverage gate: **{'PASS' if result['coverage_gate'] else 'NOT MET'}** (450/500). No independent labels; production release not authorized. 150 prior heavy analyses retained; recovered rows are fast-only.\n")
if __name__=="__main__":main()
