const rateLimit = require('express-rate-limit');
const { logSecurityEvent } = require('../services/auditService');

function buildHandler(eventName, messageText) {
  return async (req, res) => {
    await logSecurityEvent({
      event: eventName,
      severity: 'high',
      outcome: 'blocked',
      req,
      actorEmail: req.body?.email ? String(req.body.email) : '',
      details: { rateLimited: true },
    });
    res.status(429).json({
      success: false,
      message: messageText,
    });
  };
}

// Per-(IP + target email) credential rate limiter to block targeted brute-force without locking school NAT classrooms
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 15,
  standardHeaders: true,
  legacyHeaders: false,
  validate: { default: false },
  keyGenerator: (req) => {
    const ip = req.ip || 'unknown';
    const email = typeof req.body?.email === 'string' ? req.body.email.toLowerCase().trim().slice(0, 120) : '';
    return email ? `${ip}:${email}` : `${ip}:${req.path}`;
  },
  handler: buildHandler(
    'RATE_LIMIT_TRIGGERED',
    'Too many authentication attempts. Please try again in 15 minutes.'
  ),
});

// Broad per-IP auth spray ceiling
const authIpLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 80,
  standardHeaders: true,
  legacyHeaders: false,
  handler: buildHandler(
    'RATE_LIMIT_TRIGGERED',
    'Too many requests from this network. Please try again later.'
  ),
});

// Token refresh limiter (allows normal silent token refreshes without triggering login lockouts)
const refreshLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 120,
  standardHeaders: true,
  legacyHeaders: false,
  handler: buildHandler('RATE_LIMIT_TRIGGERED', 'Too many session refresh requests. Please slow down.'),
});

// General API limiter
const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 600,
  standardHeaders: true,
  legacyHeaders: false,
  handler: buildHandler('RATE_LIMIT_TRIGGERED', 'Rate limit exceeded. Please slow down.'),
});

module.exports = { authLimiter, authIpLimiter, refreshLimiter, apiLimiter };
