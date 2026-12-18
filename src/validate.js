const { badRequest } = require("./errors");

const MAX_QUESTIONS = 200;
const MAX_OPTIONS = 6;

const str = (value) => (typeof value === "string" ? value : value == null ? "" : String(value));

function requireText(value, message, maxLength) {
  const text = str(value).trim();
  if (!text) throw badRequest(message);
  if (text.length > maxLength) throw badRequest(`Matn juda uzun (ko'pi bilan ${maxLength} ta belgi)`);
  return text;
}

function parseQuestions(raw) {
  if (!Array.isArray(raw) || raw.length === 0) throw badRequest("Kamida bitta savol qo'shing");
  if (raw.length > MAX_QUESTIONS) throw badRequest(`Savollar ${MAX_QUESTIONS} tadan oshmasin`);

  return raw.map((q, i) => {
    const n = i + 1;
    const text = requireText(q?.text, `${n}-savol matnini yozing`, 4000);
    const points = Number(q?.points ?? 1);
    if (!Number.isFinite(points) || points <= 0 || points > 100) {
      throw badRequest(`${n}-savol balli 0 dan katta va 100 dan kichik bo'lsin`);
    }

    if (q.type === "choice") {
      const options = Array.isArray(q.options) ? q.options.map((o) => str(o).trim()) : [];
      if (options.length < 2 || options.length > MAX_OPTIONS) {
        throw badRequest(`${n}-savolda 2 tadan ${MAX_OPTIONS} tagacha variant bo'lsin`);
      }
      if (options.some((o) => !o)) throw badRequest(`${n}-savolda bo'sh variant bor`);
      if (options.some((o) => o.length > 1000)) throw badRequest(`${n}-savol varianti juda uzun`);
      const correctOption = Number(q.correctOption);
      if (!Number.isInteger(correctOption) || correctOption < 0 || correctOption >= options.length) {
        throw badRequest(`${n}-savolda to'g'ri javobni belgilang`);
      }
      return { type: "choice", text, options, correctOption, points };
    }

    if (q.type === "short") {
      const acceptedAnswers = (Array.isArray(q.acceptedAnswers) ? q.acceptedAnswers : [])
        .map((a) => str(a).trim())
        .filter(Boolean);
      if (acceptedAnswers.length === 0) throw badRequest(`${n}-savolning to'g'ri javobini yozing`);
      if (acceptedAnswers.some((a) => a.length > 500)) throw badRequest(`${n}-savol javobi juda uzun`);
      return { type: "short", text, acceptedAnswers, points };
    }

    throw badRequest(`${n}-savol turi noto'g'ri`);
  });
}

const MAX_VARIANTS = 10;

function parseVariants(raw, message) {
  const list = (Array.isArray(raw) ? raw : []).map((v) => str(v).trim()).filter(Boolean);
  if (list.length === 0 || list.length > MAX_VARIANTS) throw badRequest(message);
  if (list.some((v) => v.length > 200)) throw badRequest("Lug'atdagi so'z juda uzun");
  return list;
}

// Lug'at (so'zlar ro'yxati) — ixtiyoriy. Kartochkalarda yodlash uchun saqlanadi.
function parseVocabulary(raw) {
  if (raw == null) return null;
  const words = Array.isArray(raw.words) ? raw.words : [];
  if (words.length === 0) return null;
  if (words.length > MAX_QUESTIONS) throw badRequest(`Lug'atda ${MAX_QUESTIONS} tadan ko'p so'z bo'lmasin`);
  return {
    leftLang: str(raw.leftLang).trim().slice(0, 30),
    rightLang: str(raw.rightLang).trim().slice(0, 30),
    study: raw.study !== false,
    words: words.map((w, i) => ({
      left: parseVariants(w?.left, `Lug'atdagi ${i + 1}-so'z bo'sh`),
      right: parseVariants(w?.right, `Lug'atdagi ${i + 1}-so'z tarjimasi bo'sh`),
    })),
  };
}

function parsePassword(value) {
  const password = str(value);
  if (password.length < 6) throw badRequest("Parol kamida 6 ta belgidan iborat bo'lsin");
  if (password.length > 100) throw badRequest("Parol juda uzun");
  return password;
}

function parseAssignment(body) {
  const title = requireText(body?.title, "Vazifa nomini yozing", 200);
  const description = str(body?.description).trim().slice(0, 5000);
  let dueDate = null;
  if (body?.dueDate) {
    dueDate = new Date(body.dueDate);
    if (Number.isNaN(dueDate.getTime())) throw badRequest("Muddat sanasi noto'g'ri");
  }
  return {
    title,
    description,
    dueDate,
    showAnswers: body?.showAnswers !== false,
    questions: parseQuestions(body?.questions),
    vocabulary: parseVocabulary(body?.vocabulary),
  };
}

// O'quvchi javoblarini savollar turiga moslab tozalaydi.
function parseAnswers(raw, questions) {
  if (!Array.isArray(raw) || raw.length !== questions.length) {
    throw badRequest("Javoblar soni savollar soniga mos emas");
  }
  return questions.map((q, i) => {
    const value = raw[i];
    if (q.type === "choice") {
      const index = Number(value);
      return value !== null && value !== "" && Number.isInteger(index) && index >= 0 && index < q.options.length
        ? index
        : null;
    }
    return str(value).trim().slice(0, 500);
  });
}

// Savollar tuzilishi (soni, turi, variantlar soni) o'zgarganmi — topshirilgan javoblar mos kelmay qolmasligi uchun.
function sameStructure(oldQuestions, newQuestions) {
  return (
    oldQuestions.length === newQuestions.length &&
    oldQuestions.every(
      (q, i) =>
        q.type === newQuestions[i].type &&
        (q.type !== "choice" || q.options.length === newQuestions[i].options.length)
    )
  );
}

module.exports = {
  str,
  requireText,
  parseQuestions,
  parseVocabulary,
  parsePassword,
  parseAssignment,
  parseAnswers,
  sameStructure,
};
