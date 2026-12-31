const express = require("express");
const { db } = require("../db");

const router = express.Router();
const ANILIST_URL = "https://graphql.anilist.co";
const TTL_LIST = 10 * 60 * 1000;
const TTL_DETAIL = 30 * 60 * 1000;

async function anilistQuery(cacheKey, query, variables, ttlMs = TTL_LIST) {
  const now = Date.now();
  const cached = db
    .prepare("SELECT payload, expires_at FROM api_cache WHERE cache_key = ?")
    .get(cacheKey);

  if (cached && cached.expires_at > now) {
    return { data: JSON.parse(cached.payload), fromCache: true };
  }

  try {
    const res = await fetch(ANILIST_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
        "User-Agent": "VoraToon/1.0",
      },
      body: JSON.stringify({ query, variables }),
      signal: AbortSignal.timeout(15000),
    });
    if (!res.ok) throw new Error(`Upstream HTTP ${res.status}`);
    const json = await res.json();
    if (json.errors?.length) throw new Error(json.errors[0].message || "GraphQL error");

    db.prepare(
      `INSERT INTO api_cache (cache_key, payload, expires_at, updated_at)
       VALUES (?, ?, ?, ?)
       ON CONFLICT(cache_key) DO UPDATE SET
         payload = excluded.payload,
         expires_at = excluded.expires_at,
         updated_at = excluded.updated_at`
    ).run(cacheKey, JSON.stringify(json.data), now + ttlMs, now);

    return { data: json.data, fromCache: false };
  } catch (err) {
    if (cached && cached.payload) {
      return { data: JSON.parse(cached.payload), fromCache: true, stale: true };
    }
    throw err;
  }
}

const LIST_QUERY = `
  query ($page: Int, $perPage: Int, $type: MediaType, $format: MediaFormat, $sort: [MediaSort], $search: String) {
    Page(page: $page, perPage: $perPage) {
      pageInfo { hasNextPage currentPage }
      media(type: $type, format: $format, sort: $sort, search: $search, isAdult: false) {
        id
        type
        format
        status
        episodes
        chapters
        volumes
        averageScore
        seasonYear
        genres
        title { romaji english }
        coverImage { extraLarge large color }
        bannerImage
        description(asHtml: false)
      }
    }
  }
`;

const DETAIL_QUERY = `
  query ($id: Int, $type: MediaType) {
    Media(id: $id, type: $type) {
      id
      type
      format
      status
      episodes
      chapters
      volumes
      duration
      averageScore
      season
      seasonYear
      genres
      siteUrl
      title { romaji english native }
      coverImage { extraLarge large color }
      bannerImage
      description(asHtml: false)
      trailer { id site thumbnail }
      studios(isMain: true) { nodes { name } }
      staff(perPage: 4, sort: RELEVANCE) { nodes { name { full } } }
      streamingEpisodes { title thumbnail url site }
      nextAiringEpisode { episode airingAt }
    }
  }
`;

function mapSort(sortParam) {
  switch (String(sortParam || "trending").toLowerCase()) {
    case "popular":
      return ["POPULARITY_DESC"];
    case "score":
      return ["SCORE_DESC"];
    default:
      return ["TRENDING_DESC"];
  }
}

function safePage(raw) {
  const n = parseInt(raw, 10);
  return Number.isFinite(n) && n > 0 ? Math.min(n, 200) : 1;
}

function normalizeMedia(m) {
  return {
    id: m.id,
    type: m.type,
    format: m.format,
    status: m.status,
    episodes: m.episodes,
    chapters: m.chapters,
    volumes: m.volumes,
    score: m.averageScore ? Number((m.averageScore / 10).toFixed(1)) : null,
    year: m.seasonYear,
    genres: m.genres || [],
    title: m.title?.english || m.title?.romaji || "Untitled",
    romaji: m.title?.romaji || "",
    cover: m.coverImage?.extraLarge || m.coverImage?.large || "",
    color: m.coverImage?.color || "#FF7F00",
    banner: m.bannerImage || m.coverImage?.extraLarge || "",
    description: String(m.description || "").replace(/<[^>]+>/g, "").trim(),
  };
}

// Anime list
router.get("/anime", async (req, res) => {
  const page = safePage(req.query.page);
  const sort = String(req.query.sort || "trending");
  const q = String(req.query.q || "").trim();
  const vars = {
    page,
    perPage: 24,
    type: "ANIME",
    sort: q ? ["POPULARITY_DESC"] : mapSort(sort),
    ...(q ? { search: q } : {}),
  };
  try {
    const { data, fromCache } = await anilistQuery(`anime:${sort}:${page}:${q}`, LIST_QUERY, vars, TTL_LIST);
    res.setHeader("X-VoraToon-Cache", fromCache ? "HIT" : "MISS");
    res.json({
      status: true,
      pageInfo: data.Page.pageInfo,
      data: (data.Page.media || []).map(normalizeMedia),
    });
  } catch (err) {
    res.status(502).json({ status: false, message: `Gagal memuat daftar anime: ${err.message}` });
  }
});

// Anime detail
router.get("/anime/:id", async (req, res) => {
  const id = parseInt(req.params.id, 10);
  if (!Number.isFinite(id)) return res.status(400).json({ status: false, message: "ID anime tidak valid." });
  try {
    const { data } = await anilistQuery(`anime:detail:${id}`, DETAIL_QUERY, { id, type: "ANIME" }, TTL_DETAIL);
    const m = data.Media;
    if (!m) return res.status(404).json({ status: false, message: "Anime tidak ditemukan." });
    res.json({
      status: true,
      data: {
        ...normalizeMedia(m),
        nativeTitle: m.title?.native || "",
        duration: m.duration,
        season: m.season,
        siteUrl: m.siteUrl,
        trailer: m.trailer || null,
        studios: (m.studios?.nodes || []).map((s) => s.name),
        episodesList: (m.streamingEpisodes || []).slice(0, 48),
        nextAiring: m.nextAiringEpisode || null,
      },
    });
  } catch (err) {
    res.status(502).json({ status: false, message: `Gagal memuat detail anime: ${err.message}` });
  }
});

// Novel list
router.get("/novels", async (req, res) => {
  const page = safePage(req.query.page);
  const sort = String(req.query.sort || "popular");
  const q = String(req.query.q || "").trim();
  const vars = {
    page,
    perPage: 24,
    type: "MANGA",
    format: "NOVEL",
    sort: q ? ["POPULARITY_DESC"] : mapSort(sort),
    ...(q ? { search: q } : {}),
  };
  try {
    const { data, fromCache } = await anilistQuery(`novels:${sort}:${page}:${q}`, LIST_QUERY, vars, TTL_LIST);
    res.setHeader("X-VoraToon-Cache", fromCache ? "HIT" : "MISS");
    res.json({
      status: true,
      pageInfo: data.Page.pageInfo,
      data: (data.Page.media || []).map(normalizeMedia),
    });
  } catch (err) {
    res.status(502).json({ status: false, message: `Gagal memuat daftar novel: ${err.message}` });
  }
});

// Novel detail
router.get("/novels/:id", async (req, res) => {
  const id = parseInt(req.params.id, 10);
  if (!Number.isFinite(id)) return res.status(400).json({ status: false, message: "ID novel tidak valid." });
  try {
    const { data } = await anilistQuery(`novel:detail:${id}`, DETAIL_QUERY, { id, type: "MANGA" }, TTL_DETAIL);
    const m = data.Media;
    if (!m) return res.status(404).json({ status: false, message: "Novel tidak ditemukan." });
    res.json({
      status: true,
      data: {
        ...normalizeMedia(m),
        nativeTitle: m.title?.native || "",
        siteUrl: m.siteUrl,
        authors: (m.staff?.nodes || []).map((s) => s.name?.full).filter(Boolean),
      },
    });
  } catch (err) {
    res.status(502).json({ status: false, message: `Gagal memuat detail novel: ${err.message}` });
  }
});

module.exports = router;
