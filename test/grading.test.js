const test = require("node:test");
const assert = require("node:assert/strict");
const { normalizeText, toNumber, isShortAnswerCorrect, gradeSubmission, percentToMark } = require("../src/grading");
const { parseQuestions, parseAnswers, sameStructure } = require("../src/validate");

test("matn solishtirishda katta-kichik harf, bo'sh joy va apostrof farq qilmaydi", () => {
  assert.equal(normalizeText("  Toshkent   SHAHRI "), "toshkent shahri");
  assert.equal(normalizeText("Oʻzbekiston"), normalizeText("O'zbekiston"));
  assert.equal(normalizeText("g‘alaba"), "g'alaba");
  assert.ok(isShortAnswerCorrect("o`zbekiston", ["Oʻzbekiston"]));
});

test("sonlar qiymati bo'yicha solishtiriladi", () => {
  assert.equal(toNumber("3,5"), 3.5);
  assert.equal(toNumber("1/4"), 0.25);
  assert.equal(toNumber("-12"), -12);
  assert.equal(toNumber("12 ta"), null);
  assert.equal(toNumber("1/0"), null);
  assert.ok(isShortAnswerCorrect("0,5", ["1/2"]));
  assert.ok(isShortAnswerCorrect("96.0", ["96"]));
  assert.ok(isShortAnswerCorrect(" 1 000 ", ["1000"]));
  assert.ok(!isShortAnswerCorrect("95", ["96"]));
  assert.ok(isShortAnswerCorrect("0.1", [String(0.1 + 0.2 - 0.2)]));
});

test("bo'sh javob hech qachon to'g'ri emas, bir nechta to'g'ri variant qabul qilinadi", () => {
  assert.ok(!isShortAnswerCorrect("", ["0"]));
  assert.ok(!isShortAnswerCorrect("   ", [""]));
  assert.ok(isShortAnswerCorrect("ikki", ["2", "ikki"]));
});

test("ballar hisoblanadi", () => {
  const questions = [
    { type: "choice", options: ["a", "b", "c"], correctOption: 1, points: 2 },
    { type: "short", acceptedAnswers: ["24"], points: 1 },
    { type: "choice", options: ["a", "b"], correctOption: 0, points: 1 },
  ];
  const r = gradeSubmission(questions, [1, "24", null]);
  assert.deepEqual(r.results, [
    { correct: true, points: 2 },
    { correct: true, points: 1 },
    { correct: false, points: 0 },
  ]);
  assert.equal(r.score, 3);
  assert.equal(r.maxScore, 4);
});

test("foizdan 5 ballik baho", () => {
  assert.equal(percentToMark(100), 5);
  assert.equal(percentToMark(86), 5);
  assert.equal(percentToMark(85), 4);
  assert.equal(percentToMark(71), 4);
  assert.equal(percentToMark(56), 3);
  assert.equal(percentToMark(55), 2);
  assert.equal(percentToMark(0), 2);
});

test("savollar tekshiriladi va tozalanadi", () => {
  const q = parseQuestions([
    { type: "choice", text: " 2+2? ", options: ["3", " 4 "], correctOption: 1 },
    { type: "short", text: "Poytaxt?", acceptedAnswers: ["Toshkent", " ", "Tashkent"], points: 2 },
  ]);
  assert.deepEqual(q[0], { type: "choice", text: "2+2?", options: ["3", "4"], correctOption: 1, points: 1 });
  assert.deepEqual(q[1].acceptedAnswers, ["Toshkent", "Tashkent"]);
  assert.throws(() => parseQuestions([]), /Kamida bitta savol/);
  assert.throws(() => parseQuestions([{ type: "choice", text: "x", options: ["a", "b"] }]), /to'g'ri javobni belgilang/);
  assert.throws(() => parseQuestions([{ type: "choice", text: "x", options: ["a", ""], correctOption: 0 }]), /bo'sh variant/);
  assert.throws(() => parseQuestions([{ type: "short", text: "x", acceptedAnswers: [] }]), /to'g'ri javobini/);
  assert.throws(() => parseQuestions([{ type: "short", text: "", acceptedAnswers: ["1"] }]), /matnini/);
  assert.throws(() => parseQuestions([{ type: "essay", text: "x" }]), /turi noto'g'ri/);
  assert.throws(() => parseQuestions([{ type: "short", text: "x", acceptedAnswers: ["1"], points: 0 }]), /balli/);
});

test("o'quvchi javoblari savol turiga moslanadi", () => {
  const questions = [
    { type: "choice", options: ["a", "b"] },
    { type: "short" },
    { type: "choice", options: ["a", "b"] },
  ];
  assert.deepEqual(parseAnswers([1, 42, 7], questions), [1, "42", null]);
  assert.deepEqual(parseAnswers(["0", null, ""], questions), [0, "", null]);
  assert.throws(() => parseAnswers([1], questions), /Javoblar soni/);
});

test("savollar tuzilishi o'zgarganini aniqlaydi", () => {
  const a = [{ type: "choice", options: ["a", "b"] }, { type: "short" }];
  assert.ok(sameStructure(a, [{ type: "choice", options: ["x", "y"] }, { type: "short" }]));
  assert.ok(!sameStructure(a, [{ type: "choice", options: ["x", "y", "z"] }, { type: "short" }]));
  assert.ok(!sameStructure(a, [{ type: "short" }, { type: "short" }]));
  assert.ok(!sameStructure(a, [a[0]]));
});
