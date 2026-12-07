"""Combine evidence reports; no experimental image color is promoted to verified."""
import json
from pathlib import Path
from collections import Counter
from product_colors import normalize
def combine(product,cv=None,sam=None,dynamic=None):
    text=normalize(product.get("color"));rendered=normalize((dynamic or {}).get("color"))
    a=normalize((cv or {}).get("color"));b=normalize((sam or {}).get("color"))
    conflict=bool(text and rendered and text!=rendered) or product.get("colorSource")=="conflicting-text" or (dynamic or {}).get("colorSource")=="conflicting-text"
    verified=None if conflict else text or rendered
    candidate=a if a and a==b else None
    status="conflicting-text" if conflict else "verified-text" if verified else "image-agreement-review" if candidate else "image-disagreement" if a and b else "unresolved"
    return {"verifiedColor":verified,"candidate":candidate,"status":status,"sources":{"text":text,"rendered":rendered,"opencv":a,"sam":b},"colorVariants":sorted(set(product.get("colorVariants",[])+(dynamic or {}).get("colorVariants",[])))}
def load(path):
    return json.loads(Path(path).read_text(encoding="utf-8"))
def main():
    catalog=load("catalog-research.json");cv=load("color-research.json");sam=load("sam-research.json");dynamic=load("dynamic-research.json")
    cv_map={p["url"]:p for s in cv for p in s.get("products",[])}
    sam_map={p["url"]:p for s in sam for p in s.get("products",[])}
    dyn_map={p["url"]:p.get("renderedEvidence",{}) for s in dynamic if not s.get("stop") for p in s.get("pages",[])}
    out=[]
    for shop in catalog:
        rows=[];stats=Counter()
        for p in shop["products"]+shop.get("unknownAudience",[]):
            c=cv_map.get(p["url"],{});s=sam_map.get(p["url"],{})
            result=combine(p,c.get("prediction") if c.get("image")==p.get("image") else None,s.get("prediction") if s.get("image")==p.get("image") else None,dyn_map.get(p["url"]))
            stats[result["status"]]+=1
            rows.append({"url":p["url"],"name":p["name"],"image":p.get("image"),"audienceStatus":p.get("audienceStatus"),**result})
        out.append({"shop":shop["shop"],"stats":dict(stats),"products":rows,"stop":shop.get("stop")})
        print(json.dumps({"shop":shop["shop"],"total":len(rows),"stats":dict(stats)},ensure_ascii=False))
    Path("combined-colors.json").write_text(json.dumps(out,ensure_ascii=False,indent=2),encoding="utf-8")
if __name__=="__main__":main()
