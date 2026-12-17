"""Offline experimental photo audit; never modifies production catalogs."""
import os, sys, json, pathlib, re, io, hashlib, urllib.parse, importlib.util
from PIL import Image
import torch, open_clip
from playwright.sync_api import sync_playwright
spec=importlib.util.spec_from_file_location("legacy", pathlib.Path(__file__).with_name("prefer-product-photos.py"))
legacy=importlib.util.module_from_spec(spec);spec.loader.exec_module(legacy)
ROOT=legacy.ROOT
LABELS=["a complete single garment laid flat on a plain background, no person","a complete single garment hanging on a hanger, no person","a person wearing clothing, including cropped body","a close-up detail of fabric or clothing","a mannequin wearing clothing","an unrelated banner or multiple garments"]
model,_,preprocess=open_clip.create_model_and_transforms("hf-hub:Marqo/marqo-fashionCLIP")
model.eval()
tokenizer=open_clip.get_tokenizer("hf-hub:Marqo/marqo-fashionCLIP")
with torch.no_grad():
    txt=model.encode_text(tokenizer(LABELS));txt=txt/txt.norm(dim=-1,keepdim=True)
def score(data):
    with torch.no_grad():
        im=Image.open(io.BytesIO(data)).convert("RGB")
        z=model.encode_image(preprocess(im).unsqueeze(0));z=z/z.norm(dim=-1,keepdim=True)
        return (z@txt.T).squeeze().tolist()
def browser_gallery(page,p,hosts):
    if not legacy.permitted(p["url"]):return []
    try:
        page.goto(p["url"],wait_until="domcontentloaded",timeout=20000)
        page.wait_for_timeout(1200)
        if legacy.path(page.url)!=legacy.path(p["url"]) or not legacy.allowed(page.url,hosts):return []
        page.evaluate("window.scrollTo(0, Math.min(document.body.scrollHeight, 1000))")
        page.wait_for_timeout(700)
        return legacy.page_gallery(p,hosts,page.content().encode())
    except Exception:return []
def profile_key(host,u):
    if host=="zarina.ru":
        m=re.search(r'(zr\d+_\d+_\d+)\.',urllib.parse.urlsplit(u).path,re.I)
        if m:return m.group(1).lower()
    return legacy.photo_key(u)
def main():
    host=sys.argv[1]; rows=json.loads((ROOT/"catalogs"/(host+".json")).read_text())["products"]
    prior=json.loads((ROOT/"catalog-photo-preferences"/(host+".json")).read_text())["photos"] if (ROOT/"catalog-photo-preferences"/(host+".json")).exists() else {}
    hosts={host,host.removeprefix("www."),"www."+host.removeprefix("www.")}
    for p in rows:
        hosts.update(legacy.domain(u) for u in legacy.existing(p))
    hosts.discard(None)
    out=ROOT/"photo-audit-v2";out.mkdir(exist_ok=True)
    results={}
    with sync_playwright() as pw:
        browser=pw.chromium.launch(headless=True)
        page=browser.new_page(user_agent=legacy.UA)
        page.route("**/*",lambda route:route.continue_() if legacy.allowed(route.request.url,hosts) and legacy.permitted(route.request.url) else route.abort())
        for p in rows:
            old=prior.get(p["url"],{})
            urls=legacy.unique(legacy.existing(p)+old.get("gallery",[])+legacy.page_gallery(p,hosts,legacy.read(p["url"],hosts,6000000)))
            urls=legacy.unique(urls+browser_gallery(page,p,hosts))
            seen=set(); keys=set(); candidates=[]
            for u in urls:
                if legacy.generic_photo(u):continue
                k=profile_key(host,u)
                if k in keys:continue
                data=legacy.read(u,hosts,8000000)
                if not data:continue
                keys.add(k)
                h=hashlib.sha256(data).hexdigest()
                if h in seen:continue
                seen.add(h)
                try:
                    scores=score(data); person=legacy.person_status(data)
                    margin=max(scores[:2])-max(scores[2:])
                    candidates.append({"url":u,"margin":margin,"person":person,"scores":scores})
                except Exception:continue
            candidates.sort(key=lambda c:c["margin"],reverse=True)
            best=next((c for c in candidates if c["margin"]>.025 and c["person"]=="no-person-detected"),None)
            results[p["url"]]={"original":p.get("image"),"proposed":best["url"] if best else None,"status":"candidate" if best else "needs-review","candidates":candidates}
            (out/(host+".json")).write_text(json.dumps(results,ensure_ascii=False))
        browser.close()
if __name__=="__main__":main()
