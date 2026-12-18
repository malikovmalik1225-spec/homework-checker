import { api, session } from "./api.js";
import {
  html, render, app, toast, confirmDialog, showError, errorView, withBusy, dueLabel, formatPoints, markPill, LETTERS,
} from "./ui.js";
import { navigate } from "./app.js";
import { installHint, bindInstallHint } from "./teacher.js";

function assignmentItem(a, { showClass = true } = {}) {
  const sub = a.submission;
  let status;
  if (sub) status = html`<div style="display:flex;align-items:center;gap:.5rem">${markPill(sub.mark)}<span class="meta">${sub.percent}%</span></div>`;
  else if (a.closed) status = html`<span class="badge badge-danger">Muddati o'tgan</span>`;
  else status = html`<span class="badge badge-warning">Bajarilmagan</span>`;
  const href = sub ? `#/submission/${sub.id}` : `#/assignment/${a.id}`;
  return html`<a class="list-item" href="${href}">
    <div>
      <div class="title">${a.title}</div>
      <div class="meta">${showClass && a.className ? `${a.className} · ` : ""}${a.questionCount} savol · ${dueLabel(a.dueDate, a.closed)}</div>
    </div>
    ${status}
  </a>`;
}

function joinCard() {
  return html`<form class="card" id="join-form" novalidate>
    <label for="join-code" style="font-weight:600">Sinfga qo'shilish</label>
    <p class="muted small" style="margin:.2rem 0 .6rem">O'qituvchingiz bergan 6 belgili kodni kiriting.</p>
    <div class="btn-row" style="flex-wrap:nowrap">
      <input id="join-code" type="text" maxlength="10" placeholder="Masalan: K7M2QX" autocapitalize="characters" autocomplete="off" spellcheck="false" class="code-input">
      <button type="submit" class="btn">Qo'shilish</button>
    </div>
  </form>`;
}

function bindJoin(root, onJoined) {
  const form = root.querySelector("#join-form");
  form?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const input = form.querySelector("#join-code");
    const code = input.value.trim();
    if (!code) return input.focus();
    try {
      const cls = await withBusy(form.querySelector("button"), () => api("/classes/join", { method: "POST", body: { code } }));
      toast(`«${cls.name}» sinfiga qo'shildingiz`);
      onJoined();
    } catch (error) {
      showError(error);
    }
  });
}

export async function homeView() {
  const root = app();
  let classes, assignments;
  try {
    [classes, assignments] = await Promise.all([api("/classes"), api("/assignments")]);
  } catch (error) {
    return render(root, errorView(error));
  }
  const firstName = (session.user?.fullName || "").split(" ")[0];
  const due = (a) => (a.dueDate ? new Date(a.dueDate).getTime() : Infinity);
  const pending = assignments.filter((a) => !a.submission && !a.closed).sort((a, b) => due(a) - due(b));
  const done = assignments
    .filter((a) => a.submission)
    .sort((a, b) => new Date(b.submission.submittedAt) - new Date(a.submission.submittedAt));
  const missed = assignments.filter((a) => !a.submission && a.closed);

  render(
    root,
    html`${installHint()}
    <div class="page-head">
      <div>
        <h1>Salom, ${firstName}!</h1>
        <p class="muted">${pending.length ? `Sizda ${pending.length} ta bajarilmagan vazifa bor.` : "Barcha vazifalar bajarilgan. Barakalla!"}</p>
      </div>
    </div>
    ${classes.length === 0
      ? html`${joinCard()}
          <div class="empty" style="margin-top:1rem">Hali hech qaysi sinfda emassiz. O'qituvchingizdan sinf kodini so'rang.</div>`
      : html`
        <section class="section" style="margin-top:0">
          <div class="section-head"><h2>Bajarilishi kerak</h2></div>
          ${pending.length ? html`<div class="list">${pending.map((a) => assignmentItem(a))}</div>` : html`<div class="empty">Yangi vazifa yo'q 🎉</div>`}
        </section>
        ${done.length
          ? html`<section class="section">
              <div class="section-head"><h2>Tekshirilgan</h2></div>
              <div class="list">${done.map((a) => assignmentItem(a))}</div>
            </section>`
          : ""}
        ${missed.length
          ? html`<section class="section">
              <div class="section-head"><h2>Muddati o'tgan</h2></div>
              <div class="list">${missed.map((a) => assignmentItem(a))}</div>
            </section>`
          : ""}
        <section class="section">
          <div class="section-head"><h2>Sinflarim</h2></div>
          <div class="list">
            ${classes.map(
              (c) => html`<a class="list-item" href="#/class/${c.id}">
                <div><div class="title">${c.name}</div><div class="meta">O'qituvchi: ${c.teacherName}</div></div>
                <span class="muted">›</span>
              </a>`
            )}
          </div>
          <div style="margin-top:1rem">${joinCard()}</div>
        </section>`}`
  );
  bindInstallHint(root);
  bindJoin(root, () => homeView());
}

export async function classView(classId) {
  const root = app();
  let cls, assignments;
  try {
    [cls, assignments] = await Promise.all([api(`/classes/${classId}`), api(`/assignments/class/${classId}`)]);
  } catch (error) {
    return render(root, errorView(error));
  }
  render(
    root,
    html`<a class="back-link" href="#/">← Bosh sahifa</a>
    <div class="page-head">
      <div>
        <h1>${cls.name}</h1>
        <p class="muted">O'qituvchi: ${cls.teacherName}</p>
      </div>
    </div>
    ${assignments.length
      ? html`<div class="list">${assignments.map((a) => assignmentItem(a, { showClass: false }))}</div>`
      : html`<div class="empty">Bu sinfda hali vazifa yo'q.</div>`}`
  );
}

// ---------- Vazifani bajarish ----------

const isLetterOnly = (options) => options.every((o, i) => o === LETTERS[i]);

function questionInput(q, i, value) {
  if (q.type === "choice") {
    const compact = isLetterOnly(q.options);
    return html`<div class="choices ${compact ? "compact" : ""}" role="radiogroup" aria-label="${i + 1}-savol javobi">
      ${q.options.map(
        (o, oi) => html`<label class="choice">
          <input type="radio" name="q${i}" value="${oi}" ${value === oi ? "checked" : ""}>
          <span class="letter">${LETTERS[oi]}</span>
          ${compact ? "" : html`<span class="choice-text">${o}</span>`}
        </label>`
      )}
    </div>`;
  }
  return html`<input type="text" name="q${i}" value="${value ?? ""}" maxlength="500" placeholder="Javobingizni yozing" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" aria-label="${i + 1}-savol javobi">`;
}

export async function takeView(assignmentId) {
  const root = app();
  let a;
  try {
    a = await api(`/assignments/${assignmentId}`);
  } catch (error) {
    return render(root, errorView(error));
  }
  if (a.submission) return navigate(`#/submission/${a.submission.id}`);

  const header = html`<a class="back-link" href="#/">← Bosh sahifa</a>
    <div class="page-head">
      <div>
        <h1>${a.title}</h1>
        <p class="muted">${a.className} · ${a.questions.length} savol · ${formatPoints(a.maxScore)} ball · ${dueLabel(a.dueDate, a.closed)}</p>
      </div>
    </div>
    ${a.description ? html`<div class="card pre-wrap" style="margin-bottom:1rem">${a.description}</div>` : ""}
    ${a.vocabulary
      ? html`<div class="notice notice-primary">
          <div>
            <strong>📖 ${a.vocabulary.words.length} ta so'z</strong>
            <div class="small">Testdan oldin so'zlarni kartochkalarda yodlab oling.</div>
          </div>
          <a class="btn btn-sm" href="#/assignment/${a.id}/study">Yodlash</a>
        </div>`
      : ""}`;

  if (a.closed) {
    return render(root, html`${header}<div class="empty">Bu vazifani topshirish muddati tugagan.</div>`);
  }

  // Javoblar qurilmada saqlanib turadi: ilova yopilib qolsa ham yo'qolmaydi.
  const draftKey = `hc_draft_${session.user?.id}_${a.id}`;
  let answers;
  try {
    answers = JSON.parse(localStorage.getItem(draftKey));
  } catch {
    answers = null;
  }
  if (!Array.isArray(answers) || answers.length !== a.questions.length) answers = a.questions.map(() => null);

  render(
    root,
    html`${header}
    <form id="take-form" novalidate>
      ${a.questions.map(
        (q, i) => html`<div class="question">
          <div class="question-text"><span class="qn">${i + 1}.</span><span class="pre-wrap">${q.text}</span> <span class="q-pts">· ${formatPoints(q.points)} ball</span></div>
          ${questionInput(q, i, answers[i])}
        </div>`
      )}
      <div class="sticky-actions">
        <div class="btn-row" style="justify-content:space-between">
          <span class="progress-line" id="progress"></span>
          <button type="submit" class="btn">Topshirish</button>
        </div>
      </div>
    </form>`
  );

  const form = root.querySelector("#take-form");
  const answeredCount = () => answers.filter((v) => v !== null && v !== "").length;
  const updateProgress = () => {
    root.querySelector("#progress").textContent = `${answeredCount()} / ${a.questions.length} ta javob berildi`;
  };
  updateProgress();

  const onChange = (e) => {
    const match = e.target.name?.match(/^q(\d+)$/);
    if (!match) return;
    const i = Number(match[1]);
    answers[i] = a.questions[i].type === "choice" ? Number(e.target.value) : e.target.value;
    localStorage.setItem(draftKey, JSON.stringify(answers));
    updateProgress();
  };
  form.addEventListener("input", onChange);
  form.addEventListener("change", onChange);

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const missing = a.questions.length - answeredCount();
    const ok = await confirmDialog({
      title: "Vazifani topshirasizmi?",
      message:
        (missing ? `${missing} ta savolga javob berilmagan — ular 0 ball bo'ladi.\n` : "") +
        "Topshirgandan keyin javoblarni o'zgartirib bo'lmaydi.",
      okText: "Topshirish",
    });
    if (!ok) return;
    try {
      const result = await withBusy(form.querySelector('[type="submit"]'), () =>
        api(`/assignments/${a.id}/submit`, { method: "POST", body: { answers } })
      );
      localStorage.removeItem(draftKey);
      toast(`Tekshirildi: ${result.percent}%, baho ${result.mark}`);
      navigate(`#/submission/${result.id}`);
    } catch (error) {
      showError(error);
      if (error.status === 409) navigate("#/");
    }
  });
}
