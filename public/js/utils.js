export function esc(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function proxyImg(url) {
  if (!url) return "";
  return `/api/img?url=${encodeURIComponent(url)}`;
}

export function typeClass(type) {
  const t = String(type || "").toUpperCase();
  if (t.includes("MANHWA")) return "type-manhwa";
  if (t.includes("MANGA")) return "type-manga";
  if (t.includes("MANHUA")) return "type-manhua";
  return "type-other";
}

export function cleanSynopsis(text) {
  if (!text) return "";
  return String(text)
    .replace(/^(Manhwa|Manga|Manhua|Komik)\s+.+?Bahasa Indonesia\s*/i, "")
    .replace(/^(Manhwa|Manga|Manhua|Komik)\s+[\s\S]{0,140}?ini bercerita tentang\s*/i, "")
    .trim();
}

export function normalizeList(items) {
  if (!Array.isArray(items)) return [];
  return items.filter((item) => item && item.slug);
}

export function bookmarkIconSVG(filled) {
  return `<svg viewBox="0 0 24 24" fill="${filled ? "currentColor" : "none"}" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z"/></svg>`;
}

export function timeAgo(ts) {
  const diff = Math.max(0, Math.floor((Date.now() - Number(ts)) / 1000));
  if (diff < 60) return "Baru saja";
  if (diff < 3600) return `${Math.floor(diff / 60)} mnt lalu`;
  if (diff < 86400) return `${Math.floor(diff / 3600)} jam lalu`;
  return `${Math.floor(diff / 86400)} hari lalu`;
}

let toastTimer = null;
export function showToast(msg, isError = false) {
  const el = document.getElementById("toast");
  if (!el) return;
  el.textContent = msg;
  el.classList.toggle("is-error", isError);
  el.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    el.hidden = true;
  }, 2600);
}

export function handleImgFallback(imgEl) {
  const raw = imgEl.getAttribute("data-raw-src");
  if (!raw) return;
  if (!imgEl.dataset.proxied) {
    imgEl.dataset.proxied = "1";
    imgEl.src = proxyImg(raw);
  } else {
    imgEl.onerror = null;
    imgEl.src =
      "data:image/svg+xml," +
      encodeURIComponent(
        `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 200 300'><rect width='200' height='300' fill='#111827'/><text x='100' y='150' text-anchor='middle' fill='#38bdf8' font-family='sans-serif' font-size='14' font-weight='700'>SoraShelf</text></svg>`
      );
  }
}

window.__imgErr = handleImgFallback;

export function renderSkeletonGrid(count = 12) {
  return `<div class="comic-grid">${Array.from({ length: count })
    .map(
      () => `
      <div class="skel-card">
        <div class="skel-thumb skeleton"></div>
        <div class="skel-line skeleton"></div>
        <div class="skel-line skel-line--short skeleton"></div>
      </div>`
    )
    .join("")}</div>`;
}

export function setActiveNav(key) {
  document.querySelectorAll("[data-nav]").forEach((el) => {
    el.classList.toggle("is-active", el.getAttribute("data-nav") === key);
  });
}
