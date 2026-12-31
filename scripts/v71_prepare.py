"""Select fresh 500 by fixed category quotas, prior URL/image and known SKU exclusion."""
import collections,json,random,re
from pathlib import Path
from visual_pilot import category,old
from visual_v5 import manifest,digest
from v71_frozen import reconstruct,vec
import numpy as np
QUOTA={"bottom":200,"layer":150,"top":75,"outer":75}
def key(r):
    host=r["store"];u=r["url"].split("?")[0].rstrip("/");im=r["image"]
    if host=="befree.ru":
        m=re.search(r"/(BF\d+)(?:/|$)",u,re.I)
        if m:return host+":"+m[1].upper()
    if host=="baon.ru":
        m=re.search(r"/(B\d{7,})/",im,re.I)
        if m:return host+":"+m[1].upper()
    return u
def select(root,prior):
    urls={r["url"].split("?")[0].rstrip("/") for r in prior};ims={r["image"] for r in prior};keys={key(r) for r in prior}
    pools=collections.defaultdict(list);rng=random.Random(741)
    for p in sorted(root.glob("*.json")):
        try:d=json.loads(p.read_text())
        except (ValueError,TypeError):continue
        if not isinstance(d,dict) or not d.get("host") or d.get("blocked") or d.get("previewOnly"):continue
        host=d["host"]
        for item in d.get("products",[]):
            c=category(item);u=item.get("url");im=item.get("image")
            if c not in QUOTA or not isinstance(u,str) or not isinstance(im,str) or not im.startswith("https://") or item.get("available") is False:continue
            if re.search(r"female|women.only|child|женск|детск",str(item.get("audienceStatus",""))+" "+str(item.get("audience","")),re.I):continue
            r=dict(store=host,url=u,image=im,name=item.get("name",""),category=c,id=digest(u.encode())[:20])
            un=u.split("?")[0].rstrip("/")
            if un in urls or im in ims or key(r) in keys or old(u) or old(im):continue
            urls.add(un);ims.add(im);keys.add(key(r));pools[c,host].append(r)
    result=[]
    for c,n in QUOTA.items():
        hosts=sorted(h for k,h in pools if k==c);rng.shuffle(hosts)
        for h in hosts:rng.shuffle(pools[c,h])
        subset=[]
        while len(subset)<n:
            before=len(subset)
            for h in hosts:
                if pools[c,h] and len(subset)<n:subset.append(pools[c,h].pop())
            if len(subset)==before:raise ValueError("not enough new products: "+c)
        result+=subset
    assert len(result)==500 and len({r["id"] for r in result})==500
    return result
def main():
    out=Path("v71-prepared");out.mkdir(exist_ok=True)
    train=reconstruct(Path("training/composite-predictions.jsonl"),Path("training/models.json"),out)
    base=manifest(Path("baseline/manifest.json"))
    prior=base+train
    rows=select(Path("catalogs"),prior)
    # Exact previous image hashes and development embeddings for leakage screening.
    oldrows=[json.loads(l) for l in Path("baseline/predictions.jsonl").read_text().splitlines() if l]
    (out/"prior-hashes.json").write_text(json.dumps(sorted({r["sha256"] for r in oldrows+train if r.get("sha256")})))
    np.save(out/"development-vectors.npy",np.asarray([vec(r) for r in train]))
    (out/"manifest.json").write_text(json.dumps(rows,ensure_ascii=False,indent=2))
    print("V71_SAMPLE",json.dumps({"count":len(rows),"categories":dict(collections.Counter(r["category"] for r in rows)),"stores":dict(collections.Counter(r["store"] for r in rows))},ensure_ascii=False),flush=True)
if __name__=="__main__":main()
