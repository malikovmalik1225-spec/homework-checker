const mongoose = require("mongoose");

// .env fayli bo'lsa, undagi sozlamalarni o'qiydi (Node.js 20.12+ da o'rnatilgan imkoniyat).
try {
  process.loadEnvFile();
} catch {
  // .env yo'q — sozlamalar xostingning o'zida berilgan.
}

const { createApp } = require("./src/app");

const { MONGODB_URI, JWT_SECRET } = process.env;
const PORT = Number(process.env.PORT) || 3000;

if (!MONGODB_URI || !JWT_SECRET) {
  console.error("MONGODB_URI va JWT_SECRET sozlanmagan. .env.example faylini ko'ring.");
  process.exit(1);
}
if (JWT_SECRET.length < 32) {
  console.warn("Ogohlantirish: JWT_SECRET kamida 32 ta belgidan iborat bo'lishi kerak.");
}

async function main() {
  await mongoose.connect(MONGODB_URI);
  console.log("MongoDB ulandi");
  createApp().listen(PORT, () => console.log(`Homework Checker ishga tushdi: http://localhost:${PORT}`));
}

main().catch((error) => {
  console.error("Ishga tushirib bo'lmadi:", error.message);
  process.exit(1);
});
