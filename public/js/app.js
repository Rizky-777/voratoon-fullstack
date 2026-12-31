import { api } from "./api.js";
import { esc, showToast } from "./utils.js";
import { initAuthModal, openAuthModal } from "./components/authModal.js";
import { renderCatalog } from "./views/catalog.js";
import { renderDetailView } from "./views/detail.js";
import { renderReaderView } from "./views/reader.js";
import { renderBookmarksView } from "./views/bookmarks.js";
import { renderMediaList, renderMediaDetail } from "./views/media.js";
import { renderRecommendationsView } from "./views/recommendations.js";
import { renderLibrary3DView } from "./views/library3d.js";

const appEl = document.getElementById("app");
const footerEl = document.getElementById("site-footer");
const searchForm = document.getElementById("search-form");
const searchInput = document.getElementById("search-input");
const bookmarkCountEl = document.getElementById("bookmark-count");
const scrollTopBtn = document.getElementById("scroll-top-btn");
const mobileMenuBtn = document.getElementById("mobile-menu-btn");
const mobileDrawer = document.getElementById("mobile-drawer");
const navAuthSlot = document.getElementById("nav-auth-slot");
const mobileAuthSlot = document.getElementById("mobile-auth-slot");

const state = {
  user: null,
  bookmarkSet: new Set(),
  historyMap: new Map(),
  genres: [],
  genreLoaded: false,
  typeFilter: "ALL",
  detailCache: new Map(),
  readerWidth: localStorage.getItem("voratoon_reader_width_v1") || "normal",
};

function syncBookmarkBadge() {
  const count = state.bookmarkSet.size;
  if (state.user && count > 0) {
    bookmarkCountEl.hidden = false;
    bookmarkCountEl.textContent = String(count);
  } else {
    bookmarkCountEl.hidden = true;
  }
}

function renderAuthUI() {
  if (state.user) {
    const html = `
      <div class="user-pill">
        <span class="user-avatar">${esc(state.user.username.charAt(0).toUpperCase())}</span>
        <span class="user-name">${esc(state.user.username)}</span>
        <button type="button" class="user-logout" data-logout-btn title="Keluar">Keluar</button>
      </div>`;
    navAuthSlot.innerHTML = html;
    mobileAuthSlot.innerHTML = html;
  } else {
    const html = `<button type="button" class="btn-primary auth-trigger" data-open-auth>Masuk</button>`;
    navAuthSlot.innerHTML = html;
    mobileAuthSlot.innerHTML = `<button type="button" class="btn-primary" style="width:100%;" data-open-auth>Masuk / Daftar</button>`;
  }

  document.querySelectorAll("[data-open-auth]").forEach((btn) => {
    btn.addEventListener("click", () => {
      mobileDrawer.hidden = true;
      openAuthModal("login");
    });
  });

  document.querySelectorAll("[data-logout-btn]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      await api.logout().catch(() => {});
      state.user = null;
      state.bookmarkSet.clear();
      state.historyMap.clear();
      renderAuthUI();
      syncBookmarkBadge();
      showToast("Berhasil keluar.");
      handleRoute();
    });
  });
}

async function hydrateUserData() {
  try {
    const me = await api.me();
    state.user = me.user || null;
    if (state.user) {
      const [bmRes, histRes] = await Promise.all([
        api.getBookmarks().catch(() => ({ data: [] })),
        api.getHistory().catch(() => ({ data: [] })),
      ]);
      state.bookmarkSet = new Set((bmRes.data || []).map((b) => b.slug));
      state.historyMap = new Map((histRes.data || []).map((h) => [h.slug, h]));
    } else {
      state.bookmarkSet.clear();
      state.historyMap.clear();
    }
  } catch {
    state.user = null;
  }
  renderAuthUI();
  syncBookmarkBadge();
}

function parseRoute() {
  const hash = (window.location.hash || "#/").replace(/^#\/?/, "");
  const parts = hash.split("/").filter(Boolean).map(decodeURIComponent);
  if (!parts.length || parts[0] === "latest") {
    return { view: "catalog", mode: "latest", page: Math.max(1, parseInt(parts[1] || "1", 10) || 1) };
  }
  if (parts[0] === "popular") {
    return { view: "catalog", mode: "popular", page: Math.max(1, parseInt(parts[1] || "1", 10) || 1) };
  }
  if (parts[0] === "colored") {
    return { view: "catalog", mode: "colored", page: Math.max(1, parseInt(parts[1] || "1", 10) || 1) };
  }
  if (parts[0] === "genre" && parts[1]) {
    return {
      view: "catalog",
      mode: "genre",
      genreSlug: parts[1],
      page: Math.max(1, parseInt(parts[2] || "1", 10) || 1),
    };
  }
  if (parts[0] === "search" && parts[1]) {
    return { view: "catalog", mode: "search", query: parts.slice(1).join("/"), page: 1 };
  }
  if (parts[0] === "bookmarks") {
    return { view: "bookmarks" };
  }
  if (parts[0] === "komik" && parts[1]) {
    return { view: "detail", slug: parts[1] };
  }
  if (parts[0] === "baca" && parts[1] && parts[2]) {
    return { view: "reader", slug: parts[1], chapter: parts[2] };
  }
  if (parts[0] === "anime") {
    if (parts[1] === "search" && parts[2]) {
      return { view: "media-list", kind: "anime", sort: "popular", page: 1, q: parts.slice(2).join("/") };
    }
    if (parts[1] && /^\d+$/.test(parts[1])) {
      return { view: "media-detail", kind: "anime", id: parts[1] };
    }
    return {
      view: "media-list",
      kind: "anime",
      sort: ["trending", "popular", "score"].includes(parts[1]) ? parts[1] : "trending",
      page: Math.max(1, parseInt(parts[2] || "1", 10) || 1),
    };
  }
  if (parts[0] === "novel") {
    if (parts[1] === "search" && parts[2]) {
      return { view: "media-list", kind: "novel", sort: "popular", page: 1, q: parts.slice(2).join("/") };
    }
    if (parts[1] && /^\d+$/.test(parts[1])) {
      return { view: "media-detail", kind: "novel", id: parts[1] };
    }
    return {
      view: "media-list",
      kind: "novel",
      sort: ["popular", "trending", "score"].includes(parts[1]) ? parts[1] : "popular",
      page: Math.max(1, parseInt(parts[2] || "1", 10) || 1),
    };
  }
  if (parts[0] === "rekomendasi") {
    return { view: "rekomendasi" };
  }
  if (parts[0] === "rak-3d") {
    return { view: "rak-3d" };
  }
  return { view: "catalog", mode: "latest", page: 1 };
}

function pulseProgressBar() {
  const bar = document.getElementById("progress-bar");
  if (!bar) return;
  bar.classList.remove("is-running");
  void bar.offsetWidth;
  bar.classList.add("is-running");
}

function handleRoute() {
  window.__readerNav = null;
  if (typeof window.__cleanup3D === "function") {
    window.__cleanup3D();
    window.__cleanup3D = null;
  }
  mobileDrawer.hidden = true;
  mobileMenuBtn.setAttribute("aria-expanded", "false");
  window.scrollTo({ top: 0, behavior: "instant" });
  pulseProgressBar();

  const route = parseRoute();
  if (route.view === "catalog") {
    if (route.mode === "search") searchInput.value = route.query;
    renderCatalog(appEl, footerEl, state, route, syncBookmarkBadge);
  } else if (route.view === "bookmarks") {
    renderBookmarksView(appEl, footerEl, state, syncBookmarkBadge);
  } else if (route.view === "detail") {
    renderDetailView(appEl, footerEl, state, route.slug, syncBookmarkBadge);
  } else if (route.view === "reader") {
    renderReaderView(appEl, footerEl, state, route.slug, route.chapter);
  } else if (route.view === "media-list") {
    renderMediaList(appEl, footerEl, state, route);
  } else if (route.view === "media-detail") {
    renderMediaDetail(appEl, footerEl, state, route, syncBookmarkBadge);
  } else if (route.view === "rekomendasi") {
    renderRecommendationsView(appEl, footerEl, state, syncBookmarkBadge);
  } else if (route.view === "rak-3d") {
    renderLibrary3DView(appEl, footerEl);
  }
}

/* ================= GLOBAL EVENTS ================= */
searchForm.addEventListener("submit", (e) => {
  e.preventDefault();
  const q = searchInput.value.trim();
  window.location.hash = q ? `#/search/${encodeURIComponent(q)}` : "#/";
});

mobileMenuBtn.addEventListener("click", () => {
  const open = mobileDrawer.hidden;
  mobileDrawer.hidden = !open;
  mobileMenuBtn.setAttribute("aria-expanded", String(open));
});

window.addEventListener("scroll", () => {
  scrollTopBtn.hidden = window.scrollY < 480;
  // Live reading progress bar when inside chapter reader
  const bar = document.getElementById("progress-bar");
  if (bar && appEl.classList.contains("app-main--reader")) {
    const docH = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
    const pct = Math.min(100, Math.max(0, (window.scrollY / docH) * 100));
    bar.classList.remove("is-running");
    bar.style.transform = `scaleX(${pct / 100})`;
    bar.style.opacity = "1";
  } else if (bar) {
    bar.style.opacity = "";
    bar.style.transform = "";
  }
});

scrollTopBtn.addEventListener("click", () => {
  window.scrollTo({ top: 0, behavior: "smooth" });
});

document.addEventListener("keydown", (e) => {
  if (!window.__readerNav) return;
  if (["INPUT", "TEXTAREA", "SELECT"].includes(document.activeElement?.tagName)) return;
  if (e.key === "ArrowLeft" && window.__readerNav.prev) {
    window.location.hash = window.__readerNav.prev;
  } else if (e.key === "ArrowRight" && window.__readerNav.next) {
    window.location.hash = window.__readerNav.next;
  } else if (e.key === "Escape") {
    window.location.hash = window.__readerNav.detail;
  }
});

// Guide Dialogs
document.querySelectorAll("[data-open-dialog]").forEach((btn) => {
  btn.addEventListener("click", () => {
    const dlg = document.getElementById(btn.getAttribute("data-open-dialog"));
    if (dlg && typeof dlg.showModal === "function") dlg.showModal();
  });
});

document.querySelectorAll("dialog.dlg").forEach((dlg) => {
  dlg.querySelectorAll("[data-close-dialog]").forEach((btn) => {
    btn.addEventListener("click", () => dlg.close());
  });
  dlg.addEventListener("click", (e) => {
    const rect = dlg.getBoundingClientRect();
    const inside =
      e.clientX >= rect.left &&
      e.clientX <= rect.right &&
      e.clientY >= rect.top &&
      e.clientY <= rect.bottom;
    if (!inside) dlg.close();
  });
});

initAuthModal(async (user) => {
  state.user = user;
  await hydrateUserData();
  handleRoute();
});

window.addEventListener("hashchange", handleRoute);

// Boot
(async () => {
  await hydrateUserData();
  handleRoute();
})();
