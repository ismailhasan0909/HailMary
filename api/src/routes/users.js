const express = require("express");
const multer = require("multer");

const User = require("../models/User");
const Post = require("../models/Post");
const Consultation = require("../models/Consultation");
const Pharmacy = require("../models/Pharmacy");
const ActivityLog = require("../models/ActivityLog");
const { uploadBuffer } = require("../lib/gridfs");

const router = express.Router();
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 2 * 1024 * 1024 } });

router.get("/me", async (req, res) => {
  const user = await User.findById(req.user._id).lean();
  return res.json({ user });
});

router.patch("/me", async (req, res, next) => {
  try {
    const allowed = [
      "fullName",
      "phone",
      "district",
      "age",
      "gender",
      "bloodGroup",
      "knownConditions",
      "allergies",
      "emergencyContactName",
      "emergencyContactPhone"
    ];
    const patch = {};
    for (const k of allowed) {
      if (req.body?.[k] !== undefined) patch[k] = req.body[k];
    }
    const user = await User.findByIdAndUpdate(req.user._id, patch, { new: true });
    await ActivityLog.create({ actorUserId: req.user._id, action: "user.update_profile", entityType: "User", entityId: req.user._id });
    return res.json({ user });
  } catch (err) {
    return next(err);
  }
});

router.post("/me/photo", upload.single("photo"), async (req, res, next) => {
  try {
    if (!req.file) return res.status(400).json({ error: "Missing file" });

    const file = await uploadBuffer({
      buffer: req.file.buffer,
      filename: `profile_${req.user._id}_${Date.now()}`,
      contentType: req.file.mimetype
    });

    const user = await User.findByIdAndUpdate(req.user._id, { profilePhotoFileId: file._id }, { new: true });
    await ActivityLog.create({ actorUserId: req.user._id, action: "user.upload_profile_photo", entityType: "User", entityId: req.user._id });
    return res.json({ user, fileId: file._id });
  } catch (err) {
    return next(err);
  }
});

router.get("/me/posts", async (req, res, next) => {
  try {
    const posts = await Post.find({ userId: req.user._id }).sort({ createdAt: -1 }).limit(100).lean();
    res.json({ posts });
  } catch (err) {
    next(err);
  }
});

router.get("/me/consultations", async (req, res, next) => {
  try {
    const consultations = await Consultation.find({ userId: req.user._id }).sort({ updatedAt: -1 }).limit(50).lean();
    res.json({ consultations });
  } catch (err) {
    next(err);
  }
});

router.get("/me/pharmacy", async (req, res, next) => {
  try {
    const pharmacy = await Pharmacy.findOne({ ownerUserId: req.user._id }).lean();
    res.json({ pharmacy });
  } catch (err) {
    next(err);
  }
});

router.post("/me/save-hospital", async (req, res, next) => {
  try {
    const { hospitalName } = req.body || {};
    if (!hospitalName) return res.status(400).json({ error: "hospitalName required" });
    const user = await User.findById(req.user._id);
    const key = String(hospitalName).trim();
    const has = (user.savedHospitals || []).includes(key);
    user.savedHospitals = has ? user.savedHospitals.filter((x) => x !== key) : [...user.savedHospitals, key];
    await user.save();
    await ActivityLog.create({ actorUserId: req.user._id, action: "user.save_hospital", entityType: "User", entityId: req.user._id, meta: { hospitalName: key, saved: !has } });
    res.json({ saved: !has, savedHospitals: user.savedHospitals });
  } catch (err) {
    next(err);
  }
});

router.post("/me/save-pharmacy", async (req, res, next) => {
  try {
    const { pharmacyId } = req.body || {};
    if (!pharmacyId) return res.status(400).json({ error: "pharmacyId required" });
    const user = await User.findById(req.user._id);
    const id = String(pharmacyId);
    const has = (user.savedPharmacies || []).map(String).includes(id);
    user.savedPharmacies = has ? user.savedPharmacies.filter((x) => String(x) !== id) : [...user.savedPharmacies, pharmacyId];
    await user.save();
    await ActivityLog.create({ actorUserId: req.user._id, action: "user.save_pharmacy", entityType: "User", entityId: req.user._id, meta: { pharmacyId: id, saved: !has } });
    res.json({ saved: !has, savedPharmacies: user.savedPharmacies });
  } catch (err) {
    next(err);
  }
});

router.get("/me/saved", async (req, res, next) => {
  try {
    const user = await User.findById(req.user._id).lean();
    res.json({ savedHospitals: user.savedHospitals || [], savedPharmacies: user.savedPharmacies || [], savedPosts: user.savedPosts || [] });
  } catch (err) {
    next(err);
  }
});

router.delete("/me", async (req, res, next) => {
  try {
    // Soft delete: deactivate
    await User.updateOne({ _id: req.user._id }, { $set: { isActive: false } });
    await ActivityLog.create({ actorUserId: req.user._id, action: "user.deactivate", entityType: "User", entityId: req.user._id });
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
