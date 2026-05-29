const express = require("express");
const { nanoid } = require("nanoid");

const User = require("../models/User");
const ActivityLog = require("../models/ActivityLog");
const { aiQuotaRequired } = require("../middleware/aiQuota");
const { aiGenerateText } = require("../lib/ai");

const router = express.Router();

function parseMedicineList(raw) {
  if (Array.isArray(raw)) {
    return raw.map(String).map((s) => s.trim()).filter(Boolean).slice(0, 15);
  }
  return String(raw || "")
    .split(/[,;\n]+/)
    .map((s) => s.trim())
    .filter(Boolean)
    .slice(0, 15);
}

/** AI checks interactions between multiple medicines + user allergies/conditions. */
router.post("/interactions", aiQuotaRequired, async (req, res, next) => {
  try {
    const { medicines, useProfileContext = true } = req.body || {};
    const list = parseMedicineList(medicines);
    if (list.length < 2) {
      return res.status(400).json({ error: "Add at least 2 medicines to check interactions" });
    }

    const user = useProfileContext ? await User.findById(req.user._id).lean() : null;
    const allergies = (user?.allergies || []).join(", ") || "None listed";
    const conditions = (user?.knownConditions || []).join(", ") || "None listed";
    const bloodGroup = user?.bloodGroup || "Unknown";

    const system = `You are ShushthoAI Medicine Interaction Checker for Bangladesh.
Analyze the listed medicines together. Be practical for local brand/generic names (Napa, Seclo, Napa Extend, Metformin, etc.).
Rules:
- Flag dangerous or common problematic combinations (severity: High / Medium / Low)
- Note duplicate ingredients (e.g., two paracetamol products)
- Consider listed allergies and conditions
- Suggest what to ask a pharmacist or doctor
- Do NOT prescribe doses or tell user to stop medicine without doctor
- Keep response structured with short sections and bullet points
Always end with: "Consult your doctor or pharmacist before changing any medication."`;

    const userPrompt = `Medicines to check (${list.length}):
${list.map((m, i) => `${i + 1}. ${m}`).join("\n")}

Patient context:
- Blood group: ${bloodGroup}
- Allergies: ${allergies}
- Known conditions: ${conditions}
- District: ${user?.district || "N/A"}

Return:
1) Overall risk level (Low / Medium / High) — one line
2) Interaction warnings (bullets with severity)
3) Duplicate-ingredient check
4) Allergy-related cautions
5) Practical next steps in Bangladesh (pharmacy/doctor)`;

    const text = await aiGenerateText({ system, user: userPrompt, temperature: 0.25 });
    await ActivityLog.create({
      actorUserId: req.user._id,
      action: "ai.med_interactions",
      entityType: "User",
      entityId: req.user._id,
      meta: { count: list.length }
    });
    res.json({ text, medicines: list, quota: req.aiUsage });
  } catch (err) {
    next(err);
  }
});

router.get("/health-card", async (req, res, next) => {
  try {
    const user = await User.findById(req.user._id).lean();
    if (!user) return res.status(404).json({ error: "Not found" });
    const origin = process.env.APP_ORIGIN || "http://localhost:3000";
    const shareUrl =
      user.healthCardEnabled && user.healthCardToken
        ? `${origin}/#/emergency-card/${user.healthCardToken}`
        : "";
    res.json({
      healthCard: {
        fullName: user.fullName,
        phone: user.phone,
        district: user.district,
        age: user.age,
        gender: user.gender,
        bloodGroup: user.bloodGroup,
        knownConditions: user.knownConditions || [],
        allergies: user.allergies || [],
        emergencyContactName: user.emergencyContactName || "",
        emergencyContactPhone: user.emergencyContactPhone || "",
        enabled: Boolean(user.healthCardEnabled),
        shareUrl
      }
    });
  } catch (err) {
    next(err);
  }
});

router.patch("/health-card", async (req, res, next) => {
  try {
    const allowed = [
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
    if (req.body?.knownConditions && typeof req.body.knownConditions === "string") {
      patch.knownConditions = String(req.body.knownConditions)
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean)
        .slice(0, 20);
    }
    if (req.body?.allergies && typeof req.body.allergies === "string") {
      patch.allergies = String(req.body.allergies)
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean)
        .slice(0, 20);
    }
    const user = await User.findByIdAndUpdate(req.user._id, patch, { new: true }).lean();
    await ActivityLog.create({
      actorUserId: req.user._id,
      action: "safety.health_card_update",
      entityType: "User",
      entityId: req.user._id
    });
    res.json({ ok: true, healthCard: user });
  } catch (err) {
    next(err);
  }
});

router.post("/health-card/share", async (req, res, next) => {
  try {
    const user = await User.findById(req.user._id);
    if (!user) return res.status(404).json({ error: "Not found" });
    if (!user.healthCardToken) user.healthCardToken = nanoid(24);
    user.healthCardEnabled = true;
    await user.save();
    const origin = process.env.APP_ORIGIN || "http://localhost:3000";
    const shareUrl = `${origin}/#/emergency-card/${user.healthCardToken}`;
    await ActivityLog.create({
      actorUserId: req.user._id,
      action: "safety.health_card_share_enable",
      entityType: "User",
      entityId: req.user._id
    });
    res.json({ enabled: true, shareUrl, token: user.healthCardToken });
  } catch (err) {
    next(err);
  }
});

router.post("/health-card/share/disable", async (req, res, next) => {
  try {
    await User.updateOne({ _id: req.user._id }, { $set: { healthCardEnabled: false } });
    await ActivityLog.create({
      actorUserId: req.user._id,
      action: "safety.health_card_share_disable",
      entityType: "User",
      entityId: req.user._id
    });
    res.json({ enabled: false });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
