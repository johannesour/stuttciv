"""Gemeinsame Helfer: Pfade, Download mit Cache, Quellen-Register."""
import hashlib
import json
import datetime as dt
from pathlib import Path

import requests

ROOT = Path(__file__).resolve().parent.parent
RAW = ROOT / "raw"
OUT = ROOT / "site" / "data"
SOURCES = ROOT / "pipeline" / "sources_registry.json"
RAW.mkdir(exist_ok=True)
OUT.mkdir(parents=True, exist_ok=True)

UA = {"User-Agent": "stuttciv-pipeline/0.1 (open data research)"}

# Amtliche Kreisschlüssel der Region Stuttgart
KREISE = {
    "08111": "Stuttgart",
    "08115": "Böblingen",
    "08116": "Esslingen",
    "08117": "Göppingen",
    "08118": "Ludwigsburg",
    "08119": "Rems-Murr-Kreis",
}
KREIS_KURZ = {"08111": "S", "08115": "BB", "08116": "ES", "08117": "GP", "08118": "LB", "08119": "WN"}


def _registry():
    if SOURCES.exists():
        return json.loads(SOURCES.read_text())
    return {}


def register(source_id, url, path, **meta):
    reg = _registry()
    p = Path(path)
    h = hashlib.sha256()
    with open(p, "rb") as f:
        for chunk in iter(lambda: f.read(1 << 20), b""):
            h.update(chunk)
    entry = reg.setdefault(source_id, {"files": []})
    entry.update(meta)
    entry["files"] = [x for x in entry["files"] if x["file"] != p.name]
    entry["files"].append({
        "file": p.name,
        "url": url,
        "retrieved": dt.date.today().isoformat(),
        "sha256": h.hexdigest(),
        "bytes": p.stat().st_size,
    })
    SOURCES.write_text(json.dumps(reg, ensure_ascii=False, indent=1))


def fetch(source_id, url, name=None, force=False, **meta):
    """Lädt url nach raw/<name> (falls nicht vorhanden) und registriert die Quelle."""
    name = name or url.split("/")[-1].split("?")[0]
    dest = RAW / name
    if not dest.exists() or force:
        print(f"  ↓ {url}")
        with requests.get(url, headers=UA, stream=True, timeout=600) as r:
            r.raise_for_status()
            tmp = dest.with_suffix(dest.suffix + ".part")
            with open(tmp, "wb") as f:
                for chunk in r.iter_content(1 << 20):
                    f.write(chunk)
            tmp.rename(dest)
    register(source_id, url, dest, **meta)
    return dest


def write_json(name, obj):
    p = OUT / name
    p.write_text(json.dumps(obj, ensure_ascii=False, separators=(",", ":")))
    print(f"  → {p.relative_to(ROOT)} ({p.stat().st_size/1024:.0f} KB)")


def _env():
    path = ROOT / ".env"
    out = {}
    if path.exists():
        for line in path.read_text(encoding="utf-8").splitlines():
            line = line.strip()
            if not line or line.startswith("#") or "=" not in line:
                continue
            k, v = line.split("=", 1)
            v = v.strip().strip('"').strip("'")
            if v:
                out[k.strip()] = v
    return out


def env_credentials():
    """Zugangsdaten je Dienst ("genesis", "zensus") als (username, password).

    Ein Token geht vor: Er wird als username gesendet, das Passwort bleibt leer.
    Sonst Benutzername und Passwort. Dienste ohne vollständige Angaben fehlen im Ergebnis.
    Die Werte gehen als HTTP-Header username/password per POST an die GENESIS-API.
    """
    e = _env()
    out = {}
    for svc in ("GENESIS", "ZENSUS"):
        if e.get(f"{svc}_TOKEN"):
            out[svc.lower()] = (e[f"{svc}_TOKEN"], "")
        elif e.get(f"{svc}_USER") and e.get(f"{svc}_PASSWORD"):
            out[svc.lower()] = (e[f"{svc}_USER"], e[f"{svc}_PASSWORD"])
    return out


def env_tokens():
    """Kompatibilität: Dienste mit vorhandenen Zugangsdaten."""
    return env_credentials()
