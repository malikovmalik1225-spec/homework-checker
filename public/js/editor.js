import { api } from "./api.js";
import {
  html, render, app, toast, showError, errorView, promptDialog, withBusy, toLocalInput, formatPoints, LETTERS,
} from "./ui.js";
import { navigate, setLeaveGuard } from "./app.js";

const MAX_OPTIONS = 6;
let activeState = null;

window.addEventListener("beforeunload", (e) => {
  if (activeState?.dirty && /\/(new|edit)$/.test(location.hash)) e.preventDefault();
});

const newChoice = (text = "", points = 1) => ({ type: "choice", text, points, options: ["", "", "", ""], correctOption: null, acceptedText: "" });
const newShort = (text = "", points = 1) => ({ type: "short", text, points, options: ["", "", "", ""], correctOption: null, acceptedText: "" });

function fromServer(q) {
  return {
    type: q.type,
    text: q.text,
    points: q.points,
    options: q.type === "choice" ? [...q.options] : ["", "", "", ""],
    correctOption: q.type === "choice" ? q.correctOption : null,
    acceptedText: q.type === "short" ? q.acceptedAnswers.join("; ") : "",
  };
}

function toPayload(q) {
  const base = { type: q.type, text: q.text, points: Number(q.points) };
  if (q.type === "choice") return { ...base, options: q.options, correctOption: q.correctOption };
  return { ...base, acceptedAnswers: q.acceptedText.split(";").map((s) => s.trim()).filter(Boolean) };
}

// "A C B 24 Toshkent" yoki har qatorda bittadan ("1-A", "2) 3,5") yozilgan javoblar kaliti.
export function parseQuickKey(text) {
  const parts = text.includes("\n") ? text.split("\n") : text.split(/[\s;]+/);
  return parts
    .map((p) => p.trim().replace(/^\d+\s*[-).:](?:\s+|(?=[^\d\s]))/, "").trim())
    .filter(Boolean)
    .map((answer) => {
      if (/^[A-Fa-f]$/.test(answer)) {
        const index = LETTERS.indexOf(answer.toUpperCase());
        const count = Math.max(4, index + 1);
        return { type: "choice", options: LETTERS.slice(0, count).split(""), correctOption: index, acceptedText: "" };
      }
      return { type: "short", options: ["", "", "", ""], correctOption: null, acceptedText: answer };
    });
}

function questionCard(q, i, locked) {
  return html`<div class="card q-card" data-q="${i}">
    <div class="q-head">
      <span class="q-num">${i + 1}-savol</span>
      <div class="q-head-controls">
        <select data-field="type" aria-label="Savol turi" ${locked ? "disabled" : ""}>
          <option value="choice" ${q.type === "choice" ? "selected" : ""}>Test (A, B, C…)</option>
          <option value="short" ${q.type === "short" ? "selected" : ""}>Qisqa javob</option>
        </select>
        <label class="small muted" for="points-${i}">Ball</label>
        <input id="points-${i}" class="q-points" type="number" min="0.5" max="100" step="0.5" value="${q.points}" data-field="points">
        <button type="button" class="btn btn-ghost btn-sm" data-action="up" title="Yuqoriga" aria-label="Yuqoriga" ${locked || i === 0 ? "disabled" : ""}>↑</button>
        <button type="button" class="btn btn-danger btn-sm" data-action="remove" title="Savolni o'chirish" aria-label="Savolni o'chirish" ${locked ? "disabled" : ""}>✕</button>
      </div>
    </div>
    <div class="field">
      <textarea data-field="text" rows="2" placeholder="Savol matni (masalan: 12 × 8 = ?)" aria-label="${i + 1}-savol matni">${q.text}</textarea>
    </div>
    ${q.type === "choice"
      ? html`<div style="margin-top:.75rem">
          ${q.options.map(
            (o, oi) => html`<div class="option-row">
              <input type="radio" name="correct-${i}" value="${oi}" data-field="correct" ${q.correctOption === oi ? "checked" : ""} aria-label="${LETTERS[oi]} to'g'ri javob">
              <span class="option-letter">${LETTERS[oi]}</span>
              <input type="text" value="${o}" data-field="option" data-o="${oi}" placeholder="${LETTERS[oi]} variant" aria-label="${LETTERS[oi]} variant">
              ${!locked && q.options.length > 2
                ? html`<button type="button" class="btn btn-ghost btn-sm" data-action="remove-option" data-o="${oi}" aria-label="Variantni o'chirish">✕</button>`
                : ""}
            </div>`
          )}
          <div class="btn-row" style="margin-top:.5rem;justify-content:space-between">
            <span class="hint muted small">To'g'ri javobni chapdagi doiracha bilan belgilang</span>
            ${!locked && q.options.length < MAX_OPTIONS
              ? html`<button type="button" class="btn btn-ghost btn-sm" data-action="add-option">+ Variant</button>`
              : ""}
          </div>
        </div>`
      : html`<div class="field" style="margin-top:.75rem">
          <label for="accepted-${i}">To'g'ri javob</label>
          <input id="accepted-${i}" type="text" value="${q.acceptedText}" data-field="accepted" placeholder="Masalan: 96" autocomplete="off">
          <span class="hint">Bir nechta to'g'ri variant bo'lsa, «;» bilan ajrating (masalan: 0,5; 1/2). Katta-kichik harf va ortiqcha bo'sh joy farq qilmaydi, sonlar qiymati bo'yicha solishtiriladi.</span>
        </div>`}
  </div>`;
}

export async function editorView({ classId, assignmentId }) {
  const root = app();
  const state = {
    classId,
    assignmentId,
    title: "",
    description: "",
    dueDate: "",
    showAnswers: true,
    questions: [],
    locked: false,
    submissionCount: 0,
    className: "",
    dirty: false,
  };

  try {
    if (assignmentId) {
      const a = await api(`/assignments/${assignmentId}`);
      Object.assign(state, {
        classId: a.classId,
        className: a.className,
        title: a.title,
        description: a.description,
        dueDate: toLocalInput(a.dueDate),
        showAnswers: a.showAnswers,
        questions: a.questions.map(fromServer),
        submissionCount: a.submissionCount,
        locked: a.submissionCount > 0,
      });
    } else {
      const cls = await api(`/classes/${classId}`);
      state.className = cls.name;
      state.questions = [newChoice()];
    }
  } catch (error) {
    return render(root, errorView(error));
  }
  activeState = state;
  setLeaveGuard(() => !state.dirty || window.confirm("Saqlanmagan o'zgarishlar yo'qoladi. Sahifadan chiqasizmi?"));

  const backHref = assignmentId ? `#/assignment/${assignmentId}` : `#/class/${state.classId}`;
  render(
    root,
    html`<a class="back-link" href="${backHref}">← ${assignmentId ? "Natijalar" : state.className}</a>
    <h1>${assignmentId ? "Vazifani tahrirlash" : "Yangi vazifa"}</h1>
    <p class="muted">${state.className}</p>
    ${state.locked
      ? html`<div class="card" style="margin-bottom:1rem;border-color:var(--warning);background:var(--warning-soft)">
          <strong>${state.submissionCount} ta o'quvchi bu vazifani topshirgan.</strong>
          <p class="small" style="margin:.3rem 0 0">Savollar soni va turini o'zgartirib bo'lmaydi. Javob kalitini yoki ballni o'zgartirsangiz, barcha ishlar avtomatik qayta tekshiriladi.</p>
        </div>`
      : ""}
    <form id="editor" class="form" novalidate>
      <div class="card form">
        <div class="field">
          <label for="title">Vazifa nomi</label>
          <input id="title" type="text" value="${state.title}" maxlength="200" placeholder="Masalan: Kasrlarni qo'shish — 12-dars" required>
        </div>
        <div class="field">
          <label for="description">Izoh <span class="muted">(ixtiyoriy)</span></label>
          <textarea id="description" rows="2" placeholder="Masalan: Darslikning 45-betidagi misollarni yeching va javoblarini kiriting">${state.description}</textarea>
        </div>
        <div class="grid-2">
          <div class="field">
            <label for="dueDate">Topshirish muddati <span class="muted">(ixtiyoriy)</span></label>
            <input id="dueDate" type="datetime-local" value="${state.dueDate}">
          </div>
          <div class="field" style="align-content:end">
            <label class="check"><input id="showAnswers" type="checkbox" ${state.showAnswers ? "checked" : ""}> O'quvchi topshirgach to'g'ri javoblarni ko'rsin</label>
          </div>
        </div>
      </div>

      <div class="section-head" style="margin:1rem 0 0">
        <h2>Savollar</h2>
        ${state.locked ? "" : html`<button type="button" class="btn btn-ghost btn-sm" id="quick-key">⚡ Javoblar kalitini tez kiritish</button>`}
      </div>
      <div id="questions" class="form"></div>
      ${state.locked
        ? ""
        : html`<div class="editor-toolbar">
            <button type="button" class="btn btn-ghost" data-add="choice">+ Test savol</button>
            <button type="button" class="btn btn-ghost" data-add="short">+ Qisqa javobli savol</button>
          </div>`}

      <div class="sticky-actions">
        <div class="btn-row" style="justify-content:space-between">
          <span class="muted" id="summary"></span>
          <button type="submit" class="btn">Saqlash</button>
        </div>
      </div>
    </form>`
  );

  const form = root.querySelector("#editor");
  const list = root.querySelector("#questions");
  const summary = root.querySelector("#summary");

  const updateSummary = () => {
    const total = state.questions.reduce((s, q) => s + (Number(q.points) || 0), 0);
    summary.textContent = `${state.questions.length} ta savol · ${formatPoints(total)} ball`;
  };
  const renderQuestions = () => {
    render(list, state.questions.map((q, i) => questionCard(q, i, state.locked)));
    updateSummary();
  };
  const markDirty = () => {
    state.dirty = true;
  };
  renderQuestions();

  // Asosiy maydonlar
  form.addEventListener("input", (e) => {
    const { id } = e.target;
    if (id === "title" || id === "description" || id === "dueDate") state[id] = e.target.value;
    markDirty();
  });
  root.querySelector("#showAnswers").addEventListener("change", (e) => {
    state.showAnswers = e.target.checked;
    markDirty();
  });

  // Savollar ichidagi o'zgarishlar (hodisalarni bitta joyda ushlaymiz)
  const questionOf = (el) => {
    const card = el.closest("[data-q]");
    return card ? [state.questions[Number(card.dataset.q)], Number(card.dataset.q)] : [null, -1];
  };
  list.addEventListener("input", (e) => {
    const [q] = questionOf(e.target);
    if (!q) return;
    const field = e.target.dataset.field;
    if (field === "text") q.text = e.target.value;
    else if (field === "points") {
      q.points = e.target.value;
      updateSummary();
    } else if (field === "option") q.options[Number(e.target.dataset.o)] = e.target.value;
    else if (field === "accepted") q.acceptedText = e.target.value;
  });
  list.addEventListener("change", (e) => {
    const [q, i] = questionOf(e.target);
    if (!q) return;
    const field = e.target.dataset.field;
    if (field === "correct") q.correctOption = Number(e.target.value);
    if (field === "type") {
      q.type = e.target.value;
      renderQuestions();
      list.querySelector(`[data-q="${i}"] select`)?.focus();
    }
  });
  list.addEventListener("click", (e) => {
    const button = e.target.closest("[data-action]");
    if (!button) return;
    const [q, i] = questionOf(button);
    const action = button.dataset.action;
    if (action === "remove") {
      if (state.questions.length === 1) return toast("Kamida bitta savol bo'lishi kerak", { error: true });
      state.questions.splice(i, 1);
    } else if (action === "up" && i > 0) {
      [state.questions[i - 1], state.questions[i]] = [state.questions[i], state.questions[i - 1]];
    } else if (action === "add-option") {
      q.options.push("");
    } else if (action === "remove-option") {
      const oi = Number(button.dataset.o);
      q.options.splice(oi, 1);
      if (q.correctOption === oi) q.correctOption = null;
      else if (q.correctOption > oi) q.correctOption -= 1;
    }
    markDirty();
    renderQuestions();
  });

  root.querySelectorAll("[data-add]").forEach((b) =>
    b.addEventListener("click", () => {
      state.questions.push(b.dataset.add === "choice" ? newChoice() : newShort());
      markDirty();
      renderQuestions();
      list.querySelector(`[data-q="${state.questions.length - 1}"] textarea`)?.focus();
    })
  );

  root.querySelector("#quick-key")?.addEventListener("click", async () => {
    const text = await promptDialog({
      title: "Javoblar kalitini tez kiritish",
      label: "Javoblar",
      multiline: true,
      placeholder: "A C B D 24 B\n\nyoki har qatorda bittadan:\n1-A\n2-C\n3) 3,5\n4) Toshkent",
      hint: "Darslik yoki qog'ozdagi topshiriqlar uchun qulay: o'quvchi faqat javobni kiritadi. A–F harflari test savoli, qolganlari qisqa javob bo'lib qo'shiladi. Har biri 1 ball.",
      okText: "Qo'shish",
    });
    if (!text) return;
    const parsed = parseQuickKey(text);
    if (!parsed.length) return;
    // Bitta bo'sh savol qolgan bo'lsa, uning o'rniga qo'shamiz.
    const onlyEmpty = state.questions.length === 1 && !state.questions[0].text.trim() && state.questions[0].options.every((o) => !o.trim());
    if (onlyEmpty) state.questions = [];
    const start = state.questions.length;
    parsed.forEach((q, k) => state.questions.push({ ...q, text: `${start + k + 1}-topshiriq`, points: 1 }));
    markDirty();
    renderQuestions();
    toast(`${parsed.length} ta savol qo'shildi`);
  });

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const body = {
      title: state.title,
      description: state.description,
      dueDate: state.dueDate ? new Date(state.dueDate).toISOString() : null,
      showAnswers: state.showAnswers,
      questions: state.questions.map(toPayload),
    };
    if (!body.title.trim()) {
      root.querySelector("#title").focus();
      return toast("Vazifa nomini yozing", { error: true });
    }
    try {
      const saved = await withBusy(form.querySelector('[type="submit"]'), () =>
        assignmentId
          ? api(`/assignments/${assignmentId}`, { method: "PUT", body })
          : api("/assignments", { method: "POST", body: { ...body, classId: state.classId } })
      );
      state.dirty = false;
      setLeaveGuard(null);
      toast(saved.regraded ? `Saqlandi. ${saved.regraded} ta ish qayta tekshirildi` : "Vazifa saqlandi");
      navigate(`#/assignment/${saved.id}`);
    } catch (error) {
      showError(error);
    }
  });
}
