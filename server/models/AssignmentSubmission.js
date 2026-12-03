const mongoose = require('mongoose');

const assignmentSubmissionSchema = new mongoose.Schema(
  {
    assignmentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Assignment',
      required: true,
      index: true,
    },
    studentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    subjectId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Subject',
      required: true,
      index: true,
    },
    textResponse: {
      type: String,
      default: '',
    },
    codeResponse: {
      type: String,
      default: '',
    },
    codeLanguage: {
      type: String,
      default: 'javascript',
    },
    questionAnswers: [
      {
        questionId: { type: mongoose.Schema.Types.ObjectId, ref: 'AssignmentQuestion' },
        answerText: String,
        codeText: String,
      },
    ],
    attachments: [
      {
        name: String,
        url: String,
        mimeType: String,
      },
    ],
    status: {
      type: String,
      enum: [
        'Not Started',
        'In Progress',
        'Submitted',
        'Under Review',
        'Completed',
        'Rejected',
        'Overdue',
      ],
      default: 'Submitted',
      index: true,
    },
    marksObtained: {
      type: Number,
      default: null,
      min: 0,
    },
    teacherFeedback: {
      type: String,
      default: '',
    },
    evaluatedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    evaluatedAt: {
      type: Date,
      default: null,
    },
    xpAwarded: {
      type: Number,
      default: 0,
      min: 0,
    },
    submittedAt: {
      type: Date,
      default: Date.now,
    },
    attemptNumber: {
      type: Number,
      default: 1,
    },
  },
  { timestamps: true }
);

assignmentSubmissionSchema.index({ assignmentId: 1, studentId: 1 });

module.exports = mongoose.model('AssignmentSubmission', assignmentSubmissionSchema);
