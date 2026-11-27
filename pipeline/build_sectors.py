"""SV-Beschäftigte am Arbeitsort nach Wirtschaftsbereichen je Gemeinde (Stat. Landesamt BW, 30.06.2024)
→ raw/stats_sectors.json

Quelle ist der Statistische Bericht A VI 5 (PDF). Je Gemeinde: insgesamt, Produzierendes Gewerbe,
Handel/Verkehr/Gastgewerbe, sonstige Dienstleistungen, Frauen, Teilzeit, Auszubildende.
„.“ bedeutet geheimgehalten; die fehlende Zahl wird, wenn möglich, aus der Differenz ergänzt.
"""
import json
import re

import pdfplumber

from common import RAW, KREISE, fetch

URL = "https://www.statistik-bw.de/fileadmin/user_upload/Service/Veroeff/Statistische_Berichte/315324001.pdf"
pdf = fetch("svb_bw", URL, name="svb_gemeinden_2024.pdf",
            title="Sozialversicherungspflichtig Beschäftigte in den Gemeinden Baden-Württembergs (Statistischer Bericht A VI 5)",
            publisher="Statistisches Landesamt Baden-Württemberg", homepage="https://www.statistik-bw.de",
            license="Vervielfältigung und Verbreitung mit Quellenangabe gestattet", vintage="Stichtag 30.06.2024",
            used_for=["Beschäftigte nach Wirtschaftsbereichen je Gemeinde", "Teilzeit", "Auszubildende"])

num = lambda t: None if t == "." else int(t.replace(".", ""))
NUM = r"(\d{1,3}(?:\.\d{3})*|\.)"
left = re.compile(rf"^(\d{{3}}) (\d{{3}}) (.+?) {NUM} {NUM} {NUM} {NUM} {NUM} {NUM}$")
right = re.compile(rf"^{NUM} {NUM} {NUM} {NUM} {NUM} {NUM} {NUM} {NUM} (.+)$")

out = {}
with pdfplumber.open(pdf) as p:
    # Region Stuttgart steht auf den Seiten 4–11 (Doppelseiten: links Bereiche, rechts weitere Merkmale)
    for i in range(3, 11, 2):
        L = [l.strip() for l in (p.pages[i].extract_text() or "").splitlines()]
        R = [l.strip() for l in (p.pages[i + 1].extract_text() or "").splitlines()]
        rrows = [m for m in map(right.match, R) if m]
        # rechte Seite über den Namen zuordnen (gleiche Namen in Reihenfolge, z. B. „Altdorf“ in BB und ES)
        from collections import defaultdict, deque
        byname = defaultdict(deque)
        for r in rrows:
            byname[r.group(9).strip()].append(r)
        rows_l = [l for l in L if re.match(r"^\d{3} ", l)]
        for line in rows_l:
            m = left.match(line)
            if not m:
                continue
            q = byname.get(m.group(3).strip())
            r = q.popleft() if q else None
            if not m or m.group(2) == "":
                continue
            ags = "08" + m.group(1) + m.group(2)
            if ags[:5] not in KREISE:
                continue
            tot, prod, trade, serv, men, women = (num(m.group(k)) for k in range(4, 10))
            vals = [prod, trade, serv]
            if tot is not None and vals.count(None) == 1:
                vals[vals.index(None)] = tot - sum(v for v in vals if v is not None)
            elif tot is not None and vals.count(None) == 2 and serv is not None:
                vals = [None, None, serv]   # zwei Werte geheim: nur Summe bekannt
            d = {"svb_work_2024": tot, "sec_prod": vals[0], "sec_trade": vals[1], "sec_serv": vals[2], "svb_women": women}
            if r:
                g = [num(r.group(k)) for k in range(1, 9)]
                d.update({"svb_parttime": g[2], "svb_apprentices": g[4]})
            out[ags] = {k: v for k, v in d.items() if v is not None}

# Stadtkreis Stuttgart steht als „111 000 SKR …“ – Zeile passt ins Muster, prüfen
missing = [a for a in json.loads((RAW.parent / "site/data/cities.json").read_text()) if a["id"] not in out]
print(f"  {len(out)} Gemeinden gelesen, fehlend: {[m['name'] for m in missing][:10]}")
st = out.get("08111000", {})
print(f"  Stuttgart: {st}")
(RAW / "stats_sectors.json").write_text(json.dumps(out, ensure_ascii=False))
