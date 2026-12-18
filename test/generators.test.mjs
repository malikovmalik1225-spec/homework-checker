import test from "node:test";
import assert from "node:assert/strict";
import { parseQuickKey, parseVocabulary, buildVocabQuestions } from "../public/js/generators.js";

// Takrorlanadigan "tasodif" — testlar har safar bir xil natija bersin.
function seeded(seed = 7) {
  return () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
}

test("javoblar kaliti: harflar test, qolganlari qisqa javob", () => {
  const q = parseQuickKey("A c 24 Toshkent");
  assert.deepEqual(q.map((x) => x.type), ["choice", "choice", "short", "short"]);
  assert.equal(q[1].correctOption, 2);
  assert.deepEqual(q[2].acceptedAnswers, ["24"]);
  const lines = parseQuickKey("1-A\n2) 3,5\n3. Amir Temur\n4) E");
  assert.deepEqual(lines[1].acceptedAnswers, ["3,5"]);
  assert.deepEqual(lines[2].acceptedAnswers, ["Amir Temur"]);
  assert.equal(lines[3].options.length, 5);
  assert.deepEqual(parseQuickKey("3.5")[0].acceptedAnswers, ["3.5"]);
});

test("lug'at: turli ajratuvchilar, raqamlash va bir nechta tarjima", () => {
  const { words, errors } = parseVocabulary(
    [
      "apple - olma",
      "book — kitob",
      "1. to run - yugurmoq, chopmoq",
      "well-known - mashhur",
      "car\tmashina / avtomobil",
      "house=uy",
      "dog-it",
      "",
      "faqat so'z",
      "bad - ",
    ].join("\n")
  );
  assert.deepEqual(words, [
    { left: ["apple"], right: ["olma"] },
    { left: ["book"], right: ["kitob"] },
    { left: ["to run"], right: ["yugurmoq", "chopmoq"] },
    { left: ["well-known"], right: ["mashhur"] },
    { left: ["car"], right: ["mashina", "avtomobil"] },
    { left: ["house"], right: ["uy"] },
    { left: ["dog"], right: ["it"] },
  ]);
  assert.deepEqual(errors.map((e) => e.line), [9, 10]);
});

test("lug'at: yozma savollar barcha tarjimalarni qabul qiladi", () => {
  const { words } = parseVocabulary("to run - yugurmoq, chopmoq\nbook - kitob");
  const q = buildVocabQuestions(words, { order: "keep", leftLang: "ingliz", rightLang: "o'zbek" });
  assert.equal(q[0].type, "short");
  assert.equal(q[0].text, "«to run» so'zini o'zbek tiliga tarjima qiling");
  assert.deepEqual(q[0].acceptedAnswers, ["yugurmoq", "chopmoq"]);
  const back = buildVocabQuestions(words, { order: "keep", direction: "backward" });
  assert.equal(back[0].text, "«yugurmoq, chopmoq» so'zini ingliz tiliga tarjima qiling");
  assert.deepEqual(back[0].acceptedAnswers, ["to run"]);
});

test("lug'at: test variantlari takrorlanmaydi va to'g'ri javob belgilanadi", () => {
  const { words } = parseVocabulary("apple - olma\nbook - kitob\ncar - mashina\nhouse - uy\ndog - it\ncat - mushuk\nfruit - olma");
  const random = seeded();
  const qs = buildVocabQuestions(words, { format: "choice" }, random);
  assert.equal(qs.length, words.length);
  for (const q of qs) {
    assert.equal(q.type, "choice");
    assert.equal(q.options.length, 4);
    assert.equal(new Set(q.options.map((o) => o.toLowerCase())).size, 4, "variantlar har xil");
    const word = words.find((w) => q.text.startsWith(`«${w.left[0]}»`));
    assert.equal(q.options[q.correctOption], word.right[0]);
  }
  // "olma" ikki so'zning tarjimasi: apple uchun "olma" faqat bitta variant bo'lib chiqadi
  const apple = qs.find((q) => q.text.startsWith("«apple»"));
  assert.equal(apple.options.filter((o) => o === "olma").length, 1);
});

test("lug'at: bitta so'z bo'lsa test o'rniga yozma savol", () => {
  const { words } = parseVocabulary("apple - olma");
  const [q] = buildVocabQuestions(words, { format: "choice" });
  assert.equal(q.type, "short");
});

test("lug'at: aralash yo'nalish ikkala tomonni ham ishlatadi", () => {
  const { words } = parseVocabulary(Array.from({ length: 20 }, (_, i) => `w${i} - t${i}`).join("\n"));
  const qs = buildVocabQuestions(words, { direction: "mixed" }, seeded(3));
  const forward = qs.filter((q) => q.text.includes("o'zbek tiliga")).length;
  assert.ok(forward > 0 && forward < 20);
});
