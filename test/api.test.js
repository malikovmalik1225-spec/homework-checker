// To'liq API testi. Haqiqiy MongoDB kerak: TEST_MONGODB_URI=mongodb://127.0.0.1:27017 npm test
const test = require("node:test");
const assert = require("node:assert/strict");
const mongoose = require("mongoose");

const BASE_URI = process.env.TEST_MONGODB_URI;

test("API: o'qituvchi va o'quvchi ish jarayoni", { skip: !BASE_URI && "TEST_MONGODB_URI berilmagan" }, async (t) => {
  process.env.JWT_SECRET = "test-secret-test-secret-test-secret-123";
  const { createApp } = require("../src/app");
  const dbName = `hc_test_${Date.now()}`;
  await mongoose.connect(BASE_URI, { dbName });
  await Promise.all(Object.values(mongoose.models).map((m) => m.init()));
  const server = createApp().listen(0);
  const base = `http://127.0.0.1:${server.address().port}`;
  t.after(async () => {
    server.close();
    await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
  });

  async function call(method, path, { token, body } = {}) {
    const res = await fetch(base + path, {
      method,
      headers: {
        ...(body !== undefined ? { "Content-Type": "application/json" } : {}),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    const text = await res.text();
    let data;
    try {
      data = JSON.parse(text);
    } catch {
      data = text;
    }
    return { status: res.status, data };
  }
  const register = (body) => call("POST", "/api/auth/register", { body });

  // Ro'yxatdan o'tish
  const teacher = await register({ fullName: "Dilnoza Karimova", username: "Dilnoza", password: "secret1", role: "teacher" });
  assert.equal(teacher.status, 201);
  assert.equal(teacher.data.user.username, "dilnoza");
  const T = teacher.data.token;
  assert.equal((await register({ fullName: "X", username: "dilnoza", password: "secret1", role: "teacher" })).status, 409);
  assert.equal((await register({ fullName: "X", username: "a b", password: "secret1", role: "teacher" })).status, 400);
  assert.equal((await register({ fullName: "X", username: "abc", password: "123", role: "teacher" })).status, 400);
  assert.equal((await register({ fullName: "X", username: "abcd", password: "secret1", role: "admin" })).status, 400);

  const login = await call("POST", "/api/auth/login", { body: { username: " DILNOZA ", password: "secret1" } });
  assert.equal(login.status, 200);
  assert.equal((await call("POST", "/api/auth/login", { body: { username: "dilnoza", password: "wrong" } })).status, 401);
  assert.equal((await call("GET", "/api/auth/me", { token: "garbage" })).status, 401);
  assert.equal((await call("GET", "/api/classes")).status, 401);

  // Sinf
  const cls = await call("POST", "/api/classes", { token: T, body: { name: "7-A matematika" } });
  assert.equal(cls.status, 201);
  assert.match(cls.data.code, /^[A-HJ-NP-Z2-9]{6}$/);

  const s1 = await register({ fullName: "Aziz Rahimov", username: "aziz", password: "secret1", role: "student", classCode: cls.data.code.toLowerCase() });
  assert.equal(s1.status, 201);
  const S1 = s1.data.token;
  assert.equal((await register({ fullName: "Y", username: "yyy", password: "secret1", role: "student", classCode: "NOPE00" })).status, 400);
  assert.equal((await call("GET", "/api/auth/me", { token: S1 })).data.user.role, "student");

  const S2 = (await register({ fullName: "Bobur Aliyev", username: "bobur", password: "secret1", role: "student" })).data.token;
  const S3 = (await register({ fullName: "Begona O'quvchi", username: "begona", password: "secret1", role: "student" })).data.token;
  assert.equal((await call("POST", "/api/classes/join", { token: S2, body: { code: "WRONG1" } })).status, 404);
  const joined = await call("POST", "/api/classes/join", { token: S2, body: { code: ` ${cls.data.code} ` } });
  assert.equal(joined.status, 200);
  assert.equal(joined.data.teacherName, "Dilnoza Karimova");
  assert.equal((await call("POST", "/api/classes/join", { token: T, body: { code: cls.data.code } })).status, 403);

  const classDetail = await call("GET", `/api/classes/${cls.data.id}`, { token: T });
  assert.deepEqual(classDetail.data.students.map((s) => s.fullName), ["Aziz Rahimov", "Bobur Aliyev"]);
  assert.equal((await call("GET", `/api/classes/${cls.data.id}`, { token: S3 })).status, 404);
  assert.equal((await call("GET", "/api/classes/not-an-id", { token: T })).status, 404);

  // Boshqa o'qituvchi bu sinfga kira olmaydi
  const T2 = (await register({ fullName: "Boshqa", username: "boshqa", password: "secret1", role: "teacher" })).data.token;
  assert.equal((await call("GET", `/api/classes/${cls.data.id}`, { token: T2 })).status, 404);

  // Vazifa
  const assignmentBody = {
    classId: cls.data.id,
    title: "Kasrlar",
    description: "45-bet",
    showAnswers: false,
    questions: [
      { type: "choice", text: "1/2 + 1/4 = ?", options: ["3/4", "2/6", "1"], correctOption: 0, points: 2 },
      { type: "short", text: "0,5 ni kasr ko'rinishida yozing", acceptedAnswers: ["1/2"], points: 1 },
      { type: "short", text: "Poytaxt?", acceptedAnswers: ["Toshkent"], points: 1 },
    ],
  };
  assert.equal((await call("POST", "/api/assignments", { token: S1, body: assignmentBody })).status, 403);
  assert.equal((await call("POST", "/api/assignments", { token: T2, body: assignmentBody })).status, 404);
  assert.equal((await call("POST", "/api/assignments", { token: T, body: { ...assignmentBody, questions: [] } })).status, 400);
  const created = await call("POST", "/api/assignments", { token: T, body: assignmentBody });
  assert.equal(created.status, 201);
  assert.equal(created.data.maxScore, 4);
  const aid = created.data.id;

  // O'quvchi to'g'ri javoblarni ko'ra olmaydi
  const studentView = await call("GET", `/api/assignments/${aid}`, { token: S1 });
  assert.equal(studentView.status, 200);
  const json = JSON.stringify(studentView.data);
  assert.ok(!json.includes("correctOption") && !json.includes("acceptedAnswers") && !json.includes("Toshkent"));
  assert.equal(studentView.data.submission, null);
  assert.equal((await call("GET", `/api/assignments/${aid}`, { token: S3 })).status, 404);

  // Topshirish
  assert.equal((await call("POST", `/api/assignments/${aid}/submit`, { token: S1, body: { answers: [0] } })).status, 400);
  const sub = await call("POST", `/api/assignments/${aid}/submit`, { token: S1, body: { answers: [0, "0.5", "toshkent shahri"] } });
  assert.equal(sub.status, 201);
  assert.deepEqual([sub.data.score, sub.data.maxScore, sub.data.percent, sub.data.mark], [3, 4, 75, 4]);
  assert.equal((await call("POST", `/api/assignments/${aid}/submit`, { token: S1, body: { answers: [0, "", ""] } })).status, 409);
  assert.equal((await call("POST", `/api/assignments/${aid}/submit`, { token: S3, body: { answers: [0, "", ""] } })).status, 404);

  const mine = await call("GET", `/api/submissions/${sub.data.id}`, { token: S1 });
  assert.equal(mine.status, 200);
  assert.equal(mine.data.showCorrect, false);
  assert.ok(!JSON.stringify(mine.data).includes("Toshkent"));
  assert.deepEqual(mine.data.items.map((i) => i.correct), [true, true, false]);
  assert.equal((await call("GET", `/api/submissions/${sub.data.id}`, { token: S2 })).status, 404);
  assert.equal((await call("GET", `/api/submissions/${sub.data.id}`, { token: T2 })).status, 404);
  const teacherSees = await call("GET", `/api/submissions/${sub.data.id}`, { token: T });
  assert.deepEqual(teacherSees.data.items[2].acceptedAnswers, ["Toshkent"]);

  // O'quvchi ro'yxati
  const list = await call("GET", "/api/assignments", { token: S1 });
  assert.equal(list.data.length, 1);
  assert.equal(list.data[0].submission.percent, 75);
  assert.equal(list.data[0].className, "7-A matematika");

  // Natijalar
  const results = await call("GET", `/api/assignments/${aid}/results`, { token: T });
  assert.equal(results.status, 200);
  assert.equal(results.data.rows.length, 2);
  assert.equal(results.data.rows.find((r) => r.student.username === "bobur").submission, null);
  assert.deepEqual(results.data.questionStats.map((q) => q.correctCount), [1, 1, 0]);
  assert.equal((await call("GET", `/api/assignments/${aid}/results`, { token: S1 })).status, 403);
  const classAssignments = await call("GET", `/api/assignments/class/${cls.data.id}`, { token: T });
  assert.deepEqual([classAssignments.data[0].submittedCount, classAssignments.data[0].averagePercent], [1, 75]);
  assert.equal((await call("GET", `/api/assignments/${aid}`, { token: T })).data.submissionCount, 1);

  // Javob kalitini tuzatish -> qayta tekshirish
  const fixed = structuredClone(assignmentBody);
  fixed.questions[2].acceptedAnswers = ["Toshkent", "Toshkent shahri"];
  fixed.showAnswers = true;
  const updated = await call("PUT", `/api/assignments/${aid}`, { token: T, body: fixed });
  assert.equal(updated.status, 200);
  assert.equal(updated.data.regraded, 1);
  const regraded = await call("GET", `/api/submissions/${sub.data.id}`, { token: S1 });
  assert.deepEqual([regraded.data.score, regraded.data.percent, regraded.data.mark, regraded.data.showCorrect], [4, 100, 5, true]);

  // Topshirilgan vazifada tuzilishni o'zgartirib bo'lmaydi
  const broken = structuredClone(fixed);
  broken.questions.pop();
  assert.equal((await call("PUT", `/api/assignments/${aid}`, { token: T, body: broken })).status, 409);

  // Qayta topshirishga ruxsat
  assert.equal((await call("DELETE", `/api/submissions/${sub.data.id}`, { token: S1 })).status, 403);
  assert.equal((await call("DELETE", `/api/submissions/${sub.data.id}`, { token: T })).status, 200);
  assert.equal((await call("POST", `/api/assignments/${aid}/submit`, { token: S1, body: { answers: [1, "", ""] } })).data.score, 0);

  // Muddati o'tgan vazifa
  const past = await call("POST", "/api/assignments", {
    token: T,
    body: { ...assignmentBody, title: "Eski", dueDate: new Date(Date.now() - 60_000).toISOString() },
  });
  assert.equal((await call("POST", `/api/assignments/${past.data.id}/submit`, { token: S2, body: { answers: [0, "", ""] } })).status, 403);
  assert.equal((await call("GET", `/api/assignments/${past.data.id}`, { token: S2 })).data.closed, true);

  // O'quvchini chiqarish
  const boburId = classDetail.data.students.find((s) => s.fullName === "Bobur Aliyev").id;
  assert.equal((await call("DELETE", `/api/classes/${cls.data.id}/students/${boburId}`, { token: T })).status, 200);
  assert.equal((await call("GET", `/api/assignments/${aid}`, { token: S2 })).status, 404);

  // Sinfni o'chirish hamma narsani o'chiradi
  assert.equal((await call("DELETE", `/api/classes/${cls.data.id}`, { token: T })).status, 200);
  assert.equal((await call("GET", `/api/assignments/${aid}`, { token: T })).status, 404);
  assert.equal(await mongoose.model("Submission").countDocuments(), 0);

  // Boshqa manzillar
  assert.equal((await call("GET", "/api/nope")).status, 404);
  const page = await call("GET", "/some/page");
  assert.equal(page.status, 200);
  assert.match(page.data, /<!DOCTYPE html>/);
  assert.equal((await call("GET", "/server.js")).status, 200); // SPA sahifasi, server kodi emas
  assert.doesNotMatch((await call("GET", "/server.js")).data, /mongoose/);
  const bad = await fetch(base + "/api/auth/login", { method: "POST", headers: { "Content-Type": "application/json" }, body: "{bad" });
  assert.equal(bad.status, 400);
});
