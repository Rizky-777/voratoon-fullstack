const express = require("express");
const { UPSTREAM_BASE, fetchCached } = require("../cache");

const router = express.Router();

const TTL_LIST = 5 * 60 * 1000;      // 5 min
const TTL_GENRES = 60 * 60 * 1000;   // 1 hour
const TTL_DETAIL = 10 * 60 * 1000;   // 10 min
const TTL_CHAPTER = 30 * 60 * 1000;  // 30 min

function safePage(raw) {
  const n = parseInt(raw, 10);
  return Number.isFinite(n) && n > 0 ? Math.min(n, 500) : 1;
}

function makeProxyHandler(pathBuilder, ttl) {
  return async (req, res) => {
    try {
      const upstreamPath = pathBuilder(req);
      const { data, fromCache, stale } = await fetchCached(upstreamPath, ttl);
      res.setHeader("X-VoraToon-Cache", stale ? "STALE" : fromCache ? "HIT" : "MISS");
      res.json(data);
    } catch (err) {
      res.status(502).json({
        status: false,
        message: `Gagal mengambil data komik: ${err.message}`,
      });
    }
  };
}

router.get("/latest", makeProxyHandler((req) => `/api/latest?page=${safePage(req.query.page)}`, TTL_LIST));
router.get("/popular", makeProxyHandler((req) => `/api/popular?page=${safePage(req.query.page)}`, TTL_LIST));
router.get("/colored", makeProxyHandler((req) => `/api/colored?page=${safePage(req.query.page)}`, TTL_LIST));
router.get("/genres", makeProxyHandler(() => "/api/genres", TTL_GENRES));

router.get(
  "/genre/:slug",
  makeProxyHandler(
    (req) => `/api/genre/${encodeURIComponent(req.params.slug)}?page=${safePage(req.query.page)}`,
    TTL_LIST
  )
);

router.get("/search", (req, res, next) => {
  const q = String(req.query.q || "").trim();
  if (!q) return res.json({ status: true, data: [] });
  return makeProxyHandler(() => `/api/search?q=${encodeURIComponent(q)}`, TTL_LIST)(req, res, next);
});

router.get(
  "/detail/:slug",
  makeProxyHandler((req) => `/api/detail/${encodeURIComponent(req.params.slug)}`, TTL_DETAIL)
);

router.get("/chapter", (req, res, next) => {
  const slug = String(req.query.slug || "").trim();
  const chapter = String(req.query.chapter || "").trim();
  if (!slug || !chapter) {
    return res.status(400).json({ status: false, message: "Parameter slug dan chapter wajib diisi." });
  }
  return makeProxyHandler(
    () => `/api/chapter?slug=${encodeURIComponent(slug)}&chapter=${encodeURIComponent(chapter)}`,
    TTL_CHAPTER
  )(req, res, next);
});

// Safe image proxy streaming through backend
router.get("/img", async (req, res) => {
  const rawUrl = String(req.query.url || "").trim();
  if (!rawUrl || !/^https?:\/\//i.test(rawUrl)) {
    return res.status(400).send("URL gambar tidak valid");
  }
  try {
    const upstreamRes = await fetch(`${UPSTREAM_BASE}/api/img?url=${encodeURIComponent(rawUrl)}`, {
      signal: AbortSignal.timeout(15000),
    });
    if (!upstreamRes.ok) {
      return res.status(upstreamRes.status).send("Gagal memuat gambar");
    }
    const contentType = upstreamRes.headers.get("content-type") || "image/webp";
    res.setHeader("Content-Type", contentType);
    res.setHeader("Cache-Control", "public, max-age=86400");
    const buf = Buffer.from(await upstreamRes.arrayBuffer());
    res.send(buf);
  } catch {
    res.status(502).send("Proxy gambar timeout");
  }
});

module.exports = router;
