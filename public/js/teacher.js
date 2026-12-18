import { api } from "./api.js";
import {
  html, render, app, toast, confirmDialog, promptDialog, alertDialog, showError, errorView,
  formatDate, dueLabel, formatPoints, markPill, LETTERS,
} from "./ui.js";
import { navigate, isIOS, isStandalone } from "./app.js";

export function installHint() {
  if (!isIOS() || isStandalone() || localStorage.getItem("hc_ios_hint") === "off") return "";
  return html`<div class="card" id="ios-hint" style="margin-bottom:1rem">
    <strong>📲 Ilovani telefonga o'rnating</strong>
    <p class="muted small" style="margin:.35rem 0 .6rem">Safari'da pastdagi «Ulashish» tugmasini bosing, so'ng «Ekranga qo'shish» (Add to Home Screen) ni tanlang.</p>
    <button type="button" class="btn btn-ghost btn-sm" data-hide-hint>Tushunarli</button>
  </div>`;
}

export function bindInstallHint(root) {
  root.querySelector("[data-hide-hint]")?.addEventListener("click", () => {
    localStorage.setItem("hc_ios_hint", "off");
    root.querySelector("#ios-hint")?.remove();
  });
}

// ---------- Bosh sahifa: sinflar ----------

export async function homeView() {
  const root = app();
  let classes;
  try {
    classes = await api("/classes");
  } catch (error) {
    return render(root, errorView(error));
  }

  render(
    root,
    html`${installHint()}
    <div class="page-head">
      <div>
        <h1>Sinflarim</h1>
        <p class="muted">Sinf yarating, kodini o'quvchilarga bering va vazifa qo'shing.</p>
      </div>
      <button type="button" class="btn" id="new-class">+ Yangi sinf</button>
    </div>
    ${classes.length
      ? html`<div class="list">
          ${classes.map(
            (c) => html`<a class="list-item" href="#/class/${c.id}">
              <div>
                <div class="title">${c.name}</div>
                <div class="meta">${c.studentCount} o'quvchi · ${c.assignmentCount} vazifa</div>
              </div>
              <span class="badge badge-primary" title="Sinf kodi">${c.code}</span>
            </a>`
          )}
        </div>`
      : html`<div class="empty">
          <h2>Hali sinf yo'q</h2>
          <p>Qanday ishlaydi:</p>
          <p>1. Sinf yarating → 2. Sinf kodini o'quvchilarga bering → 3. Vazifa qo'shing.<br>
          O'quvchilar topshirgan zahoti ilova tekshirib, baho qo'yadi.</p>
          <button type="button" class="btn" data-new-class>Birinchi sinfni yaratish</button>
        </div>`}`
  );
  bindInstallHint(root);

  const create = async () => {
    const name = await promptDialog({
      title: "Yangi sinf",
      label: "Sinf nomi",
      placeholder: "Masalan: 7-A matematika",
      okText: "Yaratish",
    });
    if (!name) return;
    try {
      const cls = await api("/classes", { method: "POST", body: { name } });
      toast("Sinf yaratildi");
      navigate(`#/class/${cls.id}`);
    } catch (error) {
      showError(error);
    }
  };
  root.querySelector("#new-class").addEventListener("click", create);
  root.querySelector("[data-new-class]")?.addEventListener("click", create);
}

// ---------- Sinf sahifasi ----------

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
    html`<a class="back-link" href="#/">← Sinflar</a>
    <div class="page-head">
      <div>
        <h1>${cls.name}</h1>
        <p class="muted">${cls.students.length} o'quvchi · ${assignments.length} vazifa</p>
      </div>
      <div class="btn-row">
        <a class="btn" href="#/class/${cls.id}/new">+ Yangi vazifa</a>
        <a class="btn btn-ghost" href="#/class/${cls.id}/new-vocab">📖 Lug'at testi</a>
        <button type="button" class="btn btn-ghost" id="rename">Nomini o'zgartirish</button>
        <button type="button" class="btn btn-danger" id="delete">O'chirish</button>
      </div>
    </div>

    <div class="card">
      <div class="section-head" style="margin-bottom:.25rem">
        <div>
          <div class="muted small">Sinf kodi</div>
          <div class="class-code">${cls.code}</div>
        </div>
        <button type="button" class="btn btn-ghost btn-sm" id="copy-code">Kodni nusxalash</button>
      </div>
      <p class="muted small" style="margin:0">O'quvchilar ro'yxatdan o'tayotganda yoki kirgandan keyin shu kodni kiritib sinfga qo'shiladi.</p>
    </div>

    <section class="section">
      <div class="section-head"><h2>Vazifalar</h2></div>
      ${assignments.length
        ? html`<div class="list">
            ${assignments.map(
              (a) => html`<a class="list-item" href="#/assignment/${a.id}">
                <div>
                  <div class="title">${a.title}</div>
                  <div class="meta">${a.questionCount} savol · ${dueLabel(a.dueDate, a.closed)}</div>
                </div>
                <div style="text-align:right">
                  <div class="badge ${a.submittedCount === a.studentCount && a.studentCount > 0 ? "badge-success" : ""}">${a.submittedCount}/${a.studentCount} topshirdi</div>
                  ${a.averagePercent != null ? html`<div class="meta">o'rtacha ${a.averagePercent}%</div>` : ""}
                </div>
              </a>`
            )}
          </div>`
        : html`<div class="empty">
            <p>Hali vazifa yo'q.</p>
            <a class="btn" href="#/class/${cls.id}/new">Birinchi vazifani qo'shish</a>
          </div>`}
    </section>

    <section class="section">
      <div class="section-head"><h2>O'quvchilar (${cls.students.length})</h2></div>
      ${cls.students.length
        ? html`<div class="list">
            ${cls.students.map(
              (s) => html`<div class="list-item">
                <div>
                  <div class="title">${s.fullName}</div>
                  <div class="meta">@${s.username}</div>
                </div>
                <div class="btn-row" style="flex-wrap:nowrap">
                  <button type="button" class="btn btn-ghost btn-sm" data-reset="${s.id}" data-name="${s.fullName}">Parolni tiklash</button>
                  <button type="button" class="btn btn-danger btn-sm" data-remove="${s.id}" data-name="${s.fullName}">Chiqarish</button>
                </div>
              </div>`
            )}
          </div>`
        : html`<div class="empty">Hali o'quvchi yo'q. Sinf kodini o'quvchilarga yuboring.</div>`}
    </section>`
  );

  root.querySelector("#copy-code").addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(cls.code);
      toast("Kod nusxalandi");
    } catch {
      toast(`Sinf kodi: ${cls.code}`);
    }
  });

  root.querySelector("#rename").addEventListener("click", async () => {
    const name = await promptDialog({ title: "Sinf nomi", label: "Yangi nom", value: cls.name });
    if (!name || name === cls.name) return;
    try {
      await api(`/classes/${cls.id}`, { method: "PATCH", body: { name } });
      toast("Saqlandi");
      classView(classId);
    } catch (error) {
      showError(error);
    }
  });

  root.querySelector("#delete").addEventListener("click", async () => {
    const ok = await confirmDialog({
      title: "Sinfni o'chirasizmi?",
      message: `«${cls.name}» sinfi, undagi barcha vazifalar va natijalar butunlay o'chadi.`,
      okText: "O'chirish",
      danger: true,
    });
    if (!ok) return;
    try {
      await api(`/classes/${cls.id}`, { method: "DELETE" });
      toast("Sinf o'chirildi");
      navigate("#/");
    } catch (error) {
      showError(error);
    }
  });

  root.querySelectorAll("[data-reset]").forEach((btn) =>
    btn.addEventListener("click", async () => {
      const ok = await confirmDialog({
        title: "Parolni tiklaysizmi?",
        message: `${btn.dataset.name} uchun yangi parol yaratiladi. Eski parol va barcha qurilmalardagi kirishlar bekor bo'ladi.`,
        okText: "Yangi parol yaratish",
      });
      if (!ok) return;
      try {
        const { username, password } = await api(`/classes/${cls.id}/students/${btn.dataset.reset}/reset-password`, { method: "POST" });
        await alertDialog({
          title: "Yangi parol tayyor",
          body: html`<p class="muted">Buni o'quvchiga ayting. Kirgandan keyin u parolni o'zgartirishi mumkin (yuqoridagi ismini bosib).</p>
            <div class="credentials">
              <div><span class="muted small">Login</span><strong>${username}</strong></div>
              <div><span class="muted small">Parol</span><strong class="mono">${password}</strong></div>
            </div>`,
        });
      } catch (error) {
        showError(error);
      }
    })
  );

  root.querySelectorAll("[data-remove]").forEach((btn) =>
    btn.addEventListener("click", async () => {
      const ok = await confirmDialog({
        title: "O'quvchini sinfdan chiqarasizmi?",
        message: `${btn.dataset.name} sinfdan chiqariladi. U kod orqali qayta qo'shilishi mumkin.`,
        okText: "Chiqarish",
        danger: true,
      });
      if (!ok) return;
      try {
        await api(`/classes/${cls.id}/students/${btn.dataset.remove}`, { method: "DELETE" });
        toast("O'quvchi chiqarildi");
        classView(classId);
      } catch (error) {
        showError(error);
      }
    })
  );
}

// ---------- Vazifa natijalari ----------

function correctAnswerText(q) {
  if (q.type === "choice") {
    const letter = LETTERS[q.correctOption];
    const text = q.options[q.correctOption];
    return text === letter ? letter : `${letter}) ${text}`;
  }
  return q.acceptedAnswers.join(" yoki ");
}

function csvCell(value) {
  const s = String(value ?? "");
  return /[";\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

function downloadCsv(data) {
  const header = ["O'quvchi", "Login", "Ball", "Maksimal ball", "Foiz", "Baho", "Topshirilgan vaqt"];
  const lines = data.rows.map((r) => [
    r.student.fullName,
    r.student.username,
    r.submission ? formatPoints(r.submission.score) : "",
    r.submission ? formatPoints(r.submission.maxScore) : "",
    r.submission ? `${r.submission.percent}%` : "topshirmagan",
    r.submission?.mark ?? "",
    r.submission ? formatDate(r.submission.submittedAt) : "",
  ]);
  // Excel o'zbekcha harflarni to'g'ri ko'rsatishi uchun BOM va ; ajratuvchi.
  const csv = "\uFEFF" + [header, ...lines].map((row) => row.map(csvCell).join(";")).join("\r\n");
  const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = `${data.assignment.title.replace(/[\\/:*?"<>|]+/g, "_")} - natijalar.csv`;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function resultsView(assignmentId) {
  const root = app();
  let data;
  try {
    data = await api(`/assignments/${assignmentId}/results`);
  } catch (error) {
    return render(root, errorView(error));
  }
  const { assignment: a, rows, questionStats } = data;
  const done = rows.filter((r) => r.submission);
  const average = done.length ? Math.round(done.reduce((s, r) => s + r.submission.percent, 0) / done.length) : null;
  const best = done.length ? Math.max(...done.map((r) => r.submission.percent)) : null;

  render(
    root,
    html`<a class="back-link" href="#/class/${a.classId}">← ${a.className}</a>
    <div class="page-head">
      <div>
        <h1>${a.title}</h1>
        <p class="muted">${a.questions.length} savol · ${formatPoints(a.maxScore)} ball · ${dueLabel(a.dueDate, a.dueDate && new Date(a.dueDate) < new Date())}</p>
      </div>
      <div class="btn-row">
        <a class="btn btn-ghost" href="#/assignment/${a.id}/edit">Tahrirlash</a>
        ${a.vocabulary ? html`<a class="btn btn-ghost" href="#/assignment/${a.id}/study">📖 Kartochkalar</a>` : ""}
        <button type="button" class="btn btn-ghost" id="csv" ${done.length ? "" : "disabled"}>Excel (CSV)</button>
        <button type="button" class="btn btn-danger" id="delete">O'chirish</button>
      </div>
    </div>
    ${a.description ? html`<div class="card pre-wrap" style="margin-bottom:1rem">${a.description}</div>` : ""}

    <div class="stats">
      <div class="stat"><div class="label">Topshirdi</div><div class="value">${done.length}/${rows.length}</div></div>
      <div class="stat"><div class="label">O'rtacha natija</div><div class="value">${average != null ? `${average}%` : "—"}</div></div>
      <div class="stat"><div class="label">Eng yuqori</div><div class="value">${best != null ? `${best}%` : "—"}</div></div>
    </div>

    <section class="section">
      <h2>O'quvchilar natijalari</h2>
      ${rows.length
        ? html`<div class="table-wrap"><table>
            <thead><tr><th>O'quvchi</th><th class="num">Ball</th><th class="num">Foiz</th><th>Baho</th><th>Topshirgan vaqti</th></tr></thead>
            <tbody>
              ${rows.map((r) =>
                r.submission
                  ? html`<tr>
                      <td><a href="#/submission/${r.submission.id}">${r.student.fullName}</a></td>
                      <td class="num">${formatPoints(r.submission.score)} / ${formatPoints(r.submission.maxScore)}</td>
                      <td class="num">${r.submission.percent}%</td>
                      <td>${markPill(r.submission.mark)}</td>
                      <td class="muted">${formatDate(r.submission.submittedAt)}</td>
                    </tr>`
                  : html`<tr>
                      <td>${r.student.fullName}</td>
                      <td class="num muted">—</td><td class="num muted">—</td>
                      <td colspan="2"><span class="badge">Topshirmagan</span></td>
                    </tr>`
              )}
            </tbody>
          </table></div>`
        : html`<div class="empty">Sinfda hali o'quvchi yo'q.</div>`}
    </section>

    <section class="section">
      <h2>Savollar bo'yicha</h2>
      <p class="muted small">Har bir savolga necha foiz o'quvchi to'g'ri javob bergani. Past foizli savollar — sinfda qayta tushuntirish kerak bo'lgan mavzular.</p>
      <div class="card">
        ${a.questions.map((q, i) => {
          const s = questionStats[i];
          const pct = s.total ? Math.round((s.correctCount / s.total) * 100) : null;
          return html`<div class="qstat">
            <span class="muted">${i + 1}-savol</span>
            <div class="bar"><span style="width:${pct ?? 0}%;${pct != null && pct < 50 ? "background:var(--danger)" : ""}"></span></div>
            <span class="pct ${pct != null && pct < 50 ? "low" : ""}">${pct != null ? `${pct}%` : "—"}</span>
          </div>`;
        })}
      </div>
      <details class="card" style="margin-top:1rem">
        <summary style="cursor:pointer;font-weight:600">Savollar va javoblar kaliti</summary>
        <ol style="margin:.75rem 0 0;padding-left:1.3rem">
          ${a.questions.map(
            (q) => html`<li style="margin-bottom:.5rem">
              <div class="pre-wrap">${q.text}</div>
              <div class="small"><span class="muted">To'g'ri javob:</span> <strong>${correctAnswerText(q)}</strong> · ${formatPoints(q.points)} ball</div>
            </li>`
          )}
        </ol>
      </details>
    </section>`
  );

  root.querySelector("#csv").addEventListener("click", () => downloadCsv(data));
  root.querySelector("#delete").addEventListener("click", async () => {
    const ok = await confirmDialog({
      title: "Vazifani o'chirasizmi?",
      message: "Vazifa va o'quvchilarning barcha natijalari butunlay o'chadi.",
      okText: "O'chirish",
      danger: true,
    });
    if (!ok) return;
    try {
      await api(`/assignments/${a.id}`, { method: "DELETE" });
      toast("Vazifa o'chirildi");
      navigate(`#/class/${a.classId}`);
    } catch (error) {
      showError(error);
    }
  });
}

export { correctAnswerText };
