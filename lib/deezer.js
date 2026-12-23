// Deezer engine: no API key needed.
// Works at artist level: your artists -> Deezer "related artists" -> their top tracks.
import { normArtist, normTitle, trackKey } from "./score.js";

const API = "https://api.deezer.com";
const cache = new Map();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function dz(path) {
  if (cache.has(path)) return cache.get(path);
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const res = await fetch(API + path, { signal: AbortSignal.timeout(6000) });
      if (!res.ok) return null;
      const json = await res.json();
      if (json?.error) {
        // Code 4 = quota (50 requests / 5s). Back off once, then give up on this call.
        if (json.error.code === 4 && attempt === 0) { await sleep(1200); continue; }
        return null;
      }
      if (cache.size > 5000) cache.clear();
      cache.set(path, json);
      return json;
    } catch {
      return null;
    }
  }
  return null;
}

// Your most-played-on-the-playlist artists matter most.
export function pickSeedArtists(playlist, n = 25) {
  const m = new Map();
  playlist.forEach((t, i) => {
    const k = normArtist(t.artist);
    if (!k) return;
    const e = m.get(k) || { name: t.artist.trim(), norm: k, count: 0, first: i };
    e.count++;
    m.set(k, e);
  });
  return [...m.values()].sort((a, b) => b.count - a.count || a.first - b.first).slice(0, n);
}

async function resolveArtist(seed) {
  const r = await dz(`/search/artist?q=${encodeURIComponent(seed.name)}&limit=5`);
  const list = r?.data || [];
  const hit = list.find((a) => normArtist(a.name) === seed.norm) || list[0];
  return hit ? { ...seed, id: hit.id } : null;
}

export async function recommendDeezer(playlist, { newArtistsOnly = false, limit = 10 } = {}, mapLimit) {
  const seeds = pickSeedArtists(playlist, 25);
  const inPlaylist = new Set(playlist.map((t) => trackKey(t.artist, t.title)));
  const playlistArtists = new Set(playlist.map((t) => normArtist(t.artist)));

  const resolved = (await mapLimit(seeds, 4, resolveArtist)).filter(Boolean);
  const related = await mapLimit(resolved, 4, (s) => dz(`/artist/${s.id}/related?limit=25`));

  // Score candidate artists: higher on a seed's related list + seed appears more on your playlist = more weight.
  const cands = new Map();
  let matched = 0;
  resolved.forEach((seed, si) => {
    const list = related[si]?.data || [];
    if (list.length) matched++;
    const seedWeight = 1 + Math.log2(seed.count);
    list.forEach((a, i) => {
      const known = playlistArtists.has(normArtist(a.name));
      if (newArtistsOnly && known) return;
      let w = seedWeight * (1 - i / (list.length + 1));
      if (known) w *= 0.5; // still allowed, but favour discovery
      const c = cands.get(a.id) || { id: a.id, name: a.name, score: 0, seeds: [] };
      c.score += w;
      c.seeds.push({ name: seed.name, w });
      cands.set(a.id, c);
    });
  });

  const topArtists = [...cands.values()]
    .map((c) => ({ ...c, score: c.score * (1 + 0.25 * (c.seeds.length - 1)) }))
    .sort((a, b) => b.score - a.score)
    .slice(0, 18);

  const tops = await mapLimit(topArtists, 4, (a) => dz(`/artist/${a.id}/top?limit=10`));

  // Up to 2 tracks per artist; first pass takes one from each artist so the list stays varied.
  const picks = topArtists.map((a, i) => {
    const seenTitles = new Set();
    return (tops[i]?.data || []).filter((t) => {
      const nt = normTitle(t.title);
      if (!nt || seenTitles.has(nt) || inPlaylist.has(trackKey(t.artist?.name || a.name, t.title))) return false;
      seenTitles.add(nt);
      return true;
    }).slice(0, 2).map((t) => toRec(t, a));
  });

  const out = [];
  for (let round = 0; round < 2 && out.length < limit; round++) {
    for (const p of picks) {
      if (p[round]) out.push(p[round]);
      if (out.length >= limit) break;
    }
  }

  return {
    stats: { engine: "deezer", tracksIn: playlist.length, seedsUsed: seeds.length, seedsMatched: matched },
    recommendations: out,
  };
}

function toRec(t, a) {
  const artist = t.artist?.name || a.name;
  return {
    title: t.title,
    artist,
    score: Math.round(a.score * 1000) / 1000,
    hits: a.seeds.length,
    because: [...a.seeds].sort((x, y) => y.w - x.w).slice(0, 2).map((s) => ({ label: s.name })),
    previewUrl: t.preview || null,
    cover: t.album?.cover_small || null,
    sourceUrl: t.link || null,
    spotifyUrl: `https://open.spotify.com/search/${encodeURIComponent(`${t.title} ${artist}`)}`,
  };
}
