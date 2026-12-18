const express = require("express");
const { Submission, Assignment, Class, User } = require("../models");
const { notFound } = require("../errors");
const { percentToMark } = require("../grading");
const { requireAuth, requireRole } = require("../auth");

const router = express.Router();
router.use(requireAuth);

async function loadSubmission(id, user) {
  const submission = await Submission.findById(id);
  if (!submission) throw notFound("Ish topilmadi");
  const assignment = await Assignment.findById(submission.assignment);
  if (!assignment) throw notFound("Ish topilmadi");
  const allowed =
    user.role === "teacher" ? assignment.teacher.equals(user._id) : submission.student.equals(user._id);
  if (!allowed) throw notFound("Ish topilmadi");
  return { submission, assignment };
}

router.get("/:id", async (req, res) => {
  const { submission, assignment } = await loadSubmission(req.params.id, req.user);
  const isTeacher = req.user.role === "teacher";
  const showCorrect = isTeacher || assignment.showAnswers;
  const [student, cls] = await Promise.all([
    User.findById(submission.student, "fullName username"),
    Class.findById(assignment.class, "name"),
  ]);
  const percent = submission.maxScore > 0 ? Math.round((submission.score / submission.maxScore) * 100) : 0;

  res.json({
    id: String(submission._id),
    assignment: { id: String(assignment._id), title: assignment.title, classId: String(assignment.class), className: cls?.name || "" },
    student: student ? { id: String(student._id), fullName: student.fullName, username: student.username } : null,
    score: submission.score,
    maxScore: submission.maxScore,
    percent,
    mark: percentToMark(percent),
    submittedAt: submission.createdAt,
    showCorrect,
    hasStudy: Boolean(assignment.vocabulary?.study && assignment.vocabulary.words?.length),
    items: assignment.questions.map((q, i) => ({
      type: q.type,
      text: q.text,
      points: q.points,
      ...(q.type === "choice" ? { options: q.options } : {}),
      answer: submission.answers[i] ?? null,
      correct: Boolean(submission.results[i]?.correct),
      earned: submission.results[i]?.points ?? 0,
      ...(showCorrect && q.type === "choice" ? { correctOption: q.correctOption } : {}),
      ...(showCorrect && q.type === "short" ? { acceptedAnswers: q.acceptedAnswers } : {}),
    })),
  });
});

// O'qituvchi ishni o'chirsa, o'quvchi vazifani qaytadan topshira oladi.
router.delete("/:id", requireRole("teacher"), async (req, res) => {
  const { submission } = await loadSubmission(req.params.id, req.user);
  await submission.deleteOne();
  res.json({ ok: true });
});

module.exports = router;
