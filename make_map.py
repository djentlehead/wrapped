"""
Turn Natural Earth 110m country outlines (world-atlas topojson) into a small
script for the dashboard: data/v2/world.js -> window.WW_WORLD = GeoJSON
FeatureCollection with each country's ISO alpha-2 code in properties.iso2.

    python make_map.py
"""

import json
from pathlib import Path

ROOT = Path(__file__).parent
SRC = ROOT / "data" / "v2" / "map_src" / "countries-110m.json"
OUT = ROOT / "data" / "v2" / "world.js"

# ISO numeric -> alpha-2, for the countries that appear in the data plus a few large neighbours
ISO2 = {"840": "US", "826": "GB", "036": "AU", "276": "DE", "250": "FR", "124": "CA", "356": "IN", "752": "SE",
        "372": "IE", "040": "AT", "380": "IT", "348": "HU", "528": "NL", "756": "CH", "643": "RU", "208": "DK",
        "804": "UA", "616": "PL", "246": "FI", "203": "CZ", "586": "PK", "392": "JP", "076": "BR", "724": "ES",
        "578": "NO", "056": "BE", "410": "KR", "484": "MX", "554": "NZ", "710": "ZA", "156": "CN", "620": "PT",
        "300": "GR", "792": "TR", "032": "AR", "152": "CL", "360": "ID", "608": "PH", "764": "TH"}
BY_NAME = {"Norway": "NO", "France": "FR"}


def main():
    topo = json.loads(SRC.read_text(encoding="utf-8"))
    sx, sy = topo["transform"]["scale"]
    tx, ty = topo["transform"]["translate"]
    arcs = []
    for arc in topo["arcs"]:
        x = y = 0
        pts = []
        for dx, dy in arc:
            x += dx; y += dy
            pts.append([round(x * sx + tx, 1), round(y * sy + ty, 1)])
        arcs.append(pts)

    def ring(idx):
        out = []
        for i in idx:
            pts = arcs[i] if i >= 0 else arcs[~i][::-1]
            out.extend(pts if not out else pts[1:])
        # drop repeated points after rounding
        clean = [p for k, p in enumerate(out) if k == 0 or p != out[k - 1]]
        return clean

    feats = []
    for g in topo["objects"]["countries"]["geometries"]:
        name = g.get("properties", {}).get("name")
        if name == "Antarctica" or "arcs" not in g:
            continue
        # rounding can collapse tiny islands; a ring needs 4+ points (closed triangle) to draw
        polys = [g["arcs"]] if g["type"] == "Polygon" else g["arcs"]
        polys = [[ring(r) for r in poly] for poly in polys]
        polys = [[r for r in poly if len(r) >= 4] for poly in polys]
        polys = [poly for poly in polys if poly]
        if not polys:
            continue
        geom = {"type": "MultiPolygon", "coordinates": polys}
        iso2 = ISO2.get(str(g.get("id"))) or BY_NAME.get(name)
        feats.append({"type": "Feature", "properties": {"iso2": iso2, "name": name}, "geometry": geom})

    geo = json.dumps({"type": "FeatureCollection", "features": feats}, separators=(",", ":"))
    OUT.with_name("world.geojson.json").write_text(geo, encoding="utf-8")
    js = "window.WW_WORLD=" + geo + ";"
    OUT.write_text(js, encoding="utf-8")
    print(len(feats), "countries,", len(js) // 1024, "KB;", sum(1 for f in feats if f["properties"]["iso2"]), "with codes")


if __name__ == "__main__":
    main()
