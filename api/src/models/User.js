const { Schema, model } = require("mongoose");

const UserSchema = new Schema(
  {
    fullName: { type: String, required: true, trim: true, maxlength: 120 },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    passwordHash: { type: String },
    phone: { type: String, required: true, trim: true, maxlength: 30 },
    district: { type: String, required: true, trim: true, maxlength: 60 },
    age: { type: Number, required: true, min: 0, max: 120 },
    gender: { type: String, required: true, enum: ["Male", "Female", "Other"] },

    role: { type: String, default: "user", enum: ["user", "admin", "pharmacy_partner", "doctor"] },
    isActive: { type: Boolean, default: true },

    googleId: { type: String },
    profilePhotoFileId: { type: Schema.Types.ObjectId },

    bloodGroup: { type: String, default: "" },
    knownConditions: { type: [String], default: [] },
    allergies: { type: [String], default: [] },

    emergencyContactName: { type: String, default: "", trim: true, maxlength: 120 },
    emergencyContactPhone: { type: String, default: "", trim: true, maxlength: 30 },
    healthCardEnabled: { type: Boolean, default: false },
    healthCardToken: { type: String, unique: true, sparse: true, index: true }

    savedHospitals: { type: [String], default: [] },
    savedPharmacies: { type: [Schema.Types.ObjectId], default: [] },
    savedPosts: { type: [Schema.Types.ObjectId], default: [] },

    passwordResetTokenHash: { type: String },
    passwordResetExpiresAt: { type: Date }
  },
  { timestamps: true }
);

module.exports = model("User", UserSchema);
