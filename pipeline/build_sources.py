"""Quellen-Register → site/data/sources.json (für die Quellenseite)."""
import json
from common import SOURCES, write_json

reg = json.loads(SOURCES.read_text())
ORDER = ["gv_isys", "ba_gemband", "svb_bw", "pendleratlas", "vgrdl", "genesis", "zensus", "mastr", "regionalplan", "lep_bw", "btw25", "btw25_wkr", "abgeordnetenwatch", "wikipedia_people", "vg250", "copdem", "worldcover", "osm", "wikidata", "wmfi"]
out = []
for sid in sorted(reg, key=lambda s: ORDER.index(s) if s in ORDER else 99):
    e = reg[sid]
    out.append({"id": sid, **{k: e.get(k) for k in ("title", "publisher", "homepage", "license", "used_for", "vintage", "attribution", "attribution_links")}, "files": e["files"]})
write_json("sources.json", out)
