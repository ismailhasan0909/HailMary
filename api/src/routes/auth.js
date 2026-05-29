const express = require("express");
const bcrypt = require("bcryptjs");
const crypto = require("crypto");
const { nanoid } = require("nanoid");

const User = require("../models/User");
const ActivityLog = require("../models/ActivityLog");
const { signToken } = require("../lib/jwt");
const { COOKIE_NAME } = require("../middleware/auth");
const { sendMail } = require("../lib/mailer");

const router = express.Router();

function setAuthCookie(res, token) {
  const isProd = process.env.NODE_ENV === "production";
  res.cookie(COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: isProd,
    maxAge: 7 * 24 * 60 * 60 * 1000
  });
}

function publicUser(u) {
  return {
    id: u._id,
    fullName: u.fullName,
    email: u.email,
    phone: u.phone,
    district: u.district,
    age: u.age,
    gender: u.gender,
    role: u.role,
    profilePhotoFileId: u.profilePhotoFileId,
    bloodGroup: u.bloodGroup,
    knownConditions: u.knownConditions,
    allergies: u.allergies,
    emergencyContactName: u.emergencyContactName || "",
    emergencyContactPhone: u.emergencyContactPhone || "",
    healthCardEnabled: Boolean(u.healthCardEnabled)
  };
}

router.post("/register", async (req, res, next) => {
  try {
    const { fullName, email, password, phone, district, age, gender } = req.body || {};
    if (!fullName || !email || !password || !phone || !district || age === undefined || !gender) {
      return res.status(400).json({ error: "Missing required fields" });
    }
    if (String(password).length < 8) return res.status(400).json({ error: "Password must be at least 8 characters" });

    const existing = await User.findOne({ email: String(email).toLowerCase().trim() });
    if (existing) return res.status(409).json({ error: "Email already registered" });

    const passwordHash = await bcrypt.hash(String(password), 10);
    const role = String(email).toLowerCase().trim() === (process.env.ADMIN_EMAIL || "admin@shushthoai.com") ? "admin" : "user";

    const user = await User.create({
      fullName,
      email: String(email).toLowerCase().trim(),
      passwordHash,
      phone,
      district,
      age: Number(age),
      gender,
      role
    });

    await ActivityLog.create({ actorUserId: user._id, action: "user.register", entityType: "User", entityId: user._id });

    const token = signToken({ uid: user._id, email: user.email });
    setAuthCookie(res, token);
    return res.json({ user: publicUser(user) });
  } catch (err) {
    return next(err);
  }
});

router.post("/login", async (req, res, next) => {
  try {
    const { email, password } = req.body || {};
    if (!email || !password) return res.status(400).json({ error: "Email and password required" });

    const user = await User.findOne({ email: String(email).toLowerCase().trim() });
    if (!user || user.isActive === false) return res.status(401).json({ error: "Invalid credentials" });
    if (!user.passwordHash) return res.status(401).json({ error: "Use Google sign-in for this account" });

    const ok = await bcrypt.compare(String(password), user.passwordHash);
    if (!ok) return res.status(401).json({ error: "Invalid credentials" });

    const token = signToken({ uid: user._id, email: user.email });
    setAuthCookie(res, token);
    await ActivityLog.create({ actorUserId: user._id, action: "user.login", entityType: "User", entityId: user._id });
    return res.json({ user: publicUser(user) });
  } catch (err) {
    return next(err);
  }
});

router.post("/logout", async (_req, res) => {
  res.clearCookie(COOKIE_NAME);
  res.json({ ok: true });
});

router.get("/me", async (req, res) => {
  if (!req.user) return res.json({ user: null });
  const user = await User.findById(req.user._id);
  return res.json({ user: publicUser(user) });
});

// Google Sign-In via Google Identity Services (client obtains id_token)
router.post("/google", async (req, res, next) => {
  try {
    const { idToken } = req.body || {};
    if (!idToken) return res.status(400).json({ error: "Missing idToken" });

    // Verify token using Google tokeninfo endpoint (simple + no extra deps)
    const r = await fetch(`https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(idToken)}`);
    const data = await r.json();
    if (!r.ok) return res.status(401).json({ error: "Invalid Google token" });

    const aud = data.aud;
    if (process.env.GOOGLE_CLIENT_ID && aud !== process.env.GOOGLE_CLIENT_ID) {
      return res.status(401).json({ error: "Google token audience mismatch" });
    }

    const email = String(data.email || "").toLowerCase().trim();
    if (!email) return res.status(400).json({ error: "Google account has no email" });

    let user = await User.findOne({ email });
    if (!user) {
      // Minimal required fields not provided by Google: ask client to complete profile later.
      user = await User.create({
        fullName: data.name || "Google User",
        email,
        phone: "N/A",
        district: "Dhaka",
        age: 0,
        gender: "Other",
        googleId: data.sub
      });
      await ActivityLog.create({ actorUserId: user._id, action: "user.register_google", entityType: "User", entityId: user._id });
    } else if (!user.googleId) {
      user.googleId = data.sub;
      await user.save();
    }

    const token = signToken({ uid: user._id, email: user.email });
    setAuthCookie(res, token);
    await ActivityLog.create({ actorUserId: user._id, action: "user.login_google", entityType: "User", entityId: user._id });
    return res.json({ user: publicUser(user), needsProfileCompletion: user.phone === "N/A" || user.age === 0 });
  } catch (err) {
    return next(err);
  }
});

router.post("/request-password-reset", async (req, res, next) => {
  try {
    const { email } = req.body || {};
    if (!email) return res.status(400).json({ error: "Email required" });

    const user = await User.findOne({ email: String(email).toLowerCase().trim() });
    // Do not leak existence
    if (!user) return res.json({ ok: true });
    if (!user.passwordHash) return res.json({ ok: true });

    const token = nanoid(32);
    const tokenHash = crypto.createHash("sha256").update(token).digest("hex");
    user.passwordResetTokenHash = tokenHash;
    user.passwordResetExpiresAt = new Date(Date.now() + 30 * 60 * 1000);
    await user.save();

    const appOrigin = process.env.APP_ORIGIN || "http://localhost:3000";
    const resetLink = `${appOrigin}/#/reset-password?token=${encodeURIComponent(token)}&email=${encodeURIComponent(
      user.email
    )}`;

    await sendMail({
      to: user.email,
      subject: "ShushthoAI password reset",
      text: `Reset your ShushthoAI password (valid 30 minutes):\n\n${resetLink}\n\nIf you didn't request this, ignore this email.`
    });

    await ActivityLog.create({ actorUserId: user._id, action: "user.password_reset_requested", entityType: "User", entityId: user._id });
    return res.json({ ok: true });
  } catch (err) {
    return next(err);
  }
});

router.post("/reset-password", async (req, res, next) => {
  try {
    const { email, token, newPassword } = req.body || {};
    if (!email || !token || !newPassword) return res.status(400).json({ error: "Missing fields" });
    if (String(newPassword).length < 8) return res.status(400).json({ error: "Password must be at least 8 characters" });

    const user = await User.findOne({ email: String(email).toLowerCase().trim() });
    if (!user || !user.passwordResetTokenHash) return res.status(400).json({ error: "Invalid reset token" });
    if (!user.passwordResetExpiresAt || user.passwordResetExpiresAt < new Date()) {
      return res.status(400).json({ error: "Reset token expired" });
    }

    const tokenHash = crypto.createHash("sha256").update(String(token)).digest("hex");
    if (tokenHash !== user.passwordResetTokenHash) return res.status(400).json({ error: "Invalid reset token" });

    user.passwordHash = await bcrypt.hash(String(newPassword), 10);
    user.passwordResetTokenHash = undefined;
    user.passwordResetExpiresAt = undefined;
    await user.save();

    await ActivityLog.create({ actorUserId: user._id, action: "user.password_reset", entityType: "User", entityId: user._id });
    return res.json({ ok: true });
  } catch (err) {
    return next(err);
  }
});

module.exports = router;

