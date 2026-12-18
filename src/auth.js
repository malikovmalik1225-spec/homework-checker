const jwt = require("jsonwebtoken");
const { HttpError, forbidden } = require("./errors");
const { User } = require("./models");

function signToken(user) {
  return jwt.sign({ sub: String(user._id), role: user.role, v: user.tokenVersion || 0 }, process.env.JWT_SECRET, {
    expiresIn: "30d",
  });
}

async function requireAuth(req, res, next) {
  const header = req.headers.authorization || "";
  if (!header.startsWith("Bearer ")) throw new HttpError(401, "Avval tizimga kiring");
  let payload;
  try {
    payload = jwt.verify(header.slice(7), process.env.JWT_SECRET);
  } catch {
    throw new HttpError(401, "Sessiya tugagan, qaytadan kiring");
  }
  const user = await User.findById(payload.sub).select("-password");
  if (!user) throw new HttpError(401, "Foydalanuvchi topilmadi, qaytadan kiring");
  if ((payload.v || 0) !== (user.tokenVersion || 0)) throw new HttpError(401, "Parol o'zgargan, qaytadan kiring");
  req.user = user;
  next();
}

const requireRole = (role) => (req, res, next) => {
  if (req.user.role !== role) throw forbidden();
  next();
};

function publicUser(user) {
  return { id: String(user._id), fullName: user.fullName, username: user.username, role: user.role };
}

module.exports = { signToken, requireAuth, requireRole, publicUser };
