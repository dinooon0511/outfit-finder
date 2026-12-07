"""Bounded read-only research of public storefronts. No catalogue publishing."""
import json
import re
import time
import urllib.robotparser
from urllib.parse import urljoin, urlsplit, urlunsplit
from urllib.request import Request, build_opener, HTTPRedirectHandler
from urllib.error import HTTPError
from bs4 import BeautifulSoup
from playwright.sync_api import sync_playwright

SHOPS = ["https://all-onlineshop.ru/", "https://hommeplusless.com/", "https://stichmoscow.com/", "https://theorlinesorg.com/", "https://noconcept.ru/"]
UA = "OutfitFinder/0.1 (public catalog reader)"
MAX_PAGES = 10
MAX_MAPS = 2
MAX_BYTES = 4_000_000
DENIAL = {401, 403, 429}
PRIVATE = re.compile(r"/(?:account|login|cart|checkout|admin|profile|auth|order|search|personal)(?:/|$)", re.I)
PRODUCT = re.compile(r"/(?:tproduct|product|products|item)/[^/]+/?$|/catalog/\d{6,}-[^/]+/?$|/shop/(?:men|mens)/\d+/?$", re.I)
CATEGORY = re.compile(r"catalog|collection|shop|menswear|(?:^|[/_-])men(?:[/_-]|$)|мужск|каталог|одежд|магазин|unisex|унисекс", re.I)
FEMALE = re.compile(r"(?:^|[/_-])(?:women|woman|female|kids|girls)(?:[/_-]|$)|женск|детск", re.I)
MALE = re.compile(r"(?:^|[/_-])(?:men|mens|menswear|unisex)(?:[/_-]|$)|мужск|унисекс", re.I)
COLOR = re.compile(r"(?:цвет|colou?r)\s*[:：]\s*([^;\n]{2,55})", re.I)
class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs):
        return None
opener = build_opener(NoRedirect())
def get(url):
    with opener.open(Request(url, headers={"User-Agent": UA}), timeout=8) as res:
        data = res.read(MAX_BYTES + 1)
        if len(data)>MAX_BYTES:
            raise ValueError("body exceeds limit")
        return res.status, data.decode("utf-8", "replace")
def canonical(raw, base):
    try:
        u=urlsplit(urljoin(base,raw))
        if u.scheme!="https" or u.netloc!=urlsplit(base).netloc or PRIVATE.search(u.path):
            return None
        return urlunsplit((u.scheme,u.netloc,u.path,"",""))
    except ValueError:
        return None
def discover(html, base):
    soup=BeautifulSoup(html,"html.parser")
    result={}
    for a in soup.select("a[href]")[:2500]:
        url=canonical(a["href"],base)
        if not url or url==base or urlsplit(url).path=="/": continue
        label=a.get_text(" ",strip=True)[:100]
        path=urlsplit(url).path
        if FEMALE.search(path+" "+label): continue
        kind="product" if PRODUCT.search(path) else "category" if CATEGORY.search(path+" "+label) else None
        if kind:
            result[url]={"url":url,"kind":kind,"label":label,"male_hint":bool(MALE.search(path+" "+label))}
    return list(result.values())
def summarize(html, base):
    soup=BeautifulSoup(html,"html.parser")
    meta={}
    for tag in soup.select("meta[content]"):
        k=tag.get("property") or tag.get("name") or tag.get("itemprop")
        if k and re.search(r"price|color|colour|og:title|og:image|description|availability|currency",k,re.I):
            meta[k]=tag["content"][:250]
    blocks=soup.select("[data-product-uid], [data-product-lid], [data-product-name], [data-product-price]")
    attrs=[]
    for tag in blocks[:3]:
        attrs.append({k:str(v)[:250] for k,v in tag.attrs.items() if k.startswith("data-product-")})
    structured=[]
    def walk(v, depth=0):
        if depth>16 or len(structured)>=5:return
        if isinstance(v,dict):
            if v.get("@type")=="Product" or ("price" in v and ("name" in v or "title" in v)):
                structured.append({"keys":sorted(v.keys())[:40],"sample":{k:str(v[k])[:250] for k in ("name","title","price","priceCurrency","color","image","material","category","offers","url") if k in v}})
            for x in list(v.values())[:100]:
                if isinstance(x,(dict,list)):walk(x,depth+1)
        elif isinstance(v,list):
            for x in v[:100]:walk(x,depth+1)
    for tag in soup.select('script[type="application/ld+json"],script[type="application/json"]')[:20]:
        raw=tag.string or ""
        if len(raw)>1_000_000:continue
        try:walk(json.loads(raw))
        except (ValueError,TypeError):pass
    visible=soup.get_text("\n",strip=True)
    colors=[m.group(0)[:80] for m in list(COLOR.finditer(visible))[:5]]
    price_text=re.findall(r"\d[\d \u00a0]{0,12}\s*(?:₽|руб\.?)",visible,re.I)[:5]
    pictures=[]
    for tag in soup.select("img, [data-original], [data-bg], [data-src]")[:100]:
        for k in ("data-original","data-src","data-bg","src"):
            v=tag.get(k)
            if isinstance(v,str) and re.search(r"\.(?:jpg|jpeg|png|webp)(?:\?|$)",v,re.I):
                u=urljoin(base,v)
                if urlsplit(u).scheme=="https" and not re.search(r"logo|icon|sprite",u,re.I) and u not in pictures:pictures.append(u[:300])
    links=discover(html,base)
    parts=[]
    for tag in soup.select("[data-storepart-uid], [data-storepartuid], [data-storepart], [data-tilda-project-id]")[:10]:
        parts.append({k:str(v)[:100] for k,v in tag.attrs.items() if k.startswith("data-storepart") or k=="data-tilda-project-id"})
    return {"title":soup.title.get_text(strip=True)[:120] if soup.title else "",
            "bytes":len(html),"tilda":bool(re.search(r"tilda-blocks|t-store__|data-tilda-project-id",html)),
            "product_blocks":len(blocks),"attribute_samples":attrs,"structured_products":structured,
            "metadata":meta,"visible_prices":price_text,"visible_colors":colors,"image_candidates":pictures[:5],
            "store_parts":parts,"categories":sum(x["kind"]=="category" for x in links),
            "products":sum(x["kind"]=="product" for x in links),"link_examples":links[:12]}
def audit(base,browser):
    result={"shop":base,"pages":[],"sitemaps":[]}
    robot=urllib.robotparser.RobotFileParser()
    denied=False
    start=time.monotonic()
    try:
        try:_,rules=get(urljoin(base,"/robots.txt"))
        except HTTPError as exc:
            if exc.code!=404:raise
            rules=""
        robot.parse(rules.splitlines())
        def allowed(url):
            return canonical(url,base) is not None and robot.can_fetch(UA,url)
        if not allowed(base):return {**result,"stop":"robots.txt"}
        context=browser.new_context(user_agent=UA,service_workers="block")
        try:
            page=context.new_page()
            count=0
            accepted=0
            def route_handler(route):
                nonlocal count,accepted
                count+=1
                req=route.request
                if accepted>=80 or denied or req.method!="GET" or not allowed(req.url) or req.resource_type not in {"document","script","stylesheet","xhr","fetch"}:
                    route.abort()
                else:
                    accepted+=1
                    route.continue_()
            def response_handler(res):
                nonlocal denied
                if res.status in DENIAL:denied=True
            page.route("**/*",route_handler)
            page.on("response",response_handler)
            queue=[{"url":base,"kind":"entry","male_hint":False}]
            seen=set()
            browser_pages=0
            category_pages=0
            product_pages=0
            def enqueue(items):
                known=seen|{x["url"] for x in queue}
                for item in items:
                    if item["url"] not in known and allowed(item["url"]):
                        queue.append(item);known.add(item["url"])
            def maps():
                nonlocal denied
                candidates=[urljoin(base,"/sitemap.xml")]
                candidates[:0]=re.findall(r"^Sitemap:\s*(\S+)",rules,re.M|re.I)
                done=set()
                for url in candidates:
                    if len(done)>=MAX_MAPS or denied:break
                    if url in done or not allowed(url):continue
                    done.add(url)
                    try:
                        status,xml=get(url)
                        soup=BeautifulSoup(xml,"html.parser")
                        locs=[tag.get_text(strip=True) for tag in soup.find_all("loc")[:2000]]
                        items=[]
                        for raw in locs:
                            u=canonical(raw,base)
                            if not u or not allowed(u) or FEMALE.search(urlsplit(u).path):continue
                            if urlsplit(u).path.endswith(".xml"):
                                if raw not in candidates and len(candidates)<12:candidates.append(raw)
                            elif PRODUCT.search(urlsplit(u).path):
                                items.append({"url":u,"kind":"product","male_hint":bool(MALE.search(u))})
                            elif CATEGORY.search(urlsplit(u).path):
                                items.append({"url":u,"kind":"category","male_hint":bool(MALE.search(u))})
                        enqueue(items)
                        result["sitemaps"].append({"url":url,"status":status,"locations":len(locs),"candidates":len(items)})
                    except HTTPError as exc:
                        result["sitemaps"].append({"url":url,"status":exc.code})
                        if exc.code in DENIAL:denied=True
                    except Exception as exc:result["sitemaps"].append({"url":url,"error":str(exc)[:200]})
            while queue and len(seen)<MAX_PAGES and not denied and time.monotonic()-start<65:
                # Reserve room for cards, prioritize observed male navigation.
                queue.sort(key=lambda x:(0 if x["kind"]=="entry" else 1 if x["kind"]=="category" and category_pages<3 else 2 if x["kind"]=="product" else 3,not x["male_hint"]))
                item=queue.pop(0);url=item["url"]
                if url in seen or not allowed(url):continue
                if item["kind"]=="category" and category_pages>=4:continue
                if item["kind"]=="product" and product_pages>=4:continue
                seen.add(url)
                category_pages+=item["kind"]=="category"
                product_pages+=item["kind"]=="product"
                record={**item}
                result["pages"].append(record)
                try:
                    status,html=get(url)
                    record["http"]={"status":status,**summarize(html,url)}
                    enqueue(discover(html,url))
                except HTTPError as exc:
                    record["http"]={"status":exc.code}
                    if exc.code in DENIAL:denied=True
                    continue
                except Exception as exc:
                    record["http_error"]=str(exc)[:200]
                    continue
                if item["kind"]=="entry":maps()
                if denied:break
                # Render at most three samples where ordinary HTML lacks useful product data.
                info=record["http"]
                if browser_pages<3 and not info["structured_products"] and not info["product_blocks"]:
                    browser_pages+=1;count=0;accepted=0
                    try:
                        response=page.goto(url,wait_until="domcontentloaded",timeout=12000)
                        if response and response.status==200 and not denied:
                            page.wait_for_timeout(1200)
                        record["browser"]={"status":response.status if response else None,"requests_seen":count,"requests_allowed":accepted,"denied":denied}
                        if response and response.status==200 and not denied:
                            rendered=page.content()
                            if len(rendered)<=MAX_BYTES:
                                record["browser"].update(summarize(rendered,url))
                                enqueue(discover(rendered,url))
                    except Exception as exc:record["browser_error"]=str(exc)[:200]
                    finally:
                        try:page.goto("about:blank",timeout=2000)
                        except Exception:pass
                time.sleep(0.3)
            result["summary"]={"pages":len(seen),"categories":category_pages,"cards":product_pages,"rendered":browser_pages,"remaining":len(queue),"access_denied":denied}
            if denied:result["stop"]="HTTP access denial"
        finally:context.close()
    except Exception as exc:result["stop"]=str(exc)[:300]
    return result
if __name__=="__main__":
    with sync_playwright() as p:
        browser=p.chromium.launch(headless=True)
        results=[audit(shop,browser) for shop in SHOPS]
        browser.close()
    with open("storefront-audit.json","w",encoding="utf-8") as f:
        json.dump(results,f,ensure_ascii=False,indent=2)
    print(json.dumps(results,ensure_ascii=False,indent=2))
