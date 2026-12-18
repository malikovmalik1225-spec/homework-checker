// Lug'at kartochkalari: o'quvchi so'zlarni yodlaydi ("Bilaman" / "Bilmayman" — bilinmagan so'z yana chiqadi).
import { api, session } from "./api.js";
import { html, render, app, errorView } from "./ui.js";
import { languageLabel, shuffle } from "./generators.js";

const SPEECH_LANG = {
  ingliz: "en-US", rus: "ru-RU", nemis: "de-DE", fransuz: "fr-FR", arab: "ar-SA", turk: "tr-TR",
  koreys: "ko-KR", xitoy: "zh-CN", yapon: "ja-JP", ispan: "es-ES", qozoq: "kk-KZ", "o'zbek": "uz-UZ", tojik: "tg-TJ",
};

function findVoice(code) {
  const lang = SPEECH_LANG[code];
  if (!lang || !("speechSynthesis" in window)) return undefined;
  const voices = speechSynthesis.getVoices();
  // Ovozlar ro'yxati hali yuklanmagan bo'lsa, keng tarqalgan tillar uchun brauzerga ishonamiz.
  if (!voices.length) return ["ingliz", "rus", "nemis", "fransuz", "ispan", "turk"].includes(code) ? null : undefined;
  return voices.find((v) => v.lang.replace("_", "-").toLowerCase().startsWith(lang.slice(0, 2))) || undefined;
}

function speak(text, code) {
  const voice = findVoice(code);
  if (voice === undefined) return;
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.lang = SPEECH_LANG[code];
  if (voice) utterance.voice = voice;
  utterance.rate = 0.9;
  speechSynthesis.cancel();
  speechSynthesis.speak(utterance);
}

export async function studyView(assignmentId) {
  const root = app();
  let a;
  try {
    a = await api(`/assignments/${assignmentId}`);
  } catch (error) {
    return render(root, errorView(error));
  }
  const isTeacher = session.user?.role === "teacher";
  const back = isTeacher || !a.submission ? `#/assignment/${a.id}` : `#/submission/${a.submission.id}`;
  const vocab = a.vocabulary;
  if (!vocab?.words?.length) {
    return render(
      root,
      html`<a class="back-link" href="${back}">← ${a.title}</a>
        <div class="empty">Bu vazifada yodlash uchun so'zlar yo'q.</div>`
    );
  }
  if ("speechSynthesis" in window) speechSynthesis.getVoices();

  const words = vocab.words;
  const state = { reversed: false, deck: [], known: 0, flipped: false };
  const reset = () => {
    state.deck = shuffle(words.map((_, i) => i));
    state.known = 0;
    state.flipped = false;
  };
  reset();

  render(
    root,
    html`<a class="back-link" href="${back}">← ${a.title}</a>
    <div class="page-head">
      <div>
        <h1>So'zlarni yodlash</h1>
        <p class="muted">${a.title} · ${words.length} ta so'z</p>
      </div>
      <div class="segmented study-direction" role="group" aria-label="Yo'nalish">
        <button type="button" data-dir="0" aria-pressed="true">${languageLabel(vocab.leftLang)} → ${languageLabel(vocab.rightLang)}</button>
        <button type="button" data-dir="1" aria-pressed="false">${languageLabel(vocab.rightLang)} → ${languageLabel(vocab.leftLang)}</button>
      </div>
    </div>
    <div class="study-progress">
      <span id="study-count"></span>
      <div class="bar"><span id="study-bar"></span></div>
    </div>
    <div id="stage"></div>
    <details class="card" style="margin-top:1.5rem">
      <summary style="cursor:pointer;font-weight:600">Barcha so'zlar ro'yxati</summary>
      <div class="table-wrap" style="margin-top:.75rem;box-shadow:none">
        <table>
          <thead><tr><th>${languageLabel(vocab.leftLang)}</th><th>${languageLabel(vocab.rightLang)}</th></tr></thead>
          <tbody>${words.map((w) => html`<tr><td>${w.left.join(", ")}</td><td>${w.right.join(", ")}</td></tr>`)}</tbody>
        </table>
      </div>
    </details>`
  );

  const stage = root.querySelector("#stage");
  const sides = () =>
    state.reversed
      ? { front: "right", back: "left", frontLang: vocab.rightLang, backLang: vocab.leftLang }
      : { front: "left", back: "right", frontLang: vocab.leftLang, backLang: vocab.rightLang };

  const draw = () => {
    root.querySelector("#study-count").textContent = `Yodlandi: ${state.known} / ${words.length}`;
    root.querySelector("#study-bar").style.width = `${(state.known / words.length) * 100}%`;

    if (!state.deck.length) {
      const canTakeTest = !isTeacher && !a.submission && !a.closed;
      render(
        stage,
        html`<div class="card study-done">
          <div class="study-done-icon">🎉</div>
          <h2>Barakalla!</h2>
          <p class="muted">Barcha ${words.length} ta so'zni yodladingiz.</p>
          <div class="btn-row" style="justify-content:center">
            <button type="button" class="btn btn-ghost" data-restart>Qaytadan boshlash</button>
            ${canTakeTest ? html`<a class="btn" href="#/assignment/${a.id}">Testni boshlash</a>` : ""}
          </div>
        </div>`
      );
      stage.querySelector("[data-restart]").addEventListener("click", () => {
        reset();
        draw();
      });
      return;
    }

    const word = words[state.deck[0]];
    const s = sides();
    const frontText = word[s.front].join(", ");
    const canSpeakFront = findVoice(s.frontLang) !== undefined;
    render(
      stage,
      html`<div class="flashcard-wrap">
        <button type="button" class="flashcard ${state.flipped ? "is-flipped" : ""}" id="card" aria-live="polite">
          <span class="fc-lang">${languageLabel(s.frontLang)}</span>
          <span class="fc-word">${frontText}</span>
          ${state.flipped
            ? html`<span class="fc-divider"></span>
                <span class="fc-lang">${languageLabel(s.backLang)}</span>
                <span class="fc-translation">${word[s.back].join(", ")}</span>`
            : html`<span class="fc-hint">Tarjimasini ko'rish uchun bosing</span>`}
        </button>
        ${canSpeakFront ? html`<button type="button" class="btn btn-ghost btn-sm fc-speak" id="speak" aria-label="Talaffuzni eshitish">🔊 Eshitish</button>` : ""}
      </div>
      <div class="study-actions">
        <button type="button" class="btn btn-ghost" id="again">↺ Bilmayman</button>
        <button type="button" class="btn btn-success" id="know">✓ Bilaman</button>
      </div>
      <p class="muted small study-keys">Klaviatura: bo'sh joy — aylantirish, ← bilmayman, → bilaman</p>`
    );
    stage.querySelector("#card").addEventListener("click", flip);
    stage.querySelector("#speak")?.addEventListener("click", () => speak(frontText, s.frontLang));
    stage.querySelector("#again").addEventListener("click", again);
    stage.querySelector("#know").addEventListener("click", know);
  };

  function flip() {
    state.flipped = !state.flipped;
    draw();
  }
  function know() {
    state.deck.shift();
    state.known += 1;
    state.flipped = false;
    draw();
  }
  function again() {
    // Bilinmagan so'z 3 ta so'zdan keyin yana chiqadi.
    const current = state.deck.shift();
    state.deck.splice(Math.min(3, state.deck.length), 0, current);
    state.flipped = false;
    draw();
  }

  root.querySelectorAll("[data-dir]").forEach((b) =>
    b.addEventListener("click", () => {
      state.reversed = b.dataset.dir === "1";
      state.flipped = false;
      root.querySelectorAll("[data-dir]").forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
      draw();
    })
  );

  const onKey = (e) => {
    if (!document.body.contains(stage)) return document.removeEventListener("keydown", onKey);
    if (e.target.closest?.("input, textarea, select, dialog") || !state.deck.length) return;
    if (e.key === " " || e.key === "Enter") {
      if (e.target.closest?.("button, a")) return; // tugmaning o'zi bosiladi
      e.preventDefault();
      flip();
    } else if (e.key === "ArrowRight") know();
    else if (e.key === "ArrowLeft") again();
  };
  document.addEventListener("keydown", onKey);
  draw();
}
