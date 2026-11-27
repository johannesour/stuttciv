"""Zensus 2022, Gitterdaten (frei, ohne Account) → raw/zensus/*.zip

Die Statistischen Ämter veröffentlichen Zensus-Ergebnisse je 100-m- bzw. 1-km-Gitterzelle.
build_zensus.py rechnet sie auf Hexes und Gemeinden um.
"""
from common import fetch, RAW

(RAW / "zensus").mkdir(exist_ok=True)
BASE = "https://www.destatis.de/static/DE/zensus/gitterdaten"
FILES = [
    "Zensus2022_Bevoelkerungszahl",
    "Durchschnittsalter_in_Gitterzellen",
    "Zensus2022_Durchschn_Nettokaltmiete",
    "Durchschnittliche_Nettokaltmiete_und_Anzahl_der_Wohnungen",
    "Eigentuemerquote_in_Gitterzellen",
    "Leerstandsquote_in_Gitterzellen",
    "Religion",
    "Anteil_ab_65-jaehrige_in_Gitterzellen",
    "Anteil_unter_18-jaehrige_in_Gitterzellen",
    "Auslaenderanteil_in_Gitterzellen",
    "Durchschnittliche_Wohnflaeche_je_Bewohner_in_Gitterzellen",
    "Zensus2022_Energietraeger",
]
for f in FILES:
    fetch("zensus", f"{BASE}/{f}.zip", name=f"zensus/{f}.zip",
          title="Zensus 2022, Ergebnisse in Gitterzellen", publisher="Statistische Ämter des Bundes und der Länder",
          homepage="https://www.zensus2022.de/DE/Ergebnisse-des-Zensus/_inhalt.html",
          license="Datenlizenz Deutschland – Namensnennung – 2.0", vintage="Stichtag 15.05.2022",
          used_for=["Alter", "Miete", "Wohneigentum", "Leerstand", "Religion", "Ausländeranteil", "Wohnfläche", "Heizenergie"])
