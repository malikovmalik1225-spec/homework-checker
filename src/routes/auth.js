const express = require("express");
const bcrypt = require("bcryptjs");
const { rateLimit } = require("express-rate-limit");
const { User, Class } = require("../models");
const { badRequest, conflict, HttpError } = require("../errors");
const { str, requireText, parsePassword } = require("../validate");
const { signToken, requireAuth, publicUser } = require("../auth");

const router = express.Router();

// Parolni taxmin qilib ko'rishlarga qarshi: 15 daqiqada bitta manzildan 30 ta urinish.
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 30,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: { message: "Juda ko'p urinish. 15 daqiqadan keyin qayta urinib ko'ring" },
});

function parseUsername(value) {
  const username = str(value).trim().toLowerCase();
  if (!/^[a-z0-9_.]{3,30}$/.test(username)) {
    throw badRequest("Login 3-30 ta belgi: lotin harflari, raqamlar, _ yoki . bo'lsin");
  }
  return username;
}

router.post("/register", authLimiter, async (req, res) => {
  const fullName = requireText(req.body?.fullName, "Ism-familiyangizni yozing", 100);
  const username = parseUsername(req.body?.username);
  const password = parsePassword(req.body?.password);
  const role = req.body?.role;
  if (role !== "teacher" && role !== "student") throw badRequest("O'qituvchi yoki o'quvchi ekanligingizni tanlang");

  // O'quvchi ro'yxatdan o'tayotganda sinf kodini kiritsa, darhol sinfga qo'shiladi.
  let joinClass = null;
  const classCode = str(req.body?.classCode).trim().toUpperCase();
  if (role === "student" && classCode) {
    joinClass = await Class.findOne({ code: classCode });
    if (!joinClass) throw badRequest("Bunday sinf kodi topilmadi. O'qituvchingizdan kodni so'rang");
  }

  if (await User.exists({ username })) throw conflict("Bu login band, boshqasini tanlang");
  let user;
  try {
    user = await User.create({ fullName, username, password: await bcrypt.hash(password, 10), role });
  } catch (error) {
    if (error.code === 11000) throw conflict("Bu login band, boshqasini tanlang");
    throw error;
  }
  if (joinClass) await Class.updateOne({ _id: joinClass._id }, { $addToSet: { students: user._id } });

  res.status(201).json({ token: signToken(user), user: publicUser(user) });
});

router.post("/login", authLimiter, async (req, res) => {
  const username = str(req.body?.username).trim().toLowerCase();
  const password = str(req.body?.password);
  if (!username || !password) throw badRequest("Login va parolni kiriting");
  const user = await User.findOne({ username });
  if (!user || !(await bcrypt.compare(password, user.password))) {
    throw new HttpError(401, "Login yoki parol noto'g'ri");
  }
  res.json({ token: signToken(user), user: publicUser(user) });
});

router.get("/me", requireAuth, (req, res) => {
  res.json({ user: publicUser(req.user) });
});

// O'z parolini o'zgartirish. Boshqa qurilmalardagi kirishlar bekor bo'ladi, shu qurilma yangi token oladi.
router.post("/password", authLimiter, requireAuth, async (req, res) => {
  const user = await User.findById(req.user._id);
  if (!(await bcrypt.compare(str(req.body?.currentPassword), user.password))) {
    throw badRequest("Hozirgi parol noto'g'ri");
  }
  user.password = await bcrypt.hash(parsePassword(req.body?.newPassword), 10);
  user.tokenVersion = (user.tokenVersion || 0) + 1;
  await user.save();
  res.json({ token: signToken(user), user: publicUser(user) });
});

module.exports = router;
