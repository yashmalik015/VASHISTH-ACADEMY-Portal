const mongoose = require('mongoose');

const quizQuestionSchema = new mongoose.Schema(
  {
    quizId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Quiz',
      required: true,
      index: true,
    },
    type: {
      type: String,
      enum: ['mcq', 'multi_select', 'true_false', 'short_answer'],
      default: 'mcq',
    },
    questionText: {
      type: String,
      required: true,
    },
    codeSnippet: {
      type: String,
      default: '',
    },
    options: [
      {
        label: { type: String, required: true },
        text: { type: String, required: true },
        isCorrect: { type: Boolean, default: false },
      },
    ],
    correctTextAnswer: {
      type: String,
      default: '',
    },
    explanation: {
      type: String,
      default: '',
    },
    marks: {
      type: Number,
      default: 2,
      min: 1,
    },
    order: {
      type: Number,
      default: 1,
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model('QuizQuestion', quizQuestionSchema);
