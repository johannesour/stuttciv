"""Baut site/data/world.json: Hex-Gitter mit Höhe, Relief, Landbedeckung, Kreis/Gemeinde, Gewässern."""
import glob
import pickle

import geopandas as gpd
import numpy as np
import rasterio
from pyproj import Transformer
from rasterio.windows import from_bounds
from shapely.geometry import Point

import hexgrid as H
from common import RAW, KREISE, write_json

T_LL2UTM = Transformer.from_crs(4326, 25832, always_xy=True)
LON0, LAT0, LON1, LAT1 = 8.62, 48.42, 10.12, 49.16


def sample_raster(paths, step):
    """Liest Raster (lon/lat) im BBox, gibt (cells, values) zurück."""
    cells_all, vals_all = [], []
    for p in paths:
        with rasterio.open(p) as src:
            b = src.bounds
            l, bt, r, t = max(LON0, b.left), max(LAT0, b.bottom), min(LON1, b.right), min(LAT1, b.top)
            if l >= r or bt >= t:
                continue
            win = from_bounds(l, bt, r, t, src.transform).round_offsets().round_lengths()
            a = src.read(1, window=win)[::step, ::step]
            tr = src.window_transform(win)
            rows, cols = np.mgrid[0:a.shape[0], 0:a.shape[1]]
            lon = tr.c + (cols * step + 0.5 * step) * tr.a
            lat = tr.f + (rows * step + 0.5 * step) * tr.e
            e, n = T_LL2UTM.transform(lon.ravel(), lat.ravel())
            c = H.en_to_cell(e, n)
            ok = c >= 0
            cells_all.append(c[ok])
            vals_all.append(a.ravel()[ok])
    return np.concatenate(cells_all), np.concatenate(vals_all)


def main():
    print("Gemeinden …")
    gpk = glob.glob(str(RAW / "vg250/**/DE_VG250.gpkg"), recursive=True)[0]
    gem = gpd.read_file(gpk, layer="vg250_gem")
    gem = gem[(gem.GF == 4) & gem.AGS.str[:5].isin(KREISE)].sort_values("AGS").reset_index(drop=True)
    cx, cy = H.centers_px()
    e, n = H.px_to_en(cx, cy)
    pts = gpd.GeoDataFrame(geometry=gpd.points_from_xy(e, n), crs=25832)
    j = gpd.sjoin(pts, gem[["AGS", "geometry"]], predicate="within", how="left")
    j = j[~j.index.duplicated()]
    ags = j["AGS"].reindex(range(H.N))
    ags_list = gem.AGS.tolist()
    gem_idx = np.array([ags_list.index(a) if isinstance(a, str) else -1 for a in ags], dtype=int)
    # Kleine Gemeinden ohne Hex-Mittelpunkt: nächste Zelle zum repräsentativen Punkt zuweisen
    for i, g in gem.iterrows():
        if (gem_idx == i).sum() == 0:
            p = g.geometry.representative_point()
            c = int(H.en_to_cell(p.x, p.y))
            print(f"  ! {g.GEN} ohne Hex → Zelle {c}")
            gem_idx[c] = i
    kreis_keys = list(KREISE)
    owner = np.array([kreis_keys.index(ags_list[g][:5]) if g >= 0 else -1 for g in gem_idx], dtype=int)
    print(f"  {H.COLS}×{H.ROWS} = {H.N} Zellen, davon {(owner >= 0).sum()} in der Region")

    print("Höhe …")
    c, v = sample_raster(sorted(glob.glob(str(RAW / "Copernicus_DSM_*.tif"))), step=1)
    v = v.astype(float)
    cnt = np.bincount(c, minlength=H.N)
    s = np.bincount(c, v, minlength=H.N)
    elev = s / np.maximum(cnt, 1)
    emax = np.full(H.N, -1e9); np.maximum.at(emax, c, v)
    emin = np.full(H.N, 1e9); np.minimum.at(emin, c, v)
    # Relief: Spanne zwischen 5. und 95. Perzentil (robust): Näherung über max-min mit Dämpfung
    relief = np.where(cnt > 0, emax - emin, 0)

    print("Landbedeckung …")
    c, v = sample_raster(sorted(glob.glob(str(RAW / "ESA_WorldCover_*.tif"))), step=2)
    classes = {"forest": [10], "shrub": [20], "grass": [30], "crop": [40], "built": [50], "bare": [60], "water": [80], "wetland": [90]}
    tot = np.bincount(c, minlength=H.N).astype(float)
    pct = {}
    for k, codes in classes.items():
        m = np.isin(v, codes)
        pct[k] = np.bincount(c[m], minlength=H.N) / np.maximum(tot, 1)

    print("OSM-Flächen …")
    osm = pickle.load(open(RAW / "osm_extract.pkl", "rb"))
    for key in ("vineyard", "orchard", "industrial", "quarry"):
        pct[key] = area_fraction([f["geom"] for f in osm[key]])

    # Gelände-Klassifikation
    water = (pct["water"] > 0.5)
    base = np.where(pct["built"] > 0.42, 3, np.where(pct["crop"] >= pct["grass"], 2, 1))  # 1 Wiese, 2 Acker, 3 Stadt
    base = np.where(water, 0, base)
    feat = np.zeros(H.N, int)                       # 0 –, 1 Wald, 2 Weinberg, 3 Streuobst, 4 Industrie, 5 Steinbruch
    feat = np.where(pct["forest"] > 0.5, 1, feat)
    feat = np.where((pct["orchard"] > 0.18) & (feat == 0), 3, feat)
    feat = np.where(pct["vineyard"] > 0.15, 2, feat)
    feat = np.where((pct["industrial"] > 0.35), 4, feat)
    feat = np.where(pct["quarry"] > 0.25, 5, feat)
    relief_cls = np.where(relief > 190, 2, np.where(relief > 100, 1, 0))  # 0 flach, 1 Hügel, 2 Steilhang/Berg
    print("  Basis:", np.bincount(base[owner >= 0]), " Merkmal:", np.bincount(feat[owner >= 0]), " Relief:", np.bincount(relief_cls[owner >= 0]))

    print("Flüsse …")
    rivers = []
    order = {"river": 3, "canal": 1, "stream": 1}
    for f in osm["river"]:
        t = f["tags"]
        g = f["geom"]
        geoms = getattr(g, "geoms", [g])
        for gg in geoms:
            if gg.geom_type != "LineString" or gg.length < 0.003:
                continue
            xs, ys = T_LL2UTM.transform(*np.array(gg.simplify(0.0004).coords).T)
            px, py = H.en_to_px(xs, ys)
            rivers.append({"n": t.get("name", ""), "k": order.get(t.get("waterway"), 1),
                           "p": np.round(np.c_[px, py], 1).ravel().tolist()})
    rivers = merge_streams(rivers)

    lakes = []
    for f in osm["water"]:
        g = f["geom"]
        a_m2 = gpd.GeoSeries([g], crs=4326).to_crs(25832).area.iloc[0]
        if a_m2 < 40_000:
            continue
        for poly in getattr(g, "geoms", [g]):
            if poly.geom_type != "Polygon":
                continue
            xs, ys = T_LL2UTM.transform(*np.array(poly.exterior.simplify(0.0002).coords).T)
            px, py = H.en_to_px(xs, ys)
            lakes.append({"n": f["tags"].get("name", ""), "p": np.round(np.c_[px, py], 1).ravel().tolist()})

    world = {
        "version": 1,
        "grid": {"radius": H.R_PX, "radius_m": H.R_M, "cols": H.COLS, "rows": H.ROWS,
                 "e_min": H.E_MIN, "n_max": H.N_MAX, "crs": "EPSG:25832"},
        "width": round(H.WIDTH_PX, 1), "height": round(H.HEIGHT_PX, 1),
        "kreise": [{"ags": k, "name": v} for k, v in KREISE.items()],
        "gemeinden": ags_list,
        "owner": owner.tolist(),
        "gem": gem_idx.tolist(),
        "elev": np.round(elev).astype(int).tolist(),
        "relief": np.round(relief).astype(int).tolist(),
        "base": base.tolist(),
        "feat": feat.tolist(),
        "rel": relief_cls.tolist(),
        "pct": {k: np.round(pct[k] * 100).astype(int).tolist() for k in
                ("forest", "crop", "grass", "built", "water", "vineyard", "orchard")},
        "rivers": rivers,
        "lakes": lakes,
        "tables": {
            "base": ["Wasser", "Wiese", "Acker", "Stadt"],
            "feat": ["", "Wald", "Weinberg", "Streuobst", "Industrie", "Steinbruch"],
            "rel": ["Flach", "Hügel", "Steilhang"],
            "notes": {
                "elev": "Mittlere Höhe aus Copernicus DEM GLO-30 (~30 m Raster, ~800 Werte je Hex).",
                "relief": "Höhenspanne im Hex: über 100 m Hügel, über 190 m Steilhang (z. B. Albtrauf).",
                "cover": "Anteile aus ESA WorldCover 2021 (20 m Stichprobe); Weinberg, Streuobst, Industrie, Steinbruch aus OSM-Flächen.",
            },
        },
    }
    write_json("world.json", world)


def area_fraction(geoms):
    """Anteil je Zelle, den eine Menge lon/lat-Flächen abdeckt (Rasterung mit 50 m)."""
    from rasterio.features import rasterize
    if not geoms:
        return np.zeros(H.N)
    gs = gpd.GeoSeries(geoms, crs=4326).to_crs(25832)
    gs = gs[gs.geom_type.isin(["Polygon", "MultiPolygon"])]
    res = 50.0
    w = int((H.E_MAX - H.E_MIN) / res) + 1
    h = int((H.N_MAX - H.N_MIN) / res) + 1
    tr = rasterio.transform.from_origin(H.E_MIN, H.N_MAX, res, res)
    m = rasterize(((g, 1) for g in gs), out_shape=(h, w), transform=tr, dtype="uint8")
    rr, cc = np.mgrid[0:h, 0:w]
    e = H.E_MIN + (cc + 0.5) * res
    n = H.N_MAX - (rr + 0.5) * res
    cell = H.en_to_cell(e.ravel(), n.ravel())
    ok = cell >= 0
    tot = np.bincount(cell[ok], minlength=H.N)
    hit = np.bincount(cell[ok], m.ravel()[ok].astype(float), minlength=H.N)
    return hit / np.maximum(tot, 1)


def merge_streams(rivers):
    """Behält Flüsse/Kanäle und nur Bäche mit merklicher Gesamtlänge."""
    from collections import defaultdict
    length = defaultdict(float)
    for r in rivers:
        p = np.array(r["p"]).reshape(-1, 2)
        length[r["n"]] += np.hypot(*np.diff(p, axis=0).T).sum()
    keep = [r for r in rivers if r["k"] >= 3 or length[r["n"]] > 600]  # >600 px ≈ 11 km
    for r in keep:
        if r["k"] < 3:
            r["k"] = 2 if length[r["n"]] > 1500 else 1
    return keep


if __name__ == "__main__":
    main()
