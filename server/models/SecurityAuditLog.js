const mongoose = require('mongoose');

const securityAuditLogSchema = new mongoose.Schema(
  {
    event: {
      type: String,
      required: true,
      index: true,
      trim: true,
    },
    severity: {
      type: String,
      enum: ['info', 'low', 'medium', 'high', 'critical'],
      default: 'info',
      index: true,
    },
    outcome: {
      type: String,
      enum: ['success', 'failure', 'blocked'],
      default: 'success',
    },
    actorId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
      index: true,
    },
    actorRole: {
      type: String,
      default: 'anonymous',
    },
    actorEmailHash: {
      type: String,
      default: '',
    },
    targetType: {
      type: String,
      default: '',
    },
    targetId: {
      type: String,
      default: '',
    },
    method: {
      type: String,
      default: '',
    },
    path: {
      type: String,
      default: '',
    },
    ipHash: {
      type: String,
      default: '',
    },
    details: {
      type: mongoose.Schema.Types.Mixed,
      default: {},
    },
    createdAt: {
      type: Date,
      default: Date.now,
    },
  },
  {
    timestamps: false,
    versionKey: false,
  }
);

securityAuditLogSchema.index({ createdAt: 1 }, { expireAfterSeconds: 180 * 24 * 60 * 60 });

module.exports = mongoose.model('SecurityAuditLog', securityAuditLogSchema);
