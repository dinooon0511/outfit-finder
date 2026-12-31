"""P:CLO research-only visual pilot. No paid inference API, no production writes."""
import argparse, base64, collections, hashlib, io, json, os, random, re, time
from pathlib import Path
from urllib.parse import urlsplit
BLOOM="EgFGNyEmCIQRukLQDRHUfpACQYkxwIcKqFVwlEoqF6EOxWgbCc9jhaesGgjuiJC3Us/KYBvBS0AEUFQLICACCQICVMDAaGplGK84iRwDZoOBX0WCwKIQSNPSAlBYWCkEKlRQtLYG47FodIgCFM85V6DJKGBixRUagbmgf5YHJVCiEL5uCBfCOjgp4E4PG6mme/DU74kNEVFA7hbXXNHHADhREY4XDwqAyF0GMY0ohUAL6EIggxlUvQAqISIpKUSqrSHipPYghgGdM3gjCIDfeEBpopbAARN0yCF8UCqAoJA+mO9KA4TMCHMBMw1TFiIDVkI8E9AowV1BSbcgAUMPJF+heYU0HBegBKMR0nAPYQUBwcgQmMowyY8cWRAcEmfsKMKU4j4MBNJCEgEap56cGFBCAWXiUoliAC57gMM7AA8xAIXoYMqPACzcxh7tBjRYEGhNpikOHq5WOKseoQj44W0zWj1+3ABQFBkpmba0WwItYjwASFCjhqpxAqFyFMDFwDyRBCBibDLsHBAKRSqBcIbQIIhdWmGASUSMhBhoDWMbtZmAguOGwAMgEPFaI23CudPJCfaPLTMTQCFgVAqFnMPEHCk0grME42FSUnqBSrVOKuVGTULDB9zT4iggdYhqzFEG1CYuGJgcklZgnVAKCEiAU0TNAQuAQoppANwY0wB6zqF0Anmo5KM6HQmEghIZBRkQwtgsLCFOCSWyI2puBUSJtEFABPVTbDRxoBNMUMgBRI0hkMC3BFF1UTAmKQ86g6hXeTZQVcyaQFNRwcAxEGDQIW2HAFG+VMctSScIaWkCGZHEGAUNogwBAlxBuBMFxAykE0AYQQCJLKgq6IcFmd6MSJED7wwSKRvjltuQ1MxMtj2lxVBIcwiUSTEzc1oydwOoLfjEg0CfwMaDiMAmxIQAdE+gTcjDMoAHoMgDKtwolBOQqKQljRxs5YlQ5ti0A6L4uoNmJYKaEL0ce5AEBOAI5J5YnQIiggBHprRBBE5U16a6VA7rAPwQwEwQIJDiBWxUGKFzctKgspBIEXFlHl4YKqCXBOKQmR+ccAdAcaQbgyzuH0yUBE0gC/9QsGMGoAfSsBcVWPhcWGyM1QbkMqGHmgCCbhWwwcJRJFNedAHlOQEA4SH0wJTFFp46PGoWVMB0Uqgs0R4XKIge+UCVT0m7wiPYC4B+WMFpV2LCgEuMRFSN02EiQhRZIUhh2bwIDYJaFQvAlARQOQQI0Ant9ZR5CaUmAgRSfsIgg7NmGhkSKoGE+NHWWCQ5PoAA1OgtExkbYDa4rN3DKCESQYQCBCYx7MhVk0ThBwMjWDQhqKduAhJJ2lIhNoMhD5hBxmDflHcgEwEi6ygOuCCj+S2KBQ=="
QUOTAS={"bottom":200,"layer":150,"top":75,"outer":75}
STORES=("stockmann.ru","kanzler-style.ru","befree.ru","baon.ru","snowqueen.ru","www.sela.ru","zarina.ru","limestore.com","www.finn-flare.ru","www.gate31.ru")
PATTERNS={
 "outer":r"пальто|пуховик|куртк|бомбер|парка|дубл[её]н|тренч|ветровк|плащ",
 "layer":r"джемпер|свитер|кардиган|пуловер|толстовк|свитшот|худи|пиджак",
 "bottom":r"брюк|джинс|чинос|штан",
 "top":r"футболк|рубашк|поло|лонгслив|водолаз"}
def old(s):
    d=hashlib.sha256(s.encode()).digest(); a=base64.b64decode(BLOOM)
    bits=[int.from_bytes(d[i:i+2],"big")%8192 for i in (0,2,4,6)]
    return all(a[j//8] & (1<<(j%8)) for j in bits)
def category(p):
    n=p.get("name","").lower()
    if re.search(r"термобель|нательн|бельев|шорт|женск|детск",n):return None
    c=p.get("category")
    if c in QUOTAS:return c
    return next((k for k,v in PATTERNS.items() if re.search(v,n)),None)
def text_fit(name):
    t=name.lower()
    hits=set()
    for k,pat in {"close":r"\bskinny\b|\bslim(?: fit)?\b|облегающ|приталенн|узкого кроя|скинни","regular":r"прямого кроя|прямой крой|прямые (?:брюки|джинсы)|\bstraight\b|\bregular(?: fit)?\b","roomy":r"широкие (?:брюки|джинсы)|свободного кроя|свободный крой|оверсайз|\brelaxed\b|\boversize[d]?\b|\bwide.leg\b"}.items():
        if re.search(pat,t):hits.add(k)
    # straight is not itself proof of width; never treat it as a gold fit label
    return next(iter(hits)) if len(hits)==1 else None
def sample(root,seed=421,stores=STORES):
    rng=random.Random(seed); pools=collections.defaultdict(list); seen_url=set(); seen_img=set()
    for host in stores:
        for path in sorted(root.glob(host+"*.json")):
            if path.name!=host+".json" and not path.name.startswith(host+".part-"):continue
            data=json.loads(path.read_text())
            if data.get("blocked") or data.get("previewOnly"):continue
            for p in data.get("products",[]):
                c=category(p);u=p.get("url");im=p.get("image")
                if not c or not isinstance(u,str) or not isinstance(im,str) or not im.startswith("https://") or p.get("available") is False:continue
                if u in seen_url or im in seen_img or old(u) or old(im):continue
                seen_url.add(u);seen_img.add(im)
                pools[c,host].append({"store":host,"category":c,"name":p.get("name",""),"url":u,"image":im,"text_fit_proxy":text_fit(p.get("name",""))})
    selected=[]
    for c,n in QUOTAS.items():
        for h in stores:rng.shuffle(pools[c,h])
        # round-robin: prioritize relevant stores without allowing one to dominate
        order=[stores[0],stores[1],stores[0],*stores[2:]]
        count=0
        while count<n:
            before=count
            for h in order:
                if pools[c,h] and count<n:
                    selected.append(pools[c,h].pop());count+=1
            if count==before:raise ValueError(f"insufficient {c}: {count}/{n}")
    assert len(selected)==500
    return selected
def retry_sample(root):
    # Keep successful-download candidates; replace only the store whose CDN failed TLS.
    original=sample(root)
    excluded={"www.finn-flare.ru"}
    keep=[r for r in original if r["store"] not in excluded]
    used_urls={r["url"] for r in keep};used_images={r["image"] for r in keep}
    alternate=sample(root,stores=tuple(h for h in STORES if h not in excluded))
    replacements=collections.defaultdict(list)
    for r in alternate:
        if r["url"] not in used_urls and r["image"] not in used_images:
            replacements[r["category"]].append(r)
    result=[]
    for r in original:
        if r["store"] in excluded:
            replacement=replacements[r["category"]].pop()
            result.append(replacement)
        else:result.append(r)
    assert collections.Counter(r["category"] for r in result)==collections.Counter(QUOTAS)
    assert len({r["url"] for r in result})==len({r["image"] for r in result})==500
    return result
def crop_mask(rgb,mask,conf):
    import numpy as np
    import cv2
    from PIL import Image
    if mask.shape!=rgb.shape[:2] or not mask.any():return None,{"reason":"missing"}
    area=float(mask.mean())
    if not .025<area<.85:return None,{"reason":"area","area":area}
    if float(np.quantile(conf[mask],.1))<.70:return None,{"reason":"pixel_confidence"}
    n,_,stats,_=cv2.connectedComponentsWithStats(mask.astype("uint8"),8)
    if n<2 or stats[1:,cv2.CC_STAT_AREA].max()/mask.sum()<.90:return None,{"reason":"fragmented"}
    ys,xs=np.where(mask); y0,y1,x0,x1=ys.min(),ys.max()+1,xs.min(),xs.max()+1
    if min(y0,x0)==0 or y1==mask.shape[0] or x1==mask.shape[1]:return None,{"reason":"clipped"}
    if min(y1-y0,x1-x0)<25:return None,{"reason":"resolution"}
    cut=rgb[y0:y1,x0:x1].copy(); m=mask[y0:y1,x0:x1];cut[~m]=240
    return Image.fromarray(cut),{"reason":"candidate","area":area,"bbox_ratio":float((x1-x0)/(y1-y0)),"pixel_confidence_p10":float(np.quantile(conf[mask],.1))}
def leg_shape(mask):
    import numpy as np
    ys,xs=np.where(mask);m=mask[ys.min():ys.max()+1,xs.min():xs.max()+1];h,w=m.shape
    if h<60:return None
    widths=[]
    for f in (.53,.72,.90):
        v=[]
        for row in m[max(0,int(h*(f-.035))):min(h,int(h*(f+.035))+1)]:
            x=np.flatnonzero(row); r=[a for a in np.split(x,np.where(np.diff(x)>1)[0]+1) if len(a)>=3]
            if len(r)==2 and min(map(len,r))/max(map(len,r))>=.70:v.append(sum(map(len,r))/2)
        if len(v)<max(3,int(h*.035)):return None
        widths.append(float(np.median(v)))
    ratio=widths[2]/widths[1]
    return {"hem_over_knee":ratio,"hem_over_thigh":widths[2]/widths[0],"candidate":"tapered" if ratio<.83 else "flared" if ratio>1.17 else "straight" if .92<=ratio<=1.08 else "unknown","verified":False}
def fetch_image(url):
    import requests
    from PIL import Image,ImageOps
    # Public catalog URLs only; do not follow redirects or send credentials.
    import ipaddress,socket
    p=urlsplit(url)
    if p.scheme!="https" or not p.hostname or p.username or p.password or p.port not in (None,443):raise ValueError("invalid URL")
    if any(not ipaddress.ip_address(a[4][0]).is_global for a in socket.getaddrinfo(p.hostname,443,type=socket.SOCK_STREAM)):raise ValueError("nonpublic host")
    with requests.get(url,timeout=(8,15),stream=True,allow_redirects=False,headers={"User-Agent":"PCLO-visual-research/4.0","Accept":"image/*"}) as r:
        if r.status_code!=200:raise ValueError("HTTP "+str(r.status_code))
        data=bytearray()
        for b in r.iter_content(65536):
            data.extend(b)
            if len(data)>8_000_000:raise ValueError("image too large")
    im=Image.open(io.BytesIO(data));im=ImageOps.exif_transpose(im).convert("RGB");im.thumbnail((768,768))
    if min(im.size)<64:raise ValueError("image too small")
    return im,hashlib.sha256(data).hexdigest()
def predict(model,processor,images,c):
    import torch
    kind={"bottom":"trousers","top":"shirt","layer":"sweater or jacket","outer":"coat or jacket"}[c]
    prompts=[f"a photo of a slim close-fitting men's {kind}",f"a photo of a regular-fit straight-cut men's {kind}",f"a photo of a relaxed wide loose-fitting men's {kind}"]
    with torch.inference_mode():
        # SigLIP2 fixed-resolution text tower was trained with exactly 64 tokens.
        # Explicit tokenizer call avoids processor routing/default padding ambiguity.
        tokens=processor.tokenizer(prompts,padding="max_length",max_length=64,
            truncation=True,return_token_type_ids=False,return_tensors="pt")
        if tuple(tokens["input_ids"].shape)!=(3,64):
            raise ValueError("unexpected SigLIP2 text tensor shape")
        pixels=processor.image_processor(images=images,return_tensors="pt")
        logits=model(**dict(tokens),**dict(pixels)).logits_per_image
        if tuple(logits.shape)!=(len(images),3) or not torch.isfinite(logits).all():
            raise ValueError("invalid SigLIP2 logits")
        scores=logits.softmax(-1).cpu().tolist()
    return [{"candidate":("close","regular","roomy")[max(range(3),key=lambda j:s[j])],"margin":sorted(s)[-1]-sorted(s)[-2],"scores":s} for s in scores]
def preflight(model,processor):
    # Real inference (not just mocked tokenizer) before touching any catalog URLs.
    from PIL import Image
    image=Image.new("RGB",(224,224),(160,160,160))
    for c in QUOTAS:
        assert len(predict(model,processor,[image],c))==1
    assert len(predict(model,processor,[image,image],"bottom"))==2
    print("PCLO_PREFLIGHT_OK: real model, four categories, two-image batch, 64 text tokens",flush=True)
def report(rows,out,start):
    counts=collections.Counter(r["status"] for r in rows)
    per={}
    for c in QUOTAS:
        rr=[r for r in rows if r["category"]==c]
        full=[r for r in rr if r["status"]=="processed"]
        paired=[r for r in full if r.get("crop_prediction") and r.get("text_fit_proxy")]
        per[c]={"selected":len(rr),"processed":len(full),"mask_candidates":sum(bool(r.get("crop_prediction")) for r in full),"geometry_candidates":sum(bool(r.get("geometry")) for r in full),"paired_text_proxy_n":len(paired),"full_proxy_agreement":sum(r["full_prediction"]["candidate"]==r["text_fit_proxy"] for r in paired),"crop_proxy_agreement":sum(r["crop_prediction"]["candidate"]==r["text_fit_proxy"] for r in paired)}
    result={"scope":"research only; no human gold labels, no verified accuracy or modernity scores","selected":500,"attempted":len(rows),"status_counts":dict(counts),"errors_by_stage":dict(collections.Counter(r.get("stage","unknown")+":"+r.get("error_type","unknown") for r in rows if r["status"]=="error")),"categories":per,"elapsed_seconds":round(time.monotonic()-start,1),"paid_inference_calls":0,"production_write":False,"auto_exclude":False}
    (out/"summary.json").write_text(json.dumps(result,ensure_ascii=False,indent=2))
    print("PCLO_SUMMARY "+json.dumps(result,ensure_ascii=False),flush=True)
def main():
    parser=argparse.ArgumentParser();parser.add_argument("--root",default="catalogs");parser.add_argument("--out",default="visual-pilot-output");parser.add_argument("--manifest-only",action="store_true");args=parser.parse_args()
    out=Path(args.out);out.mkdir(exist_ok=True,parents=True);rows=retry_sample(Path(args.root));start=time.monotonic()
    (out/"manifest.json").write_text(json.dumps(rows,ensure_ascii=False,indent=2))
    if args.manifest_only:print("manifest: 500");return
    import numpy as np
    import torch
    from transformers import AutoProcessor,AutoModel,AutoImageProcessor,AutoModelForSemanticSegmentation
    torch.set_num_threads(min(4,os.cpu_count() or 2))
    sig="google/siglip2-base-patch16-224";seg="mattmdjaga/segformer_b2_clothes"
    model=AutoModel.from_pretrained(sig,trust_remote_code=False,use_safetensors=True).eval()
    proc=AutoProcessor.from_pretrained(sig,trust_remote_code=False)
    sm=AutoModelForSemanticSegmentation.from_pretrained(seg,trust_remote_code=False,use_safetensors=True).eval()
    sp=AutoImageProcessor.from_pretrained(seg,trust_remote_code=False)
    assert sm.config.id2label[4]=="Upper-clothes" and sm.config.id2label[6]=="Pants"
    (out/"models.json").write_text(json.dumps({"siglip":sig,"siglip_revision":getattr(model.config,"_commit_hash",None),"segformer":seg,"segformer_revision":getattr(sm.config,"_commit_hash",None),"segformer_license":"research pilot only; review license before commercial use"}))
    preflight(model,proc)
    hashes=set();done=[];consecutive_model_errors=0
    with (out/"predictions.jsonl").open("w") as stream:
        for i,r in enumerate(rows):
            result={**r,"auto_exclude":False,"status":"pending"}
            try:
                result["stage"]="download"
                im,sha=fetch_image(r["image"]);result["sha256"]=sha
                if sha in hashes:result["status"]="duplicate_bytes"
                else:
                    hashes.add(sha);rgb=np.asarray(im)
                    result["stage"]="segmentation"
                    with torch.inference_mode():
                        logits=sm(**sp(images=im,return_tensors="pt")).logits
                        logits=torch.nn.functional.interpolate(logits,size=rgb.shape[:2],mode="bilinear",align_corners=False)
                        conf,labels=logits.softmax(1).max(1)
                    mask=labels[0].numpy()==(6 if r["category"]=="bottom" else 4)
                    crop,quality=crop_mask(rgb,mask,conf[0].numpy());result["mask"]=quality
                    # Upper-clothes combines multiple layers; crops are candidates, not verified targets.
                    result["mask"]["target_verified"]=False
                    result["stage"]="classification"
                    pred=predict(model,proc,[im]+([crop] if crop else []),r["category"])
                    result["full_prediction"]=pred[0]
                    if crop:
                        result["crop_prediction"]=pred[1]
                        if r["category"]=="bottom":result["geometry"]=leg_shape(mask)
                    result["status"]="processed";result["stage"]="complete"
                    consecutive_model_errors=0
            except Exception as e:
                result["status"]="error";result["error_type"]=type(e).__name__
                if isinstance(e,ValueError) and re.fullmatch(r"HTTP \d{3}",str(e)):result["error_http"]=str(e)
                if result["stage"] in ("classification","segmentation"):
                    consecutive_model_errors+=1
                    if consecutive_model_errors<=3:
                        # Only local inference errors; do not dump download URLs or credentials.
                        print("MODEL_ERROR",result["stage"],type(e).__name__,str(e)[:400],flush=True)
            stream.write(json.dumps(result,ensure_ascii=False)+"\n");stream.flush();done.append(result)
            if consecutive_model_errors>=8:
                report(done,out,start)
                raise SystemExit("repeated inference failure; stopped early")
            if (i+1)%25==0:print(f"processed {i+1}/500 status={dict(collections.Counter(x['status'] for x in done))}",flush=True)
            time.sleep(.15)
    report(done,out,start)
    if sum(r["status"]=="processed" for r in done)<400:raise SystemExit("insufficient usable coverage (<400/500); inspect output")
if __name__=="__main__":main()
