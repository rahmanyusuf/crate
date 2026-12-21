// Turns an uploaded CSV (e.g. from Exportify) or pasted "Artist - Title" lines
// into [{ artist, title }]. Runs in the browser; also importable in Node for tests.

export function parseCsv(text) {
  const rows = [];
  let row = [], field = "", q = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (q) {
      if (ch === '"') {
        if (text[i + 1] === '"') { field += '"'; i++; } else q = false;
      } else field += ch;
    } else if (ch === '"') q = true;
    else if (ch === ",") { row.push(field); field = ""; }
    else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && text[i + 1] === "\n") i++;
      row.push(field); field = "";
      if (row.some((c) => c.trim() !== "")) rows.push(row);
      row = [];
    } else field += ch;
  }
  row.push(field);
  if (row.some((c) => c.trim() !== "")) rows.push(row);
  return rows;
}

function findCol(header, patterns) {
  const h = header.map((c) => c.trim().toLowerCase().replace(/^\ufeff/, ""));
  for (const p of patterns) {
    const i = h.findIndex((c) => p.test(c));
    if (i !== -1) return i;
  }
  return -1;
}

export function tracksFromCsv(text) {
  const rows = parseCsv(text);
  if (rows.length < 2) return [];
  const header = rows[0];
  const ti = findCol(header, [/^track name$/, /^track$/, /^title$/, /^song$/, /^name$/, /track.*name|song.*name/]);
  const ai = findCol(header, [/^artist name\(s\)$/, /^artist name$/, /^artists?$/, /artist/]);
  if (ti === -1 || ai === -1) return [];
  return rows.slice(1).map((r) => ({
    title: (r[ti] || "").trim(),
    // Exportify joins multiple artists with commas; the first is the main one.
    artist: (r[ai] || "").split(/,|;/)[0].trim(),
  })).filter((t) => t.title && t.artist);
}

export function tracksFromLines(text) {
  return text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean).map((l) => {
    const m = l.match(/^(.+?)\s+[-–—]\s+(.+)$/);
    return m ? { artist: m[1].trim(), title: m[2].trim() } : null;
  }).filter(Boolean);
}
