const mongoose = require('mongoose');

const questionOfTheDaySchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: true,
      trim: true,
    },
    prompt: {
      type: String,
      required: true,
    },
    subjectTag: {
      type: String,
      default: 'General Aptitude',
    },
    classId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Class',
      default: null,
    },
    options: [
      {
        label: { type: String, required: true },
        text: { type: String, required: true },
        isCorrect: { type: Boolean, default: false },
      },
    ],
    explanation: {
      type: String,
      default: '',
    },
    xpReward: {
      type: Number,
      default: 40,
    },
    expiresAt: {
      type: Date,
      default: () => new Date(Date.now() + 24 * 3600000),
    },
    isActive: {
      type: Boolean,
      default: true,
      index: true,
    },
    attempts: [
      {
        studentId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
        selectedOption: String,
        isCorrect: Boolean,
        attemptedAt: { type: Date, default: Date.now },
      },
    ],
  },
  { timestamps: true }
);

module.exports = mongoose.model('QuestionOfTheDay', questionOfTheDaySchema);
