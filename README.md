# Wrapped, year by year

A dashboard of my Spotify "Your Top Songs" playlists, one per year: genre eras, how genres
flowed, top artists' rise and fall, year-vs-year comparisons, where the artists are from,
and every year's 100 album covers.

The website is the `docs/` folder, served by GitHub Pages. It's plain HTML, CSS and
JavaScript (charts by [d3](https://d3js.org), saved in `docs/vendor/`), so there's no build step on GitHub.

## Adding a new year

1. Open the new "Your Top Songs 20XX" playlist in Spotify and copy its link
   (if Spotify blocks it, make a copy first: see `SETUP.md`).
2. Add it to `playlists.json`, for example `"2027": "https://open.spotify.com/playlist/..."`.
3. Run:
   ```
   python update.py
   ```
   This fetches from Spotify, looks up genres and countries on MusicBrainz, rebuilds the
   tables and images, and copies everything into `docs/`.
4. Check it locally:
   ```
   python -m http.server 8000 --directory docs
   ```
   then open http://localhost:8000.
5. Publish:
   ```
   git add -A
   git commit -m "Add 2027"
   git push
   ```
   GitHub Pages updates within a minute or two.

`python update.py --no-fetch` rebuilds from the data already on disk, without calling Spotify.

## Scripts

| Script | What it does |
| --- | --- |
| `fetch_wrapped.py` | Songs, albums and artist photos from Spotify → `data/wrapped.json` |
| `enrich_genres.py` | Genres and home countries from MusicBrainz (cached in `data/mb_cache.json`) |
| `make_images.py` | Album-cover grid per year and artist photo sheet |
| `build_dashboard_data.py` | Song and artist tables, genre families → `data/v2/` |
| `make_map.py` | World outlines for the map |
| `build_site.py` | Copies data and images into `docs/` |
| `update.py` | Runs all of the above in order |

Secrets (`.env`, `.spotify_token`) and the raw data in `data/` are not committed; see `.gitignore`.
First-time setup (Spotify developer app, `.env`) is in `SETUP.md`.
