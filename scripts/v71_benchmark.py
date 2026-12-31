"""Paired V6/V7.1 predictions, fixed 500 cohort, blind thumbnail review."""
import argparse,collections,csv,json,time
from pathlib import Path
import numpy as np
from PIL import Image,ImageDraw
from visual_v5 import digest,garment,gallery
from visual_pilot import fetch_image
from visual_v6 import FastVision,combine,metadata,heavy_select
from v71_frozen import Candidate,REV,vec
def main():
    p=argparse.ArgumentParser();p.add_argument("--shard",type=int,required=True);a=p.parse_args()
    root=Path("prepared");out=Path("v71-result");out.mkdir(exist_ok=True);photos=out/"photos";photos.mkdir(exist_ok=True)
    rows=json.loads((root/"manifest.json").read_text())[a.shard::5];assert len(rows)==100
    prior=set(json.loads((root/"prior-hashes.json").read_text()));dev=np.load(root/"development-vectors.npy",allow_pickle=False)
    candidate=Candidate(root);vision=FastVision()
    if vision.revisions["siglip"]!=REV:raise ValueError("revision mismatch")
    assert len(vision.fit_vectors([Image.new("RGB",(224,224),"gray")],"trousers"))==1
    print("V71_PREFLIGHT_OK",a.shard,flush=True)
    start=time.monotonic();done=[];images={};seen=set();errors=collections.Counter();heavy=0
    def update(x):
        x["visual"]=combine(x["category"],x["views"]);x["hybrid"]=combine(x["category"],x["views"],x["declared"])
        x["v71"]=candidate.predict(x,REV)
    def checkpoint():
        (out/"predictions.jsonl").write_text("".join(json.dumps(r,ensure_ascii=False)+"\n" for r in done))
    # Interleave stores, one initial download each. Failures are retained, not replaced.
    for i,r in enumerate(rows):
        x={**r,"views":[],"status":"pending","declared":metadata(r["name"]),"auto_exclude":False}
        try:
            im,sha=fetch_image(r["image"]);x["sha256"]=sha
            if sha in prior or sha in seen:x["status"]="duplicate_prior_or_shard"
            else:
                pred=vision.fit_vectors([im],garment(r))[0]
                x["views"]=[{"full_fit":pred["fit"],"full_vector":pred["vector"],"sha256":sha}]
                if float(np.max(dev@vec(x)))>=.985:x["status"]="near_development_duplicate"
                else:
                    update(x);x["status"]="processed";seen.add(sha);images[x["id"]]=im
                    thumb=im.copy();thumb.thumbnail((320,400));thumb.save(photos/(x["id"]+".jpg"),quality=85)
        except Exception as e:
            x["status"]="error";x["error_type"]=type(e).__name__
            if isinstance(e,(ValueError,RuntimeError,AssertionError)) and not str(e).startswith("HTTP "):print("V71_ERROR",type(e).__name__,str(e)[:180],flush=True)
        done.append(x)
        if (i+1)%10==0:checkpoint();print("V71_FAST",a.shard,i+1,dict(collections.Counter(q["status"] for q in done)),flush=True)
        time.sleep(.25)
    selected=heavy_select([r for r in done if r["status"]=="processed"])
    for x in done:
        if x["id"] not in selected:continue
        heavy+=1;x["heavy_attempted"]=True
        try:
            x["views"][0].update(vision.detailed(images[x["id"]],garment(x),x["category"]))
            update(x);x["heavy_ok"]=True
        except Exception as e:x["heavy_error"]=type(e).__name__
        if heavy%5==0:checkpoint();print("V71_HEAVY",a.shard,heavy,flush=True)
    checkpoint()
    # Do not expose predictions in annotation materials. Exact-image thumbnails from same run.
    with (out/"blind-labels.csv").open("w",encoding="utf-8-sig",newline="") as f:
        w=csv.writer(f);w.writerow(["id","image_sha256","category","width","leg_shape","modernity","basic","versatility","reviewer"])
        for x in done:
            if x["status"]=="processed":w.writerow([x["id"],x["sha256"],x["category"],"","","","","",""])
    report=dict(shard=a.shard,planned=len(rows),statuses=dict(collections.Counter(r["status"] for r in done)),heavy=heavy,seconds=round(time.monotonic()-start,1),paid_api_calls=0)
    (out/"summary.json").write_text(json.dumps(report));print("V71_SHARD_SUMMARY",json.dumps(report),flush=True)
    if len(done)!=100:raise ValueError("incomplete shard")
if __name__=="__main__":main()
