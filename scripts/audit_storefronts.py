"""Read-only, bounded storefront diagnostics; never publishes or imports products."""
import json
import re
import urllib.robotparser
from urllib.parse import urljoin, urlsplit
from urllib.request import Request, build_opener, HTTPRedirectHandler
from urllib.error import HTTPError
from bs4 import BeautifulSoup
from playwright.sync_api import sync_playwright

SHOPS = ["https://all-onlineshop.ru/", "https://hommeplusless.com/", "https://stichmoscow.com/", "https://theorlinesorg.com/", "https://noconcept.ru/"]
UA = "OutfitFinder/0.1 (public catalog reader)"
class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs):
        return None
opener = build_opener(NoRedirect())
def get(url):
    with opener.open(Request(url, headers={"User-Agent": UA}), timeout=12) as res:
        return res.status, res.read(4_000_001).decode("utf-8", "replace")
def summarize(html, base):
    soup = BeautifulSoup(html, "html.parser")
    links = []
    for a in soup.select("a[href]"):
        u = urljoin(base, a["href"])
        if urlsplit(u).netloc == urlsplit(base).netloc and re.search(r"/(?:tproduct|product|catalog|shop)/",urlsplit(u).path):
            if u not in links: links.append(u)
    return {"title": soup.title.get_text(strip=True)[:120] if soup.title else "",
            "bytes": len(html), "tilda": bool(re.search(r"tilda-blocks|t-store__|data-tilda-project-id", html)),
            "product_blocks":len(soup.select("[data-product-uid], [data-product-lid]")),
            "jsonld":len(soup.select('script[type="application/ld+json"]')),
            "links":len(links), "examples":links[:8],
            "attributes":sorted({k for tag in soup.select("[data-product-uid], [data-product-lid]")[:20] for k in tag.attrs if k.startswith("data-product-")}),
            "store_parts":len(soup.select("[data-storepart-uid], [data-storepartuid]"))}
def audit(base, browser):
    result = {"shop":base}
    origin = urlsplit(base).netloc
    robot = urllib.robotparser.RobotFileParser()
    try:
        try: _, rules = get(urljoin(base,"/robots.txt"))
        except HTTPError as exc:
            if exc.code != 404: raise
            rules = ""
        robot.parse(rules.splitlines())
        def allowed(url):
            u=urlsplit(url)
            return u.scheme=="https" and u.netloc==origin and not re.search(r"/(?:account|login|cart|checkout|admin|profile)(?:/|$)",u.path,re.I) and robot.can_fetch(UA,url)
        if not allowed(base):
            return {**result,"stop":"robots.txt"}
        status, html = get(base)
        result["http"] = {"status":status,**summarize(html,base)}
        context=browser.new_context(user_agent=UA,service_workers="block")
        try:
            page=context.new_page()
            count=0
            denied=False
            def route_handler(route):
                nonlocal count
                count+=1
                req=route.request
                if count>80 or denied or req.method!="GET" or not allowed(req.url) or req.resource_type not in {"document","script","stylesheet","xhr","fetch"}:
                    route.abort()
                else:
                    route.continue_()
            def response_handler(res):
                nonlocal denied
                if res.status in {401,403,429}: denied=True
            page.route("**/*",route_handler)
            page.on("response",response_handler)
            response=page.goto(base,wait_until="domcontentloaded",timeout=18000)
            if response and response.status==200 and not denied:
                page.wait_for_timeout(2500)
            result["browser"]={"status":response.status if response else None,"requests":count,"denied":denied}
            if not denied and response and response.status==200:
                result["browser"].update(summarize(page.content(),base))
        except Exception as exc:
            result["browser_error"]=str(exc)[:300]
        finally:
            context.close()
    except Exception as exc:
        result["stop"]=str(exc)[:300]
    return result
if __name__=="__main__":
    with sync_playwright() as p:
        browser=p.chromium.launch(headless=True)
        results=[audit(shop,browser) for shop in SHOPS]
        browser.close()
    with open("storefront-audit.json","w",encoding="utf-8") as f:
        json.dump(results,f,ensure_ascii=False,indent=2)
    print(json.dumps(results,ensure_ascii=False,indent=2))
