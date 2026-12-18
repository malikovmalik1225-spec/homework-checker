// Javoblarni tekshirish. Ma'lumotlar bazasiga bog'liq emas, shuning uchun alohida test qilinadi.

const APOSTROPHES = /[\u02BB\u02BC\u2018\u2019\u0060\u00B4]/g; // ʻ ʼ ‘ ’ ` ´ -> '

function normalizeText(value) {
  return String(value ?? "")
    .normalize("NFKC")
    .toLowerCase()
    .replace(APOSTROPHES, "'")
    .replace(/\s+/g, " ")
    .trim();
}

// "12", "-3,5", "0.25", "1/4" kabi javoblarni songa aylantiradi; son bo'lmasa null.
function toNumber(value) {
  const t = normalizeText(value).replace(/\s/g, "").replace(",", ".");
  if (/^[-+]?(\d+\.?\d*|\.\d+)$/.test(t)) return Number(t);
  const fraction = t.match(/^([-+]?\d+)\/(\d+)$/);
  if (fraction && Number(fraction[2]) !== 0) return Number(fraction[1]) / Number(fraction[2]);
  return null;
}

function isShortAnswerCorrect(given, acceptedAnswers) {
  const text = normalizeText(given);
  if (!text) return false;
  const givenNumber = toNumber(given);
  return acceptedAnswers.some((accepted) => {
    const acceptedNumber = toNumber(accepted);
    if (givenNumber !== null && acceptedNumber !== null) {
      return Math.abs(givenNumber - acceptedNumber) <= 1e-9 * Math.max(1, Math.abs(acceptedNumber));
    }
    return normalizeText(accepted) === text;
  });
}

function isAnswerCorrect(question, answer) {
  if (question.type === "choice") return answer === question.correctOption;
  if (question.type === "short") return isShortAnswerCorrect(answer, question.acceptedAnswers);
  return false;
}

// answers[i] savollar[i] ga mos keladi.
function gradeSubmission(questions, answers) {
  let score = 0;
  let maxScore = 0;
  const results = questions.map((question, i) => {
    const correct = isAnswerCorrect(question, answers[i]);
    const points = correct ? question.points : 0;
    score += points;
    maxScore += question.points;
    return { correct, points };
  });
  return { results, score, maxScore };
}

// O'zbekiston maktablaridagi 5 ballik baho (foiz bo'yicha).
function percentToMark(percent) {
  if (percent >= 86) return 5;
  if (percent >= 71) return 4;
  if (percent >= 56) return 3;
  return 2;
}

module.exports = { normalizeText, toNumber, isShortAnswerCorrect, gradeSubmission, percentToMark };
