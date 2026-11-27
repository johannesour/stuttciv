"""Marktstammdatenregister (Bundesnetzagentur): Stromerzeugungsanlagen in Betrieb → raw/mastr.json

Je Landkreis und Energieträger werden alle Anlagen seitenweise geladen (Filter nach Landkreis ist schnell,
nach Gemeinde langsam) und sofort je Gemeinde zu Anzahl und Bruttoleistung summiert.
Anlagen ab 1 MW werden einzeln behalten. Fortschritt wird in raw/mastr_cache.json gespeichert.
"""
import json
import time

import requests

from common import RAW, register

URL = "https://www.marktstammdatenregister.de/MaStR/Einheit/EinheitJson/GetErweiterteOeffentlicheEinheitStromerzeugung"
H = {"User-Agent": "Mozilla/5.0 (stuttciv open data pipeline)"}
TYPES = {"2495": "solar", "2496": "storage", "2497": "wind", "2493": "biomass", "2498": "hydro", "2410": "gas"}
KREISNAME = {"08111": "Stuttgart", "08115": "Böblingen", "08116": "Esslingen", "08117": "Göppingen", "08118": "Ludwigsburg", "08119": "Rems-Murr-Kreis"}
CACHE = RAW / "mastr_cache.json"
PAGE = 5000


def get(filter_, page):
    for attempt in range(6):
        try:
            r = requests.get(URL, params={"sort": "", "page": page, "pageSize": PAGE, "group": "", "filter": filter_}, headers=H, timeout=300)
            if r.ok:
                return r.json()
        except requests.RequestException:
            pass
        time.sleep(10 * (attempt + 1))
    raise RuntimeError(f"MaStR nicht erreichbar: {filter_} Seite {page}")


def main():
    cache = json.loads(CACHE.read_text()) if CACHE.exists() else {}
    cache = cache if "done" in cache else {"done": [], "gem": {}, "large": []}
    for kags, kname in KREISNAME.items():
        for tid, typ in TYPES.items():
            job = f"{kags}:{typ}"
            if job in cache["done"]:
                continue
            f = f"Landkreis~eq~'{kname}'~and~Betriebs-Status~eq~'35'~and~Energieträger~eq~'{tid}'"
            page, seen, total = 1, 0, None
            agg, large = {}, []
            while True:
                d = get(f, page)
                total = d["Total"]
                for u in d["Data"]:
                    g = u.get("Gemeindeschluessel") or "?"
                    kw = u.get("Bruttoleistung") or 0
                    a = agg.setdefault(g, [0, 0.0])
                    a[0] += 1
                    a[1] += kw
                    if kw >= 1000:
                        large.append({"gem": g, "type": typ, "name": u.get("EinheitName"), "kw": kw,
                                      "plant": u.get("KraftwerkName") or u.get("SolarparkName") or u.get("WindparkName")})
                seen += len(d["Data"])
                if seen >= total or not d["Data"]:
                    break
                page += 1
            for g, (n, kw) in agg.items():
                cache["gem"].setdefault(g, {})[typ] = [n, round(kw, 1)]
            cache["large"] += large
            cache["done"].append(job)
            CACHE.write_text(json.dumps(cache))
            print(f"  {kname:<16} {typ:<8} {total:>7} Anlagen, {sum(a[1] for a in agg.values()) / 1000:8.1f} MW", flush=True)
    path = RAW / "mastr.json"
    path.write_text(json.dumps(cache, ensure_ascii=False))
    register("mastr", URL, path, title="Marktstammdatenregister: öffentliche Einheitenübersicht Stromerzeugung",
             publisher="Bundesnetzagentur", homepage="https://www.marktstammdatenregister.de",
             license="Datenlizenz Deutschland – Namensnennung – 2.0", used_for=["Solaranlagen", "Speicher", "Windkraft", "Großanlagen"],
             vintage=f"abgerufen {time.strftime('%Y-%m-%d')}")


if __name__ == "__main__":
    main()
