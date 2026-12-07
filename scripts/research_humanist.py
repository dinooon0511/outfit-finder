"""Bounded HUMANIST-only public catalog research, with no automatic publishing."""
import json
from build_catalog import build, MEN, WOMEN, UNISEX
import re
from product_colors import normalize
from audit_storefronts import get, summarize, UA, canonical, DENIAL
from urllib.robotparser import RobotFileParser
from urllib.parse import urljoin
from urllib.error import HTTPError
import time
base="https://humanist.clothing/"
result=build(base)
# Product-specific descriptions are already extracted into attributes by product_colors.
clothing=re.compile(r"брюк|джинс|футбол|лонгслив|рубаш|свитер|джемпер|кардиган|худи|толстовк|куртк|бомбер|пальто|пиджак|шорт|кроссов|ботин|жилет",re.I)
accessory=re.compile(r"^(?:сумк|барсетк|рюкзак|диффузор|парфюм|аромат|свеч|ремень|шапк|кепк|шарф|кошелек)",re.I)
rows=result["products"]+result["unknownAudience"]
result["products"]=[];result["unknownAudience"]=[]
for p in rows:
    name=p["name"];attrs=p.get("attributes","")
    if not clothing.search(name) or accessory.search(name):
        result["rejections"]["non_clothing"]=result["rejections"].get("non_clothing",0)+1
        continue
    text=name+" "+p.get("description","")+" "+attrs
    explicit_unisex=bool(UNISEX.search(text))
    if WOMEN.search(text) and not explicit_unisex:
        result["rejections"]["female_description"]=result["rejections"].get("female_description",0)+1
        continue
    if explicit_unisex or MEN.search(text):
        p["audienceStatus"]="confirmed"
    # Preserve named alternatives, never assign one to an ambiguous variant.
    variants=set(p.get("colorVariants",[]))
    for line in attrs.splitlines():
        if re.search(r"вариант|цвет",line,re.I):
            for token in re.findall(r"черн[а-я]*|чёрн[а-я]*|светло-сер[а-я]*|графитов[а-я]*|бел[а-я]*|бежев[а-я]*|коричнев[а-я]*|син[а-я]*",line,re.I):
                variants.add(token.lower().replace("ё","е"))
    p["observedColorWords"]=sorted(variants)
    if p.get("audienceStatus")=="unknown":result["unknownAudience"].append(p)
    else:result["products"].append(p)
with open("humanist-research.json","w",encoding="utf-8") as f:json.dump(result,f,ensure_ascii=False,indent=2)
print(json.dumps({"shop":base,"discovered":result["discovered"],"accepted":len(result["products"]),"unknownAudience":len(result["unknownAudience"]),"withColor":sum(bool(p.get("color")) for p in result["products"]),"rejections":result["rejections"],"stop":result.get("stop"),"samples":result["products"][:3],"unknownSamples":result["unknownAudience"][:3]},ensure_ascii=False))
