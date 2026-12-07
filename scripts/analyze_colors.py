"""Conservative image color research. Predictions never overwrite catalog colors."""
import json
import re
import time
from urllib.parse import urlsplit
from urllib.request import Request
from urllib.error import HTTPError
from urllib.robotparser import RobotFileParser
import cv2
import numpy as np
from audit_storefronts import opener, UA

# Only the image host observed in the public product metadata audit.
IMAGE_HOSTS={"static.tildacdn.com"}
MAX_BYTES=5_000_000
PALETTE={
"черный":"#202020","белый":"#f5f5f2","молочный":"#e7dfce",
"серый":"#888888","графитовый":"#45454a","бежевый":"#b9a58a",
"коричневый":"#694936","темно-синий":"#24334b","синий":"#446eaa",
"голубой":"#9dbed5","оливковый":"#74764b","хаки":"#918563",
"зеленый":"#45694b","бордовый":"#702e43","красный":"#b43d38",
"розовый":"#d6a1ac","фиолетовый":"#745c91","желтый":"#d8bd4f",
"оранжевый":"#c87940"}
def palette_lab():
    rgb=np.array([[int(h[i:i+2],16) for i in (1,3,5)] for h in PALETTE.values()],dtype=np.uint8)
    return cv2.cvtColor(rgb.reshape(-1,1,3),cv2.COLOR_RGB2LAB).reshape(-1,3).astype(float)
LAB=palette_lab()
NAMES=list(PALETTE)
def abstain(reason,**extra):return {"color":None,"candidate":None,"confidence":0.0,"reason":reason,**extra}
def analyze(image, name=""):
    if image is None or image.ndim!=3 or min(image.shape[:2])<40:return abstain("invalid_image")
    h,w=image.shape[:2]
    if h*w>30_000_000:return abstain("image_too_large")
    factor=min(1,320/max(h,w));image=cv2.resize(image,(max(1,int(w*factor)),max(1,int(h*factor))),interpolation=cv2.INTER_AREA)
    h,w=image.shape[:2]
    if image.shape[2]==4:
        alpha=image[:,:,3];bgr=image[:,:,:3];mask=(alpha>220).astype(np.uint8)*255
        method="alpha"
        if np.mean(mask>0)>.95:method="grabcut"
    elif image.shape[2]==3:
        bgr=image;method="grabcut";mask=None
    else:return abstain("invalid_channels")
    if method=="grabcut":
        mask=np.zeros((h,w),np.uint8)
        rect=(max(1,w//12),max(1,h//15),w-2*max(1,w//12),h-2*max(1,h//15))
        try:
            cv2.grabCut(bgr,mask,rect,np.zeros((1,65),np.float64),np.zeros((1,65),np.float64),3,cv2.GC_INIT_WITH_RECT)
        except cv2.error:return abstain("segmentation_failed")
        mask=((mask==1)|(mask==3)).astype(np.uint8)*255
    # Crop heuristics for model photos. These do not identify a garment reliably.
    # Only emit research predictions; never treat them as verified color.
    lower=bool(re.search(r"брюк|джинс|pants|jeans|trouser",name,re.I))
    upper=bool(re.search(r"рубаш|футбол|пиджак|худи|куртк|shirt|hoodie|jacket|blazer",name,re.I))
    region=np.zeros((h,w),bool)
    y0,y1=(.40,.91) if lower else (.20,.65) if upper else (.18,.82)
    region[int(h*y0):int(h*y1),int(w*.22):int(w*.78)]=True
    foreground=(mask>0)&region
    if np.count_nonzero(foreground)<max(100,int(np.count_nonzero(region)*.20)):return abstain("insufficient_foreground",method=method)
    # Skin-like warm pixels are ambiguous (also beige fabric). Do not erase them
    # automatically; mark the result for manual review instead.
    lab=cv2.cvtColor(bgr,cv2.COLOR_BGR2LAB).astype(float)
    values=lab[foreground]
    if len(values)>12000:values=values[::int(np.ceil(len(values)/12000))]
    distance=np.linalg.norm(values[:,None,:]-LAB[None,:,:],axis=2)
    labels=distance.argmin(axis=1)
    shares=np.bincount(labels,minlength=len(NAMES))/len(labels)
    order=np.argsort(shares)[::-1];best,second=order[:2]
    dominance=float(shares[best]);margin=float(shares[best]-shares[second])
    fit=float(np.median(distance[np.arange(len(labels)),labels]))
    # Heuristic quality score, not a calibrated probability.
    score=float(np.clip(.55*dominance+.30*margin+.15*max(0,1-fit/45),0,1))
    candidate=NAMES[best]
    warm=candidate in {"бежевый","коричневый","розовый","оранжевый","молочный"}
    # Opaque photos can contain a model, backdrop or another garment.
    # Abstain for ambiguous hues and low separation.
    accepted=dominance>=.72 and margin>=.45 and fit<=24 and score>=.72 and not (warm and method=="grabcut")
    return {"color":candidate if accepted else None,"candidate":candidate,"confidence":round(score,3),"reason":"research_candidate" if accepted else "ambiguous_image","method":method,"dominance":round(dominance,3),"margin":round(margin,3),"medianDistance":round(fit,2),"palette":[{"color":NAMES[i],"share":round(float(shares[i]),3)} for i in order[:3]],"requiresReview":True}
def consensus(image,name):
    first=analyze(image,name)
    if image is None or image.ndim!=3:return first
    # Independent crop perturbations reduce sensitivity to framing.
    h,w=image.shape[:2]
    variants=[first,analyze(image[int(h*.04):int(h*.96),int(w*.05):int(w*.95)],name),
              analyze(image[int(h*.08):int(h*.94),int(w*.08):int(w*.92)],name)]
    votes=[v.get("color") for v in variants]
    candidate=first.get("candidate")
    if votes[0] and votes.count(votes[0])>=2:
        first["consensus"]=votes.count(votes[0])
        first["confidence"]=round(min(v["confidence"] for v in variants if v.get("color")==votes[0]),3)
        return first
    return {**first,"color":None,"candidate":candidate,"reason":"crop_disagreement","consensus":0}
def fetch_image(url,robots,blocked):
    u=urlsplit(url)
    if u.scheme!="https" or u.hostname not in IMAGE_HOSTS or u.username or u.password or u.port or u.hostname in blocked:return None,"image_host_not_allowed"
    host=u.hostname
    if host not in robots:
        robot=RobotFileParser()
        try:
            with opener.open(Request("https://"+host+"/robots.txt",headers={"User-Agent":UA}),timeout=8) as res:rules=res.read(200001)
            if len(rules)>200000:return None,"robots_too_large"
            robot.parse(rules.decode("utf-8","replace").splitlines())
        except HTTPError as exc:
            if exc.code!=404:blocked.add(host);return None,"robots_http_"+str(exc.code)
            robot.parse([])
        except Exception:blocked.add(host);return None,"robots_unavailable"
        robots[host]=robot
    if not robots[host].can_fetch(UA,url):return None,"robots_disallowed"
    try:
        with opener.open(Request(url,headers={"User-Agent":UA}),timeout=10) as res:
            if res.headers.get_content_type() not in {"image/jpeg","image/png","image/webp"}:return None,"unsupported_content_type"
            data=res.read(MAX_BYTES+1)
        if len(data)>MAX_BYTES:return None,"image_too_large"
        image=cv2.imdecode(np.frombuffer(data,np.uint8),cv2.IMREAD_UNCHANGED)
        return image,None
    except HTTPError as exc:
        if exc.code in {401,403,429}:blocked.add(host)
        return None,"http_"+str(exc.code)
    except Exception as exc:return None,type(exc).__name__
def main():
    with open("catalog-research.json",encoding="utf-8") as f:catalog=json.load(f)
    robots={};blocked=set();cache={};reports=[]
    cv2.setNumThreads(2)
    cv2.setRNGSeed(42)
    deadline=time.monotonic()+1000
    for shop in catalog:
        report={"shop":shop["shop"],"products":[]}
        if shop.get("stop"):
            report["stop"]=shop["stop"];reports.append(report);continue
        for p in (shop["products"]+shop.get("unknownAudience",[]))[:100]:
            url=p.get("image")
            if time.monotonic()>deadline:prediction=abstain("analysis_time_limit")
            elif not url:prediction=abstain("missing_image")
            elif url in cache:
                image,error=cache[url];prediction=abstain(error) if error else consensus(image,p["name"])
            else:
                image,error=fetch_image(url,robots,blocked)
                # Retain only resized pixels to bound memory.
                if image is not None and image.ndim==3:
                    h,w=image.shape[:2];ratio=min(1,320/max(h,w));image=cv2.resize(image,(max(1,int(w*ratio)),max(1,int(h*ratio))),interpolation=cv2.INTER_AREA)
                elif image is None:error=error or "decode_failed"
                cache[url]=(image,error)
                prediction=abstain(error) if error else consensus(image,p["name"])
                time.sleep(.25)
            report["products"].append({"name":p["name"],"url":p["url"],"image":url,"referenceColor":p.get("color"),"audienceStatus":p.get("audienceStatus"),"prediction":prediction})
        rows=report["products"];known=[x for x in rows if x["referenceColor"] in PALETTE];answered=[x for x in known if x["prediction"]["color"]];correct=sum(x["referenceColor"]==x["prediction"]["color"] for x in answered)
        report["metrics"]={"total":len(rows),"knownReference":len(known),"answeredKnown":len(answered),"correctKnown":correct,"accuracyOnAnswered":round(correct/len(answered),3) if answered else None,"coverageKnown":round(len(answered)/len(known),3) if known else None,"missingColor":sum(not x["referenceColor"] for x in rows),"proposedMissing":sum(not x["referenceColor"] and bool(x["prediction"]["color"]) for x in rows)}
        reports.append(report)
        print(json.dumps({"shop":report["shop"],**report["metrics"],"samples":rows[:3]},ensure_ascii=False))
    with open("color-research.json","w",encoding="utf-8") as f:json.dump(reports,f,ensure_ascii=False,indent=2)
if __name__=="__main__":main()
