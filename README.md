# Wrapped, year by year

A dashboard of my Spotify "Your Top Songs" playlists, one per year: genre eras, how genres
flowed, top artists' rise and fall, year-vs-year comparisons, where the artists are from,
and every year's 100 album covers.

The website is the `docs/` folder, served by GitHub Pages. It's plain HTML, CSS and
JavaScript (charts by [d3](https://d3js.org), saved in `docs/vendor/`), so there's no build step on GitHub.

## Your own words: `docs/notes.json`

Everything written in my voice lives in one file, [`docs/notes.json`](docs/notes.json), and no script ever overwrites it.
Anything still in `[square brackets]` is a placeholder and shows on the page with a dashed outline.

| Key | Where it shows |
| --- | --- |
| `intro` | Big italic line under the title |
| `eras` | Each era card's title and note, keyed by the era's first year |
| `sections` | A short aside under each section heading, keyed by section id |
| `chart_notes.genres` | Handwritten notes with arrows on the genre chart; `year` can be a list like `[2021, 2022]`, and a note that would overlap another drops under the chart |
| `picks` | "The one I'd actually pick": which of each year's top 10 (`rank`) and the note by the arrow (`why`) |
| `colours` | The name on each year's colour chip (closest Pantone match, looked up on pantone.com's Color Finder by hex) |
| `pantone` | The Pantone code on each chip; for a new year, search its hex from `docs/data/colours.json` at pantone.com/color-finder and take the first Cotton TCX result |
| `signoff` | Closing line in the footer |

Set any of them to `""` to hide it. After adding a new year, add entries for it here too.

## Fixing "Unknown" genres and countries: `overrides.json`

Some artists have no genre or home country on MusicBrainz, so they show as Unknown.
[`overrides.json`](overrides.json) lists them, most-played first, with empty values to fill in:

- `genre`: artist name → one of the families listed in `_families` (e.g. `"Some Artist": "Electronic"`)
- `country`: artist name → two-letter country code (e.g. `"Some Artist": "IN"`)

Leave a value blank to keep it Unknown. Entries here win over MusicBrainz, so you can also add any
artist to correct them. No script writes to this file. After editing, rebuild with
`python update.py --no-fetch`; it warns about typos in names, families or codes.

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

After editing anything in `docs/js/` or `docs/style.css`, change the `?v=` date on the `<script>` and stylesheet tags at the bottom and top of `docs/index.html` (e.g. `?v=20261204` → `?v=20270115`), so browsers load the new files instead of an old cached copy.

## Scripts

| Script | What it does |
| --- | --- |
| `fetch_wrapped.py` | Songs, albums and artist photos from Spotify → `data/wrapped.json` |
| `enrich_genres.py` | Genres and home countries from MusicBrainz (cached in `data/mb_cache.json`) |
| `make_images.py` | Album-cover grid per year and artist photo sheet |
| `build_dashboard_data.py` | Song and artist tables, genre families (plus your fixes from `overrides.json`) → `data/v2/` |
| `make_map.py` | World outlines for the map |
| `build_site.py` | Copies data and images into `docs/` |
| `update.py` | Runs all of the above in order |

Secrets (`.env`, `.spotify_token`) and the raw data in `data/` are not committed; see `.gitignore`.
First-time setup (Spotify developer app, `.env`) is in `SETUP.md`.
