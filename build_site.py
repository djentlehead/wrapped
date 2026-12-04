"""
Copy the dashboard's data and images into docs/ so it can be served as a
plain static website (GitHub Pages, or any web host).

    python build_site.py

Reads data/v2/ (made by build_dashboard_data.py, make_images.py and make_map.py)
and writes:
  docs/data/tracks.json, artists.json, world.json, meta.json
  docs/img/covers_<year>.jpg, photos.jpg
"""

import json
import shutil
from datetime import datetime, timezone
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).parent
SRC = ROOT / "data" / "v2"
SITE = ROOT / "docs"
PHOTO_COLS = 8  # must match make_images.py


def main():
    (SITE / "data").mkdir(parents=True, exist_ok=True)
    (SITE / "img").mkdir(parents=True, exist_ok=True)

    tracks = json.loads((SRC / "dash_tracks.json").read_text(encoding="utf-8"))
    artists = json.loads((SRC / "dash_artists.json").read_text(encoding="utf-8"))
    # only the rows go on the site; the build notes stay local
    rows_t = tracks["rows"] if isinstance(tracks, dict) else tracks
    rows_a = artists["rows"] if isinstance(artists, dict) else artists
    dump = lambda obj: json.dumps(obj, ensure_ascii=False, separators=(",", ":"))
    (SITE / "data" / "tracks.json").write_text(dump(rows_t), encoding="utf-8")
    (SITE / "data" / "artists.json").write_text(dump(rows_a), encoding="utf-8")
    shutil.copyfile(SRC / "world.geojson.json", SITE / "data" / "world.json")

    years = sorted({t["year"] for t in rows_t})
    missing = []
    for old in (SITE / "img").glob("covers_*.jpg"):
        old.unlink()
    for y in years:
        f = SRC / f"covers_{y}.jpg"
        if f.exists():
            shutil.copyfile(f, SITE / "img" / f.name)
        else:
            missing.append(y)
    shutil.copyfile(SRC / "photos.jpg", SITE / "img" / "photos.jpg")
    with Image.open(SRC / "photos.jpg") as im:
        w, h = im.size
    tile = w // PHOTO_COLS

    meta = {
        "years": years,
        "photo_rows": max(1, round(h / tile)),
        "built": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
    }
    (SITE / "data" / "meta.json").write_text(json.dumps(meta, indent=1), encoding="utf-8")

    print(f"docs/ updated: {len(rows_t)} songs, {len(rows_a)} artists, years {years[0]}-{years[-1]}")
    if missing:
        print("  ! no cover image for", missing, "- run make_images.py")


if __name__ == "__main__":
    main()
