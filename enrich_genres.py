"""
Add genres + home country to each artist in data/wrapped.json using MusicBrainz.

Spotify no longer returns artist genres, so we:
  1. look up one of the artist's tracks by ISRC -> find the artist's MusicBrainz ID
     (falls back to a name search if the ISRC isn't in MusicBrainz)
  2. fetch that artist's genres, tags and country

MusicBrainz allows ~1 request/second, so a full run takes ~15 minutes.
Results are cached in data/mb_cache.json, so re-runs only look up new artists.

    python enrich_genres.py
"""

import json
import re
import time
import unicodedata
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path

ROOT = Path(__file__).parent
DATA = ROOT / "data" / "wrapped.json"
CACHE = ROOT / "data" / "mb_cache.json"
UA = "WrappedDashboard/0.1 (personal listening-stats script)"
_last = 0.0


def mb(path, **params):
    global _last
    params["fmt"] = "json"
    url = f"https://musicbrainz.org/ws/2/{path}?{urllib.parse.urlencode(params)}"
    for attempt in range(4):
        wait = 1.1 - (time.time() - _last)
        if wait > 0:
            time.sleep(wait)
        _last = time.time()
        try:
            req = urllib.request.Request(url, headers={"User-Agent": UA, "Accept": "application/json"})
            with urllib.request.urlopen(req, timeout=20) as r:
                return json.loads(r.read())
        except urllib.error.HTTPError as e:
            if e.code in (400, 404):
                return None
            if e.code in (429, 503):
                time.sleep(3 * (attempt + 1))
                continue
            raise
        except (urllib.error.URLError, TimeoutError):
            time.sleep(3 * (attempt + 1))
    return None


def norm(s):
    s = unicodedata.normalize("NFKD", s).encode("ascii", "ignore").decode().lower()
    return re.sub(r"[^a-z0-9]", "", s)


def find_mbid(name, isrcs):
    target = norm(name)
    for isrc in isrcs[:2]:
        res = mb(f"isrc/{isrc}", inc="artist-credits")
        for rec in (res or {}).get("recordings", []):
            for credit in rec.get("artist-credit", []):
                a = credit.get("artist", {})
                if norm(a.get("name", "")) == target or norm(credit.get("name", "")) == target:
                    return a["id"], "isrc"
    safe = re.sub(r'([+\-&|!(){}\[\]^"~*?:\\/])', r"\\\1", name)
    res = mb("artist", query=f'artist:"{safe}"', limit=5)
    for a in (res or {}).get("artists", []):
        if a.get("score", 0) >= 90 and norm(a.get("name", "")) == target:
            return a["id"], "search"
    return None, None


def artist_info(mbid):
    a = mb(f"artist/{mbid}", inc="genres+tags") or {}
    by_count = lambda xs: [x["name"] for x in sorted(xs, key=lambda x: -x.get("count", 0)) if x.get("count", 0) > 0]
    return {
        "genres": by_count(a.get("genres", [])),
        "tags": by_count(a.get("tags", []))[:10],
        "country": a.get("country") or (a.get("area") or {}).get("iso-3166-1-codes", [None])[0],
        "area": (a.get("area") or {}).get("name"),
        "type": a.get("type"),  # Person / Group
        "begin": (a.get("life-span") or {}).get("begin"),
    }


def main():
    import sys
    sys.stdout.reconfigure(encoding="utf-8", errors="replace", line_buffering=True)
    data = json.loads(DATA.read_text(encoding="utf-8"))
    cache = json.loads(CACHE.read_text(encoding="utf-8")) if CACHE.exists() else {}

    isrcs_by_artist = {}
    for t in data["tracks"]:
        for a in t["artist_ids"]:
            isrcs_by_artist.setdefault(a, []).append(t["isrc"])

    todo = [a for a in data["artists"] if a not in cache]
    print(f"{len(todo)} artists to look up ({len(cache)} cached)")
    for i, a_id in enumerate(todo, 1):
        name = data["artists"][a_id]["name"]
        mbid, how = find_mbid(name, isrcs_by_artist.get(a_id, []))
        entry = {"mbid": mbid, "matched_by": how}
        if mbid:
            entry.update(artist_info(mbid))
        cache[a_id] = entry
        print(f"[{i}/{len(todo)}] {name}: {', '.join(entry.get('genres', [])[:3]) or ('no genres' if mbid else 'NOT FOUND')}")
        if i % 20 == 0:
            CACHE.write_text(json.dumps(cache, indent=1, ensure_ascii=False), encoding="utf-8")
    CACHE.write_text(json.dumps(cache, indent=1, ensure_ascii=False), encoding="utf-8")

    for a_id, art in data["artists"].items():
        art.update({k: v for k, v in cache.get(a_id, {}).items()})
    DATA.write_text(json.dumps(data, indent=2, ensure_ascii=False), encoding="utf-8")

    found = sum(1 for a in data["artists"].values() if a.get("mbid"))
    genres = sum(1 for a in data["artists"].values() if a.get("genres"))
    tagged = sum(1 for a in data["artists"].values() if a.get("genres") or a.get("tags"))
    print(f"\nMatched {found}/{len(data['artists'])} artists; {genres} have genres, {tagged} have genres or tags")


if __name__ == "__main__":
    main()
