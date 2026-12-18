const path = require("path");
const express = require("express");
const mongoose = require("mongoose");
const { HttpError } = require("./errors");

const PUBLIC_DIR = path.join(__dirname, "..", "public");

function createApp() {
  const app = express();
  // Render, Railway kabi xostinglar so'rovni bitta proksi orqali uzatadi.
  app.set("trust proxy", Number(process.env.TRUST_PROXY ?? 1));
  app.disable("x-powered-by");
  app.use(express.json({ limit: "1mb" }));

  app.get("/api/health", (req, res) => {
    res.json({ ok: true, db: mongoose.connection.readyState === 1 });
  });
  app.use("/api/auth", require("./routes/auth"));
  app.use("/api/classes", require("./routes/classes"));
  app.use("/api/assignments", require("./routes/assignments"));
  app.use("/api/submissions", require("./routes/submissions"));
  app.use("/api", (req, res) => res.status(404).json({ message: "Bunday API yo'q" }));

  app.use(
    express.static(PUBLIC_DIR, {
      setHeaders(res, filePath) {
        // Service worker va asosiy sahifa har doim yangisi tekshirilsin, shunda yangilanishlar tez yetib boradi.
        if (filePath.endsWith("sw.js") || filePath.endsWith(".html")) res.setHeader("Cache-Control", "no-cache");
      },
    })
  );
  // Ilova bitta sahifadan iborat: boshqa barcha manzillar index.html ni qaytaradi.
  app.use((req, res, next) => {
    if (req.method !== "GET") return next();
    res.setHeader("Cache-Control", "no-cache");
    res.sendFile(path.join(PUBLIC_DIR, "index.html"));
  });

  // eslint-disable-next-line no-unused-vars
  app.use((err, req, res, next) => {
    if (err instanceof HttpError) return res.status(err.status).json({ message: err.message });
    if (err instanceof mongoose.Error.CastError) return res.status(404).json({ message: "Topilmadi" });
    if (err.type === "entity.parse.failed") return res.status(400).json({ message: "So'rov noto'g'ri" });
    if (err.type === "entity.too.large") return res.status(413).json({ message: "Ma'lumot juda katta" });
    console.error(err);
    res.status(500).json({ message: "Serverda xatolik. Birozdan keyin qayta urinib ko'ring" });
  });

  return app;
}

module.exports = { createApp };
