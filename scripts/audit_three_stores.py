"""Read-only targeted public storefront diagnosis; no production catalog changes."""
import json,re,time
from urllib.parse import urljoin,urlsplit
from urllib.robotparser import RobotFileParser
from urllib.error import HTTPError
from bs4 import BeautifulSoup
from audit_storefronts import get,canonical,summarize,UA,DENIAL
SHOPS={
 "SHU":("https://shuclothes.com","/ru/man",r"/ru/man/[^/]+/[^/]+/?$"),
 "FABLE":("https://fablestore.ru","/catalog/man/pants/",r"/catalog/man/[^/]+/[^/]+/?$"),
 "KRAKATAU":("https://ru.krakatauwear.com","/collections/mens-pants",r"/(?:collections/[^/]+/)?products/[^/]+/?$")
}
def audit(name,base,entry,pattern):
    out={"shop":name,"pages":[],"cards":[]}
    robot=RobotFileParser()
    delay=1.0;last=0
    def read(url):
        nonlocal last
        if not canonical(url,base) or not robot.can_fetch(UA,url):raise ValueError("robots or origin restriction")
        time.sleep(max(0,delay-(time.monotonic()-last)))
        try:return get(url)
        finally:last=time.monotonic()
    try:
        try:_,rules=get(base+"/robots.txt")
        except HTTPError as e:
            if e.code!=404:raise
            rules=""
        last=time.monotonic()
        robot.parse(rules.splitlines())
        delay=max(1,robot.crawl_delay(UA) or robot.crawl_delay("*") or 0)
        if delay>10:return {**out,"stop":"crawl delay exceeds research budget"}
        candidates={};categories=[]
        def inspect(url,kind):
            record={"url":url,"kind":kind}
            try:
                status,body=read(url)
                record.update(status=status,details=summarize(body,url))
                soup=BeautifulSoup(body,"html.parser")
                record["headings"]=[h.get_text(" ",strip=True)[:250] for h in soup.select("h1,h2")[:8]]
                record["script_sources"]=[str(t.get("src"))[:250] for t in soup.select("script[src]")[:20]]
                record["embedded_script_types"]=[{"id":t.get("id"),"type":t.get("type"),"length":len(t.string or "")} for t in soup.select("script:not([src])")[:30]]
                links=[]
                for a in soup.select("a[href]")[:3000]:
                    x=canonical(a["href"],base)
                    if not x or not robot.can_fetch(UA,x):continue
                    p=urlsplit(x).path
                    label=a.get_text(" ",strip=True)[:240]
                    if re.fullmatch(pattern,p,re.I) and not re.search("gift.card|podarochn",p,re.I):
                        candidates.setdefault(x,{"from":url,"label":label})
                        links.append({"url":x,"label":label})
                    elif kind=="entry" and re.search(r"/(?:ru/man/[^/]+|catalog/man/[^/]+|collections/mens[^/]*)/?$",p,re.I):
                        if x!=url and x not in categories:categories.append(x)
                record["product_links"]=links[:20]
                record["product_link_count"]=len(links)
                if kind=="card":
                    record["visible_sample"]=soup.get_text("\n",strip=True)[:5000]
            except HTTPError as e:
                record["status"]=e.code
                if e.code in DENIAL:
                    out["stop"]="HTTP access denial"
            except Exception as e:record["error"]=str(e)[:250]
            out["cards" if kind=="card" else "pages"].append(record)
        inspect(base+entry,"entry")
        for url in categories[:3]:
            if out.get("stop"):break
            inspect(url,"category")
        out["discovered"]=len(candidates)
        for url,origin in list(candidates.items())[:8]:
            if out.get("stop"):break
            inspect(url,"card")
            out["cards"][-1]["discovery"]=origin
    except Exception as e:out["stop"]=str(e)[:250]
    return out
if __name__=="__main__":
    results=[audit(name,*args) for name,args in SHOPS.items()]
    with open("three-store-audit.json","w",encoding="utf-8") as f:json.dump(results,f,ensure_ascii=False,indent=2)
    for r in results:
        print(json.dumps({"shop":r["shop"],"discovered":r.get("discovered",0),"stop":r.get("stop"),"pages":r["pages"],"cards":r["cards"]},ensure_ascii=False))
