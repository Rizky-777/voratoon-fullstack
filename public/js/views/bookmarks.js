import { api } from "../api.js";
import { esc, setActiveNav, showToast } from "../utils.js";
import { renderComicCard, bindCardBookmarks } from "../components/card.js";
import { openAuthModal } from "../components/authModal.js";

export async function renderBookmarksView(appEl, footerEl, state, syncBookmarkBadge) {
  appEl.classList.remove("app-main--reader");
  footerEl.hidden = false;
  setActiveNav("bookmarks");

  if (!state.user) {
    appEl.innerHTML = `
      <div class="state-box" style="max-width:560px;margin:40px auto;">
        <h3>Login Diperlukan</h3>
        <p>Bookmark dan riwayat baca sekarang disimpan langsung di database SQLite (<code>data/voratoon.db</code>). Silakan masuk atau daftar akun gratis untuk menyinkronkannya.</p>
        <div style="display:flex;gap:10px;margin-top:8px;">
          <button type="button" class="btn-primary" id="bm-login-btn">Masuk</button>
          <button type="button" class="btn-secondary" id="bm-reg-btn">Daftar Akun</button>
        </div>
      </div>`;
    document.getElementById("bm-login-btn").addEventListener("click", () => openAuthModal("login"));
    document.getElementById("bm-reg-btn").addEventListener("click", () => openAuthModal("register"));
    return;
  }

  appEl.innerHTML = `<div class="reader-loading"><div class="spinner"></div><p>Memuat data dari database...</p></div>`;

  try {
    const [bmRes, histRes] = await Promise.all([api.getBookmarks(), api.getHistory()]);
    const bookmarks = bmRes.data || [];
    const history = histRes.data || [];

    state.bookmarkSet = new Set(bookmarks.map((b) => b.slug));
    state.historyMap = new Map(history.map((h) => [h.slug, h]));
    syncBookmarkBadge();

    appEl.innerHTML = `
      <div class="section-head">
        <h2 class="section-title">Riwayat Baca (${esc(state.user.username)})</h2>
        ${history.length ? `<button class="btn-ghost" type="button" id="clear-history-btn">Hapus Riwayat</button>` : ""}
      </div>
      ${
        history.length
          ? `<div class="history-row">
              ${history
                .slice(0, 18)
                .map(
                  (h) => `
                <a class="history-card" href="#/baca/${encodeURIComponent(h.slug)}/${encodeURIComponent(h.chapter)}">
                  <div class="history-thumb">
                    <img src="${esc(h.thumbnail)}" data-raw-src="${esc(h.thumbnail)}" alt="${esc(h.title)}" referrerpolicy="no-referrer" onerror="window.__imgErr(this)">
                  </div>
                  <div class="history-info">
                    <div class="history-title">${esc(h.title)}</div>
                    <div class="history-ch">Lanjut ${esc(h.chapterTitle || `Ch. ${h.chapter}`)} &rarr;</div>
                  </div>
                </a>`
                )
                .join("")}
            </div>`
          : `<div class="state-box" style="margin-bottom:28px;"><h3>Belum Ada Riwayat Baca</h3><p>Chapter yang kamu baca akan otomatis tersimpan ke database SQLite.</p></div>`
      }

      <div class="section-head">
        <h2 class="section-title">Bookmark Tersimpan</h2>
        <span class="section-meta">${bookmarks.length} komik</span>
      </div>
      ${
        bookmarks.length
          ? `<div class="comic-grid" id="bm-grid">${bookmarks.map((item) => renderComicCard(item, state.bookmarkSet)).join("")}</div>`
          : `<div class="state-box"><h3>Belum Ada Bookmark</h3><p>Klik ikon bookmark di kartu komik atau di halaman detail untuk menyimpan.</p><a href="#/" class="btn-primary" style="margin-top:6px;">Jelajahi Komik</a></div>`
      }
    `;

    document.getElementById("clear-history-btn")?.addEventListener("click", async () => {
      try {
        await api.clearHistory();
        state.historyMap.clear();
        showToast("Riwayat baca dihapus.");
        renderBookmarksView(appEl, footerEl, state, syncBookmarkBadge);
      } catch (err) {
        showToast(err.message, true);
      }
    });

    const bmGrid = document.getElementById("bm-grid");
    if (bmGrid) bindCardBookmarks(bmGrid, state, syncBookmarkBadge);
  } catch (err) {
    appEl.innerHTML = `<div class="state-box"><h3>Gagal Memuat Data</h3><p>${esc(err.message)}</p></div>`;
  }
}
