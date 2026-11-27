"""Regionaldatenbank Deutschland (GENESIS) → raw/genesis/<tabelle>.csv (ffcsv, nur Region Stuttgart)

Zugangsdaten aus .env (GENESIS_TOKEN oder GENESIS_USER/GENESIS_PASSWORD), siehe common.env_credentials.
"""
import io
import sys
import time
import zipfile

import requests

from common import RAW, KREISE, env_credentials, register

B = "https://www.regionalstatistik.de/genesisws/rest/2020"
OUT = RAW / "genesis"
OUT.mkdir(exist_ok=True)

# Tabelle, Regionalvariable, Jahre
TABLES = [
    ("12411-01-01-5", "GEMEIN", "2022", "2025"),   # Bevölkerung 31.12.
    ("71231-01-03-5", "GEMEIN", "2024", "2024"),   # Realsteuern, Einkommensteueranteil
    ("33111-01-03-5", "GEMEIN", "2024", "2024"),   # Bodenfläche nach Nutzung
    ("13211-01-03-5", "GEMEIN", "2025", "2025"),   # Arbeitslose, Jahresdurchschnitt
    ("45412-01-03-5", "GEMEIN", "2024", "2024"),   # Beherbergung (Gemeinden)
    ("21311-01-01-4", "KREISE", "2024", "2024"),   # Studierende (Kreise)
    ("71231-01-03-5", "GEMEIN", "2016", "2024", "reihe"),  # Steuern als Zeitreihe
    ("52411-02-01-4", "KREISE", "2015", "2025"),   # Unternehmensinsolvenzen
    ("52311-01-04-4", "KREISE", "2015", "2025"),   # Gewerbean- und -abmeldungen
    ("42111-01-04-4", "KREISE", "2024", "2024"),   # Industrie: Betriebe, tätige Personen
    ("42111-04-02-4", "KREISE", "2024", "2024"),   # Industrie: Umsatz, Auslandsumsatz
    ("52111-02-01-4", "KREISE", "2024", "2024"),   # Niederlassungen nach Wirtschaftsabschnitten
    ("52111-01-02-4", "KREISE", "2024", "2024"),   # Niederlassungen nach Größenklassen
]


def fetch(name, var, y0, y1, tag=None, force=False):
    dest = OUT / (f"{name}_{tag}.csv" if tag else f"{name}.csv")
    if dest.exists() and not force:
        return dest
    creds = env_credentials().get("genesis")
    if not creds:
        sys.exit("Keine GENESIS-Zugangsdaten in .env")
    H = {"username": creds[0], "password": creds[1], "Content-Type": "application/x-www-form-urlencoded"}
    keys = ",".join(f"{k}*" for k in KREISE) if var == "GEMEIN" else ",".join(KREISE)
    data = {"name": name, "area": "all", "format": "ffcsv", "regionalvariable": var, "regionalkey": keys,
            "startyear": y0, "endyear": y1, "language": "de"}
    for attempt in range(3):
        t = time.time()
        try:
            r = requests.post(B + "/data/tablefile", headers=H, data=data, timeout=(15, 300))
        except requests.RequestException as e:
            print(f"  ! {name}: {type(e).__name__}, neuer Versuch")
            continue
        if r.headers.get("content-type", "").startswith("application/zip"):
            z = zipfile.ZipFile(io.BytesIO(r.content))
            dest.write_bytes(z.read(z.namelist()[0]))
            print(f"  ↓ {name} ({time.time() - t:.0f} s, {dest.stat().st_size // 1024} KB)")
            register("genesis", f"{B}/data/tablefile?name={name}", dest,
                     title="Regionaldatenbank Deutschland", publisher="Statistische Ämter des Bundes und der Länder",
                     homepage="https://www.regionalstatistik.de", license="Datenlizenz Deutschland – Namensnennung – 2.0",
                     used_for=["Einwohner 2025", "Bevölkerungswachstum", "Gewerbe- und Einkommensteuer", "Flächennutzung", "Arbeitslose", "Übernachtungen", "Studierende"])
            return dest
        print(f"  ! {name}: {r.status_code} {r.text[:200]}")
        if "nicht gefunden" in r.text or r.status_code in (400, 404):
            return None
    return None


if __name__ == "__main__":
    for t in TABLES:
        fetch(*t)
