const mongoose = require('mongoose');

const contestSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: [true, 'Contest title is required'],
      trim: true,
    },
    description: {
      type: String,
      default: '',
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
    contestType: {
      type: String,
      enum: ['assignment_contest', 'quiz_contest'],
      default: 'assignment_contest',
    },
    mode: {
      type: String,
      enum: ['online', 'pen_paper'],
      default: 'online',
    },
    topic: {
      type: String,
      trim: true,
      default: '',
    },
    startTime: {
      type: Date,
      required: true,
      index: true,
    },
    endTime: {
      type: Date,
      required: true,
      index: true,
    },
    durationMinutes: {
      type: Number,
      default: 90,
      min: 5,
    },
    totalMarks: {
      type: Number,
      default: 100,
    },
    xpReward: {
      type: Number,
      default: 200,
    },
    isMashup: {
      type: Boolean,
      default: false,
    },
    isPublished: {
      type: Boolean,
      default: true,
      index: true,
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model('Contest', contestSchema);
