const mongoose = require('mongoose');

const academySettingSchema = new mongoose.Schema(
  {
    key: {
      type: String,
      default: 'global',
      unique: true,
    },
    academyName: {
      type: String,
      default: 'Vashisth Academy',
    },
    tagline: {
      type: String,
      default: 'Learn. Practice. Achieve.',
    },
    logoUrl: {
      type: String,
      default: '/logo.jpg',
    },
    supportEmail: {
      type: String,
      default: 'support@vashisthacademy.edu',
    },
    defaultProvisionalVisible: {
      type: Boolean,
      default: true,
    },
    xpConfig: {
      lectureComplete: { type: Number, default: 30 },
      assignmentSubmit: { type: Number, default: 80 },
      quizComplete: { type: Number, default: 50 },
      contestParticipate: { type: Number, default: 200 },
      targetComplete: { type: Number, default: 25 },
      qotdCorrect: { type: Number, default: 40 },
    },
    gradingScale: [
      {
        minPercentage: Number,
        grade: String,
        gpa: Number,
      },
    ],
    notificationPrefs: {
      emailOnAnnouncement: { type: Boolean, default: true },
      emailOnScorecardPublish: { type: Boolean, default: true },
      socketRealtimeEnabled: { type: Boolean, default: true },
    },
    adminEmails: [{ type: String, lowercase: true, trim: true }],
  },
  { timestamps: true }
);

module.exports = mongoose.model('AcademySetting', academySettingSchema);
