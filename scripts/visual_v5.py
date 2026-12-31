"""V5 research-only. Same V4 manifest, no production writes or paid API calls."""
import argparse, collections, csv, hashlib, html, json, math, os, re, sqlite3, time
from pathlib import Path
from visual_pilot import QUOTAS,fetch_image,crop_mask
VERSION="v5.0"
BASE_HASH="f1503ff11b616813c691c2222e372711ea8f6479982c70d715f74df210b223a7"
BASE_PRED_HASH="2c5ccc5fa40dd5c0fd0ae5e049b9c0443ca404d0579b1640c6386a6bd6545464"
MODELS={"siglip":"google/siglip2-base-patch16-224","detector":"IDEA-Research/grounding-dino-tiny","segmenter":"facebook/sam2.1-hiera-tiny"}
CLASSES=("close","regular","roomy")
def digest(b):return hashlib.sha256(b).hexdigest()
def manifest(path):
    b=path.read_bytes()
    if digest(b)!=BASE_HASH:raise ValueError("V4 manifest differs from frozen baseline")
    rows=json.loads(b)
    assert len(rows)==500 and collections.Counter(r["category"] for r in rows)==collections.Counter(QUOTAS)
    return rows
def garment(r):
    n=r["name"].lower()
    for pat,name in [(r"джинс","jeans"),(r"брюк|чинос|штан","trousers"),(r"футболк","t-shirt"),(r"поло","polo shirt"),(r"рубашк","shirt"),(r"свитер|джемпер|пуловер|водолаз","sweater"),(r"кардиган","cardigan"),(r"худи|толстовк","hoodie"),(r"свитшот","sweatshirt"),(r"пиджак","blazer"),(r"пальто|тренч|плащ","coat"),(r"пуховик","puffer jacket"),(r"куртк|бомбер|парка|дубл","jacket")]:
        if re.search(pat,n):return name
    return {"bottom":"trousers","top":"shirt","layer":"sweater","outer":"jacket"}[r["category"]]
def prompts(kind):
    # Equal count and grammatical structure for all classes, no "modern" or value judgments.
    return [f"a product photo of {kind} with a {fit} fit" for fit in ("slim","regular","relaxed")]+[f"a photo of {kind} cut {fit}" for fit in ("close to the body","with standard ease","with extra ease")]
def distribution(logits):
    import numpy as np
    a=np.asarray(logits,dtype=float)
    if a.shape!=(6,) or not np.isfinite(a).all():raise ValueError("bad fit logits")
    a=a.reshape(2,3);a-=a.max(axis=1,keepdims=True)
    s=np.exp(a);s/=s.sum(axis=1,keepdims=True)
    p=s.mean(axis=0);rank=np.argsort(p)
    agree=bool(np.argmax(s[0])==np.argmax(s[1]))
    return {"candidate":CLASSES[int(rank[-1])],"margin":float(p[rank[-1]]-p[rank[-2]]),"scores":p.tolist(),"prompt_agreement":agree}
def iou(a,b):
    v=max(0,min(a[2],b[2])-max(a[0],b[0]))*max(0,min(a[3],b[3])-max(a[1],b[1]))
    ar=lambda x:max(0,x[2]-x[0])*max(0,x[3]-x[1])
    return v/max(1e-9,ar(a)+ar(b)-v)
def select_box(boxes,scores,w,h):
    candidates=[]
    for b,s in zip(boxes,scores):
        b=[max(0,min(w if i%2==0 else h,float(v))) for i,v in enumerate(b)]
        if s>=.35 and .025<(b[2]-b[0])*(b[3]-b[1])/(w*h)<.95:
            candidates.append((float(s),b))
    candidates.sort(reverse=True)
    if not candidates:return None,"no_target"
    best,b=candidates[0]
    if any(best-s<.10 and iou(b,other)<.45 for s,other in candidates[1:]):return None,"ambiguous_target"
    return b,"candidate"
def geometry(mask):
    import numpy as np
    if mask.ndim!=2 or not mask.any():return None
    ys,xs=np.where(mask);h=ys.max()-ys.min()+1
    if h<80 or min(ys.min(),xs.min())==0 or ys.max()==mask.shape[0]-1 or xs.max()==mask.shape[1]-1:return None
    m=mask[ys.min():ys.max()+1,xs.min():xs.max()+1]
    stats=[]
    for fraction in (.52,.70,.90):
        observations=[]
        for row in m[int(h*(fraction-.045)):int(h*(fraction+.045))+1]:
            x=np.flatnonzero(row);runs=[a for a in np.split(x,np.where(np.diff(x)>1)[0]+1) if len(a)>=3]
            if len(runs)!=2:continue
            a,b=map(len,runs)
            if min(a,b)/max(a,b)<.70:continue
            observations.append([a,b])
        if len(observations)<max(4,int(h*.045)):return None
        stats.append(np.median(observations,axis=0))
    thigh,knee,hem=stats;ratio=hem/knee
    if abs(ratio[0]-ratio[1])>.16:return None
    r=float(ratio.mean())
    shape="tapered" if max(ratio)<.84 else "flared" if min(ratio)>1.16 else "straight" if min(ratio)>=.92 and max(ratio)<=1.08 else "unknown"
    return {"hem_knee":r,"hem_thigh":float((hem/thigh).mean()),"leg_width_height":float(thigh.mean()/h),"shape":shape,"verified":False}
def good(p):
    return p and p.get("prompt_agreement") and p["margin"]>=.20
def decide(views):
    # Never use the catalog's proxy label in this image-only prediction.
    valid=[v["crop_fit"] for v in views if good(v.get("crop_fit"))]
    if not valid:return {"width":"unknown","evidence":"insufficient","auto_exclude":False}
    if len({v["candidate"] for v in valid})>1:return {"width":"unknown","evidence":"view_conflict","auto_exclude":False}
    return {"width":valid[0]["candidate"],"evidence":"multiple_views" if len(valid)>1 else "single_crop_candidate","auto_exclude":False}
def style(r,decision,views):
    # Experimental editorial rule, no score if visible evidence is insufficient.
    w=decision["width"]; n=r["name"].lower();kind=garment(r)
    if w=="unknown":return {"silhouette":None,"modernity":None,"basic":None,"versatility":None,"confidence":"unknown","auto_exclude":False}
    geo=[v["geometry"]["shape"] for v in views if v.get("geometry") and v["geometry"]["shape"]!="unknown"]
    shape=geo[0] if geo and len(set(geo))==1 else "unknown"
    # Fitted classics remain valid; straight does not imply roomy; no oversize bonus.
    cut=84 if w=="regular" else 80 if w=="roomy" else 72 if r["category"] in ("bottom","outer") else 78
    if r["category"]=="bottom" and shape=="straight":cut=min(90,cut+4)
    if r["category"]=="bottom" and w=="close" and re.search(r"\bskinny\b|скинни",n):cut=55
    # Explicit title evidence only; absence of print words is not proof of minimalism.
    decor=bool(re.search(r"с принтом|крупн[а-я]* логотип|рваные джинсы|контрастн[а-я]* (?:воротник|манжет|окантовк)",n))
    return {"silhouette":cut,"modernity":None,"basic":None,"versatility":None,
            "detail_flag":"explicit_decor" if decor else "unknown","shape":shape,
            "confidence":"uncalibrated_candidate","rule_version":VERSION,"auto_exclude":False}
def score_review(label):
    # Full rubric only after independently observed features; unknown stays unknown.
    weights={"silhouette":30,"proportions":25,"details":20,"versatility":15,"restraint":10}
    try:
        vals={k:float(label[k]) for k in weights}
        if not all(math.isfinite(v) and 0<=v<=100 for v in vals.values()):return None
    except (ValueError,TypeError,KeyError):return None
    return round(sum(vals[k]*v for k,v in weights.items())/100,1)
def retry_download(url):
    import requests
    for attempt in range(2):
        try:return fetch_image(url)
        except requests.exceptions.SSLError:raise
        except (requests.exceptions.Timeout,requests.exceptions.ConnectionError):
            if attempt:raise
            time.sleep(1)
class Cache:
    def __init__(self,path):
        self.db=sqlite3.connect(path)
        self.db.execute("CREATE TABLE IF NOT EXISTS features (key TEXT PRIMARY KEY, value TEXT NOT NULL)")
    def get(self,k):
        r=self.db.execute("SELECT value FROM features WHERE key=?",(k,)).fetchone()
        return json.loads(r[0]) if r else None
    def put(self,k,v):
        self.db.execute("INSERT OR REPLACE INTO features VALUES (?,?)",(k,json.dumps(v)))
        self.db.commit()
def gallery(root,r):
    p=root/(r["store"]+".json")
    if not p.exists():return []
    d=json.loads(p.read_text()).get("photos",{}).get(r["url"],{})
    return list(dict.fromkeys(x for x in d.get("gallery",[]) if isinstance(x,str) and x.startswith("https://") and x!=r["image"]))[:1]
class Vision:
    def __init__(self):
        import torch
        from transformers import AutoModel,AutoProcessor,AutoModelForZeroShotObjectDetection,Sam2Processor,Sam2Model
        torch.set_num_threads(min(4,os.cpu_count() or 2))
        self.sig=AutoModel.from_pretrained(MODELS["siglip"],revision="75de2d55ec2d0b4efc50b3e9ad70dba96a7b2fa2",trust_remote_code=False,use_safetensors=True).eval()
        self.sp=AutoProcessor.from_pretrained(MODELS["siglip"],revision="75de2d55ec2d0b4efc50b3e9ad70dba96a7b2fa2",trust_remote_code=False)
        self.det=AutoModelForZeroShotObjectDetection.from_pretrained(MODELS["detector"],trust_remote_code=False,use_safetensors=True).eval()
        self.dp=AutoProcessor.from_pretrained(MODELS["detector"],trust_remote_code=False)
        self.sam=Sam2Model.from_pretrained(MODELS["segmenter"],trust_remote_code=False,use_safetensors=True).eval()
        self.mp=Sam2Processor.from_pretrained(MODELS["segmenter"],trust_remote_code=False)
        self.revisions={k:getattr(m.config,"_commit_hash",None) for k,m in (("siglip",self.sig),("detector",self.det),("segmenter",self.sam))}
        if not all(self.revisions.values()):raise ValueError("model revision missing; cache must be reproducible")
    def fit(self,images,kind):
        import torch
        with torch.inference_mode():
            tok=self.sp.tokenizer(prompts(kind),padding="max_length",max_length=64,truncation=True,return_token_type_ids=False,return_tensors="pt")
            pix=self.sp.image_processor(images=images,return_tensors="pt")
            logits=self.sig(**dict(tok),**dict(pix)).logits_per_image
        if tuple(logits.shape)!=(len(images),6):raise ValueError("invalid fit batch")
        return [distribution(a) for a in logits.cpu().numpy()]
    def mask(self,image,kind):
        import torch,numpy as np
        with torch.inference_mode():
            inp=self.dp(images=image,text=kind+".",return_tensors="pt")
            output=self.det(**inp)
            found=self.dp.post_process_grounded_object_detection(output,inp["input_ids"],threshold=.30,text_threshold=.25,target_sizes=[(image.height,image.width)])[0]
            box,reason=select_box(found["boxes"].tolist(),found["scores"].tolist(),image.width,image.height)
            if box is None:return None,{"reason":reason}
            inp=self.mp(images=image,input_boxes=[[box]],return_tensors="pt")
            output=self.sam(**inp,multimask_output=False)
            masks=self.mp.post_process_masks(output.pred_masks.cpu(),inp["original_sizes"])[0]
            mask=masks[0,0].numpy().astype(bool)
            q=float(output.iou_scores.flatten()[0])
        if q<.75:return None,{"reason":"sam_quality","predicted_iou":q}
        if mask.shape!=(image.height,image.width):raise ValueError("mask shape mismatch")
        # No claim of semantic correctness from predicted IoU alone.
        return mask,{"reason":"candidate","predicted_iou":q,"target_verified":False}
    def view(self,image,kind,c):
        import numpy as np
        mask,info=self.mask(image,kind);crop=None;geo=None
        if mask is not None:
            crop,quality=crop_mask(np.asarray(image),mask,np.ones(mask.shape,dtype=float))
            info.update(quality)
            if crop is not None and c=="bottom":geo=geometry(mask)
        pred=self.fit([image]+([crop] if crop else []),kind)
        return {"full_fit":pred[0],"crop_fit":pred[1] if crop else None,"mask":info,"geometry":geo}
def review_files(rows,out):
    # Blind annotation form: no V4/V5 predictions, product names or proxy labels.
    fields=["id","width","leg_shape","silhouette","proportions","details","versatility","restraint","basic","notes"]
    with (out/"labels-template.csv").open("w",newline="",encoding="utf-8-sig") as f:
        writer=csv.DictWriter(f,fieldnames=fields);writer.writeheader()
        for r in rows:writer.writerow({"id":digest(r["url"].encode())[:20]})
    cards=[]
    for r in rows:
        ident=digest(r["url"].encode())[:20]
        cards.append(f'<article><img loading="lazy" referrerpolicy="no-referrer" src="{html.escape(r["image"],quote=True)}"><p>{ident} / {html.escape(r["category"])}</p><a rel="noreferrer" target="_blank" href="{html.escape(r["url"],quote=True)}">Карточка (только если нужно уточнить)</a></article>')
    (out/"blind-review.html").write_text('<meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>P:CLO V5 — слепая разметка</title><style>body{font:16px system-ui;margin:20px}main{display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:18px}article{border:1px solid #ccc;padding:10px}img{width:100%;height:230px;object-fit:contain}p{overflow-wrap:anywhere}</style><h1>Слепая разметка</h1><p>Заполни CSV по ID. Ширина close/regular/roomy/unknown; форма straight/tapered/flared/unknown. Баллы 0–100 по каждому наблюдаемому критерию, пусто если не видно. Не оценивай силуэт по названию бренда или позе модели.</p><main>'+''.join(cards)+'</main>',encoding="utf-8")
def main():
    p=argparse.ArgumentParser();p.add_argument("--baseline",default="baseline");p.add_argument("--out",default="v5-output");p.add_argument("--smoke",action="store_true");p.add_argument("--shard",type=int,default=0);p.add_argument("--shards",type=int,default=1);p.add_argument("--cache",default="v5-cache.sqlite");a=p.parse_args()
    base=Path(a.baseline);rows=manifest(base/"manifest.json");out=Path(a.out);out.mkdir(parents=True,exist_ok=True)
    if a.smoke:rows=[next(r for r in rows if r["category"]==c) for c in QUOTAS]
    else:rows=rows[a.shard::a.shards]
    review_files(rows,out);vision=Vision();cache=Cache(a.cache)
    (out/"models.json").write_text(json.dumps({"models":MODELS,"revisions":vision.revisions,"license_review_required":True}))
    from PIL import Image,ImageDraw
    test=Image.new("RGB",(224,224),"white");ImageDraw.Draw(test).rectangle((60,30,160,190),fill="black")
    assert len(vision.fit([test,test],"trousers"))==2
    # Check actual SAM and detection APIs, including box prompt even if detector abstains on synthetic input.
    import torch
    inp=vision.mp(images=test,input_boxes=[[[55,25,165,195]]],return_tensors="pt")
    with torch.inference_mode():o=vision.sam(**inp,multimask_output=False)
    assert tuple(vision.mp.post_process_masks(o.pred_masks.cpu(),inp["original_sizes"])[0].shape[-2:])==(224,224)
    vision.mask(test,"trousers")
    print("V5_PREFLIGHT_OK",flush=True)
    start=time.monotonic();done=[];fail=0;hits=0
    with (out/"predictions.jsonl").open("w") as f:
        for i,r in enumerate(rows):
            x={**r,"id":digest(r["url"].encode())[:20],"views":[],"status":"pending","auto_exclude":False}
            try:
                kind=garment(r)
                def view(url):
                    nonlocal hits
                    im,sha=retry_download(url)
                    key=digest(json.dumps([VERSION,vision.revisions,sha,kind,r["category"]],sort_keys=True).encode())
                    v=cache.get(key)
                    if v is None:v=vision.view(im,kind,r["category"]);cache.put(key,v)
                    else:hits+=1
                    return {**v,"sha256":sha}
                x["stage"]="primary";x["views"].append(view(r["image"]))
                if not good(x["views"][0].get("crop_fit")):
                    for alt in gallery(Path("catalog-photo-preferences"),r):
                        try:
                            v=view(alt)
                            if v["sha256"]!=x["views"][0]["sha256"]:x["views"].append(v)
                        except Exception as e:x["secondary_error"]=type(e).__name__
                x["decision"]=decide(x["views"]);x["style"]=style(r,x["decision"],x["views"]);x["status"]="processed";fail=0
            except Exception as e:
                x["status"]="error";x["error_type"]=type(e).__name__
                if not isinstance(e,(OSError,ConnectionError)):
                    fail+=1
                    if fail<=3:print("V5_ERROR",type(e).__name__,str(e)[:250] if isinstance(e,(ValueError,RuntimeError,AssertionError)) else "",flush=True)
            f.write(json.dumps(x,ensure_ascii=False)+"\n");f.flush();done.append(x)
            if (i+1)%10==0 or a.smoke:print("V5_PROGRESS",i+1,dict(collections.Counter(y["status"] for y in done)),flush=True)
            if fail>=5:break
            time.sleep(.15)
    result={"attempted":len(done),"planned":len(rows),"processed":sum(x["status"]=="processed" for x in done),"accepted":sum(x.get("decision",{}).get("width","unknown")!="unknown" for x in done),"cache_hits":hits,"seconds":round(time.monotonic()-start,1),"paid_api_calls":0,"production_write":False}
    (out/"summary.json").write_text(json.dumps(result));print("V5_SUMMARY",json.dumps(result),flush=True)
    if len(done)!=len(rows) or result["processed"]<math.ceil(len(rows)*.8):raise SystemExit("insufficient coverage")
if __name__=="__main__":main()
