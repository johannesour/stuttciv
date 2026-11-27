#!/bin/sh
# Komplette Pipeline. Downloads werden in raw/ zwischengespeichert.
set -e
cd "$(dirname "$0")"
uv run python fetch_geo.py
uv run python extract_osm.py
uv run python build_world.py
uv run python build_stats.py
uv run python build_cities.py
uv run python fetch_zensus.py
uv run python build_zensus.py
if uv run python -c "import sys; from common import env_credentials; sys.exit(0 if env_credentials().get('genesis') else 1)"; then
  uv run python fetch_genesis.py
  uv run python build_genesis.py
else
  echo "  (Regionaldatenbank übersprungen: keine Zugangsdaten in .env)"
fi
uv run python build_cities.py
uv run python fetch_wikidata.py
uv run python build_layers.py
uv run python build_cities.py
uv run python build_lenses.py
uv run python build_districts.py
uv run python build_sources.py
uv run python validate.py
