// Pure logic: normalising names, picking seeds, scoring candidates.
// Kept free of network calls so it can be tested on its own.

export function normArtist(s = "") {
  return s
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/^the\s+/, "")
    .replace(/&/g, "and")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

export function normTitle(s = "") {
  return s
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\s+-\s+.*(remaster|version|edit|mix|live|mono|stereo|feat).*$/i, "")
    .replace(/\((feat|ft|with)[^)]*\)|\[(feat|ft|with)[^\]]*\]/gi, "")
    .replace(/\((.*?(remaster|version|edit|live|mono|stereo).*?)\)/gi, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

export const trackKey = (artist, title) => `${normArtist(artist)}|${normTitle(title)}`;

// Deduplicate and take up to n seeds spread evenly across the playlist,
// so a 600-track playlist isn't judged only by its first 50 songs.
export function pickSeeds(tracks, n = 50) {
  const seen = new Set();
  const unique = [];
  for (const t of tracks) {
    if (!t?.artist || !t?.title) continue;
    const k = trackKey(t.artist, t.title);
    if (seen.has(k)) continue;
    seen.add(k);
    unique.push({ artist: t.artist.trim(), title: t.title.trim() });
  }
  if (unique.length <= n) return unique;
  const step = unique.length / n;
  return Array.from({ length: n }, (_, i) => unique[Math.floor(i * step)]);
}

/**
 * seedResults: [{ seed: {artist,title}, similar: [{artist,title,match,url}] }]
 * playlist:    every track in the user's playlist (used for exclusion)
 */
export function scoreCandidates(seedResults, playlist, opts = {}) {
  const { limit = 10, perArtistCap = 2, newArtistsOnly = false } = opts;

  const inPlaylist = new Set(playlist.map((t) => trackKey(t.artist, t.title)));
  const playlistArtists = new Set(playlist.map((t) => normArtist(t.artist)));

  const cands = new Map();
  for (const { seed, similar } of seedResults) {
    for (const s of similar || []) {
      const key = trackKey(s.artist, s.title);
      if (!normTitle(s.title) || inPlaylist.has(key)) continue;
      if (newArtistsOnly && playlistArtists.has(normArtist(s.artist))) continue;

      let c = cands.get(key);
      if (!c) {
        c = { artist: s.artist, title: s.title, url: s.url, score: 0, seeds: [] };
        cands.set(key, c);
      }
      const m = Number(s.match) || 0;
      c.score += m;
      c.seeds.push({ ...seed, match: m });
    }
  }

  // Being suggested by several of your songs matters more than one strong hit.
  const ranked = [...cands.values()]
    .map((c) => ({ ...c, score: c.score * (1 + 0.25 * (c.seeds.length - 1)) }))
    .sort((a, b) => b.score - a.score);

  const perArtist = new Map();
  const out = [];
  for (const c of ranked) {
    const a = normArtist(c.artist);
    const n = perArtist.get(a) || 0;
    if (n >= perArtistCap) continue;
    perArtist.set(a, n + 1);
    out.push({
      artist: c.artist,
      title: c.title,
      sourceUrl: c.url,
      spotifyUrl: `https://open.spotify.com/search/${encodeURIComponent(`${c.title} ${c.artist}`)}`,
      score: Math.round(c.score * 1000) / 1000,
      hits: c.seeds.length,
      because: c.seeds
        .sort((x, y) => y.match - x.match)
        .slice(0, 2)
        .map(({ title }) => ({ label: title })),
    });
    if (out.length >= limit) break;
  }
  return out;
}
