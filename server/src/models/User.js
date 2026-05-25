import mongoose from 'mongoose';

const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true },
    email: { type: String, required: true, lowercase: true },
    passwordHash: { type: String, required: true },
    role: { type: String, enum: ['admin', 'member'], default: 'member' },
    requestedRole: { type: String, enum: ['admin', 'member'], default: 'member' },
    department: { type: String, default: '' },
    status: { type: String, enum: ['email_unverified', 'pending', 'approved', 'rejected'], default: 'email_unverified' },
    otpHash: { type: String, default: '' },
    otpExpiresAt: { type: Date, default: null }
  },
  { timestamps: true }
);

export const User = mongoose.model('User', userSchema);
