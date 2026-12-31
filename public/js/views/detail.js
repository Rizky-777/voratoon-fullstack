import { api } from "../api.js";
import { esc, bookmarkIconSVG, setActiveNav, showToast, timeAgo } from "../utils.js";
import { openAuthModal } from "../components/authModal.js";

function renderStars(score) {
  return [1, 2, 3, 4, 5]
    .map(
      (n) => `
      <button type="button" class="star-btn ${n <= score ? "is-filled" : ""}" data-rate="${n}" aria-label="Beri rating ${n} bintang">
        &#9733;
      </button>`
    )
    .join("");
}

export async function renderDetailView(appEl, footerEl, state, slug, syncBookmarkBadge) {
  appEl.classList.remove("app-main--reader");
  footerEl.hidden = false;
  setActiveNav("");

  appEl.innerHTML = `<div class="reader-loading"><div class="spinner"></div><p>Memuat detail komik...</p></div>`;

  try {
    const [detailRes, ratingRes, commentsRes] = await Promise.all([
      state.detailCache.has(slug)
        ? Promise.resolve({ data: state.detailCache.get(slug) })
        : api.detail(slug),
      api.getRating(slug).catch(() => ({ data: { average: 0, count: 0, userScore: 0 } })),
      api.getComments(slug).catch(() => ({ data: [] })),
    ]);

    const detail = detailRes?.data;
    if (!detail) throw new Error("Data detail komik kosong.");
    state.detailCache.set(slug, detail);

    const title = detail.title || detail.judul || slug;
    const thumb = detail.thumbnail || detail.sampul || "";
    const type = String(detail.type || "KOMIK").toUpperCase();
    const status = detail.status || "Unknown";
    const isOngoing = String(status).toLowerCase().includes("jalan") || String(status).toLowerCase().includes("ongoing");
    const synopsis = detail.sinopsis || detail.synopsis || "Sinopsis belum tersedia.";
    const genres = Array.isArray(detail.genres) ? detail.genres : [];
    const chapters = Array.isArray(detail.chapters) ? detail.chapters : [];

    const firstCh = chapters[chapters.length - 1];
    const latestCh = chapters[0];
    const hist = state.historyMap.get(slug) || null;
    const readSet = new Set(hist?.readChapters || []);
    const saved = state.bookmarkSet.has(slug);
    let ratingData = ratingRes?.data || { average: 0, count: 0, userScore: 0 };
    let comments = Array.isArray(commentsRes?.data) ? commentsRes.data : [];

    let sortDesc = true;
    let chQuery = "";

    appEl.innerHTML = `
      <div style="margin-bottom:14px;">
        <a href="javascript:history.back()" class="btn-ghost">&larr; Kembali</a>
      </div>

      <section class="detail-hero">
        <div class="detail-bg" style="background-image:url('${esc(thumb)}')"></div>
        <div class="detail-scrim"></div>
        <div class="detail-grid">
          <div class="detail-poster">
            <img src="${esc(thumb)}" data-raw-src="${esc(thumb)}" alt="${esc(title)}" referrerpolicy="no-referrer" onerror="window.__imgErr(this)">
          </div>
          <div>
            <div class="hero-badges">
              <span class="badge-pill">${esc(type)}</span>
              <span class="status-pill ${isOngoing ? "status-pill--ongoing" : ""}">${esc(status)}</span>
              <span class="status-pill">${chapters.length} Chapter</span>
            </div>
            <h1 class="detail-title">${esc(title)}</h1>

            <div class="rating-row" id="rating-row">
              <div class="stars" id="rating-stars">${renderStars(ratingData.userScore || Math.round(ratingData.average))}</div>
              <span class="rating-meta" id="rating-meta">
                ${ratingData.count > 0 ? `${ratingData.average} / 5 (${ratingData.count} suara)` : "Belum ada rating"}
              </span>
            </div>

            <p class="detail-synopsis">${esc(synopsis)}</p>
            ${
              genres.length
                ? `<div class="detail-genres">
                    ${genres
                      .map(
                        (g) =>
                          `<a class="genre-chip" href="#/genre/${encodeURIComponent(
                            String(g).toLowerCase().trim().replace(/\s+/g, "-")
                          )}">${esc(g)}</a>`
                      )
                      .join("")}
                  </div>`
                : ""
            }
            <div class="detail-actions">
              ${
                hist
                  ? `<a class="btn-primary" href="#/baca/${encodeURIComponent(slug)}/${encodeURIComponent(hist.chapter)}">Lanjut Ch. ${esc(hist.chapter)}</a>`
                  : latestCh
                  ? `<a class="btn-primary" href="#/baca/${encodeURIComponent(slug)}/${encodeURIComponent(latestCh.number)}">Baca Terbaru (Ch. ${esc(latestCh.number)})</a>`
                  : ""
              }
              ${
                firstCh
                  ? `<a class="btn-secondary" href="#/baca/${encodeURIComponent(slug)}/${encodeURIComponent(firstCh.number)}">Baca Awal (Ch. ${esc(firstCh.number)})</a>`
                  : ""
              }
              <button type="button" class="btn-ghost ${saved ? "is-saved" : ""}" id="detail-bm-btn">
                ${bookmarkIconSVG(saved)} <span>${saved ? "Tersimpan" : "Bookmark"}</span>
              </button>
            </div>
          </div>
        </div>
      </section>

      <section class="chapter-panel" style="margin-bottom:24px;">
        <div class="section-head">
          <h2 class="section-title">Daftar Chapter</h2>
          <span class="section-meta">${chapters.length} chapter tersedia</span>
        </div>
        <div class="chapter-toolbar">
          <input type="search" id="ch-search" class="chapter-search" placeholder="Cari nomor chapter (mis. 12)..." autocomplete="off">
          <button type="button" class="btn-ghost" id="ch-sort-btn">Urutan: Terbaru &darr;</button>
        </div>
        <div class="chapter-list" id="ch-list"></div>
      </section>

      <section class="chapter-panel">
        <div class="section-head">
          <h2 class="section-title">Komentar Pembaca</h2>
          <span class="section-meta" id="comments-count">${comments.length} komentar</span>
        </div>
        <form id="comment-form" class="comment-form">
          <textarea id="comment-input" class="comment-textarea" rows="3" maxlength="1000" placeholder="${
            state.user
              ? "Tulis komentarmu tentang komik ini..."
              : "Masuk dulu untuk menulis komentar (tersimpan di database SQLite)..."
          }"></textarea>
          <div style="display:flex;justify-content:flex-end;">
            <button type="submit" class="btn-primary" style="padding:9px 18px;font-size:0.86rem;">Kirim Komentar</button>
          </div>
        </form>
        <div id="comments-list" class="comments-list"></div>
      </section>
    `;

    // Bookmark
    const bmBtn = document.getElementById("detail-bm-btn");
    bmBtn.addEventListener("click", async () => {
      if (!state.user) {
        showToast("Masuk dulu untuk menyimpan bookmark ke database.");
        openAuthModal("login");
        return;
      }
      try {
        const res = await api.toggleBookmark({
          slug,
          title,
          thumbnail: thumb,
          type,
          chapter: latestCh ? `Ch. ${latestCh.number}` : "",
        });
        if (res.saved) state.bookmarkSet.add(slug);
        else state.bookmarkSet.delete(slug);
        bmBtn.classList.toggle("is-saved", res.saved);
        bmBtn.innerHTML = `${bookmarkIconSVG(res.saved)} <span>${res.saved ? "Tersimpan" : "Bookmark"}</span>`;
        syncBookmarkBadge();
        showToast(res.saved ? "Bookmark tersimpan di database!" : "Bookmark dihapus.");
      } catch (err) {
        showToast(err.message, true);
      }
    });

    // Ratings
    const bindStars = () => {
      document.querySelectorAll("[data-rate]").forEach((btn) => {
        btn.addEventListener("click", async () => {
          if (!state.user) {
            showToast("Masuk dulu untuk memberi rating.");
            openAuthModal("login");
            return;
          }
          try {
            const score = Number(btn.dataset.rate);
            const res = await api.setRating(slug, score);
            ratingData = res.data;
            document.getElementById("rating-stars").innerHTML = renderStars(ratingData.userScore);
            document.getElementById("rating-meta").textContent = `${ratingData.average} / 5 (${ratingData.count} suara)`;
            bindStars();
            showToast(`Kamu memberi rating ${score}/5!`);
          } catch (err) {
            showToast(err.message, true);
          }
        });
      });
    };
    bindStars();

    // Chapters
    const paintChapters = () => {
      const listEl = document.getElementById("ch-list");
      let arr = sortDesc ? [...chapters] : [...chapters].reverse();
      if (chQuery.trim()) {
        const q = chQuery.trim().toLowerCase();
        arr = arr.filter(
          (ch) =>
            String(ch.number || "").toLowerCase().includes(q) ||
            String(ch.title || ch.judul || "").toLowerCase().includes(q)
        );
      }
      if (!arr.length) {
        listEl.innerHTML = `<p style="color:var(--muted);font-size:0.86rem;">Chapter tidak ditemukan.</p>`;
        return;
      }
      listEl.innerHTML = arr
        .map((ch) => {
          const isRead = readSet.has(String(ch.number));
          return `
            <a href="#/baca/${encodeURIComponent(slug)}/${encodeURIComponent(ch.number)}" class="chapter-item ${isRead ? "is-read" : ""}">
              <span>${esc(ch.title || ch.judul || `Chapter ${ch.number}`)}</span>
              ${isRead ? `<span class="ch-tag">Dibaca</span>` : ""}
            </a>`;
        })
        .join("");
    };
    paintChapters();

    document.getElementById("ch-search").addEventListener("input", (e) => {
      chQuery = e.target.value;
      paintChapters();
    });

    const sortBtn = document.getElementById("ch-sort-btn");
    sortBtn.addEventListener("click", () => {
      sortDesc = !sortDesc;
      sortBtn.innerHTML = sortDesc ? "Urutan: Terbaru &darr;" : "Urutan: Terlama &uarr;";
      paintChapters();
    });

    // Comments
    const paintComments = () => {
      const listEl = document.getElementById("comments-list");
      document.getElementById("comments-count").textContent = `${comments.length} komentar`;
      if (!comments.length) {
        listEl.innerHTML = `<p style="color:var(--muted);font-size:0.86rem;">Belum ada komentar. Jadilah yang pertama!</p>`;
        return;
      }
      listEl.innerHTML = comments
        .map(
          (c) => `
          <div class="comment-card">
            <div class="comment-head">
              <span class="comment-user">${esc(c.username)}</span>
              <span class="comment-time">${timeAgo(c.created_at)}</span>
              ${
                state.user && state.user.id === c.user_id
                  ? `<button type="button" class="comment-del" data-del-comment="${c.id}">Hapus</button>`
                  : ""
              }
            </div>
            <p class="comment-body">${esc(c.body)}</p>
          </div>`
        )
        .join("");

      listEl.querySelectorAll("[data-del-comment]").forEach((btn) => {
        btn.addEventListener("click", async () => {
          try {
            const id = Number(btn.dataset.delComment);
            await api.deleteComment(id);
            comments = comments.filter((c) => c.id !== id);
            paintComments();
            showToast("Komentar dihapus.");
          } catch (err) {
            showToast(err.message, true);
          }
        });
      });
    };
    paintComments();

    document.getElementById("comment-form").addEventListener("submit", async (e) => {
      e.preventDefault();
      if (!state.user) {
        showToast("Masuk dulu untuk mengirim komentar.");
        openAuthModal("login");
        return;
      }
      const input = document.getElementById("comment-input");
      const body = input.value.trim();
      if (body.length < 2) {
        showToast("Komentar minimal 2 karakter.", true);
        return;
      }
      try {
        const res = await api.postComment(slug, body);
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
        <h3>Detail Komik Gagal Dimuat</h3>
        <p>${esc(err.message)}</p>
        <a href="#/" class="btn-primary">Kembali</a>
      </div>`;
  }
}
