const mongoose = require('mongoose');

const contestQuestionSchema = new mongoose.Schema(
  {
    contestId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Contest',
      required: true,
      index: true,
    },
    title: {
      type: String,
      required: true,
      trim: true,
    },
    prompt: {
      type: String,
      required: true,
    },
    difficulty: {
      type: String,
      enum: ['easy', 'medium', 'hard'],
      default: 'medium',
    },
    marks: {
      type: Number,
      default: 40,
      min: 1,
    },
    xpReward: {
      type: Number,
      default: 40,
    },
    topics: [{ type: String, trim: true }],
    options: [
      {
        label: String,
        text: String,
        isCorrect: Boolean,
      },
    ],
    sampleInput: { type: String, default: '' },
    sampleOutput: { type: String, default: '' },
    order: { type: Number, default: 1 },
  },
  { timestamps: true }
);

module.exports = mongoose.model('ContestQuestion', contestQuestionSchema);
