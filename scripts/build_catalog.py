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
from collections import Counter
from product_colors import evidence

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
def category_evidence(html,base):
    soup=BeautifulSoup(html,"html.parser")
    links={}
    for a in soup.select("a[href]")[:1800]:
        url=canonical(a["href"],base)
        if not url or url==base or PRODUCT.search(urlsplit(url).path):continue
        label=a.get_text(" ",strip=True)
        if WOMEN.search(label) or FEMALE.search(urlsplit(url).path):continue
        if MEN.search(label) or UNISEX.search(label) or MALE.search(urlsplit(url).path) or re.fullmatch(r"men|мужчинам|мужское",label,re.I):
            links[url]="explicit-category"
    return links
def scoped_product_evidence(html,base):
    soup=BeautifulSoup(html,"html.parser")
    result={}
    for a in soup.select("a[href]")[:2500]:
        url=canonical(a["href"],base)
        if url and PRODUCT.search(urlsplit(url).path) and not FEMALE.search(urlsplit(url).path):
            result[url]=True
    return result
def amount(value):
    try:
        v=Decimal(str(value).replace(" ","").replace(",","."))
        return float(v) if v.is_finite() and v>0 else None
    except (InvalidOperation,ValueError):return None
def extract(html,url,shop_audience,category_confirmed=False):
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
    elif category_confirmed:gender="confirmed"
    elif shop_audience in ("men","unisex"):gender="store-confirmed"
    else:
        # Only product-scoped attributes/JSON, not generic navigation or model appearance.
        explicit=[]
        for t in soup.select('[itemprop="audience"], [itemprop="gender"], [data-product-gender], [data-product-audience]'):
            explicit.append(t.get("content") or t.get("data-product-gender") or t.get("data-product-audience") or t.get_text(" ",strip=True))
        for t in soup.select('script[type="application/ld+json"]')[:10]:
            try:
                obj=json.loads(t.string or "")
                nodes=obj if isinstance(obj,list) else [obj]
                if isinstance(obj,dict):nodes+=obj.get("@graph",[]) if isinstance(obj.get("@graph"),list) else []
                for node in nodes:
                    if not isinstance(node,dict) or node.get("@type")!="Product":continue
                    a=node.get("audience")
                    if isinstance(a,dict):explicit.append(str(a.get("suggestedGender","")))
                    if isinstance(node.get("gender"),str):explicit.append(node["gender"])
            except (ValueError,TypeError):pass
        e=" ".join(explicit)
        if WOMEN.search(e) or re.search(r"\b(?:female|women|woman|girls)\b",e,re.I):gender="excluded"
        elif MEN.search(e) or UNISEX.search(e) or re.search(r"\b(?:male|men|man)\b",e,re.I):gender="confirmed"
        else:gender="unknown"
    if ARCHIVE.search(path) or re.search(r"outofstock|soldout|discontinued",m.get("product:availability",m.get("availability","")),re.I):return None,"archived_or_unavailable"
    color_data=evidence(html,uid,name,description)
    image=m.get("og:image")
    if image:
        image=urljoin(url,image)
        if urlsplit(image).scheme!="https" or urlsplit(image).username or urlsplit(image).password:image=None
    return {"name":name[:300],"description":description[:4000],"url":url,"price":price,"currency":"RUB","image":image,**color_data,"audienceStatus":gender,"available":None,"source":"Python public metadata"},"ok"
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
        category_links=category_evidence(html,base);category_products=set()
        # Official indexed men\'s section, verified again on every run; 404 is not proof of audience.
        if urlsplit(base).hostname=="theorlinesorg.com":category_links.setdefault(urljoin(base,"/catalog_men"),"official-indexed-category")
        result["audienceEvidence"]={"categories":list(category_links),"confirmedCategoryProducts":0}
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
        for cat in list(category_links)[:5]:
            if not allowed(cat):continue
            try:
                _,body=get(cat)
                # Revalidate category heading before transferring its audience.
                cs=BeautifulSoup(body,"html.parser");cm=metadata(cs)
                heading=" ".join([cs.title.get_text(" ",strip=True) if cs.title else "",cm.get("og:title","")])
                if WOMEN.search(heading):continue
                if MEN.search(heading) or UNISEX.search(heading) or MALE.search(urlsplit(cat).path):
                    category_products.update(u for u in scoped_product_evidence(body,base) if allowed(u))
            except HTTPError as exc:
                if exc.code in DENIAL:raise
                if exc.code!=404:raise
        links.update(u for u in category_products if not ARCHIVE.search(urlsplit(u).path))
        result["audienceEvidence"]["confirmedCategoryProducts"]=len(category_products)
        result["audienceEvidence"]["verifiedCategoryProductUrls"]=sorted(category_products)
        result["discovered"]=len(links)
        deadline=time.monotonic()+220
        for url in balanced(sorted(links))[:100]:
            if time.monotonic()>deadline:break
            try:
                _,html=get(url);p,status=extract(html,url,result["audience"],url in category_products)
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
        print(json.dumps({"shop":r["shop"],"audience":r["audience"],"discovered":r["discovered"],"audienceEvidence":r.get("audienceEvidence",{}),"accepted":len(r["products"]),"unknownAudience":len(r["unknownAudience"]),"withColor":sum(bool(p["color"]) for p in r["products"]),"withPhoto":sum(bool(p["image"]) for p in r["products"]),"rejections":r["rejections"],"stop":r.get("stop"),"samples":r["products"][:2],"unknownSamples":r["unknownAudience"][:2]},ensure_ascii=False))
