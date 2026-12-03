const mongoose = require('mongoose');

const assignmentSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: [true, 'Assignment title is required'],
      trim: true,
    },
    description: {
      type: String,
      default: '',
    },
    instructions: {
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
    moduleId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Module',
      default: null,
    },
    type: {
      type: String,
      enum: ['In Class', 'Post Class', 'Homework'],
      default: 'In Class',
    },
    difficulty: {
      type: String,
      enum: ['easy', 'medium', 'hard'],
      default: 'medium',
      index: true,
    },
    totalMarks: {
      type: Number,
      default: 100,
      min: 1,
    },
    xpReward: {
      type: Number,
      default: 80,
      min: 0,
    },
    xpMultiplier: {
      type: Number,
      default: 2,
      min: 1,
    },
    releaseDate: {
      type: Date,
      default: Date.now,
    },
    deadline: {
      type: Date,
      required: [true, 'Deadline is required'],
      index: true,
    },
    attachments: [
      {
        name: String,
        url: String,
        mimeType: String,
      },
    ],
    allowFileUpload: {
      type: Boolean,
      default: true,
    },
    allowTextResponse: {
      type: Boolean,
      default: true,
    },
    allowCodeSubmission: {
      type: Boolean,
      default: false,
    },
    topics: [{ type: String, trim: true }],
    pastInterviewQuestion: {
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

module.exports = mongoose.model('Assignment', assignmentSchema);
