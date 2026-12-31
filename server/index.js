const path = require("node:path");
const express = require("express");
const { db, DB_PATH } = require("./db");
const { attachUser } = require("./auth");
const comicsRouter = require("./routes/comics");
const authRouter = require("./routes/auth");
const userRouter = require("./routes/user");
const mediaRouter = require("./routes/media");

const app = express();
const PORT = Number(process.env.PORT) || 3000;

app.use(express.json({ limit: "256kb" }));
app.use(attachUser);

// Health / DB stats endpoint
app.get("/api/health", (_req, res) => {
  const users = db.prepare("SELECT COUNT(*) AS c FROM users").get().c;
  const bookmarks = db.prepare("SELECT COUNT(*) AS c FROM bookmarks").get().c;
  const history = db.prepare("SELECT COUNT(*) AS c FROM reading_history").get().c;
  const comments = db.prepare("SELECT COUNT(*) AS c FROM comments").get().c;
  const ratings = db.prepare("SELECT COUNT(*) AS c FROM ratings").get().c;
  const cached = db.prepare("SELECT COUNT(*) AS c FROM api_cache").get().c;

  res.json({
    status: true,
    database: {
      engine: "SQLite (node:sqlite)",
      file: path.basename(DB_PATH),
      tables: { users, bookmarks, reading_history: history, comments, ratings, api_cache: cached },
    },
  });
});

// API Routes
app.use("/api/auth", authRouter);
app.use("/api", userRouter);
app.use("/api", mediaRouter);
app.use("/api", comicsRouter);

// Serve static modular frontend
const PUBLIC_DIR = path.join(__dirname, "..", "public");
app.use(express.static(PUBLIC_DIR));

// SPA fallback
app.get("/{*splat}", (_req, res) => {
  res.sendFile(path.join(PUBLIC_DIR, "index.html"));
});

if (require.main === module) {
  app.listen(PORT, "127.0.0.1", () => {
    console.log(`VoraToon Full-Stack running at http://127.0.0.1:${PORT}`);
    console.log(`SQLite Database: ${DB_PATH}`);
  });
}

module.exports = app;
