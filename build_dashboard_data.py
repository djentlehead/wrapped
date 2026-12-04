"""
Turn data/wrapped.json into the two tables the dashboard reads:
  data/dash_tracks.json   one row per (year, rank) song
  data/dash_artists.json  one row per artist, with a broad genre "family"

MusicBrainz genres are very specific (thall, easycore, romantic classical...),
so each artist is also given one broad family by a weighted vote over their
top genres (first genre counts most). A track's family is its lead artist's.

    python build_dashboard_data.py
"""

import json
import re
from collections import Counter, defaultdict
from pathlib import Path

ROOT = Path(__file__).parent
SRC = ROOT / "data" / "wrapped.json"
OUT = ROOT / "data" / "v2"  # v2 dashboard data; v1 files in data/ are left as they were

# Checked in order; first keyword hit wins. Specific exceptions come first.
FAMILIES = [
    ("Pop", ["electropop", "synthpop", "synth-pop", "dance-pop", "k-pop", "j-pop", "art pop", "indie pop", "dream pop", "bedroom pop"]),
    ("Classical", ["classical", "baroque", "romantic", "opera", "orchestral", "chamber", "minimalism", "impressionism", "symphon", "concerto"]),
    ("Soundtrack", ["soundtrack", "film score", "video game music", "score", "musical"]),
    ("Metal & Hardcore", ["metal", "core", "djent", "thall", "grind", "sludge", "doom", "screamo"]),
    ("Hip hop & Rap", ["hip hop", "hip-hop", "rap", "trap", "drill", "grime", "boom bap", "hyphy", "phonk", "crunk"]),
    ("R&B & Soul", ["r&b", "soul", "funk", "neo soul", "motown"]),
    ("Electronic", ["electro", "edm", "house", "techno", "dubstep", "drum and bass", "trance", "garage", "ambient",
                    "idm", "synthwave", "bass", "breakbeat", "downtempo", "trip hop", "glitch", "dance", "uk garage"]),
    ("Indian", ["bollywood", "filmi", "desi", "indian", "punjabi", "hindi", "bhangra", "carnatic", "hindustani", "ghazal", "sufi"]),
    ("Rock & Alt", ["rock", "punk", "emo", "grunge", "shoegaze", "alternative", "indie", "post-", "math", "new wave"]),
    ("Pop", ["pop", "singer-songwriter", "adult contemporary", "boy band", "girl group"]),
    ("Folk & Country", ["folk", "country", "americana", "bluegrass", "acoustic"]),
    ("Jazz & Blues", ["jazz", "blues", "swing", "bossa"]),
]


def family_of_genre(g):
    g = g.lower()
    for fam, keys in FAMILIES:
        if any(k in g for k in keys):
            return fam
    return None


def artist_family(a):
    votes = {}
    labels = a.get("genres") or a.get("tags") or []
    for i, g in enumerate(labels[:5]):
        fam = family_of_genre(g)
        if fam:
            votes[fam] = votes.get(fam, 0) + (5 - i)
    return max(votes, key=votes.get) if votes else "Unknown"


# Hand fixes, in overrides.json (yours to edit; no script writes to it):
#   "genre":   artist name -> genre family, shown as "manual" in the data
#   "country": artist name -> two-letter country code
# Blank values are skipped. These win over MusicBrainz.
OVERRIDES = ROOT / "overrides.json"
FAMILY_NAMES = {f for f, _ in FAMILIES}


def load_overrides():
    if not OVERRIDES.exists():
        return {}, {}
    o = json.loads(OVERRIDES.read_text(encoding="utf-8"))
    genre, country = {}, {}
    for name, fam in (o.get("genre") or {}).items():
        fam = (fam or "").strip()
        if not fam:
            continue
        match = next((f for f in FAMILY_NAMES if f.lower() == fam.lower()), None)
        if match:
            genre[name] = match
        else:
            print(f"overrides.json: '{fam}' for {name} isn't a genre family; skipped. Use one of: {', '.join(sorted(FAMILY_NAMES))}")
    for name, code in (o.get("country") or {}).items():
        code = (code or "").strip().upper()
        if not code:
            continue
        if len(code) == 2 and code.isalpha():
            country[name] = code
        else:
            print(f"overrides.json: '{code}' for {name} isn't a two-letter country code; skipped.")
    return genre, country


CLASSICAL_TITLE = re.compile(
    r"\b(op\.|opus|bwv|k\.\s?\d|hob\.|no\.\s?\d|sonata|nocturne|prelude|pr[ée]lude|[ée]tude|etude|concerto|symphony|"
    r"mazurka|polonaise|ballade|scherzo|impromptu|waltz|valse|fugue|partita|suite|variations|adagio|allegro|andante|"
    r"largo|presto|lento|moderato|rhapsody|in [a-g](-flat|-sharp| flat| sharp)? (major|minor))", re.I)


def main():
    d = json.loads(SRC.read_text(encoding="utf-8"))
    A = d["artists"]
    photos = {}
    if (OUT / "photos.json").exists():
        photos = json.loads((OUT / "photos.json").read_text(encoding="utf-8"))

    MANUAL, COUNTRY = load_overrides()
    names = {a["name"] for a in A.values()}
    for n in [*MANUAL, *COUNTRY]:
        if n not in names:
            print(f"overrides.json: no artist called '{n}' in the data (check the spelling); skipped.")
    for a in A.values():
        if a["name"] in COUNTRY:
            a["country"] = COUNTRY[a["name"]]

    fam, how = {}, {}
    for a_id, a in A.items():
        fam[a_id] = artist_family(a)
        how[a_id] = "musicbrainz" if fam[a_id] != "Unknown" else None
        if a["name"] in MANUAL:
            fam[a_id], how[a_id] = MANUAL[a["name"]], "manual"

    # Remaining unknowns: vote from classical-style titles and from co-credited artists' families.
    votes = defaultdict(Counter)
    for t in d["tracks"]:
        classical = bool(CLASSICAL_TITLE.search(t["name"]) or CLASSICAL_TITLE.search(t.get("album") or ""))
        known = [fam[i] for i in t["artist_ids"] if fam.get(i, "Unknown") != "Unknown"]
        for i in t["artist_ids"]:
            if fam.get(i) == "Unknown":
                if classical:
                    votes[i]["Classical"] += 2
                for f in known:
                    votes[i][f] += 1
    for a_id, v in votes.items():
        if v:
            fam[a_id], how[a_id] = v.most_common(1)[0][0], "inferred"

    artists = []
    for a_id, a in A.items():
        artists.append({
            "artist_id": a_id,
            "artist": a["name"],
            "family": fam[a_id],
            "family_from": how[a_id],
            # curated genres first; free-form tags only when they look like a genre
            "genres": ", ".join((a.get("genres") or [t for t in a.get("tags") or [] if family_of_genre(t)])[:4]) or None,
            "country": a.get("country") or None,
            "kind": a.get("type") or None,
            "photo": photos.get(a_id),
        })

    tracks = []
    for t in d["tracks"]:
        ids = t["artist_ids"]
        lead = next((i for i in ids if fam.get(i, "Unknown") != "Unknown"), ids[0] if ids else None)
        la = A.get(lead, {})
        genres = la.get("genres") or [g for g in la.get("tags") or [] if family_of_genre(g)]
        if not genres and fam.get(lead) == "Classical":
            genres = ["classical"]
        tracks.append({
            "year": t["year"],
            "rank": t["rank"],
            "track_id": t["id"],
            "song": t["name"],
            "artists": " · ".join(t["artists"]),
            "artist_ids": ";".join(ids),
            "lead_artist": A.get(ids[0], {}).get("name") if ids else None,
            "family": fam.get(lead, "Unknown"),
            "genre": genres[0] if genres else None,
            "album": t["album"],
            "release_date": t["release_date"],
            "release_year": int(t["release_date"][:4]) if t.get("release_date") else None,
            "duration_s": round((t.get("duration_ms") or 0) / 1000),
            "explicit": bool(t.get("explicit")),
            "album_id": t.get("album_id"),
            "country": la.get("country") or None,
        })

    code = Path(__file__).read_text(encoding="utf-8")
    meta = [{"label": "build_dashboard_data.py", "value": code, "type": "code", "lang": "python"},
            {"label": "Input", "value": "data/wrapped.json (Spotify playlists + MusicBrainz genres)"}]
    OUT.mkdir(exist_ok=True)
    (OUT / "dash_tracks.json").write_text(
        json.dumps({"rows": tracks, "meta": meta}, ensure_ascii=False), encoding="utf-8")
    (OUT / "dash_artists.json").write_text(
        json.dumps({"rows": artists, "meta": meta}, ensure_ascii=False), encoding="utf-8")

    print("tracks", len(tracks), "artists", len(artists))
    print("track families:", Counter(t["family"] for t in tracks).most_common())


if __name__ == "__main__":
    main()
