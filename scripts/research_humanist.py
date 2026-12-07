"""Bounded HUMANIST-only public catalog research, with no automatic publishing."""
import json
from build_catalog import build
from audit_storefronts import get, summarize, UA, canonical, DENIAL
from urllib.robotparser import RobotFileParser
from urllib.parse import urljoin
from urllib.error import HTTPError
import time
base="https://humanist.clothing/"
result=build(base)
with open("humanist-research.json","w",encoding="utf-8") as f:json.dump(result,f,ensure_ascii=False,indent=2)
print(json.dumps({"shop":base,"discovered":result["discovered"],"accepted":len(result["products"]),"unknownAudience":len(result["unknownAudience"]),"withColor":sum(bool(p.get("color")) for p in result["products"]),"rejections":result["rejections"],"stop":result.get("stop"),"samples":result["products"][:3],"unknownSamples":result["unknownAudience"][:3]},ensure_ascii=False))
