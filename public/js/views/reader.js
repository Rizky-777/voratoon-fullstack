import { api } from "../api.js";
import { esc, setActiveNav, showToast, timeAgo } from "../utils.js";
import { openAuthModal } from "../components/authModal.js";

const STORE_READER_WIDTH = "voratoon_reader_width_v1";

export async function renderReaderView(appEl, footerEl, state, slug, chapterNum) {
  appEl.classList.add("app-main--reader");
  footerEl.hidden = true;
  setActiveNav("");

  appEl.innerHTML = `<div class="reader-loading"><div class="spinner"></div><p>Memuat halaman Chapter ${esc(chapterNum)}...</p></div>`;

  try {
    const [chapterRes, detailRes, commentsRes] = await Promise.all([
      api.chapter(slug, chapterNum),
      state.detailCache.has(slug)
        ? Promise.resolve({ data: state.detailCache.get(slug) })
        : api.detail(slug).catch(() => ({ data: null })),
      api.getComments(slug, chapterNum).catch(() => ({ data: [] })),
    ]);

    const detail = detailRes?.data || null;
    if (detail) state.detailCache.set(slug, detail);

    const comicTitle = detail?.title || detail?.judul || slug.replace(/-/g, " ");
    const thumb = detail?.thumbnail || detail?.sampul || "";
    const chapters = Array.isArray(detail?.chapters) ? detail.chapters : [];
    const currentIdx = chapters.findIndex((c) => String(c.number) === String(chapterNum));

    const nextCh = currentIdx > 0 ? chapters[currentIdx - 1] : null;
    const prevCh = currentIdx >= 0 && currentIdx < chapters.length - 1 ? chapters[currentIdx + 1] : null;

    const images = Array.isArray(chapterRes.images)
      ? chapterRes.images
      : Array.isArray(chapterRes.gambar)
      ? chapterRes.gambar
      : [];

    // Sync reading history to SQLite DB when logged in
    if (state.user) {
      api
        .recordHistory({
          slug,
          title: comicTitle,
          thumbnail: thumb,
          chapter: String(chapterNum),
          chapterTitle: `Chapter ${chapterNum}`,
        })
        .then((res) => {
          state.historyMap.set(slug, {
            slug,
            title: comicTitle,
            thumbnail: thumb,
            chapter: String(chapterNum),
            chapterTitle: `Chapter ${chapterNum}`,
            readChapters: res.readChapters || [String(chapterNum)],
            updatedAt: Date.now(),
          });
        })
        .catch(() => {});
    }

    let comments = Array.isArray(commentsRes?.data) ? commentsRes.data : [];
    const readerWidth = state.readerWidth || "normal";
    const widthClass = readerWidth === "wide" ? "is-wide" : readerWidth === "compact" ? "is-compact" : "";

    appEl.innerHTML = `
      <div class="reader-bar">
        <div class="reader-bar-inner">
          <div class="reader-title-group">
            <a href="#/komik/${encodeURIComponent(slug)}" class="btn-ghost" title="Kembali ke detail">&larr;</a>
            <a href="#/komik/${encodeURIComponent(slug)}" class="reader-comic-title">${esc(comicTitle)}</a>
          </div>
          <div class="reader-controls">
            ${
              prevCh
                ? `<a class="btn-ghost" href="#/baca/${encodeURIComponent(slug)}/${encodeURIComponent(prevCh.number)}">&larr; Prev</a>`
                : `<button class="btn-ghost" disabled>&larr; Prev</button>`
            }
            <select class="reader-select" id="reader-ch-select" aria-label="Pilih chapter">
              ${
                chapters.length
                  ? chapters
                      .map(
                        (ch) =>
                          `<option value="${esc(ch.number)}" ${
                            String(ch.number) === String(chapterNum) ? "selected" : ""
                          }>Ch. ${esc(ch.number)}</option>`
                      )
                      .join("")
                  : `<option selected>Ch. ${esc(chapterNum)}</option>`
              }
            </select>
            ${
              nextCh
                ? `<a class="btn-primary" style="padding:8px 14px;font-size:0.84rem;" href="#/baca/${encodeURIComponent(slug)}/${encodeURIComponent(nextCh.number)}">Next &rarr;</a>`
                : `<button class="btn-ghost" disabled>Next &rarr;</button>`
            }
            <select class="reader-select" id="reader-width-select" aria-label="Lebar pembaca">
              <option value="compact" ${readerWidth === "compact" ? "selected" : ""}>Ramping</option>
              <option value="normal" ${readerWidth === "normal" ? "selected" : ""}>Normal</option>
              <option value="wide" ${readerWidth === "wide" ? "selected" : ""}>Lebar</option>
            </select>
          </div>
        </div>
      </div>

      ${
        images.length
          ? `<div class="reader-stage ${widthClass}" id="reader-stage">
              ${images
                .map(
                  (src, idx) => `
                <div class="reader-page">
                  <img
                    src="${esc(src)}"
                    data-raw-src="${esc(src)}"
                    alt="${esc(comicTitle)} Chapter ${esc(chapterNum)} halaman ${idx + 1}"
                    loading="${idx < 3 ? "eager" : "lazy"}"
                    referrerpolicy="no-referrer"
                    onerror="window.__imgErr(this)"
                  >
                </div>`
                )
                .join("")}
            </div>`
          : `<div class="state-box" style="max-width:600px;margin:40px auto;">
              <h3>Gambar Chapter Kosong</h3>
              <p>API tidak mengembalikan halaman gambar untuk chapter ini.</p>
              <a href="#/komik/${encodeURIComponent(slug)}" class="btn-primary">Kembali ke Detail</a>
            </div>`
      }

      <div class="reader-bottom">
        ${
          prevCh
            ? `<a class="btn-secondary" href="#/baca/${encodeURIComponent(slug)}/${encodeURIComponent(prevCh.number)}">&larr; Chapter ${esc(prevCh.number)}</a>`
            : `<span class="btn-ghost" style="opacity:0.4;">Awal Chapter</span>`
        }
        <a class="btn-ghost" href="#/komik/${encodeURIComponent(slug)}">Daftar Chapter</a>
        ${
          nextCh
            ? `<a class="btn-primary" href="#/baca/${encodeURIComponent(slug)}/${encodeURIComponent(nextCh.number)}">Chapter ${esc(nextCh.number)} &rarr;</a>`
            : `<span class="btn-ghost" style="opacity:0.4;">Chapter Terbaru</span>`
        }
      </div>

      <section class="chapter-panel" style="max-width:820px;margin:28px auto 0;">
        <div class="section-head">
          <h2 class="section-title">Komentar Chapter ${esc(chapterNum)}</h2>
          <span class="section-meta" id="rch-count">${comments.length} komentar</span>
        </div>
        <form id="rch-form" class="comment-form">
          <textarea id="rch-input" class="comment-textarea" rows="2" maxlength="1000" placeholder="${
            state.user ? "Tulis komentar untuk chapter ini..." : "Masuk dulu untuk berkomentar..."
          }"></textarea>
          <div style="display:flex;justify-content:flex-end;">
            <button type="submit" class="btn-primary" style="padding:8px 16px;font-size:0.84rem;">Kirim</button>
          </div>
        </form>
        <div id="rch-list" class="comments-list"></div>
      </section>
    `;

    document.getElementById("reader-ch-select")?.addEventListener("change", (e) => {
      window.location.hash = `#/baca/${encodeURIComponent(slug)}/${encodeURIComponent(e.target.value)}`;
    });

    const stage = document.getElementById("reader-stage");
    document.getElementById("reader-width-select")?.addEventListener("change", (e) => {
      state.readerWidth = e.target.value;
      localStorage.setItem(STORE_READER_WIDTH, state.readerWidth);
      stage?.classList.toggle("is-wide", state.readerWidth === "wide");
      stage?.classList.toggle("is-compact", state.readerWidth === "compact");
    });

    const paintComments = () => {
      const el = document.getElementById("rch-list");
      document.getElementById("rch-count").textContent = `${comments.length} komentar`;
      if (!comments.length) {
        el.innerHTML = `<p style="color:var(--muted);font-size:0.84rem;">Belum ada komentar untuk chapter ini.</p>`;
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

    document.getElementById("rch-form").addEventListener("submit", async (e) => {
      e.preventDefault();
      if (!state.user) {
        showToast("Masuk dulu untuk mengirim komentar.");
        openAuthModal("login");
        return;
      }
      const input = document.getElementById("rch-input");
      const body = input.value.trim();
      if (body.length < 2) return;
      try {
        const res = await api.postComment(slug, body, String(chapterNum));
        comments.unshift(res.data);
        input.value = "";
        paintComments();
        showToast("Komentar chapter terkirim!");
      } catch (err) {
        showToast(err.message, true);
      }
    });

    window.__readerNav = {
      prev: prevCh ? `#/baca/${encodeURIComponent(slug)}/${encodeURIComponent(prevCh.number)}` : null,
      next: nextCh ? `#/baca/${encodeURIComponent(slug)}/${encodeURIComponent(nextCh.number)}` : null,
      detail: `#/komik/${encodeURIComponent(slug)}`,
    };
  } catch (err) {
    appEl.innerHTML = `
      <div class="state-box" style="max-width:600px;margin:40px auto;">
        <h3>Gagal Memuat Chapter</h3>
        <p>${esc(err.message)}</p>
        <a href="#/komik/${encodeURIComponent(slug)}" class="btn-primary">Kembali</a>
      </div>`;
  }
}
