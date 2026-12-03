const mongoose = require('mongoose');

const studentTargetSchema = new mongoose.Schema(
  {
    studentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    kind: {
      type: String,
      enum: ['target', 'advice'],
      default: 'target',
    },
    subjectId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Subject',
      default: null,
    },
    weekLabel: {
      type: String,
      trim: true,
      default: 'This Week',
    },
    title: {
      type: String,
      required: true,
      trim: true,
    },
    mentorAdvice: {
      type: String,
      trim: true,
      default: '',
    },
    assignedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    metricType: {
      type: String,
      enum: ['lectures', 'assignments', 'quiz_score', 'xp', 'custom'],
      default: 'lectures',
    },
    targetValue: {
      type: Number,
      required: true,
      min: 1,
    },
    currentValue: {
      type: Number,
      default: 0,
      min: 0,
    },
    deadline: {
      type: Date,
      default: () => new Date(Date.now() + 7 * 86400000),
    },
    completed: {
      type: Boolean,
      default: false,
    },
    xpReward: {
      type: Number,
      default: 25,
    },
    xpAwarded: {
      type: Boolean,
      default: false,
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model('StudentTarget', studentTargetSchema);
