// Reads a public Spotify playlist with an app-only token (client credentials).
// Needs SPOTIFY_CLIENT_ID and SPOTIFY_CLIENT_SECRET.
const API = "https://api.spotify.com/v1";
const MAX_PAGES = 10; // 100 tracks per page

let cached = null; // { value, expires }

export class SpotifyError extends Error {
  constructor(message, status) { super(message); this.status = status; }
}

export const spotifyConfigured = () =>
  Boolean(process.env.SPOTIFY_CLIENT_ID && process.env.SPOTIFY_CLIENT_SECRET);

// Accepts open.spotify.com links (with or without /intl-xx/) and spotify:playlist: URIs.
export function playlistId(input) {
  const m = String(input).trim().match(
    /^(?:spotify:playlist:|(?:https?:\/\/)?open\.spotify\.com\/(?:intl-[a-z-]+\/)?(?:embed\/)?playlist\/)([A-Za-z0-9]{22})(?:[/?#].*)?$/i
  );
  return m ? m[1] : null;
}

async function token() {
  if (cached && Date.now() < cached.expires) return cached.value;
  const basic = Buffer.from(`${process.env.SPOTIFY_CLIENT_ID}:${process.env.SPOTIFY_CLIENT_SECRET}`).toString("base64");
  const res = await fetch("https://accounts.spotify.com/api/token", {
    method: "POST",
    headers: { Authorization: `Basic ${basic}`, "Content-Type": "application/x-www-form-urlencoded" },
    body: "grant_type=client_credentials",
    signal: AbortSignal.timeout(6000),
  });
  if (!res.ok) throw new Error(`Spotify token request failed: ${res.status}`);
  const json = await res.json();
  cached = { value: json.access_token, expires: Date.now() + (json.expires_in - 60) * 1000 };
  return cached.value;
}

async function get(path) {
  const res = await fetch(API + path, {
    headers: { Authorization: `Bearer ${await token()}` },
    signal: AbortSignal.timeout(6000),
  });
  if (res.ok) return res.json();
  console.error(`spotify ${res.status} ${path}`);
  if (res.status === 404) {
    throw new SpotifyError("Spotify won't share that playlist. It may be private, or made by Spotify (like Discover Weekly). Upload a file instead.", 404);
  }
  if (res.status === 401 || res.status === 403) {
    throw new SpotifyError("Spotify refused to read that playlist. Upload a file instead.", 502);
  }
  if (res.status === 429) {
    throw new SpotifyError("Spotify is rate limiting Crate. Try again later, or upload a file.", 429);
  }
  throw new Error(`Spotify request failed: ${res.status}`);
}

export async function readPlaylist(id) {
  const tracks = [];
  for (let page = 0; page < MAX_PAGES; page++) {
    const data = await get(`/playlists/${id}/items?limit=100&offset=${page * 100}`);
    if (!Array.isArray(data.items)) throw new Error("Unexpected Spotify response: no items");
    for (const entry of data.items) {
      const t = entry?.item ?? entry?.track;
      if (!t || (t.type && t.type !== "track")) continue; // removed songs and podcast episodes
      const artist = t.artists?.[0]?.name;
      if (t.name && artist) tracks.push({ artist, title: t.name });
    }
    if (!data.next) break;
  }
  // The name is only a label, so carry on without it.
  const name = await get(`/playlists/${id}?fields=name`).then((p) => p.name, () => null);
  return { name, tracks };
}
