"""Inspect public KRAKATAU catalog scripts and rendered links without accessing private APIs."""
import json,re,time
from urllib.parse import urljoin,urlsplit
from urllib.robotparser import RobotFileParser
from urllib.error import HTTPError
from bs4 import BeautifulSoup
from playwright.sync_api import sync_playwright
from audit_storefronts import get,canonical,UA,DENIAL,summarize
BASE="https://ru.krakatauwear.com"
ENTRY=BASE+"/collections/mens-pants"
def report():
    out={"shop":BASE,"entry":ENTRY,"scripts":[],"responses":[]}
    robot=RobotFileParser()
    try:
        try:_,rules=get(BASE+"/robots.txt")
        except HTTPError as exc:
            if exc.code!=404:raise
            rules=""
        robot.parse(rules.splitlines())
        def allowed(url):
            return canonical(url,BASE) is not None and robot.can_fetch(UA,url)
        if not allowed(ENTRY):return {**out,"stop":"robots.txt"}
        delay=max(1,robot.crawl_delay(UA) or robot.crawl_delay("*") or 0)
        if delay>10:return {**out,"stop":"crawl delay exceeds research budget"}
        time.sleep(delay)
        _,html=get(ENTRY)
        soup=BeautifulSoup(html,"html.parser")
        for t in soup.select("script:not([src])")[:100]:
            raw=t.string or t.get_text()
            if len(raw)>1000000:continue
            links=list(dict.fromkeys(re.findall(r'(?:https://ru\.krakatauwear\.com)?/(?:collections/[^/"\s]+/)?products/[^"\'<>\s?\\]+',raw)))[:20]
            fields=sorted(set(re.findall(r'["\']?(product_id|productId|variants|price|images|available|sku|color|colour|handle)["\']?\s*:',raw,re.I)))
            if links or fields:out["scripts"].append({"length":len(raw),"fields":fields,"links":links})
        out["http"]=summarize(html,ENTRY)
        with sync_playwright() as p:
            browser=p.chromium.launch(headless=True)
            ctx=browser.new_context(user_agent=UA,service_workers="block")
            page=ctx.new_page()
            stopped=False;count=0;last=time.monotonic()
            def route(r):
                nonlocal count,last
                q=r.request
                if stopped or count>=45 or q.method!="GET" or not allowed(q.url) or q.resource_type not in {"document","script","stylesheet","xhr","fetch"}:r.abort();return
                time.sleep(max(0,delay-(time.monotonic()-last)))
                if stopped:r.abort();return
                count+=1;last=time.monotonic();r.continue_()
            def response(r):
                nonlocal stopped
                if r.status in DENIAL:stopped=True
                if r.request.resource_type in {"xhr","fetch"} and len(out["responses"])<20:out["responses"].append({"path":urlsplit(r.url).path,"status":r.status,"contentType":r.headers.get("content-type","")})
            page.route("**/*",route);page.on("response",response)
            try:
                res=page.goto(ENTRY,wait_until="domcontentloaded",timeout=45000)
                if not stopped:page.wait_for_timeout(1500)
                out["browserStatus"]=res.status if res else None
                if not stopped:out["rendered"]=summarize(page.content(),ENTRY)
            except Exception as exc:out["browserError"]=str(exc)[:300]
            out["browserRequests"]=count
            if stopped:out["stop"]="HTTP access denial"
            ctx.close();browser.close()
    except Exception as exc:out["stop"]=str(exc)[:250]
    return out
if __name__=="__main__":
    result=report()
    with open("krakatau-dynamic.json","w",encoding="utf-8") as f:json.dump(result,f,ensure_ascii=False,indent=2)
    print(json.dumps(result,ensure_ascii=False))
