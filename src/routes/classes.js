const crypto = require("crypto");
const express = require("express");
const bcrypt = require("bcryptjs");
const { Class, Assignment, Submission, User } = require("../models");
const { badRequest, notFound, conflict } = require("../errors");
const { requireText, str } = require("../validate");
const { requireAuth, requireRole } = require("../auth");

const router = express.Router();
router.use(requireAuth);

// 0/O va 1/I kabi adashtiriladigan belgilarsiz kod.
const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
function makeCode() {
  let code = "";
  for (let i = 0; i < 6; i++) code += CODE_ALPHABET[crypto.randomInt(CODE_ALPHABET.length)];
  return code;
}

async function ownClass(id, user) {
  const cls = await Class.findOne({ _id: id, teacher: user._id });
  if (!cls) throw notFound("Sinf topilmadi");
  return cls;
}

router.get("/", async (req, res) => {
  if (req.user.role === "teacher") {
    const classes = await Class.find({ teacher: req.user._id }).sort({ createdAt: -1 });
    const counts = await Assignment.aggregate([
      { $match: { class: { $in: classes.map((c) => c._id) } } },
      { $group: { _id: "$class", count: { $sum: 1 } } },
    ]);
    const countMap = new Map(counts.map((c) => [String(c._id), c.count]));
    return res.json(
      classes.map((c) => ({
        id: String(c._id),
        name: c.name,
        code: c.code,
        studentCount: c.students.length,
        assignmentCount: countMap.get(String(c._id)) || 0,
      }))
    );
  }
  const classes = await Class.find({ students: req.user._id }).populate("teacher", "fullName").sort({ name: 1 });
  res.json(classes.map((c) => ({ id: String(c._id), name: c.name, teacherName: c.teacher?.fullName || "" })));
});

router.post("/", requireRole("teacher"), async (req, res) => {
  const name = requireText(req.body?.name, "Sinf nomini yozing", 100);
  for (let attempt = 0; attempt < 5; attempt++) {
    try {
      const cls = await Class.create({ name, teacher: req.user._id, code: makeCode() });
      return res.status(201).json({ id: String(cls._id), name: cls.name, code: cls.code, studentCount: 0, assignmentCount: 0 });
    } catch (error) {
      if (error.code !== 11000) throw error; // kod takrorlansa, qaytadan urinadi
    }
  }
  throw conflict("Sinf yaratib bo'lmadi, qayta urinib ko'ring");
});

router.post("/join", requireRole("student"), async (req, res) => {
  const code = str(req.body?.code).trim().toUpperCase();
  if (!code) throw badRequest("Sinf kodini kiriting");
  const cls = await Class.findOneAndUpdate(
    { code },
    { $addToSet: { students: req.user._id } },
    { returnDocument: "after" }
  ).populate("teacher", "fullName");
  if (!cls) throw notFound("Bunday sinf kodi topilmadi. O'qituvchingizdan kodni so'rang");
  res.json({ id: String(cls._id), name: cls.name, teacherName: cls.teacher?.fullName || "" });
});

router.get("/:id", async (req, res) => {
  if (req.user.role === "teacher") {
    const cls = await Class.findOne({ _id: req.params.id, teacher: req.user._id }).populate(
      "students",
      "fullName username"
    );
    if (!cls) throw notFound("Sinf topilmadi");
    const students = cls.students
      .map((s) => ({ id: String(s._id), fullName: s.fullName, username: s.username }))
      .sort((a, b) => a.fullName.localeCompare(b.fullName));
    return res.json({ id: String(cls._id), name: cls.name, code: cls.code, students });
  }
  const cls = await Class.findOne({ _id: req.params.id, students: req.user._id }).populate("teacher", "fullName");
  if (!cls) throw notFound("Sinf topilmadi");
  res.json({ id: String(cls._id), name: cls.name, teacherName: cls.teacher?.fullName || "" });
});

router.patch("/:id", requireRole("teacher"), async (req, res) => {
  const cls = await ownClass(req.params.id, req.user);
  cls.name = requireText(req.body?.name, "Sinf nomini yozing", 100);
  await cls.save();
  res.json({ id: String(cls._id), name: cls.name });
});

router.delete("/:id", requireRole("teacher"), async (req, res) => {
  const cls = await ownClass(req.params.id, req.user);
  const assignmentIds = (await Assignment.find({ class: cls._id }, "_id")).map((a) => a._id);
  await Submission.deleteMany({ assignment: { $in: assignmentIds } });
  await Assignment.deleteMany({ class: cls._id });
  await cls.deleteOne();
  res.json({ ok: true });
});

// O'quvchi parolini unutsa: o'qituvchi yangi vaqtinchalik parol beradi.
router.post("/:id/students/:studentId/reset-password", requireRole("teacher"), async (req, res) => {
  const cls = await ownClass(req.params.id, req.user);
  if (!cls.students.some((s) => String(s) === req.params.studentId)) throw notFound("O'quvchi bu sinfda emas");
  const student = await User.findOne({ _id: req.params.studentId, role: "student" });
  if (!student) throw notFound("O'quvchi topilmadi");
  const alphabet = "abcdefghjkmnpqrstuvwxyz23456789";
  let password = "";
  for (let i = 0; i < 8; i++) password += alphabet[crypto.randomInt(alphabet.length)];
  student.password = await bcrypt.hash(password, 10);
  student.tokenVersion = (student.tokenVersion || 0) + 1;
  await student.save();
  res.json({ username: student.username, password });
});

router.delete("/:id/students/:studentId", requireRole("teacher"), async (req, res) => {
  const cls = await ownClass(req.params.id, req.user);
  if (!(await User.exists({ _id: req.params.studentId }))) throw notFound("O'quvchi topilmadi");
  await Class.updateOne({ _id: cls._id }, { $pull: { students: req.params.studentId } });
  res.json({ ok: true });
});

module.exports = router;
