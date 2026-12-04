const mongoose = require('mongoose');
const argon2 = require('argon2');
const bcrypt = require('bcryptjs');

const userSchema = new mongoose.Schema(
  {
    fullName: {
      type: String,
      required: [true, 'Full name is required'],
      trim: true,
      minlength: 2,
      maxlength: 120,
    },
    email: {
      type: String,
      required: [true, 'Email is required'],
      unique: true,
      lowercase: true,
      trim: true,
      index: true,
    },
    passwordHash: {
      type: String,
      select: false,
    },
    phone: {
      type: String,
      trim: true,
      default: '',
    },
    role: {
      type: String,
      enum: ['student', 'teacher', 'admin'],
      default: 'student',
      index: true,
    },
    googleId: {
      type: String,
      sparse: true,
      index: true,
    },
    avatar: {
      type: String,
      default: '',
    },
    isEmailVerified: {
      type: Boolean,
      default: false,
    },
    emailVerificationToken: {
      type: String,
      select: false,
    },
    resetPasswordToken: {
      type: String,
      select: false,
    },
    resetPasswordExpires: {
      type: Date,
      select: false,
    },
    isActive: {
      type: Boolean,
      default: true,
      index: true,
    },
    mustChangePassword: {
      type: Boolean,
      default: false,
    },
    needsOnboarding: {
      type: Boolean,
      default: false,
    },
    classId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Class',
      default: null,
      index: true,
    },
    studentId: {
      type: String,
      unique: true,
      sparse: true,
      index: true,
    },
    enrolledSubjects: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Subject',
      },
    ],
    lastLoginAt: {
      type: Date,
      default: null,
    },
    tokenVersion: {
      type: Number,
      default: 0,
    },
    passwordChangedAt: {
      type: Date,
      default: null,
    },
    failedLoginAttempts: {
      type: Number,
      default: 0,
      select: false,
    },
    lockUntil: {
      type: Date,
      default: null,
      select: false,
    },
    mfaEnabled: {
      type: Boolean,
      default: false,
    },
    mfaSecret: {
      type: String,
      select: false,
      default: '',
    },
    mfaRecoveryHashes: {
      type: [String],
      select: false,
      default: [],
    },
  },
  { timestamps: true }
);

userSchema.methods.comparePassword = async function comparePassword(plainText) {
  if (!this.passwordHash || typeof plainText !== 'string') return false;
  if (this.passwordHash.startsWith('$argon2')) {
    try {
      return await argon2.verify(this.passwordHash, plainText);
    } catch {
      return false;
    }
  }
  return bcrypt.compare(plainText, this.passwordHash);
};

userSchema.methods.needsPasswordRehash = function needsPasswordRehash() {
  if (!this.passwordHash) return false;
  return !this.passwordHash.startsWith('$argon2id$');
};

userSchema.statics.hashPassword = async function hashPassword(plainText) {
  return argon2.hash(String(plainText), {
    type: argon2.argon2id,
    memoryCost: 19456, // OWASP ASVS / Cheat Sheet baseline (19 MiB)
    timeCost: 2,
    parallelism: 1,
  });
};

userSchema.methods.toSafeJSON = function toSafeJSON() {
  return {
    _id: this._id,
    fullName: this.fullName,
    email: this.email,
    phone: this.phone,
    role: this.role,
    avatar: this.avatar,
    isEmailVerified: this.isEmailVerified,
    isActive: this.isActive,
    mustChangePassword: this.mustChangePassword,
    needsOnboarding: Boolean(this.needsOnboarding),
    mfaEnabled: Boolean(this.mfaEnabled),
    classId: this.classId,
    studentId: this.studentId,
    enrolledSubjects: this.enrolledSubjects,
    lastLoginAt: this.lastLoginAt,
    createdAt: this.createdAt,
  };
};

module.exports = mongoose.model('User', userSchema);
