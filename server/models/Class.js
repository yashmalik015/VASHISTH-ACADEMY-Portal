const mongoose = require('mongoose');

const classSchema = new mongoose.Schema(
  {
    number: {
      type: Number,
      required: true,
      unique: true,
      min: 1,
      max: 12,
      index: true,
    },
    name: {
      type: String,
      required: true,
      trim: true,
    },
    slug: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      index: true,
    },
    levelBadge: {
      type: String,
      default: 'Academic Track',
    },
    description: {
      type: String,
      required: true,
      maxlength: 600,
    },
    illustrationKey: {
      type: String,
      default: 'foundations',
    },
    accentColor: {
      type: String,
      default: '#3F22D3',
    },
    faculty: [
      {
        name: { type: String, required: true },
        subject: { type: String, default: '' },
        qualification: { type: String, default: '' },
        avatar: { type: String, default: '' },
      },
    ],
    subjectsCount: {
      type: Number,
      default: 0,
    },
    isActive: {
      type: Boolean,
      default: true,
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model('Class', classSchema);
