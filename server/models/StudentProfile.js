const mongoose = require('mongoose');

const studentProfileSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      unique: true,
      index: true,
    },
    studentId: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },
    classId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Class',
      default: null,
      index: true,
    },
    bio: {
      type: String,
      maxlength: 500,
      default: '',
    },
    guardianName: {
      type: String,
      trim: true,
      default: '',
    },
    guardianPhone: {
      type: String,
      trim: true,
      default: '',
    },
    address: {
      type: String,
      maxlength: 300,
      default: '',
    },
    totalXP: {
      type: Number,
      default: 0,
      min: 0,
      index: true,
    },
    streakDays: {
      type: Number,
      default: 1,
      min: 0,
    },
    badges: [
      {
        title: String,
        icon: String,
        earnedAt: { type: Date, default: Date.now },
      },
    ],
  },
  { timestamps: true }
);

module.exports = mongoose.model('StudentProfile', studentProfileSchema);
