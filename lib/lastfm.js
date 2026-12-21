// Optional Last.fm engine: track-level similarity. Used only if LASTFM_API_KEY is set.
import { pickSeeds, scoreCandidates, trackKey } from "./score.js";

const LASTFM = "https://ws.audioscrobbler.com/2.0/";
const cache = new Map();

async function getSimilar(seed, apiKey) {
  const key = trackKey(seed.artist, seed.title);
  if (cache.has(key)) return cache.get(key);
  const params = new URLSearchParams({
    method: "track.getsimilar", artist: seed.artist, track: seed.title,
    autocorrect: "1", limit: "40", api_key: apiKey, format: "json",
  });
  try {
    const res = await fetch(`${LASTFM}?${params}`, {
      headers: { "User-Agent": "crate/1.0" },
      signal: AbortSignal.timeout(6000),
    });
    if (!res.ok) return [];
    const data = await res.json();
    if (data.error) return [];
    const similar = [].concat(data?.similartracks?.track || [])
      .map((t) => ({ artist: t?.artist?.name, title: t?.name, match: Number(t?.match) || 0, url: t?.url }))
      .filter((t) => t.artist && t.title);
    if (cache.size > 5000) cache.clear();
    cache.set(key, similar);
    return similar;
  } catch {
    return [];
  }
}

export async function recommendLastfm(playlist, { newArtistsOnly = false } = {}, mapLimit, apiKey) {
  const seeds = pickSeeds(playlist, 50);
  const similar = await mapLimit(seeds, 5, (s) => getSimilar(s, apiKey));
  const seedResults = seeds.map((seed, i) => ({ seed, similar: similar[i] }));
  return {
    stats: {
      engine: "lastfm", tracksIn: playlist.length, seedsUsed: seeds.length,
      seedsMatched: seedResults.filter((r) => r.similar.length).length,
    },
    recommendations: scoreCandidates(seedResults, playlist, { newArtistsOnly }),
  };
}
