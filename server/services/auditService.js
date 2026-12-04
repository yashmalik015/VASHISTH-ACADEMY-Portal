const crypto = require('crypto');
const mongoose = require('mongoose');
const SecurityAuditLog = require('../models/SecurityAuditLog');

const REDACTED_KEYS = new Set([
  'password',
  'passwordhash',
  'newpassword',
  'currentpassword',
  'token',
  'refreshtoken',
  'accesstoken',
  'csrftoken',
  'credential',
  'secret',
  'mfasecret',
  'authorization',
  'cookie',
  'mongodb_uri',
  'jwt_secret',
]);

function hashIdentifier(value) {
  if (!value) return '';
  return crypto.createHash('sha256').update(String(value).toLowerCase().trim()).digest('hex').slice(0, 16);
}

function sanitizeDetails(obj, depth = 0) {
  if (depth > 3 || obj === null || obj === undefined) return obj;
  if (typeof obj === 'string') return obj.slice(0, 300);
  if (typeof obj !== 'object') return obj;
  if (Array.isArray(obj)) return obj.slice(0, 20).map((item) => sanitizeDetails(item, depth + 1));

  const out = {};
  for (const [k, v] of Object.entries(obj)) {
    if (REDACTED_KEYS.has(k.toLowerCase())) {
      out[k] = '[REDACTED]';
    } else {
      out[k] = sanitizeDetails(v, depth + 1);
    }
  }
  return out;
}

async function logSecurityEvent({
  event,
  severity = 'info',
  outcome = 'success',
  req = null,
  actor = null,
  actorEmail = '',
  targetType = '',
  targetId = '',
  details = {},
}) {
  try {
    const resolvedActor = actor || req?.user || null;
    const rawIp = req?.ip || req?.headers?.['x-forwarded-for'] || '';
    const entry = {
      event,
      severity,
      outcome,
      actorId: resolvedActor?._id || null,
      actorRole: resolvedActor?.role || 'anonymous',
      actorEmailHash: hashIdentifier(resolvedActor?.email || actorEmail),
      targetType: String(targetType || ''),
      targetId: targetId ? String(targetId) : '',
      method: req?.method || '',
      path: req?.originalUrl ? String(req.originalUrl).split('?')[0].slice(0, 160) : '',
      ipHash: hashIdentifier(String(rawIp).split(',')[0].trim()),
      details: sanitizeDetails(details),
      createdAt: new Date(),
    };

    if (severity === 'high' || severity === 'critical') {
      console.warn(
        `[SECURITY_ALERT] event=${entry.event} severity=${entry.severity} outcome=${entry.outcome} role=${entry.actorRole} path=${entry.path} ipHash=${entry.ipHash}`
      );
    }

    if (mongoose.connection.readyState === 1) {
      await SecurityAuditLog.create(entry);
    }
  } catch (err) {
    // Audit logging must never break main execution path
    if (process.env.NODE_ENV !== 'production') {
      console.error('[AUDIT_LOG_ERROR]', err.message);
    }
  }
}

module.exports = {
  logSecurityEvent,
  hashIdentifier,
  sanitizeDetails,
};
