const mongoose = require('mongoose');

const assessmentComponentSchema = new mongoose.Schema(
  {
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
    maxMarks: {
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
    order: {
      type: Number,
      default: 1,
    },
  },
  { timestamps: true }
);

assessmentComponentSchema.index({ subjectId: 1, name: 1 }, { unique: true });

module.exports = mongoose.model('AssessmentComponent', assessmentComponentSchema);
