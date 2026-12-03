const mongoose = require('mongoose');

const mockInterviewSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: true,
      trim: true,
    },
    category: {
      type: String,
      enum: ['Conceptual Viva', 'Problem Solving', 'Coding Challenge', 'Board Oral Prep'],
      default: 'Conceptual Viva',
    },
    subjectId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Subject',
      required: true,
      index: true,
    },
    classId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Class',
      required: true,
      index: true,
    },
    difficulty: {
      type: String,
      enum: ['easy', 'medium', 'hard'],
      default: 'medium',
    },
    instructions: {
      type: String,
      default: '',
    },
    questions: [
      {
        prompt: { type: String, required: true },
        codingChallenge: { type: Boolean, default: false },
        expectedPoints: { type: String, default: '' },
        marks: { type: Number, default: 25 },
      },
    ],
    totalMarks: {
      type: Number,
      default: 100,
    },
    xpReward: {
      type: Number,
      default: 60,
    },
    isPublished: {
      type: Boolean,
      default: true,
    },
    attempts: [
      {
        studentId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
        responses: [{ questionIndex: Number, answerText: String, codeText: String }],
        score: { type: Number, default: null },
        feedback: { type: String, default: '' },
        status: { type: String, enum: ['Submitted', 'Evaluated'], default: 'Submitted' },
        attemptedAt: { type: Date, default: Date.now },
      },
    ],
  },
  { timestamps: true }
);

module.exports = mongoose.model('MockInterview', mockInterviewSchema);
