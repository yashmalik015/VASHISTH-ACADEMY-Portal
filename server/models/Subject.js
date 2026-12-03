const mongoose = require('mongoose');

const subjectSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Subject name is required'],
      trim: true,
    },
    code: {
      type: String,
      required: [true, 'Subject code is required'],
      trim: true,
      uppercase: true,
    },
    classId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Class',
      required: true,
      index: true,
    },
    description: {
      type: String,
      default: '',
      maxlength: 600,
    },
    icon: {
      type: String,
      default: 'BookOpen',
    },
    iconUrl: {
      type: String,
      default: '',
    },
    color: {
      type: String,
      default: '#3F22D3',
    },
    teacherName: {
      type: String,
      default: 'Vashisth Faculty',
    },
    teacherEmail: {
      type: String,
      default: '',
    },
    credits: {
      type: Number,
      default: 4,
      min: 1,
      max: 10,
    },
    attendanceCutoff: {
      type: Number,
      default: 75,
      min: 0,
      max: 100,
    },
    provisionalScorecardVisible: {
      type: Boolean,
      default: true,
    },
    isActive: {
      type: Boolean,
      default: true,
    },
  },
  { timestamps: true }
);

subjectSchema.index({ classId: 1, code: 1 }, { unique: true });

module.exports = mongoose.model('Subject', subjectSchema);
