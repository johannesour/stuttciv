"""Geodaten: Grenzen, Höhenmodell, Landbedeckung, OpenStreetMap."""
import datetime as dt

from common import fetch

# Quellenvermerk nach BKG-Vorgabe (gdz.bkg.bund.de, „Hinweise zu Nutzungsbedingungen und Quellenvermerken“):
# Jahr des letzten Datenbezugs, „BKG“ und „dl-de/by-2-0“ verlinkt, „Daten verändert“, weil wir Grenzen auf Hexes umrechnen.
BKG_ATTR = ("© BKG ({year}) dl-de/by-2-0 (Daten verändert), Datenquellen: "
            "https://sgx.geodatenzentrum.de/web_public/gdz/datenquellen/datenquellen_vg_nuts.pdf")
BKG_LINKS = {"BKG": "https://www.bkg.bund.de", "dl-de/by-2-0": "https://www.govdata.de/dl-de/by-2-0",
             "https://sgx.geodatenzentrum.de/web_public/gdz/datenquellen/datenquellen_vg_nuts.pdf":
             "https://sgx.geodatenzentrum.de/web_public/gdz/datenquellen/datenquellen_vg_nuts.pdf"}
# Pflichtvermerk der Copernicus-DEM-Lizenz für veränderte Daten (dataspace.copernicus.eu, COP-DEM, „User Obligations“)
COP_ATTR = ("produced using Copernicus WorldDEM-30 © DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH 2014-2018 "
            "provided under COPERNICUS by the European Union and ESA; all rights reserved.")

fetch("vg250", "https://daten.gdz.bkg.bund.de/produkte/vg/vg250_ebenen_1231/aktuell/vg250_12-31.utm32s.gpkg.ebenen.zip",
      title="Verwaltungsgebiete 1:250 000 (VG250), Stand 31.12.", publisher="Bundesamt für Kartographie und Geodäsie",
      homepage="https://gdz.bkg.bund.de/index.php/default/verwaltungsgebiete-1-250-000-stand-31-12-vg250-31-12.html",
      license="Datenlizenz Deutschland – Namensnennung – 2.0", used_for=["Gemeinde- und Kreisgrenzen", "Hex-Zuordnung"],
      attribution=BKG_ATTR.format(year=dt.date.today().year), attribution_links=BKG_LINKS)

for t in ["N48_00_E008_00", "N48_00_E009_00", "N48_00_E010_00", "N49_00_E008_00", "N49_00_E009_00"]:
    n = f"Copernicus_DSM_COG_10_{t}_DEM"
    fetch("copdem", f"https://copernicus-dem-30m.s3.amazonaws.com/{n}/{n}.tif",
          title="Copernicus DEM GLO-30", publisher="ESA / Copernicus (Airbus)",
          homepage="https://dataspace.copernicus.eu/explore-data/data-collections/copernicus-contributing-missions/collections-description/COP-DEM",
          license="Copernicus DEM GLO-30 Licence (frei, mit Pflichtvermerk)", used_for=["Höhe", "Relief", "Hügel und Berge"],
          attribution=COP_ATTR)

for t in ["N48E006", "N48E009"]:
    fetch("worldcover", f"https://esa-worldcover.s3.eu-central-1.amazonaws.com/v200/2021/map/ESA_WorldCover_10m_2021_v200_{t}_Map.tif",
          title="ESA WorldCover 10 m 2021 v200", publisher="European Space Agency",
          homepage="https://esa-worldcover.org", license="CC BY 4.0",
          used_for=["Landbedeckung: Wald, Acker, Grünland, Siedlung, Wasser"])

fetch("osm", "https://download.geofabrik.de/europe/germany/baden-wuerttemberg/stuttgart-regbez-latest.osm.pbf",
      title="OpenStreetMap, Extrakt Regierungsbezirk Stuttgart", publisher="OpenStreetMap-Mitwirkende / Geofabrik",
      homepage="https://download.geofabrik.de/europe/germany/baden-wuerttemberg/stuttgart-regbez.html",
      license="ODbL 1.0", used_for=["Gewässer", "Straßen", "Schiene", "Haltestellen", "Weinberge", "Orte"])
