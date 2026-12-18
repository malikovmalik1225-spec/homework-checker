import { api } from "./api.js";
import {
  html, render, app, toast, showError, errorView, promptDialog, openDialog, withBusy, toLocalInput, formatPoints,
} from "./ui.js";
import { navigate, setLeaveGuard } from "./app.js";
import { LETTERS, LANGUAGES, languageLabel, parseQuickKey, parseVocabulary, buildVocabQuestions } from "./generators.js";

const MAX_OPTIONS = 6;
const MAX_QUESTIONS = 200;
let activeState = null;

window.addEventListener("beforeunload", (e) => {
  if (activeState?.dirty && /\/(new|new-vocab|edit)$/.test(location.hash)) e.preventDefault();
});

const blank = (type) => ({ type, text: "", points: 1, options: ["", "", "", ""], correctOption: null, acceptedText: "" });

// Server yoki generator savolini muharrir holatiga o'tkazadi.
function toEditor(q) {
  return {
    type: q.type,
    text: q.text ?? "",
    points: q.points ?? 1,
    options: q.type === "choice" ? [...q.options] : ["", "", "", ""],
    correctOption: q.type === "choice" ? q.correctOption : null,
    acceptedText: q.type === "short" ? (q.acceptedAnswers || []).join("; ") : "",
  };
}

function toPayload(q) {
  const base = { type: q.type, text: q.text, points: Number(q.points) };
  if (q.type === "choice") return { ...base, options: q.options, correctOption: q.correctOption };
  return { ...base, acceptedAnswers: q.acceptedText.split(";").map((s) => s.trim()).filter(Boolean) };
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
        <button type="button" class="btn btn-ghost btn-sm btn-icon" data-action="up" title="Yuqoriga" aria-label="Yuqoriga" ${locked || i === 0 ? "disabled" : ""}>↑</button>
        <button type="button" class="btn btn-danger btn-sm btn-icon" data-action="remove" title="Savolni o'chirish" aria-label="Savolni o'chirish" ${locked ? "disabled" : ""}>✕</button>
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
                ? html`<button type="button" class="btn btn-ghost btn-sm btn-icon" data-action="remove-option" data-o="${oi}" aria-label="Variantni o'chirish">✕</button>`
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

const languageOptions = (selected) =>
  LANGUAGES.map(([code, label]) => html`<option value="${code}" ${code === selected ? "selected" : ""}>${label}</option>`);

// Lug'atdan test yasash oynasi. Natija: { words, settings } yoki null.
function vocabDialog({ leftLang = "ingliz", rightLang = "o'zbek", room }) {
  return openDialog(
    html`<form class="dialog-body form" id="vocab-form" novalidate>
      <div>
        <h2>📖 Lug'atdan test yasash</h2>
        <p class="muted small" style="margin:0">So'zlar ro'yxatini kiriting — ilova o'zi savollar tuzadi va o'quvchi javobini tekshiradi.</p>
      </div>
      <div class="grid-2 tight">
        <div class="field">
          <label for="v-left">So'zlar tili</label>
          <select id="v-left">${languageOptions(leftLang)}</select>
        </div>
        <div class="field">
          <label for="v-right">Tarjima tili</label>
          <select id="v-right">${languageOptions(rightLang)}</select>
        </div>
      </div>
      <div class="field">
        <label for="v-words">So'zlar ro'yxati</label>
        <textarea id="v-words" rows="8" spellcheck="false" placeholder="apple - olma&#10;book - kitob&#10;to run - yugurmoq, chopmoq&#10;beautiful - chiroyli"></textarea>
        <span class="hint">Har qatorda bitta so'z va tarjimasi: «so'z - tarjima». Bir nechta tarjima bo'lsa vergul bilan yozing — hammasi to'g'ri hisoblanadi. Excel yoki Word jadvalidan ikki ustunni nusxalab qo'yish ham mumkin.</span>
      </div>
      <div class="field">
        <label for="v-dir">Savollar yo'nalishi</label>
        <select id="v-dir"></select>
      </div>
      <div class="field">
        <span class="label">O'quvchi qanday javob beradi</span>
        <div class="segmented" role="group" aria-label="Javob shakli">
          <button type="button" data-format="short" aria-pressed="true">Tarjimani yozadi</button>
          <button type="button" data-format="choice" aria-pressed="false">Variantdan tanlaydi</button>
        </div>
      </div>
      <label class="check"><input type="checkbox" id="v-shuffle" checked> So'zlar tartibini aralashtirish</label>
      <label class="check"><input type="checkbox" id="v-study" checked> O'quvchi so'zlarni kartochkalarda yodlay olsin</label>
      <div id="v-status" class="vocab-status" aria-live="polite"></div>
      <div class="dialog-actions">
        <button type="button" class="btn btn-ghost" data-cancel>Bekor qilish</button>
        <button type="submit" class="btn">Savollarni yaratish</button>
      </div>
    </form>`,
    (dialog, close) => {
      const $ = (sel) => dialog.querySelector(sel);
      let format = "short";
      let parsed = { words: [], errors: [] };

      const updateDirections = () => {
        const l = languageLabel($("#v-left").value);
        const r = languageLabel($("#v-right").value);
        const current = $("#v-dir").value || "forward";
        render(
          $("#v-dir"),
          html`<option value="forward">${l} → ${r} (so'z ko'rsatiladi, tarjimasi so'raladi)</option>
            <option value="backward">${r} → ${l} (tarjima ko'rsatiladi, so'z so'raladi)</option>
            <option value="mixed">Aralash — ikkala tomonga</option>`
        );
        $("#v-dir").value = current;
      };
      const updateStatus = () => {
        parsed = parseVocabulary($("#v-words").value);
        const { words, errors } = parsed;
        const tooMany = words.length > room;
        render(
          $("#v-status"),
          html`${words.length
            ? html`<div class="${tooMany ? "text-danger" : "text-success"}">✓ ${words.length} ta so'z topildi${tooMany ? ` — ko'pi bilan ${room} ta qo'shish mumkin` : ""}</div>`
            : html`<div class="muted">So'zlarni kiriting</div>`}
          ${errors.length
            ? html`<div class="text-warning">⚠ ${errors.length} ta qator tushunilmadi (so'z va tarjima orasiga « - » qo'ying):
                ${errors.slice(0, 3).map((e) => html`<br>${e.line}-qator: «${e.text}»`)}${errors.length > 3 ? " …" : ""}</div>`
            : ""}`
        );
      };

      updateDirections();
      updateStatus();
      $("#v-left").addEventListener("change", updateDirections);
      $("#v-right").addEventListener("change", updateDirections);
      $("#v-words").addEventListener("input", updateStatus);
      dialog.querySelectorAll("[data-format]").forEach((b) =>
        b.addEventListener("click", () => {
          format = b.dataset.format;
          dialog.querySelectorAll("[data-format]").forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
        })
      );
      $("#vocab-form").addEventListener("submit", (e) => {
        e.preventDefault();
        if (!parsed.words.length) return $("#v-words").focus();
        if (parsed.words.length > room) return;
        if ($("#v-left").value === $("#v-right").value) {
          return render($("#v-status"), html`<div class="text-danger">So'zlar tili va tarjima tili har xil bo'lsin</div>`);
        }
        close({
          words: parsed.words,
          settings: {
            leftLang: $("#v-left").value,
            rightLang: $("#v-right").value,
            direction: $("#v-dir").value,
            format,
            order: $("#v-shuffle").checked ? "shuffle" : "keep",
            study: $("#v-study").checked,
          },
        });
      });
      setTimeout(() => $("#v-words").focus(), 30);
    },
    { className: "wide" }
  );
}

export async function editorView({ classId, assignmentId, vocab = false }) {
  const root = app();
  const state = {
    classId,
    assignmentId,
    title: "",
    description: "",
    dueDate: "",
    showAnswers: true,
    questions: [],
    vocabulary: null,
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
        questions: a.questions.map(toEditor),
        vocabulary: a.vocabulary,
        submissionCount: a.submissionCount,
        locked: a.submissionCount > 0,
      });
    } else {
      const cls = await api(`/classes/${classId}`);
      state.className = cls.name;
      state.questions = vocab ? [] : [blank("choice")];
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
    <h1>${assignmentId ? "Vazifani tahrirlash" : vocab ? "Yangi lug'at testi" : "Yangi vazifa"}</h1>
    <p class="muted">${state.className}</p>
    ${state.locked
      ? html`<div class="notice notice-warning">
          <strong>${state.submissionCount} ta o'quvchi bu vazifani topshirgan.</strong>
          <p class="small" style="margin:.3rem 0 0">Savollar soni va turini o'zgartirib bo'lmaydi. Javob kalitini yoki ballni o'zgartirsangiz, barcha ishlar avtomatik qayta tekshiriladi.</p>
        </div>`
      : ""}
    <form id="editor" class="form" novalidate>
      <div class="card form">
        <div class="field">
          <label for="title">Vazifa nomi</label>
          <input id="title" type="text" value="${state.title}" maxlength="200" placeholder="${vocab ? "Masalan: Unit 5 — lug'at" : "Masalan: Kasrlarni qo'shish — 12-dars"}" required>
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

      <div id="vocab-box"></div>

      <div class="section-head" style="margin:1rem 0 0">
        <h2>Savollar</h2>
        ${state.locked
          ? ""
          : html`<div class="btn-row">
              <button type="button" class="btn btn-ghost btn-sm" id="vocab-btn">📖 Lug'atdan test yasash</button>
              <button type="button" class="btn btn-ghost btn-sm" id="quick-key">⚡ Javoblar kalitini tez kiritish</button>
            </div>`}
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
  const vocabBox = root.querySelector("#vocab-box");

  const updateSummary = () => {
    const total = state.questions.reduce((s, q) => s + (Number(q.points) || 0), 0);
    summary.textContent = `${state.questions.length} ta savol · ${formatPoints(total)} ball`;
  };
  const renderQuestions = () => {
    render(
      list,
      state.questions.length
        ? state.questions.map((q, i) => questionCard(q, i, state.locked))
        : html`<div class="empty">Hali savol yo'q. Lug'atdan test yasang yoki savol qo'shing.</div>`
    );
    updateSummary();
  };
  const renderVocab = () => {
    const v = state.vocabulary;
    render(
      vocabBox,
      v
        ? html`<div class="card vocab-card">
            <div class="section-head" style="margin:0">
              <div>
                <strong>📖 Lug'at: ${v.words.length} ta so'z</strong>
                <span class="muted small">(${languageLabel(v.leftLang)} – ${languageLabel(v.rightLang)})</span>
              </div>
              <button type="button" class="btn btn-ghost btn-sm" id="vocab-remove">Ro'yxatni olib tashlash</button>
            </div>
            <label class="check" style="margin-top:.6rem"><input type="checkbox" id="vocab-study" ${v.study ? "checked" : ""}> O'quvchi so'zlarni kartochkalarda yodlay olsin (testdan oldin ham, keyin ham)</label>
          </div>`
        : ""
    );
    vocabBox.querySelector("#vocab-study")?.addEventListener("change", (e) => {
      state.vocabulary.study = e.target.checked;
      markDirty();
    });
    vocabBox.querySelector("#vocab-remove")?.addEventListener("click", () => {
      state.vocabulary = null;
      markDirty();
      renderVocab();
      toast("So'zlar ro'yxati olib tashlandi, savollar qoldi");
    });
  };
  const markDirty = () => {
    state.dirty = true;
  };
  const isOnlyBlank = () =>
    state.questions.length === 1 && !state.questions[0].text.trim() && state.questions[0].options.every((o) => !o.trim());
  const addGenerated = (generated) => {
    if (isOnlyBlank()) state.questions = [];
    state.questions.push(...generated.map(toEditor));
    markDirty();
    renderQuestions();
  };
  renderQuestions();
  renderVocab();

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
      state.questions.push(blank(b.dataset.add));
      markDirty();
      renderQuestions();
      list.querySelector(`[data-q="${state.questions.length - 1}"] textarea`)?.focus();
    })
  );

  const openVocab = async () => {
    const room = MAX_QUESTIONS - (isOnlyBlank() ? 0 : state.questions.length);
    const result = await vocabDialog({
      leftLang: state.vocabulary?.leftLang || "ingliz",
      rightLang: state.vocabulary?.rightLang || "o'zbek",
      room,
    });
    if (!result) return;
    const { words, settings } = result;
    addGenerated(buildVocabQuestions(words, settings));
    state.vocabulary = {
      leftLang: settings.leftLang,
      rightLang: settings.rightLang,
      study: settings.study,
      words: [...(state.vocabulary?.words || []), ...words],
    };
    renderVocab();
    if (!state.title.trim()) {
      state.title = `Lug'at: ${languageLabel(settings.leftLang)} – ${languageLabel(settings.rightLang)}`;
      root.querySelector("#title").value = state.title;
    }
    toast(`${words.length} ta so'zdan savollar yaratildi`);
  };
  root.querySelector("#vocab-btn")?.addEventListener("click", openVocab);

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
    const start = isOnlyBlank() ? 0 : state.questions.length;
    addGenerated(parsed.map((q, k) => ({ ...q, text: `${start + k + 1}-topshiriq`, points: 1 })));
    toast(`${parsed.length} ta savol qo'shildi`);
  });

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (!state.title.trim()) {
      root.querySelector("#title").focus();
      return toast("Vazifa nomini yozing", { error: true });
    }
    if (!state.questions.length) return toast("Kamida bitta savol qo'shing", { error: true });
    const body = {
      title: state.title,
      description: state.description,
      dueDate: state.dueDate ? new Date(state.dueDate).toISOString() : null,
      showAnswers: state.showAnswers,
      questions: state.questions.map(toPayload),
      vocabulary: state.vocabulary,
    };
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

  if (vocab && !assignmentId) openVocab();
}

