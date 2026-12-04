"""
Refresh everything after adding a new year to playlists.json:

    python update.py            fetch from Spotify, then rebuild it all
    python update.py --no-fetch rebuild from the data already on disk

Steps, in order (stops at the first one that fails):
  1. fetch_wrapped.py         songs and artist photos from Spotify -> data/wrapped.json
  2. enrich_genres.py         genres and home countries from MusicBrainz (cached)
  3. make_images.py           album-cover grids and artist photos -> data/v2/
  4. build_dashboard_data.py  tables the dashboard reads -> data/v2/
  5. make_map.py              world outlines (only if missing)
  6. build_site.py            copy it all into docs/ (the website)

Then publish:
    git add -A
    git commit -m "Add 20XX"
    git push
"""

import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).parent


def step(script):
    print(f"\n=== {script} ===", flush=True)
    r = subprocess.run([sys.executable, str(ROOT / script)], cwd=ROOT)
    if r.returncode != 0:
        sys.exit(f"\n{script} failed (exit {r.returncode}); stopped here. Fix it and run update.py again.")


def main():
    if "--no-fetch" not in sys.argv:
        step("fetch_wrapped.py")
        step("enrich_genres.py")
    step("make_images.py")
    step("build_dashboard_data.py")
    if not (ROOT / "data" / "v2" / "world.geojson.json").exists():
        step("make_map.py")
    step("build_site.py")
    print("\nDone. Preview with:  python -m http.server 8000 --directory docs")
    print("Then publish with:   git add -A  ->  git commit -m \"Update\"  ->  git push")


if __name__ == "__main__":
    main()
