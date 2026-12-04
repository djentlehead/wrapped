"""
Build the images the v2 dashboard shows:
  data/v2/covers_<year>.jpg   10x10 grid of that year's album covers, rank 1 top-left, row by row
  data/v2/photos.jpg          grid of artist photos (top artists by points), 8 per row
  data/v2/photos.json         {artist_id: index in photos.jpg}
  data/v2/colours.json        {year: {hex, palette}} colour of the year from the top 10 covers

Covers and photos come from the image links Spotify gave with the playlists
(i.scdn.co). Downloads are cached in data/v2/img_cache/.

    python make_images.py
"""

import colorsys
import hashlib
import io
import json
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).parent
OUT = ROOT / "data" / "v2"
CACHE = OUT / "img_cache"
COVER = 64      # px per cover cell
PHOTO = 96      # px per artist photo
PHOTO_COLS = 8
N_PHOTOS = 40


def fetch(url):
    if not url or not url.startswith("https://i.scdn.co/"):
        return None
    f = CACHE / (hashlib.sha1(url.encode()).hexdigest() + ".jpg")
    if not f.exists():
        try:
            req = urllib.request.Request(url, headers={"User-Agent": "WrappedDashboard/0.1"})
            with urllib.request.urlopen(req, timeout=20) as r:
                f.write_bytes(r.read())
        except Exception as e:
            print("  ! failed", url, e)
            return None
    return f


def tile(path, size):
    im = Image.open(path).convert("RGB")
    w, h = im.size
    s = min(w, h)
    im = im.crop(((w - s) // 2, (h - s) // 2, (w - s) // 2 + s, (h - s) // 2 + s))
    return im.resize((size, size), Image.LANCZOS)


def main():
    CACHE.mkdir(parents=True, exist_ok=True)
    d = json.loads((ROOT / "data" / "wrapped.json").read_text(encoding="utf-8"))

    # top artists by points (101 - rank), same scoring as the dashboard
    score = {}
    for t in d["tracks"]:
        for a in t["artist_ids"]:
            score[a] = score.get(a, 0) + 101 - t["rank"]
    top = [a for a in sorted(score, key=score.get, reverse=True) if d["artists"].get(a, {}).get("image")][:N_PHOTOS]

    urls = {t["image"] for t in d["tracks"]} | {d["artists"][a]["image"] for a in top}
    print(f"downloading {len(urls)} images (cached ones skipped)...")
    with ThreadPoolExecutor(8) as ex:
        files = dict(zip(urls, ex.map(fetch, urls)))

    years = sorted({t["year"] for t in d["tracks"]})
    for y in years:
        sheet = Image.new("RGB", (COVER * 10, COVER * 10), (30, 30, 30))
        for t in d["tracks"]:
            if t["year"] == y and t["rank"] <= 100 and files.get(t["image"]):
                i = t["rank"] - 1
                sheet.paste(tile(files[t["image"]], COVER), ((i % 10) * COVER, (i // 10) * COVER))
        sheet.save(OUT / f"covers_{y}.jpg", quality=82, optimize=True)

    # "colour of the year": the most characteristic colour across that year's top 10 covers.
    # A plain average of 10 covers is almost always grey-brown, so instead all their pixels are
    # pooled, reduced to 12 colours, and each colour is scored by how much of the covers it fills,
    # how vivid it is, and whether it is neither near-black nor near-white.
    colours = {}
    for y in years:
        top10 = sorted((t for t in d["tracks"] if t["year"] == y and t["rank"] <= 10), key=lambda t: t["rank"])
        tiles = [tile(files[t["image"]], 40) for t in top10 if files.get(t["image"])]
        if not tiles:
            continue
        pool = Image.new("RGB", (40, 40 * len(tiles)))
        for i, im in enumerate(tiles):
            pool.paste(im, (0, 40 * i))
        q = pool.quantize(colors=12, method=Image.Quantize.MEDIANCUT)
        pal = q.getpalette()
        scored = []
        for count, idx in q.getcolors():
            r, g, b = pal[idx * 3: idx * 3 + 3]
            h, l, s = colorsys.rgb_to_hls(r / 255, g / 255, b / 255)
            light = 1 - min(1, abs(l - 0.5) / 0.42) ** 2       # 1 at mid lightness, 0 near black/white
            scored.append((count * (0.15 + s) * (0.1 + light), (r, g, b), count))
        scored.sort(reverse=True)
        hexes = ["#%02x%02x%02x" % c for _, c, _ in scored]
        colours[y] = {"hex": hexes[0], "palette": hexes[:5]}
    (OUT / "colours.json").write_text(json.dumps(colours, indent=1), encoding="utf-8")

    rows = -(-len(top) // PHOTO_COLS)
    sheet = Image.new("RGB", (PHOTO * PHOTO_COLS, PHOTO * rows), (30, 30, 30))
    index = {}
    for i, a in enumerate(top):
        f = files.get(d["artists"][a]["image"])
        if f:
            sheet.paste(tile(f, PHOTO), ((i % PHOTO_COLS) * PHOTO, (i // PHOTO_COLS) * PHOTO))
            index[a] = i
    sheet.save(OUT / "photos.jpg", quality=85, optimize=True)
    (OUT / "photos.json").write_text(json.dumps(index), encoding="utf-8")
    print(f"covers for {len(years)} years, {len(index)} artist photos")


if __name__ == "__main__":
    main()
