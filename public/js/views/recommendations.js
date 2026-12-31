import { api } from "../api.js";
import { esc, normalizeList, setActiveNav, renderSkeletonGrid } from "../utils.js";
import { renderComicCard, bindCardBookmarks } from "../components/card.js";

const MOODS = [
  { id: "action", label: "Aksi & Pertarungan", genre: "action", animeQ: "action", novelQ: "magic" },
  { id: "fantasy", label: "Fantasi & Isekai", genre: "fantasy", animeQ: "isekai", novelQ: "reincarnation" },
  { id: "romance", label: "Romansa & Drama", genre: "romance", animeQ: "romance", novelQ: "love" },
  { id: "mystery", label: "Misteri & Thriller", genre: "mystery", animeQ: "mystery", novelQ: "classroom" },
  { id: "comedy", label: "Komedi & Santai", genre: "comedy", animeQ: "comedy", novelQ: "daily" },
];

function mediaMiniCard(item, kind, idx) {
  const delay = Math.min(idx * 35, 350);
  const badge = kind === "anime" ? (item.episodes ? `${item.episodes} Ep` : "Anime") : item.volumes ? `${item.volumes} Vol` : "Novel";
  return `
    <article class="comic-card card-reveal" style="animation-delay:${delay}ms">
      <div class="card-thumb">
        <a href="#/${kind}/${item.id}" aria-label="${esc(item.title)}">
          <img src="${esc(item.cover)}" alt="${esc(item.title)}" loading="lazy" referrerpolicy="no-referrer">
        </a>
        <span class="card-type ${kind === "anime" ? "type-manga" : "type-manhwa"}">${kind.toUpperCase()}</span>
        ${item.score ? `<span class="card-score">&#9733; ${item.score}</span>` : ""}
        <span class="card-ch-badge">${esc(badge)}</span>
      </div>
      <div class="card-body">
        <a href="#/${kind}/${item.id}" class="card-title">${esc(item.title)}</a>
        <div class="card-sub">${esc(item.year || "")}</div>
      </div>
    </article>`;
}

export async function renderRecommendationsView(appEl, footerEl, state, syncBookmarkBadge) {
  appEl.classList.remove("app-main--reader");
  footerEl.hidden = false;
  setActiveNav("rekomendasi");

  let activeMood = MOODS[0];
  let pool = [];

  appEl.innerHTML = `
    <div class="view-in">
      <section class="rec-hero">
        <div>
          <span class="badge-pill">REKOMENDASI CERDAS</span>
          <h1 class="rec-title">Temukan Bacaan &amp; Tontonan Berikutnya</h1>
          <p class="rec-sub">Pilih suasana hati kamu — kami langsung menyaring <strong>Komik</strong>, <strong>Anime</strong>, dan <strong>Light Novel</strong> terbaik secara live.</p>
          <div class="rec-actions">
            <button type="button" class="btn-primary btn-shimmer" id="rec-spin-btn">Acak Pilihan Untukku</button>
            <a href="#/rak-3d" class="btn-secondary">Jalan di Rak 3D &rarr;</a>
          </div>
        </div>
        <div id="rec-spotlight" class="rec-spotlight" hidden></div>
      </section>

      <div class="genre-strip" id="mood-strip">
        ${MOODS.map(
          (m, i) => `
          <button type="button" class="genre-chip ${i === 0 ? "is-active" : ""}" data-mood="${m.id}">
            ${esc(m.label)}
          </button>`
        ).join("")}
      </div>

      <div id="rec-results">${renderSkeletonGrid(12)}</div>
    </div>
  `;

  async function loadMood(mood) {
    activeMood = mood;
    const slot = document.getElementById("rec-results");
    if (!slot) return;
    slot.innerHTML = renderSkeletonGrid(12);

    try {
      const [komikRes, animeRes, novelRes] = await Promise.all([
        api.genre(mood.genre, 1).catch(() => api.popular(1)),
        api.anime({ sort: "score", page: 1, q: mood.animeQ }).catch(() => api.anime({ sort: "trending", page: 1 })),
        api.novels({ sort: "score", page: 1, q: mood.novelQ }).catch(() => api.novels({ sort: "popular", page: 1 })),
      ]);

      const komik = normalizeList(komikRes.data).slice(0, 6);
      const anime = (animeRes.data || []).slice(0, 6);
      const novels = (novelRes.data || []).slice(0, 6);

      pool = [
        ...komik.map((k) => ({
          kind: "komik",
          label: "KOMIK",
          title: k.title || k.judul,
          cover: k.thumbnail || k.sampul,
          href: `#/komik/${encodeURIComponent(k.slug)}`,
          meta: k.chapter || k.type || "Komik",
        })),
        ...anime.map((a) => ({
          kind: "anime",
          label: "ANIME",
          title: a.title,
          cover: a.cover,
          href: `#/anime/${a.id}`,
          meta: a.score ? `Skor ${a.score}` : "Anime",
        })),
        ...novels.map((n) => ({
          kind: "novel",
          label: "NOVEL",
          title: n.title,
          cover: n.cover,
          href: `#/novel/${n.id}`,
          meta: n.volumes ? `${n.volumes} Volume` : "Light Novel",
        })),
      ];

      slot.innerHTML = `
        <div class="section-head" style="margin-top:8px;">
          <h2 class="section-title">Komik ${esc(mood.label)}</h2>
          <a href="#/genre/${encodeURIComponent(mood.genre)}" class="btn-ghost">Lihat Semua &rarr;</a>
        </div>
        <div class="comic-grid" id="rec-komik-grid">
          ${komik.map((k, idx) => renderComicCard(k, state.bookmarkSet, idx)).join("")}
        </div>

        <div class="section-head" style="margin-top:30px;">
          <h2 class="section-title">Anime ${esc(mood.label)}</h2>
          <a href="#/anime" class="btn-ghost">Lihat Semua &rarr;</a>
        </div>
        <div class="comic-grid">
          ${anime.map((a, idx) => mediaMiniCard(a, "anime", idx)).join("")}
        </div>

        <div class="section-head" style="margin-top:30px;">
          <h2 class="section-title">Light Novel ${esc(mood.label)}</h2>
          <a href="#/novel" class="btn-ghost">Lihat Semua &rarr;</a>
        </div>
        <div class="comic-grid">
          ${novels.map((n, idx) => mediaMiniCard(n, "novel", idx)).join("")}
        </div>
      `;

      const kg = document.getElementById("rec-komik-grid");
      if (kg) bindCardBookmarks(kg, state, syncBookmarkBadge);
    } catch (err) {
      slot.innerHTML = `<div class="state-box"><h3>Gagal Memuat Rekomendasi</h3><p>${esc(err.message)}</p></div>`;
    }
  }

  document.querySelectorAll("[data-mood]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const m = MOODS.find((x) => x.id === btn.dataset.mood);
      if (!m || m.id === activeMood.id) return;
      document.querySelectorAll("[data-mood]").forEach((b) => b.classList.toggle("is-active", b === btn));
      loadMood(m);
    });
  });

  document.getElementById("rec-spin-btn").addEventListener("click", () => {
    if (!pool.length) return;
    const pick = pool[Math.floor(Math.random() * pool.length)];
    const spot = document.getElementById("rec-spotlight");
    spot.hidden = false;
    spot.classList.remove("is-pop");
    void spot.offsetWidth;
    spot.classList.add("is-pop");
    spot.innerHTML = `
      <img src="${esc(pick.cover)}" alt="${esc(pick.title)}" referrerpolicy="no-referrer" onerror="window.__imgErr(this)" data-raw-src="${esc(pick.cover)}">
      <div class="rec-spot-info">
        <span class="badge-pill">${esc(pick.label)} PILIHAN</span>
        <h3>${esc(pick.title)}</h3>
        <p>${esc(pick.meta)}</p>
        <a href="${pick.href}" class="btn-primary" style="padding:8px 16px;font-size:0.84rem;margin-top:6px;">Buka Sekarang &rarr;</a>
      </div>
    `;
  });

  await loadMood(activeMood);
}
