const express = require("express");
const cookieParser = require("cookie-parser");
const helmet = require("helmet");
const morgan = require("morgan");
const cors = require("cors");

const { connectDb } = require("./lib/db");
const { authRequired, adminOnly, attachUserIfPresent } = require("./middleware/auth");
const { apiLimiter } = require("./middleware/rateLimit");

const authRoutes = require("./routes/auth");
const userRoutes = require("./routes/users");
const hospitalRoutes = require("./routes/hospitals");
const postRoutes = require("./routes/posts");
const consultRoutes = require("./routes/consultations");
const pharmacyRoutes = require("./routes/pharmacies");
const drugRoutes = require("./routes/drugs");
const petRoutes = require("./routes/pets");
const nutritionRoutes = require("./routes/nutrition");
const adminRoutes = require("./routes/admin");
const fileRoutes = require("./routes/files");
const publicRoutes = require("./routes/public");
const webscanRoutes = require("./routes/webscan");
const doctorRoutes = require("./routes/doctors");
const doctorChatRoutes = require("./routes/doctorChats");
const safetyRoutes = require("./routes/safety");
const bloodDonorRoutes = require("./routes/bloodDonors");

const app = express();

// Connect DB once per cold start
connectDb().catch((err) => {
  // eslint-disable-next-line no-console
  console.error("DB connection error:", err);
});

app.set("trust proxy", 1);

app.use(helmet({ contentSecurityPolicy: false })); // CSP handled at static layer; keep flexible for now
app.use(morgan("dev"));
app.use(cors({ origin: true, credentials: true }));
app.use(express.json({ limit: "2mb" }));
app.use(express.urlencoded({ extended: true }));
app.use(cookieParser());

app.get("/api/health", (_req, res) => res.json({ ok: true, name: "ShushthoAI API" }));

// Attach user (if logged in) for all /api calls
app.use("/api", attachUserIfPresent);

// Basic API-wide rate limit (not the AI quota limit)
app.use("/api", apiLimiter);

app.use("/api/auth", authRoutes);
app.use("/api/public", publicRoutes);
app.use("/api/files", fileRoutes);
app.use("/api/users", authRequired, userRoutes);
// Hospitals: public read (search), admin-only write is enforced inside the router.
app.use("/api/hospitals", hospitalRoutes);
app.use("/api/posts", authRequired, postRoutes);
app.use("/api/consultations", authRequired, consultRoutes);
app.use("/api/pharmacies", authRequired, pharmacyRoutes);
app.use("/api/drugs", authRequired, drugRoutes);
app.use("/api/pets", authRequired, petRoutes);
app.use("/api/nutrition", authRequired, nutritionRoutes);
app.use("/api/safety", authRequired, safetyRoutes);
app.use("/api/blood-donors", authRequired, bloodDonorRoutes);
app.use("/api/webscan", authRequired, webscanRoutes);
app.use("/api/doctors", authRequired, doctorRoutes);
app.use("/api/doctor-chats", authRequired, doctorChatRoutes);
app.use("/api/admin", authRequired, adminOnly, adminRoutes);

// 404 for API routes
app.use("/api", (_req, res) => res.status(404).json({ error: "Not found" }));

// Error handler
// eslint-disable-next-line no-unused-vars
app.use((err, _req, res, _next) => {
  // eslint-disable-next-line no-console
  console.error(err);
  const status = err.statusCode || 500;
  res.status(status).json({ error: err.message || "Server error" });
});

module.exports = app;
