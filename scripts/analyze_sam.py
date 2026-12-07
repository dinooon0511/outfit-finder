"""Experimental local SAM mask evaluation; never changes catalog colors."""
import json,re,time
import cv2,numpy as np
from analyze_colors import fetch_image,analyze,LAB,NAMES,PALETTE
from PIL import Image
import torch
from transformers import SamModel,SamProcessor
MODEL="facebook/sam-vit-base"
REV="bdccba0edd5be41d39e2d1ab417fc9c536508544"
def predict(image,name,model,processor):
    if image is None or image.ndim!=3:return {"color":None,"reason":"invalid_image"}
    h,w=image.shape[:2];ratio=min(1,512/max(h,w));image=cv2.resize(image,(max(1,int(w*ratio)),max(1,int(h*ratio))))
    h,w=image.shape[:2];bgr=image[:,:,:3]
    lower=bool(re.search(r"брюк|джинс|pants|jeans|trouser",name,re.I))
    upper=bool(re.search(r"рубаш|футбол|пиджак|худи|куртк|свитер|shirt|hoodie|jacket|blazer|sweater|anorak|coat|пальто",name,re.I))
    if not lower and not upper:return {"color":None,"reason":"unsupported_category"}
    y=.67 if lower else .40
    pil=Image.fromarray(cv2.cvtColor(bgr,cv2.COLOR_BGR2RGB))
    inputs=processor(images=pil,input_points=[[[w*.5,h*y]]],return_tensors="pt")
    with torch.inference_mode():out=model(**inputs)
    masks=processor.image_processor.post_process_masks(out.pred_masks.cpu(),inputs["original_sizes"].cpu(),inputs["reshaped_input_sizes"].cpu())[0][0].numpy()
    scores=out.iou_scores[0,0].cpu().numpy()
    options=[]
    for mask,score in zip(masks,scores):
        area=float(mask.mean())
        if area<.06 or area>.78 or score<.75:continue
        region=mask.astype(np.uint8)
        region=cv2.erode(region,np.ones((3,3),np.uint8)).astype(bool)
        if image.shape[2]==4:region &= image[:,:,3]>220
        if region.sum()<200:continue
        # Reject masks touching too much of image borders (often backdrop).
        edge=np.concatenate([region[0],region[-1],region[:,0],region[:,-1]])
        if edge.mean()>.20:continue
        lab=cv2.cvtColor(bgr,cv2.COLOR_BGR2LAB).astype(float)[region]
        lab=lab[::max(1,int(np.ceil(len(lab)/12000)))]
        dist=np.linalg.norm(lab[:,None,:]-LAB[None,:,:],axis=2)
        labels=dist.argmin(axis=1);shares=np.bincount(labels,minlength=len(NAMES))/len(labels)
        order=np.argsort(shares)[::-1];best,second=order[:2]
        dominance=float(shares[best]);margin=float(shares[best]-shares[second])
        fit=float(np.median(dist[np.arange(len(labels)),labels]))
        if dominance>=.70 and margin>=.40 and fit<=24:
            options.append({"color":NAMES[best],"maskScore":float(score),"dominance":round(dominance,3),"area":round(area,3)})
    if not options:return {"color":None,"reason":"ambiguous_mask"}
    if len({x["color"] for x in options})>1:return {"color":None,"reason":"mask_disagreement"}
    return {**max(options,key=lambda x:x["maskScore"]),"reason":"research_only","requiresReview":True}
def main():
    torch.set_num_threads(2)
    torch.manual_seed(0)
    processor=SamProcessor.from_pretrained(MODEL,revision=REV)
    model=SamModel.from_pretrained(MODEL,revision=REV,use_safetensors=True).eval()
    catalog=json.load(open("catalog-research.json",encoding="utf-8"))
    robots={};blocked=set();report=[]
    deadline=time.monotonic()+600
    for shop in catalog:
        if shop.get("stop"):continue
        items=shop["products"]+shop.get("unknownAudience",[])
        # Bound CPU benchmark; mix labeled controls and missing colors.
        labeled=[p for p in items if p.get("color") in PALETTE]
        missing=[p for p in items if not p.get("color")]
        selected=labeled[:8]+missing[:8];rows=[]
        for p in selected:
            if time.monotonic()>deadline:break
            if not p.get("image"):continue
            image,error=fetch_image(p["image"],robots,blocked)
            if error:prediction={"color":None,"reason":error}
            else:
                try:prediction=predict(image,p["name"],model,processor)
                except Exception as exc:prediction={"color":None,"reason":type(exc).__name__}
            rows.append({"url":p["url"],"image":p["image"],"name":p["name"],"referenceColor":p.get("color"),"prediction":prediction})
            time.sleep(.25)
        known=[x for x in rows if x["referenceColor"] in PALETTE]
        answered=[x for x in known if x["prediction"].get("color")]
        correct=sum(x["referenceColor"]==x["prediction"]["color"] for x in answered)
        metrics={"shop":shop["shop"],"tested":len(rows),"known":len(known),"answeredKnown":len(answered),"correctKnown":correct,"missingProposed":sum(not x["referenceColor"] and bool(x["prediction"].get("color")) for x in rows)}
        print(json.dumps(metrics,ensure_ascii=False),flush=True)
        report.append({**metrics,"products":rows})
    with open("sam-research.json","w",encoding="utf-8") as f:json.dump(report,f,ensure_ascii=False,indent=2)
if __name__=="__main__":main()
