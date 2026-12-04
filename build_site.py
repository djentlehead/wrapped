"""
Copy the dashboard's data and images into docs/ so it can be served as a
plain static website (GitHub Pages, or any web host).

    python build_site.py

Reads data/v2/ (made by build_dashboard_data.py, make_images.py and make_map.py)
and writes:
  docs/data/tracks.json, artists.json, world.json, meta.json
  docs/data/colours.json     colour of the year (from make_images.py)
  docs/img/covers_<year>.jpg, photos.jpg
  docs/img/share.jpg         the preview picture shown when the link is shared

Your own words live in docs/notes.json, which this script never touches.
"""

import json
import shutil
from datetime import datetime, timezone
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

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
    # full-size cover links (Spotify's image server) for the cover close-ups
    raw = ROOT / "data" / "wrapped.json"
    if raw.exists():
        img = {(t["year"], t["rank"]): t.get("image") for t in json.loads(raw.read_text(encoding="utf-8"))["tracks"]}
        for r in rows_t:
            r["image"] = img.get((r["year"], r["rank"]))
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
    colours = {}
    if (SRC / "colours.json").exists():
        shutil.copyfile(SRC / "colours.json", SITE / "data" / "colours.json")
        colours = json.loads((SRC / "colours.json").read_text(encoding="utf-8"))
    else:
        (SITE / "data" / "colours.json").write_text("{}", encoding="utf-8")
        print("  ! no colours.json - run make_images.py")
    share_image(years, colours)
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


def font(name, size):
    for f in (Path("C:/Windows/Fonts") / name, Path("/Library/Fonts") / name, Path("/usr/share/fonts/truetype/dejavu/DejaVuSerif.ttf")):
        if f.exists():
            return ImageFont.truetype(str(f), size)
    return ImageFont.load_default()


def share_image(years, colours):
    """1200x630 picture for link previews: title, the colour chips, and every year's top 10 covers."""
    W, H = 1200, 630
    bg, fg, muted = (21, 21, 20), (236, 235, 230), (161, 158, 150)
    im = Image.new("RGB", (W, H), bg)
    d = ImageDraw.Draw(im)
    d.text((64, 70), "Wrapped", font=font("georgia.ttf", 108), fill=fg)
    d.text((68, 200), f"{years[0]}–{years[-1]}", font=font("georgia.ttf", 54), fill=muted)
    d.text((68, 282), "My Spotify top 100,", font=font("segoeui.ttf", 30), fill=fg)
    d.text((68, 320), "year by year.", font=font("segoeui.ttf", 30), fill=fg)
    # colour chips
    small = font("segoeuib.ttf", 15)
    n = len(years)
    chip = min(52, (500 - 8 * (n - 1)) // max(1, n))
    for i, y in enumerate(years):
        x = 68 + i * (chip + 8)
        hx = colours.get(str(y), {}).get("hex", "#555555")
        d.rectangle([x, 450, x + chip, 450 + chip], fill=hx)
        d.rectangle([x, 450 + chip, x + chip, 450 + chip + 24], fill=(250, 249, 246))
        d.text((x + 6, 450 + chip + 3), "'" + str(y)[2:], font=small, fill=(30, 30, 30))
    # covers: one row per year (each year's top 10)
    tile, gap = 52, 6
    rows = years[-8:]
    top = (H - (len(rows) * tile + (len(rows) - 1) * gap)) // 2
    for i, y in enumerate(rows):
        f = SRC / f"covers_{y}.jpg"
        if not f.exists():
            continue
        with Image.open(f) as sheet:
            strip = sheet.crop((0, 0, sheet.width, sheet.width // 10)).resize((tile * 10, tile))
        im.paste(strip, (W - 64 - tile * 10, top + i * (tile + gap)))
    im.save(SITE / "img" / "share.jpg", quality=88, optimize=True)


if __name__ == "__main__":
    main()
