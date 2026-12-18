import { api, session } from "./api.js";
import { html, render, app, toast, withBusy, openDialog } from "./ui.js";
import * as teacher from "./teacher.js";
import * as student from "./student.js";
import { editorView } from "./editor.js";
import { submissionView } from "./submission.js";
import { studyView } from "./study.js";

// ---------- Marshrutlash (#/...) ----------

let leaveGuard = null;
export function setLeaveGuard(fn) {
  leaveGuard = fn;
}

export function navigate(hash) {
  if (location.hash === hash) route();
  else location.hash = hash;
}

function matchRoute(path) {
  const parts = path.split("/").filter(Boolean);
  const [a, id, sub] = parts;
  if (parts.length === 0) return { name: "home" };
  if (a === "login" || a === "register") return { name: a };
  if (a === "class" && id && !sub) return { name: "class", id };
  if (a === "class" && id && sub === "new") return { name: "new-assignment", id };
  if (a === "class" && id && sub === "new-vocab") return { name: "new-vocab", id };
  if (a === "assignment" && id && !sub) return { name: "assignment", id };
  if (a === "assignment" && id && sub === "edit") return { name: "edit-assignment", id };
  if (a === "assignment" && id && sub === "study") return { name: "study", id };
  if (a === "submission" && id && !sub) return { name: "submission", id };
  return { name: "not-found" };
}

async function route() {
  const path = location.hash.replace(/^#/, "") || "/";
  const r = matchRoute(path);
  const user = session.user;
  const isAuthPage = r.name === "login" || r.name === "register";

  if (!user && !isAuthPage) return navigate("#/login");
  if (user && isAuthPage) return navigate("#/");

  updateTopbar();
  window.scrollTo(0, 0);
  const root = app();
  render(root, html`<p class="loading">Yuklanmoqda…</p>`);

  if (isAuthPage) return authView(r.name);
  const isTeacher = user.role === "teacher";
  switch (r.name) {
    case "home":
      return isTeacher ? teacher.homeView() : student.homeView();
    case "class":
      return isTeacher ? teacher.classView(r.id) : student.classView(r.id);
    case "new-assignment":
      return isTeacher ? editorView({ classId: r.id }) : navigate("#/");
    case "new-vocab":
      return isTeacher ? editorView({ classId: r.id, vocab: true }) : navigate("#/");
    case "study":
      return studyView(r.id);
    case "edit-assignment":
      return isTeacher ? editorView({ assignmentId: r.id }) : navigate("#/");
    case "assignment":
      return isTeacher ? teacher.resultsView(r.id) : student.takeView(r.id);
    case "submission":
      return submissionView(r.id);
    default:
      render(root, html`<div class="empty"><p>Sahifa topilmadi.</p><a class="btn btn-ghost" href="#/">Bosh sahifaga</a></div>`);
  }
}

let currentHash = location.hash;
let ignoreNextHashChange = false;
window.addEventListener("hashchange", () => {
  if (ignoreNextHashChange) {
    ignoreNextHashChange = false;
    return;
  }
  if (leaveGuard && !leaveGuard()) {
    ignoreNextHashChange = true;
    location.hash = currentHash;
    return;
  }
  leaveGuard = null;
  currentHash = location.hash;
  route();
});

window.addEventListener("session-expired", (e) => {
  leaveGuard = null;
  toast(e.detail || "Qaytadan kiring", { error: true });
  navigate("#/login");
});

// ---------- Yuqori panel ----------

const initials = (name) =>
  (name || "?")
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0].toUpperCase())
    .join("");
const roleLabel = (role) => (role === "teacher" ? "O'qituvchi" : "O'quvchi");

function updateTopbar() {
  const user = session.user;
  document.getElementById("topbar").hidden = !user;
  if (user) {
    document.getElementById("account-avatar").textContent = initials(user.fullName);
    document.getElementById("account-name").textContent = user.fullName;
  }
}

function logout() {
  if (leaveGuard && !leaveGuard()) return false;
  leaveGuard = null;
  session.clear();
  navigate("#/login");
  return true;
}

function accountDialog() {
  const user = session.user;
  return openDialog(
    html`<div class="dialog-body form">
      <div class="account-head">
        <span class="avatar avatar-lg">${initials(user.fullName)}</span>
        <div>
          <div style="font-weight:700;font-size:1.1rem">${user.fullName}</div>
          <div class="muted small">@${user.username} · ${roleLabel(user.role)}</div>
        </div>
      </div>
      <details class="account-section">
        <summary>Parolni o'zgartirish</summary>
        <form class="form" id="password-form" novalidate style="margin-top:.75rem">
          <div class="field">
            <label for="current-password">Hozirgi parol</label>
            <input id="current-password" type="password" autocomplete="current-password">
          </div>
          <div class="field">
            <label for="new-password">Yangi parol</label>
            <input id="new-password" type="password" autocomplete="new-password">
            <span class="hint">Kamida 6 ta belgi. Boshqa qurilmalardagi kirishlar bekor bo'ladi.</span>
          </div>
          <div class="form-error" id="password-error" hidden></div>
          <button type="submit" class="btn">Parolni saqlash</button>
        </form>
      </details>
      <div class="dialog-actions" style="justify-content:space-between">
        <button type="button" class="btn btn-danger" id="logout">Chiqish</button>
        <button type="button" class="btn btn-ghost" data-cancel>Yopish</button>
      </div>
    </div>`,
    (dialog, close) => {
      dialog.querySelector("#logout").addEventListener("click", () => {
        close(null);
        logout();
      });
      const form = dialog.querySelector("#password-form");
      const errorBox = dialog.querySelector("#password-error");
      form.addEventListener("submit", async (e) => {
        e.preventDefault();
        errorBox.hidden = true;
        try {
          const result = await withBusy(form.querySelector("button"), () =>
            api("/auth/password", {
              method: "POST",
              body: {
                currentPassword: dialog.querySelector("#current-password").value,
                newPassword: dialog.querySelector("#new-password").value,
              },
            })
          );
          session.set(result.token, result.user);
          close(null);
          toast("Parol o'zgartirildi");
        } catch (error) {
          errorBox.textContent = error.message;
          errorBox.hidden = false;
        }
      });
    }
  );
}

document.getElementById("account-btn").addEventListener("click", accountDialog);

// ---------- Kirish va ro'yxatdan o'tish ----------

function authView(mode) {
  const isLogin = mode === "login";
  let role = "student";
  render(
    app(),
    html`<div class="auth-wrap">
      <div class="auth-card">
        <div class="auth-logo">
          <img src="/icons/icon-192.png" alt="" width="64" height="64">
          <h1>Uyga vazifa</h1>
          <p class="muted">Vazifani bajaring — ilova o'zi tekshirib, baho qo'yadi</p>
        </div>
        <div class="card">
          <div class="segmented" role="group" aria-label="Kirish yoki ro'yxatdan o'tish">
            <button type="button" aria-pressed="${isLogin}" data-go="#/login">Kirish</button>
            <button type="button" aria-pressed="${!isLogin}" data-go="#/register">Ro'yxatdan o'tish</button>
          </div>
          <form class="form" id="auth-form" style="margin-top:1rem" novalidate>
            ${isLogin
              ? ""
              : html`<div class="field">
                    <span class="label">Siz kimsiz?</span>
                    <div class="segmented" role="group" aria-label="Rol" id="role-switch">
                      <button type="button" aria-pressed="true" data-role="student">O'quvchi</button>
                      <button type="button" aria-pressed="false" data-role="teacher">O'qituvchi</button>
                    </div>
                  </div>
                  <div class="field">
                    <label for="fullName">Ism va familiya</label>
                    <input id="fullName" name="fullName" type="text" autocomplete="name" required maxlength="100">
                  </div>`}
            <div class="field">
              <label for="username">Login</label>
              <input id="username" name="username" type="text" autocomplete="username" autocapitalize="none" spellcheck="false" required>
              ${isLogin ? "" : html`<span class="hint">Lotin harflari, raqamlar, _ yoki . (masalan: aziz_07)</span>`}
            </div>
            <div class="field">
              <label for="password">Parol</label>
              <input id="password" name="password" type="password" autocomplete="${isLogin ? "current-password" : "new-password"}" required>
              ${isLogin ? "" : html`<span class="hint">Kamida 6 ta belgi</span>`}
            </div>
            ${isLogin
              ? ""
              : html`<div class="field" id="class-code-field">
                  <label for="classCode">Sinf kodi <span class="muted">(ixtiyoriy)</span></label>
                  <input id="classCode" name="classCode" class="code-input" type="text" autocapitalize="characters" autocomplete="off" spellcheck="false" maxlength="10" placeholder="Masalan: K7M2QX">
                  <span class="hint">Kodni o'qituvchingiz beradi. Keyinroq ham kiritish mumkin.</span>
                </div>`}
            <div class="form-error" id="auth-error" hidden></div>
            <button type="submit" class="btn btn-block">${isLogin ? "Kirish" : "Ro'yxatdan o'tish"}</button>
          </form>
        </div>
        <p style="text-align:center;margin-top:1rem">
          <button type="button" class="btn btn-ghost btn-sm" data-install hidden>📲 Ilovani o'rnatish</button>
        </p>
      </div>
    </div>`
  );
  updateInstallButtons();

  const root = app();
  root.querySelectorAll("[data-go]").forEach((b) => b.addEventListener("click", () => navigate(b.dataset.go)));
  root.querySelectorAll("[data-role]").forEach((b) =>
    b.addEventListener("click", () => {
      role = b.dataset.role;
      root.querySelectorAll("[data-role]").forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
      root.querySelector("#class-code-field").hidden = role !== "student";
    })
  );

  const form = root.querySelector("#auth-form");
  const errorBox = root.querySelector("#auth-error");
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    errorBox.hidden = true;
    const data = Object.fromEntries(new FormData(form));
    const body = isLogin
      ? { username: data.username, password: data.password }
      : { ...data, role, classCode: role === "student" ? data.classCode : "" };
    try {
      const result = await withBusy(form.querySelector('[type="submit"]'), () =>
        api(isLogin ? "/auth/login" : "/auth/register", { method: "POST", body })
      );
      session.set(result.token, result.user);
      toast(isLogin ? `Xush kelibsiz, ${result.user.fullName}!` : "Akkaunt yaratildi");
      navigate("#/");
    } catch (error) {
      errorBox.textContent = error.message;
      errorBox.hidden = false;
    }
  });
  root.querySelector("input")?.focus();
}

// ---------- Ilovani o'rnatish (PWA) ----------

let installPrompt = null;
window.addEventListener("beforeinstallprompt", (e) => {
  e.preventDefault();
  installPrompt = e;
  updateInstallButtons();
});
window.addEventListener("appinstalled", () => {
  installPrompt = null;
  updateInstallButtons();
  toast("Ilova o'rnatildi");
});

export function updateInstallButtons() {
  document.querySelectorAll("#install-btn, [data-install]").forEach((btn) => {
    btn.hidden = !installPrompt;
    btn.onclick = async () => {
      if (!installPrompt) return;
      installPrompt.prompt();
      await installPrompt.userChoice;
      installPrompt = null;
      updateInstallButtons();
    };
  });
}

export const isStandalone = () =>
  window.matchMedia("(display-mode: standalone)").matches || window.navigator.standalone === true;
export const isIOS = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);

// ---------- Internet holati va service worker ----------

function updateOnline() {
  document.getElementById("offline-banner").hidden = navigator.onLine;
}
window.addEventListener("online", updateOnline);
window.addEventListener("offline", updateOnline);
updateOnline();

if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("/sw.js").catch((error) => console.warn("Service worker:", error));
  });
}

// Sessiya hali amal qiladimi, tekshirib qo'yamiz (foydalanuvchi o'chirilgan bo'lishi mumkin).
if (session.token) {
  api("/auth/me")
    .then(({ user }) => {
      session.set(session.token, user);
      updateTopbar();
    })
    .catch(() => {});
}

route();
