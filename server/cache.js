const { db } = require("./db");

const UPSTREAM_BASE = "https://bacakomik-api-by-nat.vercel.app";

async function fetchCached(upstreamPath, ttlMs = 5 * 60 * 1000) {
  const now = Date.now();
  const cached = db
    .prepare("SELECT payload, expires_at FROM api_cache WHERE cache_key = ?")
    .get(upstreamPath);

  if (cached && cached.expires_at > now) {
    return { data: JSON.parse(cached.payload), fromCache: true };
  }

  try {
    const res = await fetch(`${UPSTREAM_BASE}${upstreamPath}`, {
      headers: {
        "User-Agent": "VoraToon-Fullstack/1.0",
        Accept: "application/json",
      },
      signal: AbortSignal.timeout(20000),
    });
    if (!res.ok) {
      throw new Error(`Upstream HTTP ${res.status}`);
    }
    const json = await res.json();
    db.prepare(
      `INSERT INTO api_cache (cache_key, payload, expires_at, updated_at)
       VALUES (?, ?, ?, ?)
       ON CONFLICT(cache_key) DO UPDATE SET
         payload = excluded.payload,
         expires_at = excluded.expires_at,
         updated_at = excluded.updated_at`
    ).run(upstreamPath, JSON.stringify(json), now + ttlMs, now);
    return { data: json, fromCache: false };
  } catch (err) {
    // Serve stale cache if upstream is temporarily down
    if (cached && cached.payload) {
      return { data: JSON.parse(cached.payload), fromCache: true, stale: true };
    }
    throw err;
  }
}

module.exports = { UPSTREAM_BASE, fetchCached };
