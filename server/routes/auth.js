const express = require("express");
const { db } = require("../db");
const {
  hashPassword,
  verifyPassword,
  createSession,
  deleteSession,
  setSessionCookie,
  clearSessionCookie,
} = require("../auth");

const router = express.Router();

router.get("/me", (req, res) => {
  if (!req.user) {
    return res.json({ status: true, user: null });
  }
  res.json({ status: true, user: req.user });
});

router.post("/register", (req, res) => {
  const username = String(req.body?.username || "").trim();
  const email = String(req.body?.email || "").trim().toLowerCase();
  const password = String(req.body?.password || "");

  if (username.length < 3 || username.length > 24 || !/^[a-zA-Z0-9_.-]+$/.test(username)) {
    return res.status(400).json({
      status: false,
      message: "Username harus 3–24 karakter (huruf, angka, _, ., -).",
    });
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return res.status(400).json({ status: false, message: "Format email tidak valid." });
  }
  if (password.length < 6) {
    return res.status(400).json({ status: false, message: "Password minimal 6 karakter." });
  }

  const existing = db
    .prepare("SELECT id FROM users WHERE username = ? OR email = ?")
    .get(username, email);
  if (existing) {
    return res.status(409).json({
      status: false,
      message: "Username atau email sudah terdaftar.",
    });
  }

  const now = Date.now();
  const passwordHash = hashPassword(password);
  const info = db
    .prepare(
      "INSERT INTO users (username, email, password_hash, created_at) VALUES (?, ?, ?, ?)"
    )
    .run(username, email, passwordHash, now);

  const userId = Number(info.lastInsertRowid);
  const { token } = createSession(userId);
  setSessionCookie(res, token);

  res.status(201).json({
    status: true,
    user: { id: userId, username, email, created_at: now },
  });
});

router.post("/login", (req, res) => {
  const identifier = String(req.body?.identifier || req.body?.email || req.body?.username || "").trim();
  const password = String(req.body?.password || "");

  if (!identifier || !password) {
    return res.status(400).json({ status: false, message: "Isi username/email dan password." });
  }

  const row = db
    .prepare(
      "SELECT id, username, email, password_hash, created_at FROM users WHERE username = ? OR email = ?"
    )
    .get(identifier, identifier.toLowerCase());

  if (!row || !verifyPassword(password, row.password_hash)) {
    return res.status(401).json({ status: false, message: "Username/email atau password salah." });
  }

  const { token } = createSession(row.id);
  setSessionCookie(res, token);

  res.json({
    status: true,
    user: {
      id: row.id,
      username: row.username,
      email: row.email,
      created_at: row.created_at,
    },
  });
});

router.post("/logout", (req, res) => {
  if (req.sessionToken) {
    deleteSession(req.sessionToken);
  }
  clearSessionCookie(res);
  res.json({ status: true });
});

module.exports = router;
