const express = require("express");
const User = require("../models/User");
const Post = require("../models/Post");
const HospitalTest = require("../models/HospitalTest");
const Announcement = require("../models/Announcement");
const router = express.Router();

router.get("/stats", async (_req, res, next) => {
  try {
    const [hospitalsListed, usersHelped, postsShared] = await Promise.all([
      HospitalTest.countDocuments({ approved: true }),
      User.countDocuments({ isActive: true }),
      Post.countDocuments({})
    ]);
    res.json({ hospitalsListed, usersHelped, postsShared });
  } catch (err) {
    next(err);
  }
});

router.get("/announcements", async (_req, res, next) => {
  try {
    const announcements = await Announcement.find({}).sort({ createdAt: -1 }).limit(10).lean();
    res.json({ announcements });
  } catch (err) {
    next(err);
  }
});

/** Public emergency health card (read-only, token in URL — no email/phone of account login). */
router.get("/health-card/:token", async (req, res, next) => {
  try {
    const user = await User.findOne({
      healthCardToken: String(req.params.token),
      healthCardEnabled: true,
      isActive: true
    }).lean();
    if (!user) return res.status(404).json({ error: "Card not found or sharing disabled" });

    res.json({
      card: {
        fullName: user.fullName,
        district: user.district,
        age: user.age,
        gender: user.gender,
        bloodGroup: user.bloodGroup || "—",
        knownConditions: user.knownConditions || [],
        allergies: user.allergies || [],
        emergencyContactName: user.emergencyContactName || "",
        emergencyContactPhone: user.emergencyContactPhone || "",
        emergencyNumbers: ["999", "16000", "16263"]
      }
    });
  } catch (err) {
    next(err);
  }
});

module.exports = router;

