"""Inspect public dynamic storefront responses using normal browser navigation.
Same-origin requests only; no guessed endpoints, cookies export or access bypass."""
import json,re,time
from urllib.parse import urlsplit,urljoin
from urllib.robotparser import RobotFileParser
from urllib.error import HTTPError
from playwright.sync_api import sync_playwright
from audit_storefronts import get,canonical,UA,DENIAL
from product_colors import evidence,normalize
def inspect(shop,browser):
    base=shop["shop"];result={"shop":base,"pages":[]}
    if shop.get("stop"):return {**result,"stop":shop["stop"]}
    try:
        try:_,rules=get(urljoin(base,"/robots.txt"))
        except HTTPError as exc:
            if exc.code!=404:raise
            rules=""
        robot=RobotFileParser();robot.parse(rules.splitlines())
        def allowed(url):
            return canonical(url,base) is not None and robot.can_fetch(UA,url)
        if not allowed(base):return {**result,"stop":"robots.txt"}
        context=browser.new_context(user_agent=UA,service_workers="block")
        try:
            page=context.new_page();denied=False;count=0;responses=[]
            def route_handler(route):
                nonlocal count
                req=route.request
                if denied or count>=65 or req.method!="GET" or not allowed(req.url) or req.resource_type not in {"document","script","stylesheet","xhr","fetch"}:route.abort()
                else:count+=1;route.continue_()
            def response_handler(res):
                nonlocal denied
                if res.status in DENIAL:denied=True
                if res.request.resource_type in {"xhr","fetch"} and len(responses)<20 and allowed(res.url):responses.append(res)
            page.route("**/*",route_handler);page.on("response",response_handler)
            rows=shop["products"]+shop.get("unknownAudience",[])
            selected=[p for p in rows if not p.get("color") or p.get("audienceStatus")=="unknown"][:4]
            for p in selected:
                if denied:break
                if not allowed(p["url"]):continue
                count=0;responses.clear()
                record={"url":p["url"],"responses":[]}
                try:
                    res=page.goto(p["url"],wait_until="domcontentloaded",timeout=12000)
                    record["status"]=res.status if res else None
                    if res and res.status==200 and not denied:
                        page.wait_for_timeout(1200)
                        path=urlsplit(p["url"]).path
                        uid=re.search(r"/tproduct/\d+-(\d+)-|/catalog/(\d{6,})-",path)
                        if uid:
                            uid=next(x for x in uid.groups() if x)
                            html=page.content()
                            if len(html)<=4_000_000:record["renderedEvidence"]=evidence(html,uid,p["name"],p.get("description",""))
                        for response in list(responses):
                            info={"path":urlsplit(response.url).path,"status":response.status}
                            if response.status==200 and "json" in response.headers.get("content-type","").lower():
                                length=response.headers.get("content-length","")
                                if length.isdigit() and int(length)<=500_000:
                                    try:
                                        obj=response.json()
                                        info["keys"]=list(obj)[:25] if isinstance(obj,dict) else ["array"] if isinstance(obj,list) else []
                                        info["hasColorFields"]=bool(re.search(r'"(?:color|colour|characteristics|offers|variants)"',json.dumps(obj,ensure_ascii=False),re.I))
                                    except Exception:info["parseError"]=True
                            record["responses"].append(info)
                except Exception as exc:record["error"]=str(exc)[:180]
                finally:
                    result["pages"].append(record)
                    try:page.goto("about:blank",timeout=2000)
                    except Exception:pass
                time.sleep(.5)
            if denied:result["stop"]="HTTP access denial"
        finally:context.close()
    except Exception as exc:result["stop"]=str(exc)[:200]
    return result
if __name__=="__main__":
    catalog=json.load(open("catalog-research.json",encoding="utf-8"))
    with sync_playwright() as p:
        browser=p.chromium.launch(headless=True)
        results=[inspect(s,browser) for s in catalog]
        browser.close()
    with open("dynamic-research.json","w",encoding="utf-8") as f:json.dump(results,f,ensure_ascii=False,indent=2)
    for r in results:print(json.dumps({"shop":r["shop"],"pages":len(r["pages"]),"responses":sum(len(p["responses"]) for p in r["pages"]),"renderedColors":sum(bool(p.get("renderedEvidence",{}).get("color")) for p in r["pages"]),"stop":r.get("stop")},ensure_ascii=False))
