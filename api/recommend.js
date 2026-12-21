import { recommendDeezer } from "../lib/deezer.js";
import { recommendLastfm } from "../lib/lastfm.js";

const MAX_TRACKS = 5000;

async function mapLimit(items, limit, fn) {
  const out = new Array(items.length);
  let i = 0;
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (i < items.length) {
      const idx = i++;
      out[idx] = await fn(items[idx]);
    }
  });
  await Promise.all(workers);
  return out;
}

export default async function handler(req, res) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ error: "Use POST" });
  }

  const body = typeof req.body === "string" ? safeJson(req.body) : req.body;
  const playlist = (Array.isArray(body?.tracks) ? body.tracks.slice(0, MAX_TRACKS) : [])
    .filter((t) => typeof t?.artist === "string" && typeof t?.title === "string" && t.artist.trim() && t.title.trim())
    .map((t) => ({ artist: t.artist.slice(0, 200), title: t.title.slice(0, 300) }));

  if (playlist.length < 3) {
    return res.status(400).json({ error: "Need at least 3 tracks with an artist and title" });
  }

  const opts = { newArtistsOnly: Boolean(body?.newArtistsOnly) };
  const key = process.env.LASTFM_API_KEY;

  try {
    // Last.fm is optional and only used if a key is configured.
    const result = key
      ? await recommendLastfm(playlist, opts, mapLimit, key)
      : await recommendDeezer(playlist, opts, mapLimit);
    console.log(`engine=${result.stats.engine} in=${result.stats.tracksIn} matched=${result.stats.seedsMatched}/${result.stats.seedsUsed} recs=${result.recommendations.length}`);
    return res.status(200).json(result);
  } catch (e) {
    console.error(e);
    return res.status(502).json({ error: "Couldn't reach the music data service. Try again in a minute." });
  }
}

function safeJson(s) {
  try { return JSON.parse(s); } catch { return null; }
}
