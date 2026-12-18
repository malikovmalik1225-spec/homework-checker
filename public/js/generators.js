// Savollarni avtomatik yaratish: javoblar kaliti va lug'at. DOM ga bog'liq emas (testlanadi).

export const LETTERS = "ABCDEF";

export const LANGUAGES = [
  ["ingliz", "Ingliz"],
  ["o'zbek", "O'zbek"],
  ["rus", "Rus"],
  ["nemis", "Nemis"],
  ["fransuz", "Fransuz"],
  ["arab", "Arab"],
  ["turk", "Turk"],
  ["koreys", "Koreys"],
  ["xitoy", "Xitoy"],
  ["yapon", "Yapon"],
  ["ispan", "Ispan"],
  ["qozoq", "Qozoq"],
  ["tojik", "Tojik"],
];
export const languageLabel = (code) => LANGUAGES.find(([c]) => c === code)?.[1] || code;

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
        return { type: "choice", options: LETTERS.slice(0, count).split(""), correctOption: index, acceptedAnswers: [] };
      }
      return { type: "short", options: [], correctOption: null, acceptedAnswers: [answer] };
    });
}

// Bir qatordagi so'z va tarjimani ajratadi: "apple - olma", "apple — olma", "apple = olma", "apple: olma",
// Excel'dan nusxalangan "apple<TAB>olma" yoki oddiy "apple-olma".
function splitPair(line) {
  const match = line.match(/\t|\s+[-–—=:]\s+|[–—=:]/);
  let left;
  let right;
  if (match) {
    left = line.slice(0, match.index);
    right = line.slice(match.index + match[0].length);
  } else if ((line.match(/-/g) || []).length === 1) {
    [left, right] = line.split("-");
  } else {
    return null;
  }
  return [left.trim(), right.trim()];
}

// Bir nechta tarjima: "yugurmoq, chopmoq" yoki "yugurmoq / chopmoq".
const variantsOf = (text) =>
  text
    .split(/\s*[,;/]\s*/)
    .map((v) => v.trim())
    .filter(Boolean);

export function parseVocabulary(text) {
  const words = [];
  const errors = [];
  text.split(/\r?\n/).forEach((rawLine, index) => {
    const line = rawLine.trim().replace(/^\d+\s*[).]\s*/, "");
    if (!line) return;
    const pair = splitPair(line);
    const left = pair ? variantsOf(pair[0]) : [];
    const right = pair ? variantsOf(pair[1]) : [];
    if (!left.length || !right.length) errors.push({ line: index + 1, text: rawLine.trim() });
    else words.push({ left, right });
  });
  return { words, errors };
}

const norm = (s) => s.trim().toLowerCase();

export function shuffle(list, random = Math.random) {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/**
 * Lug'atdan savollar yaratadi.
 * direction: "forward" (chapdagi so'z -> tarjimasi), "backward" (tarjima -> so'z), "mixed"
 * format: "short" (tarjimani yozadi) yoki "choice" (variantlardan tanlaydi)
 */
export function buildVocabQuestions(words, { direction = "forward", format = "short", order = "shuffle", leftLang = "ingliz", rightLang = "o'zbek" } = {}, random = Math.random) {
  const list = order === "shuffle" ? shuffle(words, random) : [...words];
  return list.map((word) => {
    const dir = direction === "mixed" ? (random() < 0.5 ? "forward" : "backward") : direction;
    const shown = dir === "forward" ? word.left : word.right;
    const answers = dir === "forward" ? word.right : word.left;
    const target = dir === "forward" ? rightLang : leftLang;
    const prompt = `«${shown.join(", ")}»`;

    if (format === "choice") {
      const taken = new Set(answers.map(norm));
      const pool = [];
      for (const other of shuffle(words, random)) {
        const candidate = (dir === "forward" ? other.right : other.left)[0];
        if (!taken.has(norm(candidate))) {
          taken.add(norm(candidate));
          pool.push(candidate);
        }
        if (pool.length === 3) break;
      }
      if (pool.length > 0) {
        const options = shuffle([answers[0], ...pool], random);
        return {
          type: "choice",
          text: `${prompt} so'zining ${target} tilidagi tarjimasini tanlang`,
          options,
          correctOption: options.indexOf(answers[0]),
          acceptedAnswers: [],
          points: 1,
        };
      }
      // Variant yasashga boshqa so'z yo'q — yozma savolga aylanadi.
    }
    return {
      type: "short",
      text: `${prompt} so'zini ${target} tiliga tarjima qiling`,
      options: [],
      correctOption: null,
      acceptedAnswers: [...answers],
      points: 1,
    };
  });
}
