import { api } from "../api.js";
import { esc, normalizeList, cleanSynopsis, renderSkeletonGrid, setActiveNav } from "../utils.js";
import { renderComicCard, bindCardBookmarks } from "../components/card.js";

async function ensureGenres(state) {
  if (state.genreLoaded) return state.genres;
  try {
    const res = await api.genres();
    const raw = Array.isArray(res.data) ? res.data : [];
    const seen = new Set();
    state.genres = raw.filter((g) => {
      if (!g || !g.slug || !g.name) return false;
      const name = String(g.name).trim();
      const slug = String(g.slug).trim().toLowerCase();
      if (name.length < 4 || /^\d+$/.test(name)) return false;
      if (name.split(/\s+/).length > 2 || name.length > 20) return false;
      if (["actio", "comi", "fanta"].includes(slug)) return false;
      if (seen.has(slug)) return false;
      seen.add(slug);
      return true;
    });
    state.genreLoaded = true;
  } catch {
    state.genres = [];
  }
  return state.genres;
}

function renderGenreStrip(genres, activeSlug = "") {
  if (!genres.length) return "";
  return `
    <div class="genre-strip" aria-label="Filter genre">
      <a href="#/" class="genre-chip ${!activeSlug ? "is-active" : ""}">Semua Genre</a>
      ${genres
        .slice(0, 32)
        .map(
          (g) => `
          <a href="#/genre/${encodeURIComponent(g.slug)}" class="genre-chip ${activeSlug === g.slug ? "is-active" : ""}">
            ${esc(g.name)}
          </a>`
        )
        .join("")}
    </div>`;
}

async function renderHeroHTML(featured, state) {
  if (!featured) return "";
  let detail = state.detailCache.get(featured.slug);
  if (!detail) {
    try {
      const dRes = await api.detail(featured.slug);
      if (dRes?.data) {
        detail = dRes.data;
        state.detailCache.set(featured.slug, detail);
      }
    } catch {
      detail = null;
    }
  }
  const title = detail?.title || featured.title || featured.judul;
  const thumb = detail?.thumbnail || featured.thumbnail || featured.sampul || "";
  const type = String(detail?.type || featured.type || "MANHWA").toUpperCase();
  const synopsis =
    cleanSynopsis(detail?.sinopsis || detail?.synopsis) ||
    "Klik Baca Sekarang untuk langsung menikmati chapter terbaru dalam Bahasa Indonesia.";
  const chapters = detail?.chapters || [];
  const latestCh = chapters[0];
  const readHref = latestCh
    ? `#/baca/${encodeURIComponent(featured.slug)}/${encodeURIComponent(latestCh.number)}`
    : `#/komik/${encodeURIComponent(featured.slug)}`;

  return `
    <section class="hero hero-animate" aria-label="Komik Populer Pilihan">
      <div class="hero-bg hero-kenburns" style="background-image:url('${esc(thumb)}')"></div>
      <div class="hero-scrim"></div>
      <div class="hero-content">
        <div class="hero-poster">
          <img src="${esc(thumb)}" data-raw-src="${esc(thumb)}" alt="${esc(title)}" referrerpolicy="no-referrer" onerror="window.__imgErr(this)">
        </div>
        <div>
          <div class="hero-badges">
            <span class="badge-pill">
              <svg class="badge-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M12 22c4.4 0 7-3.1 7-7.2 0-3.5-2.1-6.2-4.6-8.4-.4-.4-1.1 0-.9.6.4 1.3.2 2.5-.5 3.3-.2-2.6-1.4-5.4-3.6-7.3-.4-.4-1.1-.1-1.1.5 0 2.7-1.1 4.6-2.4 6.5C5.2 11.4 5 13 5 14.8 5 18.9 7.6 22 12 22Z"/></svg>
              Populer #1
            </span>
            <span class="status-pill">${esc(type)}</span>
            ${featured.chapter ? `<span class="status-pill">${esc(featured.chapter)}</span>` : ""}
          </div>
          <h1 class="hero-title">${esc(title)}</h1>
          <p class="hero-synopsis">${esc(synopsis)}</p>
          <div class="hero-actions">
            <a href="${readHref}" class="btn-primary btn-shimmer">Baca Sekarang</a>
            <a href="#/komik/${encodeURIComponent(featured.slug)}" class="btn-secondary">Detail Komik</a>
          </div>
        </div>
      </div>
    </section>`;
}

export async function renderCatalog(appEl, footerEl, state, opts, syncBookmarkBadge) {
  const { mode = "latest", page = 1, genreSlug = "", query = "" } = opts;
  appEl.classList.remove("app-main--reader");
  footerEl.hidden = false;

  const navKey = mode === "popular" ? "popular" : mode === "colored" ? "colored" : mode === "latest" ? "latest" : "";
  setActiveNav(navKey);

  const headings = {
    latest: "Rilis Komik Terbaru",
    popular: "Komik Terpopuler",
    colored: "Komik Berwarna",
    genre: `Genre: ${genreSlug.replace(/-/g, " ").replace(/\b\w/g, (c) => c.toUpperCase())}`,
    search: `Hasil Pencarian: "${query}"`,
  };

  appEl.innerHTML = `
    <div id="hero-slot"></div>
    <div id="genre-slot"></div>
    <div class="section-head">
      <h2 class="section-title">${esc(headings[mode] || "Daftar Komik")}</h2>
      <div class="type-filters">
        ${["ALL", "MANHWA", "MANGA", "MANHUA"]
          .map(
            (t) => `
          <button type="button" class="filter-pill ${state.typeFilter === t ? "is-active" : ""}" data-type="${t}">
            ${t === "ALL" ? "Semua" : t.charAt(0) + t.slice(1).toLowerCase()}
          </button>`
          )
          .join("")}
      </div>
    </div>
    <div id="catalog-slot">${renderSkeletonGrid(12)}</div>
  `;

  try {
    let fetcher = () => api.latest(page);
    if (mode === "popular") fetcher = () => api.popular(page);
    else if (mode === "colored") fetcher = () => api.colored(page);
    else if (mode === "genre") fetcher = () => api.genre(genreSlug, page);
    else if (mode === "search") fetcher = () => api.search(query);

    const [res, popularHero] = await Promise.all([
      fetcher(),
      mode === "latest" && page === 1 ? api.popular(1).catch(() => null) : Promise.resolve(null),
      ensureGenres(state),
    ]);

    const items = normalizeList(res.data);

    const genreSlot = document.getElementById("genre-slot");
    if (genreSlot) genreSlot.innerHTML = renderGenreStrip(state.genres, mode === "genre" ? genreSlug : "");

    if (mode === "latest" && page === 1) {
      const heroItem = normalizeList(popularHero?.data)[0] || items[0];
      const heroSlot = document.getElementById("hero-slot");
      if (heroSlot && heroItem) heroSlot.innerHTML = await renderHeroHTML(heroItem, state);
    }

    const paintGrid = () => {
      const catalogSlot = document.getElementById("catalog-slot");
      if (!catalogSlot) return;
      const filtered =
        state.typeFilter === "ALL"
          ? items
          : items.filter((it) => String(it.type || "").toUpperCase().includes(state.typeFilter));

      if (!filtered.length) {
        catalogSlot.innerHTML = `
          <div class="state-box">
            <h3>Tidak Ada Komik Ditemukan</h3>
            <p>${
              mode === "search"
                ? `Tidak ada hasil untuk "${esc(query)}".`
                : "Tidak ada komik yang cocok dengan filter tipe ini."
            }</p>
            <button class="btn-secondary" type="button" id="reset-filter-btn">Tampilkan Semua</button>
          </div>`;
        document.getElementById("reset-filter-btn")?.addEventListener("click", () => {
          state.typeFilter = "ALL";
          document.querySelectorAll("[data-type]").forEach((b) => b.classList.toggle("is-active", b.dataset.type === "ALL"));
          if (mode === "search") window.location.hash = "#/";
          else paintGrid();
        });
        return;
      }

      const showPagination = mode !== "search" && items.length > 0;
      const baseHash =
        mode === "popular"
          ? "#/popular"
          : mode === "colored"
          ? "#/colored"
          : mode === "genre"
          ? `#/genre/${encodeURIComponent(genreSlug)}`
          : "#/latest";

      catalogSlot.innerHTML = `
        <div class="comic-grid">${filtered.map((item, idx) => renderComicCard(item, state.bookmarkSet, idx)).join("")}</div>
        ${
          showPagination
            ? `
          <div class="pagination">
            ${
              page > 1
                ? `<a class="btn-ghost" href="${baseHash}/${page - 1}">&larr; Sebelumnya</a>`
                : `<button class="btn-ghost" disabled>&larr; Sebelumnya</button>`
            }
            <span class="page-pill">Hal. ${page}</span>
            <a class="btn-ghost" href="${baseHash}/${page + 1}">Berikutnya &rarr;</a>
          </div>`
            : ""
        }`;
      bindCardBookmarks(catalogSlot, state, syncBookmarkBadge);
    };

    paintGrid();

    document.querySelectorAll("[data-type]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.typeFilter = btn.dataset.type;
        document.querySelectorAll("[data-type]").forEach((b) => b.classList.toggle("is-active", b === btn));
        paintGrid();
      });
    });
  } catch (err) {
    appEl.innerHTML = `
      <div class="state-box">
        <h3>Gagal Memuat Data</h3>
        <p>${esc(err.message)}</p>
        <button class="btn-primary" type="button" onclick="window.location.reload()">Coba Lagi</button>
      </div>`;
  }
}
