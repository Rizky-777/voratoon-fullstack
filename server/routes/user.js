const express = require("express");
const { db } = require("../db");
const { requireAuth } = require("../auth");

const router = express.Router();

/* ================= BOOKMARKS ================= */
router.get("/bookmarks", requireAuth, (req, res) => {
  const rows = db
    .prepare(
      `SELECT slug, title, thumbnail, type, chapter, created_at
       FROM bookmarks
       WHERE user_id = ?
       ORDER BY created_at DESC`
    )
    .all(req.user.id);
  res.json({ status: true, data: rows });
});

router.post("/bookmarks/toggle", requireAuth, (req, res) => {
  const slug = String(req.body?.slug || "").trim();
  const title = String(req.body?.title || slug).trim();
  const thumbnail = String(req.body?.thumbnail || "").trim();
  const type = String(req.body?.type || "KOMIK").trim();
  const chapter = String(req.body?.chapter || "").trim();

  if (!slug) {
    return res.status(400).json({ status: false, message: "Slug komik wajib diisi." });
  }

  const existing = db
    .prepare("SELECT id FROM bookmarks WHERE user_id = ? AND slug = ?")
    .get(req.user.id, slug);

  if (existing) {
    db.prepare("DELETE FROM bookmarks WHERE id = ?").run(existing.id);
    return res.json({ status: true, saved: false });
  }

  db.prepare(
    `INSERT INTO bookmarks (user_id, slug, title, thumbnail, type, chapter, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`
  ).run(req.user.id, slug, title, thumbnail, type, chapter, Date.now());

  res.status(201).json({ status: true, saved: true });
});

/* ================= READING HISTORY ================= */
router.get("/history", requireAuth, (req, res) => {
  const rows = db
    .prepare(
      `SELECT slug, title, thumbnail, chapter, chapter_title, read_chapters, updated_at
       FROM reading_history
       WHERE user_id = ?
       ORDER BY updated_at DESC
       LIMIT 60`
    )
    .all(req.user.id)
    .map((r) => ({
      slug: r.slug,
      title: r.title,
      thumbnail: r.thumbnail,
      chapter: r.chapter,
      chapterTitle: r.chapter_title || `Chapter ${r.chapter}`,
      readChapters: JSON.parse(r.read_chapters || "[]"),
      updatedAt: r.updated_at,
    }));

  res.json({ status: true, data: rows });
});

router.post("/history", requireAuth, (req, res) => {
  const slug = String(req.body?.slug || "").trim();
  const title = String(req.body?.title || slug).trim();
  const thumbnail = String(req.body?.thumbnail || "").trim();
  const chapter = String(req.body?.chapter || "").trim();
  const chapterTitle = String(req.body?.chapterTitle || `Chapter ${chapter}`).trim();

  if (!slug || !chapter) {
    return res.status(400).json({ status: false, message: "slug dan chapter wajib diisi." });
  }

  const prev = db
    .prepare("SELECT read_chapters FROM reading_history WHERE user_id = ? AND slug = ?")
    .get(req.user.id, slug);

  let readChapters = [];
  if (prev?.read_chapters) {
    try {
      readChapters = JSON.parse(prev.read_chapters);
    } catch {
      readChapters = [];
    }
  }
  const merged = Array.from(new Set([chapter, ...readChapters])).slice(0, 400);

  db.prepare(
    `INSERT INTO reading_history (user_id, slug, title, thumbnail, chapter, chapter_title, read_chapters, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(user_id, slug) DO UPDATE SET
       title = excluded.title,
       thumbnail = CASE WHEN excluded.thumbnail != '' THEN excluded.thumbnail ELSE reading_history.thumbnail END,
       chapter = excluded.chapter,
       chapter_title = excluded.chapter_title,
       read_chapters = excluded.read_chapters,
       updated_at = excluded.updated_at`
  ).run(req.user.id, slug, title, thumbnail, chapter, chapterTitle, JSON.stringify(merged), Date.now());

  res.json({ status: true, readChapters: merged });
});

router.delete("/history", requireAuth, (req, res) => {
  db.prepare("DELETE FROM reading_history WHERE user_id = ?").run(req.user.id);
  res.json({ status: true });
});

/* ================= COMMENTS ================= */
router.get("/comments/:slug", (req, res) => {
  const slug = req.params.slug;
  const chapter = req.query.chapter ? String(req.query.chapter) : null;

  const rows = chapter
    ? db
        .prepare(
          `SELECT c.id, c.slug, c.chapter, c.body, c.created_at, u.username, u.id AS user_id
           FROM comments c
           JOIN users u ON u.id = c.user_id
           WHERE c.slug = ? AND c.chapter = ?
           ORDER BY c.created_at DESC
           LIMIT 100`
        )
        .all(slug, chapter)
    : db
        .prepare(
          `SELECT c.id, c.slug, c.chapter, c.body, c.created_at, u.username, u.id AS user_id
           FROM comments c
           JOIN users u ON u.id = c.user_id
           WHERE c.slug = ? AND (c.chapter IS NULL OR c.chapter = '')
           ORDER BY c.created_at DESC
           LIMIT 100`
        )
        .all(slug);

  res.json({ status: true, data: rows });
});

router.post("/comments/:slug", requireAuth, (req, res) => {
  const slug = req.params.slug;
  const chapter = req.body?.chapter ? String(req.body.chapter).trim() : null;
  const body = String(req.body?.body || "").trim();

  if (body.length < 2 || body.length > 1000) {
    return res.status(400).json({ status: false, message: "Komentar harus 2–1000 karakter." });
  }

  const now = Date.now();
  const info = db
    .prepare("INSERT INTO comments (user_id, slug, chapter, body, created_at) VALUES (?, ?, ?, ?, ?)")
    .run(req.user.id, slug, chapter, body, now);

  res.status(201).json({
    status: true,
    data: {
      id: Number(info.lastInsertRowid),
      slug,
      chapter,
      body,
      created_at: now,
      username: req.user.username,
      user_id: req.user.id,
    },
  });
});

router.delete("/comments/:id", requireAuth, (req, res) => {
  const id = parseInt(req.params.id, 10);
  if (!Number.isFinite(id)) {
    return res.status(400).json({ status: false, message: "ID komentar tidak valid." });
  }
  const info = db
    .prepare("DELETE FROM comments WHERE id = ? AND user_id = ?")
    .run(id, req.user.id);
  if (info.changes === 0) {
    return res.status(404).json({ status: false, message: "Komentar tidak ditemukan atau bukan milikmu." });
  }
  res.json({ status: true });
});

/* ================= RATINGS ================= */
router.get("/ratings/:slug", (req, res) => {
  const slug = req.params.slug;
  const agg = db
    .prepare("SELECT AVG(score) AS avg_score, COUNT(*) AS count FROM ratings WHERE slug = ?")
    .get(slug);

  let userScore = 0;
  if (req.user) {
    const mine = db
      .prepare("SELECT score FROM ratings WHERE user_id = ? AND slug = ?")
      .get(req.user.id, slug);
    userScore = mine?.score || 0;
  }

  res.json({
    status: true,
    data: {
      average: agg?.avg_score ? Number(Number(agg.avg_score).toFixed(1)) : 0,
      count: Number(agg?.count || 0),
      userScore,
    },
  });
});

router.post("/ratings/:slug", requireAuth, (req, res) => {
  const slug = req.params.slug;
  const score = parseInt(req.body?.score, 10);
  if (!Number.isFinite(score) || score < 1 || score > 5) {
    return res.status(400).json({ status: false, message: "Rating harus angka 1 sampai 5." });
  }

  db.prepare(
    `INSERT INTO ratings (user_id, slug, score, updated_at)
     VALUES (?, ?, ?, ?)
     ON CONFLICT(user_id, slug) DO UPDATE SET
       score = excluded.score,
       updated_at = excluded.updated_at`
  ).run(req.user.id, slug, score, Date.now());

  const agg = db
    .prepare("SELECT AVG(score) AS avg_score, COUNT(*) AS count FROM ratings WHERE slug = ?")
    .get(slug);

  res.json({
    status: true,
    data: {
      average: agg?.avg_score ? Number(Number(agg.avg_score).toFixed(1)) : 0,
      count: Number(agg?.count || 0),
      userScore: score,
    },
  });
});

module.exports = router;
