# Crate

Song recommendations picked from what's actually on your playlist.

**Live: [crate.yusufmorahman.com](https://crate.yusufmorahman.com)**

I built Crate because Spotify's recommendations are bad. Give it a playlist and it suggests 10 tracks you don't already have, each with a 30-second preview where available and a link to find it on Spotify.

## Ways to add a playlist

- **Spotify link:** paste a public playlist link. Private and Spotify-made playlists (such as Discover Weekly) can't be read.
- **Spotify CSV:** export with [Exportify](https://exportify.net) and upload the file.
- **Apple Music:** in the Music app or iTunes, choose File → Library → Export Playlist, save as plain text and upload it.
- **Paste:** one `Artist - Title` per line.

## How it works

1. The playlist is turned into a list of artists and titles.
2. Crate takes your 25 most frequent artists and asks Deezer for artists related to each.
3. Related artists are scored by how high they rank and how often the original artist appears in your playlist, with a boost when several of your artists point to the same one.
4. The top tracks of the best matches become your 10 picks. Songs you already have are removed.

## Built with

HTML, CSS and JavaScript, with Node.js serverless functions on Vercel. It uses the Spotify Web API to read playlist links and the Deezer API for recommendations. No framework, dependencies or build step.

```
api/recommend.js   recommendations
api/playlist.js    reads a Spotify playlist link
lib/spotify.js     Spotify token and playlist reading
lib/deezer.js      Deezer engine (default)
lib/lastfm.js      Last.fm engine (optional)
lib/score.js       name matching and scoring
public/index.html  the page
public/parse.js    CSV, Apple Music and text parsing
```

## Run it yourself

Recommendations need no API keys. Install the Vercel CLI and start the local server:

```bash
npm i -g vercel
vercel dev
```

To deploy, import the repo into Vercel with the Framework Preset set to **Other**.

### Optional settings

| Variable | What it does |
| --- | --- |
| `SPOTIFY_CLIENT_ID`, `SPOTIFY_CLIENT_SECRET` | Turns on the playlist link box. Create an app at [developer.spotify.com](https://developer.spotify.com/dashboard); its owner needs Spotify Premium. |
| `LASTFM_API_KEY` | Uses Last.fm track-level similarity instead of Deezer. |

Set them in `.env` locally, or under Settings → Environment Variables in Vercel, then redeploy.

## Limits

- Deezer recommends by artist, so picks lean towards popular tracks.
- Deezer limits request rates, so results may be thinner if several people use Crate at once.
- Spotify links load up to 1,000 tracks.
