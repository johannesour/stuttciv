"""Regionalplan Stuttgart als XPlanung-Datensatz (XPlanGML 6.0) → raw/regionalplan_stuttgart_xplan.zip

Bezogen über den Atom-Feed des Geoportals Raumordnung Baden-Württemberg (gelistet auf GovData).
Lizenz laut Feed: Datenlizenz Deutschland – Namensnennung – 2.0 mit Copyright-Vermerk
„© Daten aus dem Geoportal Raumordnung Baden-Württemberg, Stand …“.
"""
from common import fetch

URL = "https://www.geoportal-raumordnung-bw.de/store/data/buckets/org/2/94ee2a7a-ea57-4bfd-bdc1-271512a2c339/zip"
STAND = "07.05.2026"   # <updated> des Atom-Feeds

fetch("regionalplan", URL, name="regionalplan_stuttgart_xplan.zip",
      title="Regionalplan Stuttgart, XPlanung-Datensatz (XPlanGML 6.0)",
      publisher=f"© Daten aus dem Geoportal Raumordnung Baden-Württemberg, Stand {STAND} (Verband Region Stuttgart)",
      homepage="https://ckan.govdata.de/dataset/xplanung-datensatz-regionalplan-stuttgart",
      license="Datenlizenz Deutschland – Namensnennung – 2.0",
      used_for=["Unterzentren und Kleinzentren", "Regionale Grünzüge", "Siedlungsbereiche und Schwerpunkte", "Vorbehaltsgebiete Freiflächen-Photovoltaik"], vintage=f"Stand {STAND}")
