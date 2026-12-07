"""Read public product-scoped color/attribute evidence, never infer selected variants."""
import json,re
from bs4 import BeautifulSoup
ALIASES={
"black":"черный","черный":"черный","черная":"черный","черном":"черный","white":"белый","белый":"белый","белая":"белый","белом":"белый",
"grey":"серый","gray":"серый","серый":"серый","серая":"серый","сером":"серый","graphite":"графитовый","графитовый":"графитовый",
"navy":"темно-синий","темно-синий":"темно-синий","dark blue":"темно-синий","blue":"синий","синий":"синий","light blue":"голубой","голубой":"голубой",
"beige":"бежевый","бежевый":"бежевый","бежевая":"бежевый","brown":"коричневый","коричневый":"коричневый","cream":"молочный","молочный":"молочный",
"olive":"оливковый","оливковый":"оливковый","khaki":"хаки","хаки":"хаки","green":"зеленый","зеленый":"зеленый","burgundy":"бордовый","бордовый":"бордовый",
"red":"красный","красный":"красный","pink":"розовый","розовый":"розовый","purple":"фиолетовый","фиолетовый":"фиолетовый",
"yellow":"желтый","желтый":"желтый","orange":"оранжевый","оранжевый":"оранжевый"}
def normalize(value):
    return ALIASES.get(re.sub(r"\s+"," ",str(value or "").lower().replace("ё","е").strip()))
def title_color(name):
    text=str(name).lower().replace("ё","е")
    for term in sorted(ALIASES,key=len,reverse=True):
        m=re.search(r"(?:\b(?:в цвете|цвет|color|colour)\s*[:\-]?\s*"+re.escape(term)+r"\s*$|\b"+re.escape(term)+r"\s*$)",text)
        if m:return ALIASES[term]
    return None
def evidence(html,uid,name,description):
    soup=BeautifulSoup(html,"html.parser")
    explicit=[];variants=[];attributes=[]
    def add(value,source):
        c=normalize(value)
        if c:explicit.append({"color":c,"source":source})
    for tag in soup.select("meta[content]"):
        key=(tag.get("property") or tag.get("name") or tag.get("itemprop") or "").lower()
        if key in {"product:color","color","colour"}:add(tag["content"],"product-meta")
    roots=[t for t in soup.select("[data-product-uid],[data-product-lid]") if uid in (t.get("data-product-uid"),t.get("data-product-lid"))]
    for root in roots[:3]:
        add(root.get("data-product-color"),"product-attribute")
        for t in root.select('[itemprop="color"], [data-product-color]')[:20]:
            add(t.get("content") or t.get("data-product-color") or t.get_text(" ",strip=True),"product-attribute")
        for t in root.select(".t-store__prod-popup__text,.t-store__prod-popup__descr,.t-store__prod-popup__characteristics")[:10]:
            text=t.get_text("\n",strip=True)[:3000]
            attributes.append(text)
            for m in re.finditer(r"(?:^|\n)\s*(?:цвет|color|colour)\s*:\s*([^\n;]+)",text,re.I):add(m[1],"product-characteristic")
        # A list of selectable colors is evidence of options, not the current selection.
        for t in root.select('select option,[data-option-value]')[:100]:
            v=normalize(t.get("data-option-value") or t.get("value") or t.get_text(" ",strip=True))
            if v and v not in variants:variants.append(v)
    for t in soup.select('script[type="application/ld+json"],script[type="application/json"]')[:20]:
        raw=t.string or ""
        if len(raw)>1000000:continue
        try:obj=json.loads(raw)
        except (ValueError,TypeError):continue
        stack=[obj];n=0
        while stack and n<4000:
            node=stack.pop();n+=1
            if isinstance(node,list):stack.extend(node[:100]);continue
            if not isinstance(node,dict):continue
            identity=str(node.get("uid") or node.get("productId") or node.get("sku") or "")
            if identity==uid:
                add(node.get("color"),"product-json")
                for c in node.get("characteristics",[]) if isinstance(node.get("characteristics"),list) else []:
                    if isinstance(c,dict) and str(c.get("title") or c.get("name")).lower() in {"цвет","color","colour"}:add(c.get("value"),"product-json-characteristic")
            stack.extend(v for v in node.values() if isinstance(v,(dict,list)))
    for m in re.finditer(r"(?:^|[\n;])\s*(?:цвет|color|colour)\s*:\s*([^\n;]+)",description or "",re.I):add(m[1],"description-characteristic")
    # Restore a single unambiguous color in the full product title or description.
    # Do not use prose that refers to a print, logo, contrast or another garment.
    if not explicit and not title_color(name):
        text=(name+" "+(description or "")).lower().replace("ё","е")
        if not re.search(r"принт|логотип|контраст|вышивк|print|logo|contrast|embroidery|сочетай|сочетать|pair with",text):
            hits=set()
            for term in sorted(ALIASES,key=len,reverse=True):
                pattern=r"(?<![\w-])"+re.escape(term)+r"(?![\w-])"
                if re.search(pattern,text):
                    hits.add(ALIASES[term]);text=re.sub(pattern," ",text)
            if len(hits)==1:explicit.append({"color":next(iter(hits)),"source":"single-text-color"})
    colors={e["color"] for e in explicit}
    title=title_color(name)
    if title:explicit.append({"color":title,"source":"title"})
    if len(colors)>1 or (title and colors and title not in colors):color=None;source="conflicting-text"
    elif colors:color=next(iter(colors));source="explicit-product-data"
    elif title:color=title;source="title"
    else:color=None;source="unknown"
    return {"color":color,"colorSource":source,"colorEvidence":explicit,"colorVariants":variants,"attributes":"; ".join(dict.fromkeys(attributes))[:4000]}
