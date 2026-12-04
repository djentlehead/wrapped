"""
Pull your yearly "Top Songs" playlists from Spotify into one JSON file.

Setup: see SETUP.md. In short:
  1. Fill in .env with your Spotify app's client ID / secret.
  2. Put one playlist link per year in playlists.json.
  3. python fetch_wrapped.py

Output: data/wrapped.json  ->  { "tracks": [...], "artists": {...}, "fetched_at": ... }
"""

import json
import os
import sys
import time
from datetime import datetime, timezone
from pathlib import Path

import spotipy
from spotipy.oauth2 import SpotifyOAuth

ROOT = Path(__file__).parent
OUT = ROOT / "data" / "wrapped.json"


def load_env():
    env = ROOT / ".env"
    if not env.exists():
        sys.exit("Missing .env - copy .env.example to .env and fill it in.")
    for line in env.read_text().splitlines():
        line = line.strip()
        if line and not line.startswith("#") and "=" in line:
            k, v = line.split("=", 1)
            os.environ.setdefault(k.strip(), v.strip())


def playlist_id(link: str) -> str:
    # accepts full URL, spotify:playlist:ID, or bare ID
    link = link.strip()
    if "playlist/" in link:
        return link.split("playlist/")[1].split("?")[0]
    if link.startswith("spotify:playlist:"):
        return link.rsplit(":", 1)[1]
    return link


def fetch_playlist(sp, pid):
    # Spotify retired GET /playlists/{id}/tracks for dev-mode apps; /items replaces it
    items, page = [], sp._get(f"playlists/{pid}/items", limit=100)
    while page:
        items.extend(page["items"])
        page = sp.next(page) if page.get("next") else None
    return items


def fetch_artists(sp, names):
    # Names come from the track data. The artist endpoint is only used for photos
    # (Spotify no longer returns genres / popularity / followers, and the batch
    # endpoint is forbidden). Photos from the previous run are reused, and we stop
    # asking as soon as Spotify rate-limits us - photos are optional.
    old = {}
    if OUT.exists():
        old = json.loads(OUT.read_text(encoding="utf-8")).get("artists", {})
    out, blocked = {}, False
    for a_id, name in names.items():
        prev = old.get(a_id, {})
        out[a_id] = {k: v for k, v in prev.items()}  # keeps MusicBrainz fields too
        out[a_id]["name"] = name
        if "image" in prev or blocked:
            continue
        try:
            a = sp.artist(a_id)
            out[a_id]["image"] = (a.get("images") or [{}])[0].get("url")
            time.sleep(0.1)
        except spotipy.SpotifyException as e:
            print(f"  ! artist lookup stopped ({e.http_status}) - remaining photos skipped")
            blocked = True
    return out


def main():
    sys.stdout.reconfigure(encoding="utf-8", errors="replace", line_buffering=True)
    load_env()
    playlists = json.loads((ROOT / "playlists.json").read_text())

    sp = spotipy.Spotify(
        auth_manager=SpotifyOAuth(
            client_id=os.environ["SPOTIFY_CLIENT_ID"],
            client_secret=os.environ["SPOTIFY_CLIENT_SECRET"],
            redirect_uri=os.environ.get("SPOTIFY_REDIRECT_URI", "http://127.0.0.1:8888/callback"),
            scope="playlist-read-private playlist-read-collaborative",
            cache_path=str(ROOT / ".spotify_token"),
        ),
        retries=0, status_retries=0, requests_timeout=20,
    )

    tracks, artist_names = [], {}
    for year, link in sorted(playlists.items()):
        if not link or "PASTE" in link:
            print(f"{year}: skipped (no link)")
            continue
        try:
            items = fetch_playlist(sp, playlist_id(link))
        except spotipy.SpotifyException as e:
            print(f"{year}: FAILED ({e.http_status}) - if 404, this is a Spotify-owned "
                  f"playlist; copy it into your own playlist first (see SETUP.md)")
            continue
        n = 0
        for rank, it in enumerate(items, start=1):
            t = it.get("item") or it.get("track")
            if not isinstance(t, dict) or t.get("type") != "track":
                continue
            n += 1
            album = t.get("album") or {}
            ids = [a["id"] for a in t["artists"] if a.get("id")]
            artist_names.update({a["id"]: a["name"] for a in t["artists"] if a.get("id")})
            tracks.append({
                "year": int(year),
                "rank": rank,
                "id": t["id"],
                "name": t["name"],
                "artist_ids": ids,
                "artists": [a["name"] for a in t["artists"]],
                "album": album.get("name"),
                "album_type": album.get("album_type"),
                "release_date": album.get("release_date"),
                "image": (album.get("images") or [{}])[0].get("url"),
                "duration_ms": t.get("duration_ms"),
                "explicit": t.get("explicit"),
                "isrc": (t.get("external_ids") or {}).get("isrc"),
            })
        print(f"{year}: {n} tracks")

    print(f"{len(artist_names)} artists...")
    artists = fetch_artists(sp, artist_names)
    print(f"  {sum(1 for a in artists.values() if a.get('image'))} have photos")

    OUT.parent.mkdir(exist_ok=True)
    OUT.write_text(json.dumps({
        "fetched_at": datetime.now(timezone.utc).isoformat(),
        "tracks": tracks,
        "artists": artists,
    }, indent=2, ensure_ascii=False), encoding="utf-8")
    print(f"Saved {len(tracks)} tracks -> {OUT}")


if __name__ == "__main__":
    main()
