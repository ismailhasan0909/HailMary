const { Schema, model } = require("mongoose");

const BloodDonorSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, required: true, unique: true, index: true },
    fullName: { type: String, required: true, trim: true, maxlength: 120 },
    bloodGroup: {
      type: String,
      required: true,
      enum: ["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"]
    },
    district: { type: String, required: true, trim: true, maxlength: 60 },
    phone: { type: String, required: true, trim: true, maxlength: 30 },
    area: { type: String, default: "", trim: true, maxlength: 120 },
    available: { type: Boolean, default: true },
    lastDonatedAt: { type: Date },
    notes: { type: String, default: "", trim: true, maxlength: 200 }
  },
  { timestamps: true }
);

BloodDonorSchema.index({ bloodGroup: 1, district: 1, available: 1 });

module.exports = model("BloodDonor", BloodDonorSchema);
