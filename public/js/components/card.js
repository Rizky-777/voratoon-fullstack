import { api } from "../api.js";
import { esc, typeClass, bookmarkIconSVG, showToast } from "../utils.js";
import { openAuthModal } from "./authModal.js";

export function renderComicCard(item, bookmarkSet, idx = 0) {
  const title = item.title || item.judul || item.slug;
  const thumb = item.thumbnail || item.sampul || "";
  const type = String(item.type || "KOMIK").toUpperCase();
  const chapter = item.chapter || "";
  const saved = bookmarkSet.has(item.slug);
  const payload = esc(JSON.stringify({ slug: item.slug, title, thumbnail: thumb, type, chapter }));
  const delay = Math.min(idx * 24, 360);

  return `
    <article class="comic-card card-reveal" style="animation-delay:${delay}ms">
      <div class="card-thumb">
        <a href="#/komik/${encodeURIComponent(item.slug)}" aria-label="${esc(title)}">
          <img
            src="${esc(thumb)}"
            data-raw-src="${esc(thumb)}"
            alt="${esc(title)}"
            loading="lazy"
            referrerpolicy="no-referrer"
            onerror="window.__imgErr(this)"
          >
        </a>
        <span class="card-type ${typeClass(type)}">${esc(type)}</span>
        <button
          type="button"
          class="card-bm-btn ${saved ? "is-saved" : ""}"
          data-bm-card="${payload}"
          aria-label="${saved ? "Hapus bookmark" : "Simpan bookmark"}"
          title="${saved ? "Hapus bookmark" : "Simpan bookmark"}"
        >
          ${bookmarkIconSVG(saved)}
        </button>
        ${chapter ? `<span class="card-ch-badge">${esc(chapter)}</span>` : ""}
      </div>
      <div class="card-body">
        <a href="#/komik/${encodeURIComponent(item.slug)}" class="card-title">${esc(title)}</a>
        ${item.status ? `<div class="card-sub">${esc(item.status)}</div>` : ""}
      </div>
    </article>`;
}

export function bindCardBookmarks(container, state, onChange) {
  container.querySelectorAll("[data-bm-card]").forEach((btn) => {
    btn.addEventListener("click", async (e) => {
      e.preventDefault();
      e.stopPropagation();
      if (!state.user) {
        showToast("Masuk dulu untuk menyimpan bookmark.");
        openAuthModal("login");
        return;
      }
      try {
        const comic = JSON.parse(btn.getAttribute("data-bm-card"));
        const res = await api.toggleBookmark(comic);
        if (res.saved) {
          state.bookmarkSet.add(comic.slug);
          showToast(`Disimpan: ${comic.title}`);
        } else {
          state.bookmarkSet.delete(comic.slug);
          showToast(`Dihapus dari bookmark`);
        }
        btn.classList.toggle("is-saved", res.saved);
        btn.innerHTML = bookmarkIconSVG(res.saved);
        btn.setAttribute("aria-label", res.saved ? "Hapus bookmark" : "Simpan bookmark");
        if (typeof onChange === "function") onChange();
      } catch (err) {
        showToast(err.message || "Gagal memperbarui bookmark.", true);
      }
    });
  });
}
