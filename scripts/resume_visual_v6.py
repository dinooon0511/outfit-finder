"""Resume V6 benchmark, preserving 76 successful results and original 100 cards."""
import argparse,collections,json,random,time
from pathlib import Path
from PIL import Image
import requests
from visual_v5 import manifest,digest,BASE_PRED_HASH,MODELS,garment,style,review_files,Cache
from visual_v6 import FastVision,QUOTA,VERSION,combine,sample,summary
from visual_pilot import fetch_image
FROZEN={"manifest.json":"e3a60346cf1a7188c8abbdfab91d6180d350077a73113aa618c1ef95cd950415",
        "predictions.jsonl":"0e1a5fcf4dff94abbdd10feba95837a6b25f087165545a22bb025271441c0107",
        "models.json":"3986b6b69a692e689a3450492763b6b38b0c266a533873c248490227beec3773",
        "summary.json":"9e1bbaea19f1e09bccceada8b53a62a54be973d3f4ef899944062f599768f06b"}
NETWORK={"ConnectTimeout","ConnectionError","ReadTimeout","Timeout"}
def read_jsonl(p):return [json.loads(l) for l in p.read_bytes().splitlines() if l.strip()]
def validate(prior,base):
    for name,h in FROZEN.items():
        if digest((prior/name).read_bytes())!=h:raise ValueError("previous artifact changed: "+name)
    rows=sample(manifest(base/"manifest.json"))
    if rows!=json.loads((prior/"manifest.json").read_text()):raise ValueError("sample changed")
    old=read_jsonl(prior/"predictions.jsonl")
    if len(old)!=100 or [r["url"] for r in old]!=[r["url"] for r in rows]:raise ValueError("previous result does not match cohort")
    if sum(r["status"]=="processed" for r in old)!=76:raise ValueError("unexpected previous coverage")
    if any(r["status"]!="processed" and r.get("error_type") not in NETWORK for r in old):raise ValueError("unexpected non-network failure")
    if digest((base/"predictions.jsonl").read_bytes())!=BASE_PRED_HASH:raise ValueError("baseline changed")
    return rows,old,read_jsonl(base/"predictions.jsonl")
class RetryVision(FastVision):
    # Only the fast model is needed. The 30 expensive evaluations are preserved.
    def __init__(self,revision):
        import torch
        from transformers import AutoModel,AutoProcessor
        torch.set_num_threads(4)
        self.sig=AutoModel.from_pretrained(MODELS["siglip"],revision=revision,trust_remote_code=False,use_safetensors=True).eval()
        self.sp=AutoProcessor.from_pretrained(MODELS["siglip"],revision=revision,trust_remote_code=False)
        if getattr(self.sig.config,"_commit_hash",None)!=revision:raise ValueError("SigLIP revision mismatch")
def alternative_urls(r,photo_root,catalog_root):
    candidates=[]
    p=photo_root/(r["store"]+".json")
    if p.exists():
        d=json.loads(p.read_text()).get("photos",{}).get(r["url"],{})
        if d.get("preferred"):candidates.append(d["preferred"])
        candidates.extend(d.get("gallery",[]))
    # Only URLs already present for this exact product. No URL guessing.
    p=catalog_root/(r["store"]+".json")
    if p.exists():
        for d in json.loads(p.read_text()).get("products",[]):
            if d.get("url")!=r["url"]:continue
            if d.get("image"):candidates.append(d["image"])
            candidates.extend(d.get("imageAlternatives") or [])
    return list(dict.fromkeys(x for x in candidates if isinstance(x,str) and x.startswith("https://") and x!=r["image"]))[:2]
def interleave(rows,seed):
    pools=collections.defaultdict(list)
    for r in rows:pools[r["store"]].append(r)
    rng=random.Random(seed)
    for pool in pools.values():rng.shuffle(pool)
    result=[]
    while any(pools.values()):
        for host in sorted(pools):
            if pools[host]:result.append(pools[host].pop())
    return result
def eligible(r):
    return r["status"]!="processed" and not r.get("terminal_http_or_tls")
def apply(r,pred,sha,source):
    r["views"]=[{"full_fit":pred["fit"],"full_vector":pred["vector"],"sha256":sha}]
    r["sha256"]=sha;r["visual"]=combine(r["category"],r["views"])
    r["hybrid"]=combine(r["category"],r["views"],r.get("declared"))
    r["fast_visual"]=r["visual"].copy();r["v5_strict"]={"width":"unknown"}
    r["style"]=style(r,r["hybrid"],r["views"]) if r["hybrid"]["confidence"]=="supported_candidate" else {"silhouette":None,"modernity":None,"basic":None,"versatility":None,"auto_exclude":False}
    r["status"]="processed";r["recovery_source"]=source
    r["original_error_type"]=r.pop("error_type",None)
def main():
    p=argparse.ArgumentParser();p.add_argument("--baseline",default="baseline");p.add_argument("--previous",default="previous");p.add_argument("--out",default="v6-retry-output");a=p.parse_args()
    base=Path(a.baseline);prior=Path(a.previous);out=Path(a.out);out.mkdir(parents=True,exist_ok=True)
    rows,done,old=validate(prior,base);start=time.monotonic()
    previous_summary=json.loads((prior/"summary.json").read_text())
    models=json.loads((prior/"models.json").read_text())
    (out/"models.json").write_text(json.dumps(models))
    (out/"manifest.json").write_bytes((prior/"manifest.json").read_bytes())
    review_files(rows,out)
    vision=RetryVision(models["revisions"]["siglip"])
    assert len(vision.fit_vectors([Image.new("RGB",(224,224),"gray")],"trousers"))==1
    print("V6_RETRY_PREFLIGHT_OK",flush=True)
    cache=Cache(out/"recovery-cache.sqlite");attempts=collections.Counter();errors=collections.Counter();hits=0
    original_success={r["url"]:json.dumps(r,sort_keys=True) for r in done if r["status"]=="processed"}
    def checkpoint():
        (out/"predictions.jsonl").write_text("".join(json.dumps(r,ensure_ascii=False)+"\n" for r in done))
    def attempt(r,url,source):
        nonlocal hits
        attempts[source]+=1
        try:
            im,sha=fetch_image(url)
        except Exception as e:
            name=type(e).__name__
            if isinstance(e,ValueError) and str(e).startswith("HTTP "):name=str(e)
            errors[r["store"]+":"+name]+=1
            r["retry_last_error"]=name
            # Respect access denials, rate limiting, and TLS failures; don't retry them.
            if isinstance(e,requests.exceptions.SSLError) or name in ("HTTP 401","HTTP 403","HTTP 429"):
                r["terminal_http_or_tls"]=True
            return
        kind=garment(r);key=digest(json.dumps([VERSION,models["revisions"],sha,kind,r["category"],"fast"],sort_keys=True).encode())
        pred=cache.get(key)
        if pred is None:pred=vision.fit_vectors([im],kind)[0];cache.put(key,pred)
        else:hits+=1
        apply(r,pred,sha,source)
    # Spread requests across stores; separate attempts in time. No proxies, no TLS bypass.
    checkpoint()
    for rnd in range(2):
        pending=interleave([r for r in done if eligible(r)],606+rnd)
        for r in pending:
            attempt(r,r["image"],"primary")
            checkpoint()
            time.sleep(.5)
        print("V6_RETRY_ROUND",rnd+1,dict(collections.Counter(r["status"] for r in done)),flush=True)
    for r in interleave([r for r in done if eligible(r)],608):
        for url in alternative_urls(r,Path("catalog-photo-preferences"),Path("catalogs")):
            attempt(r,url,"alternate")
            checkpoint()
            if not eligible(r):break
            time.sleep(.5)
    assert all(json.dumps(r,sort_keys=True)==original_success[r["url"]] for r in done if r["url"] in original_success)
    assert sum(bool(r.get("heavy_attempted")) for r in done)==30
    elapsed=time.monotonic()-start
    combined=summary(done,old,start,previous_summary["fast_stage_seconds"]+elapsed,previous_summary["heavy_stage_seconds"],previous_summary["heavy_model_calls"],previous_summary["alternate_model_calls"],hits)
    combined["retry_seconds"]=round(elapsed,1)
    combined["seconds"]=round(previous_summary["seconds"]+elapsed,1)
    combined["previous_processed"]=76
    combined["recovered"]=dict(collections.Counter(r["recovery_source"] for r in done if r.get("recovery_source")))
    combined["retry_attempts"]=dict(attempts);combined["retry_errors"]=dict(errors)
    combined["unresolved_by_store"]=dict(collections.Counter(r["store"] for r in done if r["status"]!="processed"))
    combined["coverage_gate"]=combined["categories"]["all"]["processed"]>=90
    combined["primary_recovery_only_paired"]=True
    checkpoint();(out/"summary.json").write_text(json.dumps(combined,ensure_ascii=False,indent=2))
    print("V6_RETRY_SUMMARY",json.dumps(combined,ensure_ascii=False),flush=True)
    cache.db.close()
    if not combined["coverage_gate"]:raise SystemExit("coverage below 90/100; network failures remain, not a model crash")
if __name__=="__main__":main()
