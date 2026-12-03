const mongoose = require('mongoose');

const lectureSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: [true, 'Lecture title is required'],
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
    courseId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Course',
      default: null,
      index: true,
    },
    moduleId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Module',
      default: null,
      index: true,
    },
    topic: {
      type: String,
      trim: true,
      default: 'Core Concepts',
      index: true,
    },
    videoUrl: {
      type: String,
      default: '',
    },
    thumbnailUrl: {
      type: String,
      default: '',
    },
    durationSeconds: {
      type: Number,
      default: 2700,
      min: 1,
    },
    durationLabel: {
      type: String,
      default: '00:45:00',
    },
    notesUrl: {
      type: String,
      default: '',
    },
    notesName: {
      type: String,
      default: '',
    },
    attachments: [
      {
        name: String,
        url: String,
        mimeType: String,
      },
    ],
    xpReward: {
      type: Number,
      default: 30,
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
      index: true,
    },
    order: {
      type: Number,
      default: 1,
    },
    isPublished: {
      type: Boolean,
      default: true,
      index: true,
    },
  },
  { timestamps: true }
);

lectureSchema.index({ subjectId: 1, releaseDate: -1 });

module.exports = mongoose.model('Lecture', lectureSchema);
