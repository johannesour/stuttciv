"""Quellen-Register → site/data/sources.json (für die Quellenseite)."""
import json
from common import SOURCES, write_json

reg = json.loads(SOURCES.read_text())
ORDER = ["gv_isys", "ba_gemband", "pendleratlas", "vgrdl", "btw25", "genesis", "zensus", "vg250", "copdem", "worldcover", "osm", "wikidata"]
out = []
for sid in sorted(reg, key=lambda s: ORDER.index(s) if s in ORDER else 99):
    e = reg[sid]
    out.append({"id": sid, **{k: e.get(k) for k in ("title", "publisher", "homepage", "license", "used_for", "vintage")}, "files": e["files"]})
write_json("sources.json", out)
