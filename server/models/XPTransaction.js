const mongoose = require('mongoose');

const xpTransactionSchema = new mongoose.Schema(
  {
    studentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    amount: {
      type: Number,
      required: true,
      min: 0,
    },
    sourceType: {
      type: String,
      enum: ['lecture', 'assignment', 'quiz', 'contest', 'target', 'qotd', 'mock_interview', 'bonus'],
      required: true,
    },
    sourceId: {
      type: mongoose.Schema.Types.ObjectId,
      default: null,
    },
    description: {
      type: String,
      required: true,
    },
  },
  { timestamps: true }
);

xpTransactionSchema.index(
  { studentId: 1, sourceType: 1, sourceId: 1 },
  {
    unique: true,
    partialFilterExpression: { sourceId: { $type: 'objectId' } },
  }
);

module.exports = mongoose.model('XPTransaction', xpTransactionSchema);
