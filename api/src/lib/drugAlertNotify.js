const Drug = require("../models/Drug");
const DrugAlert = require("../models/DrugAlert");
const User = require("../models/User");
const { sendMailOptional } = require("./mailer");

function escapeRegex(s) {
  return String(s).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function drugNameOrFilter(q) {
  const rx = { $regex: escapeRegex(String(q).trim()), $options: "i" };
  return [{ drugName: rx }, { genericName: rx }, { brandName: rx }];
}

/** In-stock drugs from approved pharmacies matching an alert query (and optional district). */
async function findInventoryForAlert(alert) {
  const district = alert.district ? String(alert.district).trim() : "";
  const pipeline = [
    { $match: { $or: drugNameOrFilter(alert.drugQuery), quantityAvailable: { $gt: 0 } } },
    {
      $lookup: {
        from: "pharmacies",
        localField: "pharmacyId",
        foreignField: "_id",
        as: "pharmacy"
      }
    },
    { $unwind: "$pharmacy" },
    {
      $match: {
        "pharmacy.approved": true,
        ...(district ? { "pharmacy.district": district } : {})
      }
    },
    { $sort: { pricePerUnitBDT: 1 } },
    { $limit: 5 }
  ];
  return Drug.aggregate(pipeline);
}

async function notifyUserForAlert(alert, matches) {
  if (!matches.length) return { emailed: false };
  if (alert.lastNotifiedAt) return { emailed: false, skipped: true };

  const user = await User.findById(alert.userId).lean();
  if (!user?.email) return { emailed: false };

  const lines = matches.map((m) => {
    const p = m.pharmacy || {};
    return `• ${m.drugName} — ${m.pricePerUnitBDT} BDT/${m.unit || "unit"} at ${p.shopName || "Pharmacy"} (${p.district || ""})`;
  });

  const subject = `ShushthoAI: ${alert.drugQuery} is in stock`;
  const text = `Good news! A medicine matching "${alert.drugQuery}" is now available:\n\n${lines.join("\n")}\n\nOpen ShushthoAI → Pharmacy to compare prices.\n\nConsult your doctor before taking any medication.`;

  const mailed = await sendMailOptional({ to: user.email, subject, text });
  if (mailed.sent) {
    await DrugAlert.updateOne({ _id: alert._id }, { $set: { lastNotifiedAt: new Date() } });
  }
  return { emailed: mailed.sent };
}

function drugMatchesAlertQuery(drug, drugQuery) {
  const pattern = new RegExp(escapeRegex(String(drugQuery).trim()), "i");
  return [drug.drugName, drug.genericName, drug.brandName].some((f) => f && pattern.test(String(f)));
}

/** After inventory changes, email users with matching active alerts (once per alert). */
async function notifyAlertsForDrug(drug) {
  if (!drug || Number(drug.quantityAvailable) <= 0) return;

  const alerts = await DrugAlert.find({ active: true, lastNotifiedAt: { $exists: false } }).limit(100);

  for (const alert of alerts) {
    if (!drugMatchesAlertQuery(drug, alert.drugQuery)) continue;
    const matches = await findInventoryForAlert(alert);
    if (matches.length) await notifyUserForAlert(alert, matches);
  }
}

/** Attach live inventory matches to each user alert (for the UI). */
async function enrichAlertsWithMatches(alerts) {
  const out = [];
  for (const alert of alerts) {
    const matches = await findInventoryForAlert(alert);
    out.push({
      ...alert,
      inStock: matches.length > 0,
      matches: matches.map((m) => ({
        drugName: m.drugName,
        pricePerUnitBDT: m.pricePerUnitBDT,
        unit: m.unit,
        quantityAvailable: m.quantityAvailable,
        pharmacyName: m.pharmacy?.shopName,
        district: m.pharmacy?.district,
        contactNumber: m.pharmacy?.contactNumber
      }))
    });
  }
  return out;
}

module.exports = {
  findInventoryForAlert,
  notifyAlertsForDrug,
  enrichAlertsWithMatches,
  notifyUserForAlert
};
