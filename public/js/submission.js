import { api, session } from "./api.js";
import { html, render, app, toast, confirmDialog, showError, errorView, formatDate, formatPoints, LETTERS } from "./ui.js";
import { navigate } from "./app.js";

function choiceText(options, index) {
  if (index === null || index === undefined) return null;
  const letter = LETTERS[index];
  const text = options[index];
  return text === letter ? letter : `${letter}) ${text}`;
}

const MARK_WORDS = { 5: "A'lo", 4: "Yaxshi", 3: "Qoniqarli", 2: "Qoniqarsiz" };

export async function submissionView(submissionId) {
  const root = app();
  let s;
  try {
    s = await api(`/submissions/${submissionId}`);
  } catch (error) {
    return render(root, errorView(error));
  }
  const isTeacher = session.user?.role === "teacher";
  const correctCount = s.items.filter((it) => it.correct).length;
  const back = isTeacher
    ? html`<a class="back-link" href="#/assignment/${s.assignment.id}">← ${s.assignment.title}</a>`
    : html`<a class="back-link" href="#/">← Bosh sahifa</a>`;

  render(
    root,
    html`${back}
    <div class="page-head">
      <div>
        <h1>${isTeacher ? s.student?.fullName || "O'quvchi" : "Natijangiz"}</h1>
        <p class="muted">${s.assignment.title} · ${s.assignment.className}</p>
      </div>
      <div class="btn-row">
        ${s.hasStudy ? html`<a class="btn btn-ghost" href="#/assignment/${s.assignment.id}/study">📖 So'zlarni takrorlash</a>` : ""}
        ${isTeacher ? html`<button type="button" class="btn btn-ghost" id="allow-retry">Qayta topshirishga ruxsat</button>` : ""}
      </div>
    </div>

    <div class="card score-hero">
      <div class="mark-circle mark-${s.mark}" aria-label="Baho ${s.mark}">${s.mark}</div>
      <div>
        <div style="font-size:1.35rem;font-weight:700">${MARK_WORDS[s.mark]} · ${s.percent}%</div>
        <div class="muted">${formatPoints(s.score)} / ${formatPoints(s.maxScore)} ball · ${correctCount} / ${s.items.length} ta to'g'ri</div>
        <div class="muted small">Topshirilgan: ${formatDate(s.submittedAt)}</div>
      </div>
    </div>
    ${s.showCorrect ? "" : html`<p class="muted small" style="margin-top:.75rem">O'qituvchi to'g'ri javoblarni ko'rsatishni o'chirib qo'ygan.</p>`}

    <section class="section">
      <h2>Javoblar</h2>
      ${s.items.map((it, i) => {
        const given = it.type === "choice" ? choiceText(it.options, it.answer) : it.answer || null;
        const correct =
          it.type === "choice" ? choiceText(it.options, it.correctOption) : it.acceptedAnswers?.join(" yoki ");
        return html`<div class="question result-item ${it.correct ? "is-correct" : "is-wrong"}">
          <div class="q-head" style="margin-bottom:.4rem">
            <span class="q-num">${i + 1}-savol</span>
            ${it.correct
              ? html`<span class="badge badge-success">✓ To'g'ri · +${formatPoints(it.earned)}</span>`
              : html`<span class="badge badge-danger">✗ ${given === null ? "Javob berilmagan" : "Noto'g'ri"} · 0 / ${formatPoints(it.points)}</span>`}
          </div>
          <div class="question-text pre-wrap" style="margin-bottom:.5rem">${it.text}</div>
          <div class="answer-line"><span class="k">${isTeacher ? "O'quvchi javobi:" : "Sizning javobingiz:"}</span> <strong>${given ?? "—"}</strong></div>
          ${!it.correct && s.showCorrect && correct
            ? html`<div class="answer-line"><span class="k">To'g'ri javob:</span> <strong style="color:var(--success)">${correct}</strong></div>`
            : ""}
        </div>`;
      })}
    </section>`
  );

  root.querySelector("#allow-retry")?.addEventListener("click", async () => {
    const ok = await confirmDialog({
      title: "Qayta topshirishga ruxsat berasizmi?",
      message: `${s.student?.fullName || "O'quvchi"}ning bu ishi va natijasi o'chiriladi, u vazifani qaytadan bajara oladi.`,
      okText: "Ruxsat berish",
      danger: true,
    });
    if (!ok) return;
    try {
      await api(`/submissions/${s.id}`, { method: "DELETE" });
      toast("O'quvchi vazifani qayta topshira oladi");
      navigate(`#/assignment/${s.assignment.id}`);
    } catch (error) {
      showError(error);
    }
  });
}
