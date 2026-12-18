const express = require("express");
const { Class, Assignment, Submission } = require("../models");
const { notFound, conflict, forbidden, badRequest } = require("../errors");
const { parseAssignment, parseAnswers, sameStructure } = require("../validate");
const { gradeSubmission, percentToMark } = require("../grading");
const { requireAuth, requireRole } = require("../auth");

const router = express.Router();
router.use(requireAuth);

const percentOf = (score, maxScore) => (maxScore > 0 ? Math.round((score / maxScore) * 100) : 0);
const maxScoreOf = (questions) => questions.reduce((sum, q) => sum + q.points, 0);
const isClosed = (a) => Boolean(a.dueDate && a.dueDate.getTime() < Date.now());

function submissionSummary(sub) {
  if (!sub) return null;
  const percent = percentOf(sub.score, sub.maxScore);
  return {
    id: String(sub._id),
    score: sub.score,
    maxScore: sub.maxScore,
    percent,
    mark: percentToMark(percent),
    submittedAt: sub.createdAt,
  };
}

// O'qituvchi uchun: savollar to'g'ri javoblari bilan.
function teacherView(a) {
  return {
    id: String(a._id),
    classId: String(a.class),
    title: a.title,
    description: a.description,
    dueDate: a.dueDate,
    showAnswers: a.showAnswers,
    maxScore: maxScoreOf(a.questions),
    questions: a.questions.map((q) => ({
      type: q.type,
      text: q.text,
      points: q.points,
      ...(q.type === "choice" ? { options: q.options, correctOption: q.correctOption } : {}),
      ...(q.type === "short" ? { acceptedAnswers: q.acceptedAnswers } : {}),
    })),
    vocabulary: vocabularyView(a.vocabulary),
    createdAt: a.createdAt,
  };
}

function vocabularyView(v) {
  if (!v || !v.words?.length) return null;
  return {
    leftLang: v.leftLang,
    rightLang: v.rightLang,
    study: v.study,
    words: v.words.map((w) => ({ left: [...w.left], right: [...w.right] })),
  };
}

// O'quvchi uchun: to'g'ri javoblarsiz.
function studentView(a) {
  return {
    id: String(a._id),
    classId: String(a.class),
    title: a.title,
    description: a.description,
    dueDate: a.dueDate,
    closed: isClosed(a),
    maxScore: maxScoreOf(a.questions),
    questions: a.questions.map((q) => ({
      type: q.type,
      text: q.text,
      points: q.points,
      ...(q.type === "choice" ? { options: q.options } : {}),
    })),
    // O'qituvchi ruxsat bergan bo'lsa, so'zlar kartochkada yodlash uchun beriladi.
    vocabulary: a.vocabulary?.study ? vocabularyView(a.vocabulary) : null,
  };
}

async function loadForTeacher(id, user) {
  const assignment = await Assignment.findOne({ _id: id, teacher: user._id });
  if (!assignment) throw notFound("Vazifa topilmadi");
  return assignment;
}

async function loadForStudent(id, user) {
  const assignment = await Assignment.findById(id).populate("class", "name students");
  if (!assignment || !assignment.class) throw notFound("Vazifa topilmadi");
  if (!assignment.class.students.some((s) => s.equals(user._id))) throw notFound("Vazifa topilmadi");
  return assignment;
}

// O'quvchining barcha sinflaridagi vazifalar va holati.
router.get("/", requireRole("student"), async (req, res) => {
  const classes = await Class.find({ students: req.user._id }, "name");
  const classNames = new Map(classes.map((c) => [String(c._id), c.name]));
  const assignments = await Assignment.find({ class: { $in: classes.map((c) => c._id) } }).sort({ createdAt: -1 });
  const submissions = await Submission.find({
    student: req.user._id,
    assignment: { $in: assignments.map((a) => a._id) },
  });
  const subMap = new Map(submissions.map((s) => [String(s.assignment), s]));
  res.json(
    assignments.map((a) => ({
      id: String(a._id),
      classId: String(a.class),
      className: classNames.get(String(a.class)) || "",
      title: a.title,
      dueDate: a.dueDate,
      closed: isClosed(a),
      questionCount: a.questions.length,
      submission: submissionSummary(subMap.get(String(a._id))),
      createdAt: a.createdAt,
    }))
  );
});

// Sinfdagi vazifalar ro'yxati (o'qituvchi uchun statistika bilan, o'quvchi uchun o'z natijasi bilan).
router.get("/class/:classId", async (req, res) => {
  const isTeacher = req.user.role === "teacher";
  const cls = await Class.findOne(
    isTeacher ? { _id: req.params.classId, teacher: req.user._id } : { _id: req.params.classId, students: req.user._id }
  );
  if (!cls) throw notFound("Sinf topilmadi");
  const assignments = await Assignment.find({ class: cls._id }).sort({ createdAt: -1 });
  const ids = assignments.map((a) => a._id);

  if (isTeacher) {
    // Faqat hozir sinfda bor o'quvchilar hisobga olinadi.
    const stats = await Submission.aggregate([
      { $match: { assignment: { $in: ids }, student: { $in: cls.students } } },
      {
        $group: {
          _id: "$assignment",
          count: { $sum: 1 },
          avg: { $avg: { $cond: [{ $gt: ["$maxScore", 0] }, { $divide: ["$score", "$maxScore"] }, 0] } },
        },
      },
    ]);
    const statMap = new Map(stats.map((s) => [String(s._id), s]));
    return res.json(
      assignments.map((a) => {
        const s = statMap.get(String(a._id));
        return {
          id: String(a._id),
          title: a.title,
          dueDate: a.dueDate,
          closed: isClosed(a),
          questionCount: a.questions.length,
          submittedCount: s?.count || 0,
          studentCount: cls.students.length,
          averagePercent: s ? Math.round(s.avg * 100) : null,
          createdAt: a.createdAt,
        };
      })
    );
  }

  const submissions = await Submission.find({ student: req.user._id, assignment: { $in: ids } });
  const subMap = new Map(submissions.map((s) => [String(s.assignment), s]));
  res.json(
    assignments.map((a) => ({
      id: String(a._id),
      title: a.title,
      dueDate: a.dueDate,
      closed: isClosed(a),
      questionCount: a.questions.length,
      submission: submissionSummary(subMap.get(String(a._id))),
      createdAt: a.createdAt,
    }))
  );
});

router.post("/", requireRole("teacher"), async (req, res) => {
  const cls = await Class.findOne({ _id: req.body?.classId, teacher: req.user._id });
  if (!cls) throw notFound("Sinf topilmadi");
  const data = parseAssignment(req.body);
  const assignment = await Assignment.create({ ...data, class: cls._id, teacher: req.user._id });
  res.status(201).json(teacherView(assignment));
});

router.get("/:id", async (req, res) => {
  if (req.user.role === "teacher") {
    const assignment = await loadForTeacher(req.params.id, req.user);
    const [cls, submissionCount] = await Promise.all([
      Class.findById(assignment.class, "name"),
      Submission.countDocuments({ assignment: assignment._id }),
    ]);
    return res.json({ ...teacherView(assignment), className: cls?.name || "", submissionCount });
  }
  const assignment = await loadForStudent(req.params.id, req.user);
  const submission = await Submission.findOne({ assignment: assignment._id, student: req.user._id });
  res.json({
    ...studentView(assignment),
    className: assignment.class.name,
    submission: submissionSummary(submission),
  });
});

// Tahrirlash. Topshirilgan ishlar bo'lsa, faqat matn, javob kaliti, ball va sozlamalar o'zgaradi
// va barcha ishlar yangi kalit bo'yicha qayta tekshiriladi.
router.put("/:id", requireRole("teacher"), async (req, res) => {
  const assignment = await loadForTeacher(req.params.id, req.user);
  const data = parseAssignment(req.body);
  const submissions = await Submission.find({ assignment: assignment._id });
  if (submissions.length > 0 && !sameStructure(assignment.questions, data.questions)) {
    throw conflict(
      "Bu vazifani o'quvchilar topshirgan. Savollar sonini, turini yoki variantlar sonini o'zgartirib bo'lmaydi — faqat matn, javob va balni"
    );
  }
  assignment.set(data);
  await assignment.save();
  if (submissions.length > 0) {
    await Submission.bulkWrite(
      submissions.map((sub) => {
        const { results, score, maxScore } = gradeSubmission(assignment.questions, sub.answers);
        return { updateOne: { filter: { _id: sub._id }, update: { $set: { results, score, maxScore } } } };
      })
    );
  }
  res.json({ ...teacherView(assignment), regraded: submissions.length });
});

router.delete("/:id", requireRole("teacher"), async (req, res) => {
  const assignment = await loadForTeacher(req.params.id, req.user);
  await Submission.deleteMany({ assignment: assignment._id });
  await assignment.deleteOne();
  res.json({ ok: true });
});

router.post("/:id/submit", requireRole("student"), async (req, res) => {
  const assignment = await loadForStudent(req.params.id, req.user);
  if (isClosed(assignment)) throw forbidden("Topshirish muddati tugagan");
  if (await Submission.exists({ assignment: assignment._id, student: req.user._id })) {
    throw conflict("Siz bu vazifani allaqachon topshirgansiz");
  }
  const answers = parseAnswers(req.body?.answers, assignment.questions);
  const { results, score, maxScore } = gradeSubmission(assignment.questions, answers);
  let submission;
  try {
    submission = await Submission.create({
      assignment: assignment._id,
      student: req.user._id,
      answers,
      results,
      score,
      maxScore,
    });
  } catch (error) {
    if (error.code === 11000) throw conflict("Siz bu vazifani allaqachon topshirgansiz");
    throw error;
  }
  res.status(201).json(submissionSummary(submission));
});

// O'qituvchi uchun natijalar jadvali va har bir savol bo'yicha statistika.
router.get("/:id/results", requireRole("teacher"), async (req, res) => {
  const assignment = await loadForTeacher(req.params.id, req.user);
  const cls = await Class.findById(assignment.class).populate("students", "fullName username");
  if (!cls) throw notFound("Sinf topilmadi");
  const submissions = await Submission.find({ assignment: assignment._id });
  const subMap = new Map(submissions.map((s) => [String(s.student), s]));

  const rows = cls.students
    .map((s) => ({
      student: { id: String(s._id), fullName: s.fullName, username: s.username },
      submission: submissionSummary(subMap.get(String(s._id))),
    }))
    .sort((a, b) => a.student.fullName.localeCompare(b.student.fullName));

  const counted = submissions.filter((s) => cls.students.some((st) => st._id.equals(s.student)));
  const questionStats = assignment.questions.map((q, i) => ({
    correctCount: counted.filter((s) => s.results[i]?.correct).length,
    total: counted.length,
  }));

  res.json({
    assignment: { ...teacherView(assignment), className: cls.name },
    rows,
    questionStats,
  });
});

module.exports = router;
