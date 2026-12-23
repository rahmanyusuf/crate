# Crate

Upload a Spotify (CSV) or Apple Music (.txt) playlist export and get song recommendations based on what's on it. No API keys needed.

## How it works (Deezer engine, default)

1. The browser parses the CSV (Exportify format, or any CSV with track + artist columns), the Apple Music text export (tab-separated, UTF-16 or UTF-8) or pasted `Artist - Title` lines.
2. `POST /api/recommend` takes your 25 most frequent artists.
3. For each one it finds the artist on Deezer and fetches Deezer's related artists.
4. Candidate artists are scored by how high they sit on each related list, weighted by how often the seed artist appears in your playlist, and boosted when several of your artists point at the same one. Artists you already have count at half weight.
5. The top 18 artists' top tracks are fetched. Songs you already have are removed, and each artist is capped at 2 tracks. The first pass takes one track per artist so the list stays varied.
6. You get back 25 tracks, each with a "because you have…" reason, a 30-second preview, and a Spotify link.

## Optional: Spotify playlist links

With `SPOTIFY_CLIENT_ID` and `SPOTIFY_CLIENT_SECRET` set, the page shows a box for a public playlist link. Without them the box stays hidden.

1. Create an app at [developer.spotify.com/dashboard](https://developer.spotify.com/dashboard) (the owner needs Spotify Premium).
2. Add both values in Vercel under **Settings → Environment Variables**, then redeploy. For local runs put them in `.env` (already ignored by git).

Private and Spotify-made playlists can't be read. Up to 1000 tracks are loaded.

## Optional: Last.fm engine

If you set a `LASTFM_API_KEY` environment variable, the API switches to Last.fm `track.getSimilar` (track-level similarity, more precise). Without a key it uses Deezer.

## Deploy to Vercel

1. Push this folder to a GitHub repo.
2. In Vercel: **Add New → Project**, import the repo, leave Framework Preset as **Other**.
3. Deploy. No environment variables are required.

## Run locally

```bash
npm i -g vercel
vercel dev
```

## Structure

```
api/recommend.js   serverless function, picks the engine
api/playlist.js    reads a Spotify playlist link
lib/spotify.js     Spotify token and playlist reading
lib/deezer.js      Deezer engine (default, no key)
lib/lastfm.js      Last.fm engine (optional)
lib/score.js       name normalising, seed sampling, Last.fm scoring
public/index.html  the page
public/parse.js    CSV / Apple Music / text parsing
```

## Known limits

- Deezer recommends at artist level, so picks lean towards each related artist's most popular tracks.
- Deezer allows about 50 requests per 5 seconds; one request uses roughly 70. Two people hitting it at the same moment may get thinner results.
- The cache only lives while a function instance is warm.
