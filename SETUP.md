# Setup

## 1. Make your own copies of the Top Songs playlists
Spotify blocks API access to playlists it generates (Wrapped, Discover Weekly, …) for new apps.
For each "Your Top Songs 20XX":
1. Open it in the Spotify desktop app.
2. Click the first track, press **Ctrl+A** to select all.
3. Right-click → **Add to playlist** → **New playlist**. Name it e.g. `Top Songs 2019 (copy)`.

Order is preserved, so rank 1–100 stays intact.

## 2. Create a Spotify developer app
1. Go to <https://developer.spotify.com/dashboard> and log in.
2. **Create app**. Any name and description.
3. Redirect URI: `http://127.0.0.1:8888/callback` (Spotify no longer accepts `localhost`).
4. API: tick **Web API**. Save.
5. Open **Settings** to find the Client ID and Client Secret.

## 3. Fill in config
- Copy `.env.example` to `.env` and paste your Client ID and Secret into it.
- In `playlists.json`, replace each `PASTE_PLAYLIST_LINK` with the link to your copy
  (right-click playlist → Share → Copy link to playlist).

## 4. Run it
```
python fetch_wrapped.py
```
A browser tab opens asking you to approve access. Approve it, and the data lands in `data/wrapped.json`.
