// Umumiy yordamchi funksiyalar: xavfsiz HTML, xabarlar, dialoglar, sanalar.

class Raw {
  constructor(value) {
    this.value = value;
  }
  toString() {
    return this.value;
  }
}

export const raw = (value) => new Raw(String(value));

export function esc(value) {
  return String(value ?? "").replace(
    /[&<>"']/g,
    (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]
  );
}

function toHtml(value) {
  if (value instanceof Raw) return value.value;
  if (Array.isArray(value)) return value.map(toHtml).join("");
  if (value === false || value == null) return "";
  return esc(value);
}

// html`...` — qiymatlar avtomatik ekranlanadi (XSS dan himoya), ichma-ich html`` lar esa yo'q.
export function html(strings, ...values) {
  let out = "";
  strings.forEach((s, i) => {
    out += s + (i < values.length ? toHtml(values[i]) : "");
  });
  return new Raw(out);
}

export function render(el, content) {
  el.innerHTML = toHtml(content);
}

export const app = () => document.getElementById("app");

export { LETTERS } from "./generators.js";

const MONTHS = ["yanvar", "fevral", "mart", "aprel", "may", "iyun", "iyul", "avgust", "sentabr", "oktabr", "noyabr", "dekabr"];
const pad = (n) => String(n).padStart(2, "0");

export function formatDate(value) {
  if (!value) return "";
  const d = new Date(value);
  const sameYear = d.getFullYear() === new Date().getFullYear();
  return `${d.getDate()}-${MONTHS[d.getMonth()]}${sameYear ? "" : ` ${d.getFullYear()}`}, ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

// ISO sana -> <input type="datetime-local"> qiymati (mahalliy vaqt).
export function toLocalInput(value) {
  if (!value) return "";
  const d = new Date(value);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function dueLabel(dueDate, closed) {
  if (!dueDate) return "Muddatsiz";
  return closed ? `Muddat tugagan: ${formatDate(dueDate)}` : `Muddat: ${formatDate(dueDate)}`;
}

export function formatPoints(n) {
  return Number.isInteger(n) ? String(n) : String(Math.round(n * 100) / 100);
}

export const markPill = (mark) => html`<span class="mark-pill mark-${mark}" title="Baho">${mark}</span>`;

let toastTimer;
export function toast(message, { error = false } = {}) {
  const el = document.getElementById("toast");
  el.textContent = message;
  el.classList.toggle("error", error);
  el.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove("show"), error ? 4500 : 2800);
}

export function openDialog(content, setup, { className = "" } = {}) {
  return new Promise((resolve) => {
    const dialog = document.createElement("dialog");
    if (className) dialog.className = className;
    dialog.innerHTML = toHtml(content);
    document.body.append(dialog);
    let result = null;
    const close = (value) => {
      result = value;
      dialog.close();
    };
    dialog.addEventListener("close", () => {
      dialog.remove();
      resolve(result);
    });
    dialog.querySelector("[data-cancel]")?.addEventListener("click", () => close(null));
    setup(dialog, close);
    dialog.showModal();
  });
}

export function confirmDialog({ title, message, okText = "Ha", cancelText = "Bekor qilish", danger = false }) {
  return openDialog(
    html`<form method="dialog" class="dialog-body">
      <h2>${title}</h2>
      ${message ? html`<p class="muted pre-wrap">${message}</p>` : ""}
      <div class="dialog-actions">
        <button type="button" class="btn btn-ghost" data-cancel>${cancelText}</button>
        <button type="submit" class="btn ${danger ? "btn-danger" : ""}" data-ok>${okText}</button>
      </div>
    </form>`,
    (dialog, close) => {
      dialog.querySelector("form").addEventListener("submit", (e) => {
        e.preventDefault();
        close(true);
      });
    }
  ).then(Boolean);
}

export function alertDialog({ title, body, okText = "Tushunarli" }) {
  return openDialog(
    html`<form method="dialog" class="dialog-body">
      <h2>${title}</h2>
      ${body}
      <div class="dialog-actions"><button type="submit" class="btn">${okText}</button></div>
    </form>`,
    () => {}
  );
}

export function promptDialog({ title, label, value = "", placeholder = "", okText = "Saqlash", hint = "", multiline = false }) {
  return openDialog(
    html`<form method="dialog" class="dialog-body form">
      <h2>${title}</h2>
      <div class="field">
        <label for="prompt-input">${label}</label>
        ${multiline
          ? html`<textarea id="prompt-input" rows="6" placeholder="${placeholder}">${value}</textarea>`
          : html`<input id="prompt-input" type="text" value="${value}" placeholder="${placeholder}" autocomplete="off">`}
        ${hint ? html`<span class="hint">${hint}</span>` : ""}
      </div>
      <div class="dialog-actions">
        <button type="button" class="btn btn-ghost" data-cancel>Bekor qilish</button>
        <button type="submit" class="btn">${okText}</button>
      </div>
    </form>`,
    (dialog, close) => {
      const input = dialog.querySelector("#prompt-input");
      dialog.querySelector("form").addEventListener("submit", (e) => {
        e.preventDefault();
        const text = input.value.trim();
        if (text) close(text);
        else input.focus();
      });
      setTimeout(() => input.focus(), 30);
    }
  );
}

// Tugmani so'rov davomida bloklaydi.
export async function withBusy(button, task) {
  const label = button.textContent;
  button.disabled = true;
  button.textContent = "Kuting…";
  try {
    return await task();
  } finally {
    button.disabled = false;
    button.textContent = label;
  }
}

export function showError(error) {
  toast(error?.message || "Xatolik yuz berdi", { error: true });
}

export function errorView(error) {
  return html`<div class="empty">
    <p>${error?.status === 404 ? "Bu sahifa topilmadi yoki sizga ochiq emas." : error?.message || "Xatolik yuz berdi"}</p>
    <a class="btn btn-ghost" href="#/">Bosh sahifaga</a>
  </div>`;
}
