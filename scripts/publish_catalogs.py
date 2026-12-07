"""Publish only validated, audience-confirmed catalog samples; no unknown audience."""
import json, pathlib, datetime, re
from urllib.parse import urlsplit
root=pathlib.Path("catalogs")
root.mkdir(exist_ok=True)
catalog=json.load(open("catalog-research.json",encoding="utf-8"))
colors=json.load(open("color-research.json",encoding="utf-8"))
pred={p["url"]:p["prediction"] for s in colors for p in s.get("products",[])}
combined_path=pathlib.Path("combined-colors.json")
combined={p["url"]:p for s in json.loads(combined_path.read_text(encoding="utf-8")) for p in s.get("products",[])} if combined_path.exists() else {}
# Image predictions remain experimental: require independent review, not merely a confidence score.
reviews_path=pathlib.Path("catalog-color-reviews.json")
reviews=json.loads(reviews_path.read_text(encoding="utf-8")) if reviews_path.exists() else {}
now=datetime.datetime.now(datetime.timezone.utc).isoformat()
for s in catalog:
    host=urlsplit(s["shop"]).hostname
    if not host or not re.fullmatch(r"[a-z0-9.-]+",host):continue
    dest=root/(host+".json")
    if s.get("stop"):
        # Never offer saved data from an explicitly denied current scan.
        dest.write_text(json.dumps({"schema":1,"host":host,"generatedAt":now,"blocked":True,"products":[]},ensure_ascii=False),encoding="utf-8")
        continue
    rows=[]
    for p in s.get("products",[]):
        if p.get("audienceStatus") not in {"confirmed","store-confirmed"}:continue
        if urlsplit(p["url"]).hostname!=host or p.get("available") is False:continue
        if p.get("currency")!="RUB" or not 0<p.get("price",0)<10000000:continue
        q=dict(p)
        c=combined.get(p["url"],{})
        if c and c.get("image")==p.get("image"):
            if c.get("status")=="conflicting-text":q["color"]=None;q["colorSource"]="conflicting-text"
            elif c.get("verifiedColor"):q["color"]=c["verifiedColor"];q["colorSource"]="combined-text"
            q["colorEvidenceCombined"]=c.get("sources",{})
            q["colorVariants"]=c.get("colorVariants",[])
            if c.get("candidate"):q["colorCandidate"]=c["candidate"]
        review=reviews.get(p["url"],{})
        if not q.get("color") and review.get("image")==p.get("image") and review.get("color"):
            q["color"]=review["color"];q["colorSource"]="reviewed-photo"
        elif q.get("color"):q["colorSource"]=q.get("colorSource") or "product-text"
        else:
            estimate=pred.get(p["url"],{})
            q["colorCandidate"]=q.get("colorCandidate") or estimate.get("color")
            q["colorConfidence"]=estimate.get("confidence")
        rows.append(q)
    doc={"schema":1,"host":host,"generatedAt":now,"blocked":False,"products":rows,"discovered":s.get("discovered",0),"partial":True}
    dest.write_text(json.dumps(doc,ensure_ascii=False,indent=2),encoding="utf-8")
    print(host,"published candidates",len(rows),"with verified color",sum(bool(p.get("color")) for p in rows))
