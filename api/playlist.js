// GET /api/playlist          -> { enabled }  (are Spotify keys set?)
// GET /api/playlist?url=...  -> { name, tracks }
import { SpotifyError, playlistId, readPlaylist, spotifyConfigured } from "../lib/spotify.js";

export default async function handler(req, res) {
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    return res.status(405).json({ error: "Use GET" });
  }

  const url = new URL(req.url, "http://localhost").searchParams.get("url");
  if (url === null) return res.status(200).json({ enabled: spotifyConfigured() });
  if (!spotifyConfigured()) return res.status(503).json({ error: "Spotify links aren't set up yet. Upload a file instead." });

  const id = playlistId(url);
  if (!id) return res.status(400).json({ error: "Paste a playlist link like https://open.spotify.com/playlist/…" });

  try {
    const playlist = await readPlaylist(id);
    console.log(`spotify playlist tracks=${playlist.tracks.length}`);
    return res.status(200).json(playlist);
  } catch (e) {
    if (e instanceof SpotifyError) return res.status(e.status).json({ error: e.message });
    console.error(e);
    return res.status(502).json({ error: "Couldn't reach Spotify. Try again, or upload a file." });
  }
}
