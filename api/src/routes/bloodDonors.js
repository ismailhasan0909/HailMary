const express = require("express");
const BloodDonor = require("../models/BloodDonor");
const ActivityLog = require("../models/ActivityLog");
const { aiQuotaRequired } = require("../middleware/aiQuota");
const { aiGenerateText } = require("../lib/ai");

const router = express.Router();

const BLOOD_GROUPS = ["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"];

/** Who can receive from whom (educational, not medical prescription). */
const COMPATIBILITY = {
  "O-": { canDonateTo: ["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"], canReceiveFrom: ["O-"] },
  "O+": { canDonateTo: ["A+", "B+", "AB+", "O+"], canReceiveFrom: ["O+", "O-"] },
  "A-": { canDonateTo: ["A+", "A-", "AB+", "AB-"], canReceiveFrom: ["A-", "O-"] },
  "A+": { canDonateTo: ["A+", "AB+"], canReceiveFrom: ["A+", "A-", "O+", "O-"] },
  "B-": { canDonateTo: ["B+", "B-", "AB+", "AB-"], canReceiveFrom: ["B-", "O-"] },
  "B+": { canDonateTo: ["B+", "AB+"], canReceiveFrom: ["B+", "B-", "O+", "O-"] },
  "AB-": { canDonateTo: ["AB+", "AB-"], canReceiveFrom: ["AB-", "A-", "B-", "O-"] },
  "AB+": { canDonateTo: ["AB+"], canReceiveFrom: ["AB+", "AB-", "A+", "A-", "B+", "B-", "O+", "O-"] }
};

router.get("/compatibility", (_req, res) => {
  res.json({ groups: BLOOD_GROUPS, compatibility: COMPATIBILITY });
});

router.get("/me", async (req, res, next) => {
  try {
    const listing = await BloodDonor.findOne({ userId: req.user._id }).lean();
    res.json({ listing });
  } catch (err) {
    next(err);
  }
});

router.post("/register", async (req, res, next) => {
  try {
    const { bloodGroup, district, phone, area, notes, available, lastDonatedAt } = req.body || {};
    if (!bloodGroup || !district || !phone) {
      return res.status(400).json({ error: "bloodGroup, district, and phone are required" });
    }
    if (!BLOOD_GROUPS.includes(String(bloodGroup))) {
      return res.status(400).json({ error: "Invalid blood group" });
    }

    const listing = await BloodDonor.findOneAndUpdate(
      { userId: req.user._id },
      {
        userId: req.user._id,
        fullName: req.user.fullName,
        bloodGroup: String(bloodGroup),
        district: String(district).trim(),
        phone: String(phone).trim(),
        area: area ? String(area).trim() : "",
        notes: notes ? String(notes).trim().slice(0, 200) : "",
        available: available !== false && available !== "false",
        ...(lastDonatedAt ? { lastDonatedAt: new Date(lastDonatedAt) } : {})
      },
      { upsert: true, new: true }
    );

    await ActivityLog.create({
      actorUserId: req.user._id,
      action: "blood_donor.register",
      entityType: "BloodDonor",
      entityId: listing._id
    });
    res.json({ listing });
  } catch (err) {
    next(err);
  }
});

router.patch("/availability", async (req, res, next) => {
  try {
    const { available } = req.body || {};
    const listing = await BloodDonor.findOneAndUpdate(
      { userId: req.user._id },
      { $set: { available: Boolean(available) } },
      { new: true }
    );
    if (!listing) return res.status(404).json({ error: "Register as a donor first" });
    res.json({ listing });
  } catch (err) {
    next(err);
  }
});

router.delete("/me", async (req, res, next) => {
  try {
    await BloodDonor.deleteOne({ userId: req.user._id });
    await ActivityLog.create({
      actorUserId: req.user._id,
      action: "blood_donor.remove",
      entityType: "User",
      entityId: req.user._id
    });
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

router.get("/search", async (req, res, next) => {
  try {
    const { bloodGroup, district, availableOnly } = req.query;
    if (!bloodGroup) return res.status(400).json({ error: "bloodGroup required" });

    const needed = String(bloodGroup);
    const compat = COMPATIBILITY[needed] || null;
    // Patient needs `needed` — list donors whose blood group can donate to that type
    const donorGroups = compat?.canReceiveFrom?.length ? compat.canReceiveFrom : [needed];

    const filter = {
      bloodGroup: { $in: donorGroups },
      ...(district ? { district: String(district) } : {}),
      ...(String(availableOnly) !== "0" ? { available: true } : {})
    };

    const donors = await BloodDonor.find(filter).sort({ updatedAt: -1 }).limit(50).lean();

    res.json({
      donors,
      count: donors.length,
      compatibility: compat,
      donorGroupsSearched: donorGroups,
      emergencyNumbers: ["999", "16263"]
    });
  } catch (err) {
    next(err);
  }
});

/** AI: urgent blood need — who can donate, what to say at hospital, Bangladesh context. */
router.post("/ai/urgent-guide", aiQuotaRequired, async (req, res, next) => {
  try {
    const { bloodGroup, district, patientAge, unitsNeeded } = req.body || {};
    if (!bloodGroup) return res.status(400).json({ error: "bloodGroup required" });

    const needed = String(bloodGroup);
    const compat = COMPATIBILITY[needed];
    const donorGroups = compat?.canReceiveFrom?.length ? compat.canReceiveFrom : [needed];

    const matches = await BloodDonor.find({
      bloodGroup: { $in: donorGroups },
      ...(district ? { district: String(district) } : {}),
      available: true
    })
      .sort({ updatedAt: -1 })
      .limit(15)
      .lean();

    const system = `You are ShushthoAI Blood Donor Assistant for Bangladesh.
Help families find blood during emergencies. Be calm, practical, and short.
Mention: call 999 if life-threatening, contact hospital blood bank, use ShushthoAI donor listings.
Do not give medical transfusion instructions. Encourage verified hospital blood banks when possible.`;

    const userPrompt = `Patient needs blood group: ${bloodGroup}
District: ${district || "(any)"}
Patient age: ${patientAge || "unknown"}
Units needed: ${unitsNeeded || "unknown"}

Compatibility (who can donate TO this patient):
- Can receive from: ${(compat?.canReceiveFrom || []).join(", ")}

Registered donors on platform (JSON, may be empty):
${JSON.stringify(matches, null, 2)}

Return:
1) Who can donate (compatible groups) — bullet list
2) Step-by-step for family in Bangladesh (hospital, Red Crescent, social media — be responsible)
3) If donors listed above, how to contact them ethically (call, confirm availability)
4) Safety reminders (screening at hospital, don't pay for blood illegally)`;

    const text = await aiGenerateText({ system, user: userPrompt, temperature: 0.3 });
    await ActivityLog.create({
      actorUserId: req.user._id,
      action: "ai.blood_urgent_guide",
      entityType: "User",
      entityId: req.user._id
    });
    res.json({ text, donors: matches, compatibility: compat, quota: req.aiUsage });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
