const mongoose = require('mongoose');

const scorecardComponentValueSchema = new mongoose.Schema(
  {
    componentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'AssessmentComponent',
      default: null,
    },
    name: {
      type: String,
      required: true,
      trim: true,
    },
    topic: {
      type: String,
      trim: true,
      default: '',
    },
    marksObtained: {
      type: Number,
      default: null,
      min: 0,
    },
    totalMarks: {
      type: Number,
      required: true,
      min: 1,
      default: 100,
    },
    currentWeightage: {
      type: Number,
      required: true,
      min: 0,
      max: 100,
      default: 10,
    },
    finalWeightage: {
      type: Number,
      min: 0,
      max: 100,
      default: null,
    },
  },
  { _id: true }
);

const scorecardSchema = new mongoose.Schema(
  {
    studentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    classId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Class',
      required: true,
      index: true,
    },
    subjectId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Subject',
      required: true,
      index: true,
    },
    academicTerm: {
      type: String,
      default: '2026-2027',
    },
    components: [scorecardComponentValueSchema],
    attendanceAttended: {
      type: Number,
      default: 0,
      min: 0,
    },
    attendanceTotal: {
      type: Number,
      default: 0,
      min: 0,
    },
    attendanceCutoff: {
      type: Number,
      default: 75,
      min: 0,
      max: 100,
    },
    weightedPercentage: {
      type: Number,
      default: null,
    },
    grade: {
      type: String,
      default: '-',
    },
    gpa: {
      type: Number,
      default: null,
    },
    isPublished: {
      type: Boolean,
      default: false,
      index: true,
    },
    allowProvisionalView: {
      type: Boolean,
      default: true,
    },
    lastUpdatedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    publishedAt: {
      type: Date,
      default: null,
    },
  },
  { timestamps: true }
);

scorecardSchema.index({ studentId: 1, subjectId: 1, academicTerm: 1 }, { unique: true });

module.exports = mongoose.model('Scorecard', scorecardSchema);
