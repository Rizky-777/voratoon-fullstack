import { api } from "../api.js";
import { showToast } from "../utils.js";

let mode = "login";
let onSuccessCb = null;

export function openAuthModal(initialMode = "login") {
  const dlg = document.getElementById("dlg-auth");
  if (!dlg) return;
  setMode(initialMode);
  const errEl = document.getElementById("auth-error");
  errEl.hidden = true;
  errEl.textContent = "";
  dlg.showModal();
}

function setMode(nextMode) {
  mode = nextMode;
  const isReg = mode === "register";
  document.getElementById("dlg-auth-title").textContent = isReg ? "Daftar Akun SoraShelf" : "Masuk ke SoraShelf";
  document.getElementById("auth-username-wrap").hidden = !isReg;
  document.getElementById("auth-identifier-label").textContent = isReg ? "Email" : "Username atau Email";
  document.getElementById("auth-identifier").type = isReg ? "email" : "text";
  document.getElementById("auth-submit-btn").textContent = isReg ? "Daftar Sekarang" : "Masuk";
  document.querySelectorAll("[data-auth-tab]").forEach((tab) => {
    tab.classList.toggle("is-active", tab.dataset.authTab === mode);
  });
}

export function initAuthModal(onSuccess) {
  onSuccessCb = onSuccess;
  document.querySelectorAll("[data-auth-tab]").forEach((tab) => {
    tab.addEventListener("click", () => setMode(tab.dataset.authTab));
  });

  const form = document.getElementById("auth-form");
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const errEl = document.getElementById("auth-error");
    const submitBtn = document.getElementById("auth-submit-btn");
    errEl.hidden = true;
    submitBtn.disabled = true;

    const identifier = document.getElementById("auth-identifier").value.trim();
    const password = document.getElementById("auth-password").value;
    const username = document.getElementById("auth-username").value.trim();

    try {
      const res =
        mode === "register"
          ? await api.register({ username, email: identifier, password })
          : await api.login({ identifier, password });

      document.getElementById("dlg-auth").close();
      form.reset();
      showToast(mode === "register" ? `Selamat datang, ${res.user.username}!` : `Halo, ${res.user.username}!`);
      if (typeof onSuccessCb === "function") await onSuccessCb(res.user);
    } catch (err) {
      errEl.textContent = err.message || "Gagal memproses autentikasi.";
      errEl.hidden = false;
    } finally {
      submitBtn.disabled = false;
    }
  });
}
