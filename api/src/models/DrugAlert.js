const { Schema, model } = require("mongoose");

const DrugAlertSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, required: true, index: true },
    drugQuery: { type: String, required: true, trim: true, maxlength: 140 },
    district: { type: String, default: "", trim: true, maxlength: 60 },
    active: { type: Boolean, default: true },
    lastNotifiedAt: { type: Date }
  },
  { timestamps: true }
);

module.exports = model("DrugAlert", DrugAlertSchema);

