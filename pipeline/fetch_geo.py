"""Geodaten: Grenzen, Höhenmodell, Landbedeckung, OpenStreetMap."""
from common import fetch

fetch("vg250", "https://daten.gdz.bkg.bund.de/produkte/vg/vg250_ebenen_1231/aktuell/vg250_12-31.utm32s.gpkg.ebenen.zip",
      title="Verwaltungsgebiete 1:250 000 (VG250), Stand 31.12.", publisher="Bundesamt für Kartographie und Geodäsie",
      homepage="https://gdz.bkg.bund.de/index.php/default/verwaltungsgebiete-1-250-000-stand-31-12-vg250-31-12.html",
      license="Datenlizenz Deutschland – Namensnennung – 2.0", used_for=["Gemeinde- und Kreisgrenzen", "Hex-Zuordnung"])

for t in ["N48_00_E008_00", "N48_00_E009_00", "N48_00_E010_00", "N49_00_E008_00", "N49_00_E009_00"]:
    n = f"Copernicus_DSM_COG_10_{t}_DEM"
    fetch("copdem", f"https://copernicus-dem-30m.s3.amazonaws.com/{n}/{n}.tif",
          title="Copernicus DEM GLO-30", publisher="ESA / Copernicus (Airbus)",
          homepage="https://registry.opendata.aws/copernicus-dem/",
          license="Copernicus DEM licence (frei, mit Namensnennung)", used_for=["Höhe", "Relief", "Hügel und Berge"])

for t in ["N48E006", "N48E009"]:
    fetch("worldcover", f"https://esa-worldcover.s3.eu-central-1.amazonaws.com/v200/2021/map/ESA_WorldCover_10m_2021_v200_{t}_Map.tif",
          title="ESA WorldCover 10 m 2021 v200", publisher="European Space Agency",
          homepage="https://esa-worldcover.org", license="CC BY 4.0",
          used_for=["Landbedeckung: Wald, Acker, Grünland, Siedlung, Wasser"])

fetch("osm", "https://download.geofabrik.de/europe/germany/baden-wuerttemberg/stuttgart-regbez-latest.osm.pbf",
      title="OpenStreetMap, Extrakt Regierungsbezirk Stuttgart", publisher="OpenStreetMap-Mitwirkende / Geofabrik",
      homepage="https://download.geofabrik.de/europe/germany/baden-wuerttemberg/stuttgart-regbez.html",
      license="ODbL 1.0", used_for=["Gewässer", "Straßen", "Schiene", "Haltestellen", "Weinberge", "Orte"])
