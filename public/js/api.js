async function request(path, options = {}) {
  const res = await fetch(path, {
    credentials: "same-origin",
    headers: {
      "Content-Type": "application/json",
      ...(options.headers || {}),
    },
    ...options,
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.message || `HTTP ${res.status}`);
    err.status = res.status;
    throw err;
  }
  return data;
}

export const api = {
  // Comics (cached by Express + SQLite)
  latest: (page = 1) => request(`/api/latest?page=${page}`),
  popular: (page = 1) => request(`/api/popular?page=${page}`),
  colored: (page = 1) => request(`/api/colored?page=${page}`),
  genres: () => request("/api/genres"),
  genre: (slug, page = 1) => request(`/api/genre/${encodeURIComponent(slug)}?page=${page}`),
  search: (q) => request(`/api/search?q=${encodeURIComponent(q)}`),
  detail: (slug) => request(`/api/detail/${encodeURIComponent(slug)}`),
  chapter: (slug, chapter) =>
    request(`/api/chapter?slug=${encodeURIComponent(slug)}&chapter=${encodeURIComponent(chapter)}`),

  // Anime & Light Novels
  anime: ({ sort = "trending", page = 1, q = "" } = {}) =>
    request(`/api/anime?sort=${encodeURIComponent(sort)}&page=${page}${q ? `&q=${encodeURIComponent(q)}` : ""}`),
  animeDetail: (id) => request(`/api/anime/${encodeURIComponent(id)}`),
  novels: ({ sort = "popular", page = 1, q = "" } = {}) =>
    request(`/api/novels?sort=${encodeURIComponent(sort)}&page=${page}${q ? `&q=${encodeURIComponent(q)}` : ""}`),
  novelDetail: (id) => request(`/api/novels/${encodeURIComponent(id)}`),

  // Auth
  me: () => request("/api/auth/me"),
  register: (payload) => request("/api/auth/register", { method: "POST", body: JSON.stringify(payload) }),
  login: (payload) => request("/api/auth/login", { method: "POST", body: JSON.stringify(payload) }),
  logout: () => request("/api/auth/logout", { method: "POST" }),

  // Bookmarks & History (SQLite)
  getBookmarks: () => request("/api/bookmarks"),
  toggleBookmark: (comic) => request("/api/bookmarks/toggle", { method: "POST", body: JSON.stringify(comic) }),
  getHistory: () => request("/api/history"),
  recordHistory: (payload) => request("/api/history", { method: "POST", body: JSON.stringify(payload) }),
  clearHistory: () => request("/api/history", { method: "DELETE" }),

  // Comments & Ratings (SQLite)
  getComments: (slug, chapter = "") =>
    request(`/api/comments/${encodeURIComponent(slug)}${chapter ? `?chapter=${encodeURIComponent(chapter)}` : ""}`),
  postComment: (slug, body, chapter = null) =>
    request(`/api/comments/${encodeURIComponent(slug)}`, {
      method: "POST",
      body: JSON.stringify({ body, chapter }),
    }),
  deleteComment: (id) => request(`/api/comments/${id}`, { method: "DELETE" }),
  getRating: (slug) => request(`/api/ratings/${encodeURIComponent(slug)}`),
  setRating: (slug, score) =>
    request(`/api/ratings/${encodeURIComponent(slug)}`, {
      method: "POST",
      body: JSON.stringify({ score }),
    }),
};
