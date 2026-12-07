"""Build bounded research catalogs from public Tilda product sitemaps.
Outputs CI artifacts only; no automatic publication or runtime ingestion."""
import json
import re
import time
from urllib.parse import urljoin, urlsplit
from urllib.error import HTTPError
from urllib.robotparser import RobotFileParser
from bs4 import BeautifulSoup
from audit_storefronts import SHOPS, UA, get, canonical, PRODUCT, DENIAL, FEMALE, MALE
from decimal import Decimal, InvalidOperation

ARCHIVE=re.compile(r"/(?:soldout|sold-out|archive|archived)(?:/|$)",re.I)
MEN=re.compile(r"мужск[а-яё]*|для мужчин|men['’]s|menswear|for men",re.I)
WOMEN=re.compile(r"женск[а-яё]*|для женщин|women['’]s|womenswear|for women|детск[а-яё]*",re.I)
UNISEX=re.compile(r"унисекс|unisex|genderless",re.I)
COLORS={"black":"черный","white":"белый","grey":"серый","gray":"серый","graphite":"графитовый","navy":"темно-синий","blue":"синий","brown":"коричневый","beige":"бежевый","olive":"оливковый","khaki":"хаки","green":"зеленый","burgundy":"бордовый","red":"красный","черный":"черный","черном":"черный","белый":"белый","белом":"белый","серый":"серый","сером":"серый","бежевый":"бежевый","коричневый":"коричневый"}
def metadata(soup):
    out={}
    for tag in soup.select("meta[content]"):
        key=tag.get("property") or tag.get("name") or tag.get("itemprop")
        if key and tag["content"]:out[key.lower()]=tag["content"]
    return out
def audience(html):
    soup=BeautifulSoup(html,"html.parser")
    m=metadata(soup)
    text=" ".join([soup.title.get_text(" ",strip=True) if soup.title else "",m.get("description",""),m.get("og:description",""),m.get("og:title","")])
    if WOMEN.search(text) or any(FEMALE.search(urlsplit(a["href"]).path) or WOMEN.search(a.get_text(" ",strip=True)) for a in soup.select("a[href]")):return "mixed-or-other"
    if MEN.search(text):return "men"
    if UNISEX.search(text):return "unisex"
    return "unknown"
def amount(value):
    try:
        v=Decimal(str(value).replace(" ","").replace(",","."))
        return float(v) if v.is_finite() and v>0 else None
    except (InvalidOperation,ValueError):return None
def extract(html,url,shop_audience):
    soup=BeautifulSoup(html,"html.parser");m=metadata(soup)
    path=urlsplit(url).path
    uid=re.search(r"/tproduct/\d+-(\d+)-|/catalog/(\d{6,})-",path)
    if not uid:return None,"unrecognized_product_url"
    uid=next(x for x in uid.groups() if x)
    if not any(uid in (t.get("data-product-uid"),t.get("data-product-lid")) for t in soup.select("[data-product-uid],[data-product-lid]")):return None,"missing_product_identity"
    name=m.get("og:title","").strip();description=m.get("og:description") or m.get("description","")
    price=amount(m.get("product:price:amount") or m.get("og:price:amount") or m.get("price"))
    low=amount(m.get("lowprice"));high=amount(m.get("highprice"))
    if price is None and low is not None and low==high:price=low
    currency=m.get("product:price:currency") or m.get("pricecurrency","")
    if not name or price is None or currency.upper() not in ("RUB","RUR","₽"):return None,"missing_price_name_currency"
    text=name+" "+description+" "+path
    if FEMALE.search(text) or WOMEN.search(text):gender="excluded"
    elif MALE.search(text) or MEN.search(text) or UNISEX.search(text):gender="confirmed"
    elif shop_audience in ("men","unisex"):gender="store-confirmed"
    else:gender="unknown"
    if ARCHIVE.search(path) or re.search(r"outofstock|soldout|discontinued",m.get("product:availability",m.get("availability","")),re.I):return None,"archived_or_unavailable"
    color=m.get("product:color") or m.get("color")
    if not color:
        tokens=set(re.findall(r"[a-zа-яё]+",(name+" "+description).lower().replace("ё","е")))
        found={v for k,v in COLORS.items() if k in tokens}
        if len(found)==1:color=found.pop()
    image=m.get("og:image")
    if image:
        image=urljoin(url,image)
        if urlsplit(image).scheme!="https" or urlsplit(image).username or urlsplit(image).password:image=None
    return {"name":name[:300],"description":description[:4000],"url":url,"price":price,"currency":"RUB","image":image,"color":color,"audienceStatus":gender,"available":None,"source":"Python public metadata"},"ok"
def group(url):
    p=url.lower()
    for k,pat in [("bottom","pants|jeans|trouser|bryuk|dzhins"),("top","shirt|tee|futbol|rubash"),("layer","hoodie|sweater|cardigan|sviter"),("outer","coat|jacket|anorak|parka|palto|kurtk"),("shoe","shoe|boot|sneaker")]:
        if re.search(pat,p):return k
    return "other"
def balanced(urls):
    buckets={}
    for url in urls:buckets.setdefault(group(url),[]).append(url)
    out=[]
    while any(buckets.values()):
        for q in buckets.values():
            if q:out.append(q.pop(0))
    return out
def build(base):
    result={"shop":base,"audience":"unknown","products":[],"unknownAudience":[],"rejections":{},"discovered":0}
    def reject(k):result["rejections"][k]=result["rejections"].get(k,0)+1
    try:
        try:_,rules=get(urljoin(base,"/robots.txt"))
        except HTTPError as exc:
            if exc.code!=404:raise
            rules=""
        robot=RobotFileParser();robot.parse(rules.splitlines())
        def allowed(url):return canonical(url,base) is not None and robot.can_fetch(UA,url)
        if not allowed(base):result["stop"]="robots.txt";return result
        _,html=get(base);result["audience"]=audience(html)
        maps=[urljoin(base,"/sitemap.xml")]+re.findall(r"^Sitemap:\s*(\S+)",rules,re.M|re.I)
        seen=set();links=set()
        for url in maps:
            if len(seen)>=4:break
            if url in seen or not allowed(url):continue
            seen.add(url)
            try:_,xml=get(url)
            except HTTPError as exc:
                if exc.code in DENIAL:raise
                if exc.code==404:continue
                raise
            for tag in BeautifulSoup(xml,"html.parser").find_all("loc")[:3000]:
                u=canonical(tag.get_text(strip=True),base)
                if not u or not allowed(u):continue
                p=urlsplit(u).path
                if p.endswith(".xml") and u not in maps and len(maps)<16:maps.append(u)
                elif PRODUCT.search(p) and not ARCHIVE.search(p) and not FEMALE.search(p):links.add(u)
        result["discovered"]=len(links)
        deadline=time.monotonic()+70
        for url in balanced(sorted(links))[:24]:
            if time.monotonic()>deadline:break
            try:
                _,html=get(url);p,status=extract(html,url,result["audience"])
                if not p:reject(status)
                elif p["audienceStatus"]=="unknown":result["unknownAudience"].append(p)
                elif p["audienceStatus"]=="excluded":reject("excluded_audience")
                else:result["products"].append(p)
            except HTTPError as exc:
                reject("http_"+str(exc.code))
                if exc.code in DENIAL:result["stop"]="HTTP access denial";break
            except Exception as exc:reject(type(exc).__name__)
            time.sleep(.25)
    except Exception as exc:result["stop"]=str(exc)[:200]
    return result
if __name__=="__main__":
    results=[build(x) for x in SHOPS]
    with open("catalog-research.json","w",encoding="utf-8") as f:json.dump(results,f,ensure_ascii=False,indent=2)
    for r in results:
        print(json.dumps({"shop":r["shop"],"audience":r["audience"],"discovered":r["discovered"],"accepted":len(r["products"]),"unknownAudience":len(r["unknownAudience"]),"withColor":sum(bool(p["color"]) for p in r["products"]),"withPhoto":sum(bool(p["image"]) for p in r["products"]),"rejections":r["rejections"],"stop":r.get("stop"),"samples":r["products"][:2],"unknownSamples":r["unknownAudience"][:2]},ensure_ascii=False))
