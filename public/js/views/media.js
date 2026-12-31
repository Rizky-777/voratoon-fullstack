import { api } from "../api.js";
import { esc, bookmarkIconSVG, setActiveNav, showToast, timeAgo, renderSkeletonGrid } from "../utils.js";
import { openAuthModal } from "../components/authModal.js";

function statusLabel(s) {
  switch (String(s || "").toUpperCase()) {
    case "RELEASING":
      return "Tayang";
    case "FINISHED":
      return "Tamat";
    case "NOT_YET_RELEASED":
      return "Segera";
    case "HIATUS":
      return "Hiatus";
    default:
      return s || "Ongoing";
  }
}

function mediaCardHTML(item, kind, idx) {
  const href = `#/${kind}/${item.id}`;
  const badge = kind === "anime" ? (item.episodes ? `${item.episodes} Ep` : statusLabel(item.status)) : item.volumes ? `${item.volumes} Vol` : item.chapters ? `${item.chapters} Ch` : "Novel";
  const delay = Math.min(idx * 32, 420);

  return `
    <article class="comic-card card-reveal" style="animation-delay:${delay}ms">
      <div class="card-thumb">
        <a href="${href}" aria-label="${esc(item.title)}">
          <img src="${esc(item.cover)}" alt="${esc(item.title)}" loading="lazy" referrerpolicy="no-referrer">
        </a>
        <span class="card-type ${kind === "anime" ? "type-manga" : "type-manhwa"}">${kind === "anime" ? "ANIME" : "NOVEL"}</span>
        ${item.score ? `<span class="card-score">&#9733; ${item.score}</span>` : ""}
        <span class="card-ch-badge">${esc(badge)}</span>
      </div>
      <div class="card-body">
        <a href="${href}" class="card-title">${esc(item.title)}</a>
        <div class="card-sub">${esc(item.year || statusLabel(item.status))}</div>
      </div>
    </article>`;
}

export async function renderMediaList(appEl, footerEl, state, { kind = "anime", sort = "trending", page = 1, q = "" }) {
  appEl.classList.remove("app-main--reader");
  footerEl.hidden = false;
  setActiveNav(kind);

  const isAnime = kind === "anime";
  const title = isAnime ? "Anime Pilihan & Trending" : "Light Novel Populer";
  const sortTabs = isAnime
    ? [
        { id: "trending", label: "Trending" },
        { id: "popular", label: "Terpopuler" },
        { id: "score", label: "Rating Tertinggi" },
      ]
    : [
        { id: "popular", label: "Terpopuler" },
        { id: "trending", label: "Trending" },
        { id: "score", label: "Rating Tertinggi" },
      ];

  appEl.innerHTML = `
    <div class="view-in">
      <div class="section-head">
        <h2 class="section-title">${q ? `Cari ${isAnime ? "Anime" : "Novel"}: "${esc(q)}"` : title}</h2>
        <div class="type-filters">
          ${sortTabs
            .map(
              (t) => `
            <a href="#/${kind}/${t.id}/1" class="filter-pill ${sort === t.id && !q ? "is-active" : ""}">
              ${t.label}
            </a>`
            )
            .join("")}
        </div>
      </div>

      <form id="media-search-form" class="media-search-bar">
        <input type="search" id="media-search-input" class="chapter-search" placeholder="Cari judul ${isAnime ? "anime" : "light novel"}..." value="${esc(q)}" autocomplete="off">
        <button type="submit" class="btn-primary" style="padding:8px 18px;font-size:0.86rem;">Cari</button>
      </form>

      <div id="media-slot">${renderSkeletonGrid(12)}</div>
    </div>
  `;

  document.getElementById("media-search-form").addEventListener("submit", (e) => {
    e.preventDefault();
    const val = document.getElementById("media-search-input").value.trim();
    window.location.hash = val ? `#/${kind}/search/${encodeURIComponent(val)}` : `#/${kind}`;
  });

  try {
    const res = isAnime ? await api.anime({ sort, page, q }) : await api.novels({ sort, page, q });
    const items = res.data || [];
    const slot = document.getElementById("media-slot");
    if (!slot) return;

    if (!items.length) {
      slot.innerHTML = `
        <div class="state-box">
          <h3>Tidak Ditemukan</h3>
          <p>Coba kata kunci lain atau kembali ke daftar utama.</p>
          <a href="#/${kind}" class="btn-primary" style="margin-top:6px;">Lihat Semua</a>
        </div>`;
      return;
    }

    const hero = !q && page === 1 ? items[0] : null;
    const heroHTML = hero
      ? `
      <section class="hero hero-animate" style="margin-bottom:24px;">
        <div class="hero-bg hero-kenburns" style="background-image:url('${esc(hero.banner || hero.cover)}')"></div>
        <div class="hero-scrim"></div>
        <div class="hero-content">
          <div class="hero-poster">
            <img src="${esc(hero.cover)}" alt="${esc(hero.title)}" referrerpolicy="no-referrer">
          </div>
          <div>
            <div class="hero-badges">
              <span class="badge-pill">${isAnime ? "ANIME UNGGULAN" : "NOVEL UNGGULAN"}</span>
              ${hero.score ? `<span class="status-pill">&#9733; ${hero.score} / 10</span>` : ""}
              <span class="status-pill">${esc(statusLabel(hero.status))}</span>
            </div>
            <h1 class="hero-title">${esc(hero.title)}</h1>
            <p class="hero-synopsis">${esc(hero.description || "Lihat detail lengkap, rating, dan komentar.")}</p>
            <div class="hero-actions">
              <a href="#/${kind}/${hero.id}" class="btn-primary btn-shimmer">Lihat Detail</a>
            </div>
          </div>
        </div>
      </section>`
      : "";

    slot.innerHTML = `
      ${heroHTML}
      <div class="comic-grid">
        ${items.map((item, idx) => mediaCardHTML(item, kind, idx)).join("")}
      </div>
      ${
        !q
          ? `<div class="pagination">
              ${page > 1 ? `<a class="btn-ghost" href="#/${kind}/${sort}/${page - 1}">&larr; Sebelumnya</a>` : `<button class="btn-ghost" disabled>&larr; Sebelumnya</button>`}
              <span class="page-pill">Hal. ${page}</span>
              ${res.pageInfo?.hasNextPage ? `<a class="btn-ghost" href="#/${kind}/${sort}/${page + 1}">Berikutnya &rarr;</a>` : `<button class="btn-ghost" disabled>Berikutnya &rarr;</button>`}
            </div>`
          : ""
      }`;
  } catch (err) {
    document.getElementById("media-slot").innerHTML = `
      <div class="state-box">
        <h3>Gagal Memuat Data</h3>
        <p>${esc(err.message)}</p>
        <button class="btn-primary" type="button" onclick="window.location.reload()">Coba Lagi</button>
      </div>`;
  }
}

export async function renderMediaDetail(appEl, footerEl, state, { kind = "anime", id }, syncBookmarkBadge) {
  appEl.classList.remove("app-main--reader");
  footerEl.hidden = false;
  setActiveNav(kind);

  const isAnime = kind === "anime";
  const commentKey = `${kind}-${id}`;

  appEl.innerHTML = `<div class="reader-loading"><div class="spinner"></div><p>Memuat detail ${isAnime ? "anime" : "novel"}...</p></div>`;

  try {
    const [detailRes, ratingRes, commentsRes] = await Promise.all([
      isAnime ? api.animeDetail(id) : api.novelDetail(id),
      api.getRating(commentKey).catch(() => ({ data: { average: 0, count: 0, userScore: 0 } })),
      api.getComments(commentKey).catch(() => ({ data: [] })),
    ]);

    const item = detailRes.data;
    if (!item) throw new Error("Data tidak ditemukan.");

    const saved = state.bookmarkSet.has(commentKey);
    let ratingData = ratingRes?.data || { average: 0, count: 0, userScore: 0 };
    let comments = Array.isArray(commentsRes?.data) ? commentsRes.data : [];

    const trailerEmbed =
      isAnime && item.trailer?.site === "youtube" && item.trailer?.id
        ? `
        <section class="chapter-panel" style="margin-bottom:24px;">
          <div class="section-head"><h2 class="section-title">Trailer Resmi</h2></div>
          <div class="trailer-wrap">
            <iframe
              src="https://www.youtube.com/embed/${encodeURIComponent(item.trailer.id)}"
              title="Trailer ${esc(item.title)}"
              frameborder="0"
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
              allowfullscreen
            ></iframe>
          </div>
        </section>`
        : "";

    const episodesHTML =
      isAnime && item.episodesList?.length
        ? `
        <section class="chapter-panel" style="margin-bottom:24px;">
          <div class="section-head">
            <h2 class="section-title">Daftar Episode</h2>
            <span class="section-meta">${item.episodesList.length} episode</span>
          </div>
          <div class="episode-grid">
            ${item.episodesList
              .map(
                (ep) => `
              <a class="episode-card" href="${esc(ep.url)}" target="_blank" rel="noopener noreferrer">
                <img src="${esc(ep.thumbnail || item.cover)}" alt="${esc(ep.title)}" loading="lazy" referrerpolicy="no-referrer">
                <div class="episode-info">
                  <div class="episode-title">${esc(ep.title)}</div>
                  <div class="episode-site">${esc(ep.site || "Tonton")} &rarr;</div>
                </div>
              </a>`
              )
              .join("")}
          </div>
        </section>`
        : "";

    appEl.innerHTML = `
      <div class="view-in">
        <div style="margin-bottom:14px;">
          <a href="#/${kind}" class="btn-ghost">&larr; Kembali ke ${isAnime ? "Anime" : "Novel"}</a>
        </div>

        <section class="detail-hero hero-animate">
          <div class="detail-bg hero-kenburns" style="background-image:url('${esc(item.banner || item.cover)}')"></div>
          <div class="detail-scrim"></div>
          <div class="detail-grid">
            <div class="detail-poster">
              <img src="${esc(item.cover)}" alt="${esc(item.title)}" referrerpolicy="no-referrer">
            </div>
            <div>
              <div class="hero-badges">
                <span class="badge-pill">${isAnime ? "ANIME" : "LIGHT NOVEL"}</span>
                <span class="status-pill">${esc(statusLabel(item.status))}</span>
                ${item.score ? `<span class="status-pill">&#9733; ${item.score} / 10</span>` : ""}
                ${item.episodes ? `<span class="status-pill">${item.episodes} Episode</span>` : ""}
                ${item.volumes ? `<span class="status-pill">${item.volumes} Volume</span>` : ""}
                ${item.chapters ? `<span class="status-pill">${item.chapters} Chapter</span>` : ""}
              </div>
              <h1 class="detail-title">${esc(item.title)}</h1>
              ${item.studios?.length ? `<p class="detail-meta-line">Studio: <strong>${esc(item.studios.join(", "))}</strong></p>` : ""}
              ${item.authors?.length ? `<p class="detail-meta-line">Penulis: <strong>${esc(item.authors.join(", "))}</strong></p>` : ""}

              <p class="detail-synopsis">${esc(item.description || "Sinopsis belum tersedia.")}</p>

              ${item.genres?.length ? `<div class="detail-genres">${item.genres.map((g) => `<span class="genre-chip">${esc(g)}</span>`).join("")}</div>` : ""}

              <div class="detail-actions">
                ${item.siteUrl ? `<a class="btn-primary btn-shimmer" href="${esc(item.siteUrl)}" target="_blank" rel="noopener noreferrer">Buka Halaman Resmi &rarr;</a>` : ""}
                <button type="button" class="btn-ghost ${saved ? "is-saved" : ""}" id="media-bm-btn">
                  ${bookmarkIconSVG(saved)} <span>${saved ? "Tersimpan" : "Bookmark"}</span>
                </button>
              </div>
            </div>
          </div>
        </section>

        ${trailerEmbed}
        ${episodesHTML}

        <section class="chapter-panel">
          <div class="section-head">
            <h2 class="section-title">Komentar</h2>
            <span class="section-meta" id="m-comments-count">${comments.length} komentar</span>
          </div>
          <form id="m-comment-form" class="comment-form">
            <textarea id="m-comment-input" class="comment-textarea" rows="3" maxlength="1000" placeholder="${
              state.user ? "Tulis pendapatmu..." : "Masuk dulu untuk menulis komentar..."
            }"></textarea>
            <div style="display:flex;justify-content:flex-end;">
              <button type="submit" class="btn-primary" style="padding:9px 18px;font-size:0.86rem;">Kirim Komentar</button>
            </div>
          </form>
          <div id="m-comments-list" class="comments-list"></div>
        </section>
      </div>
    `;

    document.getElementById("media-bm-btn").addEventListener("click", async () => {
      if (!state.user) {
        showToast("Masuk dulu untuk menyimpan bookmark.");
        openAuthModal("login");
        return;
      }
      try {
        const res = await api.toggleBookmark({
          slug: commentKey,
          title: item.title,
          thumbnail: item.cover,
          type: isAnime ? "ANIME" : "NOVEL",
          chapter: isAnime ? (item.episodes ? `${item.episodes} Ep` : "") : item.volumes ? `${item.volumes} Vol` : "",
        });
        if (res.saved) state.bookmarkSet.add(commentKey);
        else state.bookmarkSet.delete(commentKey);
        const btn = document.getElementById("media-bm-btn");
        btn.classList.toggle("is-saved", res.saved);
        btn.innerHTML = `${bookmarkIconSVG(res.saved)} <span>${res.saved ? "Tersimpan" : "Bookmark"}</span>`;
        syncBookmarkBadge();
        showToast(res.saved ? "Disimpan ke bookmark!" : "Dihapus dari bookmark.");
      } catch (err) {
        showToast(err.message, true);
      }
    });

    const paintComments = () => {
      const el = document.getElementById("m-comments-list");
      document.getElementById("m-comments-count").textContent = `${comments.length} komentar`;
      if (!comments.length) {
        el.innerHTML = `<p style="color:var(--muted);font-size:0.86rem;">Belum ada komentar. Jadilah yang pertama!</p>`;
        return;
      }
      el.innerHTML = comments
        .map(
          (c) => `
          <div class="comment-card">
            <div class="comment-head">
              <span class="comment-user">${esc(c.username)}</span>
              <span class="comment-time">${timeAgo(c.created_at)}</span>
            </div>
            <p class="comment-body">${esc(c.body)}</p>
          </div>`
        )
        .join("");
    };
    paintComments();

    document.getElementById("m-comment-form").addEventListener("submit", async (e) => {
      e.preventDefault();
      if (!state.user) {
        showToast("Masuk dulu untuk mengirim komentar.");
        openAuthModal("login");
        return;
      }
      const input = document.getElementById("m-comment-input");
      const body = input.value.trim();
      if (body.length < 2) return;
      try {
        const res = await api.postComment(commentKey, body);
        comments.unshift(res.data);
        input.value = "";
        paintComments();
        showToast("Komentar terkirim!");
      } catch (err) {
        showToast(err.message, true);
      }
    });
  } catch (err) {
    appEl.innerHTML = `
      <div class="state-box">
        <h3>Detail Gagal Dimuat</h3>
        <p>${esc(err.message)}</p>
        <a href="#/${kind}" class="btn-primary">Kembali</a>
      </div>`;
  }
}
