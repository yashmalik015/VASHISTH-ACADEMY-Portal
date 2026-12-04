const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const env = require('../config/env');
const User = require('../models/User');
const Session = require('../models/Session');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');
const { hashIdentifier } = require('../services/auditService');

const COOKIE_NAME = 'va_token';
const REFRESH_COOKIE_NAME = 'va_refresh';
const ACCESS_MAX_AGE_MS = 15 * 60 * 1000;

function hashToken(rawToken) {
  return crypto.createHash('sha256').update(String(rawToken)).digest('hex');
}

function parseDurationMs(expiresIn, fallbackMs) {
  const m = String(expiresIn || '').match(/^(\d+)([smhd])$/i);
  if (!m) return fallbackMs;
  const n = Number(m[1]);
  const unit = m[2].toLowerCase();
  const mult = unit === 's' ? 1000 : unit === 'm' ? 60000 : unit === 'h' ? 3600000 : 86400000;
  return n * mult;
}

function getCookieOptions(req, maxAge, cookiePath = '/') {
  const isProd = env.IS_PRODUCTION;
  return {
    httpOnly: true,
    sameSite: isProd ? 'none' : 'lax',
    secure: isProd,
    maxAge,
    path: cookiePath,
  };
}

function signAccessToken(user, sessionId) {
  return jwt.sign(
    {
      sub: user._id.toString(),
      sid: sessionId,
      tv: user.tokenVersion || 0,
      jti: crypto.randomBytes(12).toString('hex'),
    },
    env.JWT_SECRET,
    {
      algorithm: 'HS256',
      expiresIn: env.ACCESS_TOKEN_EXPIRES_IN,
    }
  );
}

async function createSessionAndCookies(req, res, user) {
  const sessionId = crypto.randomBytes(16).toString('hex');
  const refreshSecret = crypto.randomBytes(32).toString('hex');
  const rawRefresh = `${sessionId}.${refreshSecret}`;
  const refreshMaxAgeMs = env.REFRESH_TOKEN_EXPIRES_DAYS * 24 * 60 * 60 * 1000;
  const rawIp = req?.ip || req?.headers?.['x-forwarded-for'] || '';

  await Session.create({
    sessionId,
    userId: user._id,
    refreshTokenHash: hashToken(rawRefresh),
    tokenVersion: user.tokenVersion || 0,
    userAgent: String(req?.headers?.['user-agent'] || '').slice(0, 200),
    ipHash: hashIdentifier(String(rawIp).split(',')[0].trim()),
    lastUsedAt: new Date(),
    expiresAt: new Date(Date.now() + refreshMaxAgeMs),
  });

  const accessToken = signAccessToken(user, sessionId);
  const accessCookieMs = parseDurationMs(env.ACCESS_TOKEN_EXPIRES_IN, ACCESS_MAX_AGE_MS);

  res.cookie(COOKIE_NAME, accessToken, getCookieOptions(req, accessCookieMs, '/'));
  res.cookie(REFRESH_COOKIE_NAME, rawRefresh, getCookieOptions(req, refreshMaxAgeMs, '/api/auth'));

  return { token: accessToken, sessionId };
}

function issueAuthCookie(res, userOrId, sessionId = null) {
  const userObj =
    typeof userOrId === 'object' && userOrId._id
      ? userOrId
      : { _id: userOrId, tokenVersion: 0 };
  const token = signAccessToken(userObj, sessionId);
  const isProd = env.IS_PRODUCTION;
  const accessCookieMs = parseDurationMs(env.ACCESS_TOKEN_EXPIRES_IN, ACCESS_MAX_AGE_MS);

  res.cookie(COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: isProd ? 'none' : 'lax',
    secure: isProd,
    maxAge: accessCookieMs,
    path: '/',
  });

  return token;
}

function clearAuthCookie(res) {
  const isProd = env.IS_PRODUCTION;
  res.clearCookie(COOKIE_NAME, {
    httpOnly: true,
    sameSite: isProd ? 'none' : 'lax',
    secure: isProd,
    path: '/',
  });
  res.clearCookie(REFRESH_COOKIE_NAME, {
    httpOnly: true,
    sameSite: isProd ? 'none' : 'lax',
    secure: isProd,
    path: '/api/auth',
  });
}

async function revokeSessionById(sessionId) {
  if (!sessionId) return;
  await Session.updateOne(
    { sessionId, revokedAt: null },
    { $set: { revokedAt: new Date() } }
  );
}

async function revokeAllUserSessions(userId) {
  await Promise.all([
    Session.updateMany({ userId, revokedAt: null }, { $set: { revokedAt: new Date() } }),
    User.updateOne({ _id: userId }, { $inc: { tokenVersion: 1 }, $set: { passwordChangedAt: new Date() } }),
  ]);
}

async function verifyRequestToken(token) {
  const decoded = jwt.verify(token, env.JWT_SECRET, { algorithms: ['HS256'] });
  const user = await User.findById(decoded.sub);
  if (!user) {
    throw new ApiError(401, 'Authentication session invalid. Please sign in again.');
  }
  if (!user.isActive) {
    throw new ApiError(403, 'Your account has been deactivated. Contact Vashisth Academy.');
  }
  if ((decoded.tv ?? 0) !== (user.tokenVersion || 0)) {
    throw new ApiError(401, 'Session has been invalidated. Please sign in again.');
  }
  if (decoded.sid) {
    const activeSession = await Session.findOne({
      sessionId: decoded.sid,
      userId: user._id,
      revokedAt: null,
      expiresAt: { $gt: new Date() },
    })
      .select('_id')
      .lean();
    if (!activeSession) {
      throw new ApiError(401, 'Session expired or revoked. Please sign in again.');
    }
  }
  return { user, sessionId: decoded.sid || null };
}

const protect = asyncHandler(async (req, res, next) => {
  let token = req.cookies?.[COOKIE_NAME];

  if (!token && req.headers.authorization?.startsWith('Bearer ')) {
    token = req.headers.authorization.split(' ')[1];
  }

  if (!token) {
    throw new ApiError(401, 'Authentication required. Please sign in.');
  }

  let verified;
  try {
    verified = await verifyRequestToken(token);
  } catch (err) {
    if (err instanceof ApiError) throw err;
    throw new ApiError(401, 'Invalid or expired session. Please sign in again.');
  }

  req.user = verified.user;
  req.sessionId = verified.sessionId;
  next();
});

const optionalAuth = asyncHandler(async (req, res, next) => {
  const token = req.cookies?.[COOKIE_NAME];
  if (!token) return next();

  try {
    const verified = await verifyRequestToken(token);
    req.user = verified.user;
    req.sessionId = verified.sessionId;
  } catch {
    // Ignore invalid optional token
  }
  next();
});

module.exports = {
  COOKIE_NAME,
  REFRESH_COOKIE_NAME,
  hashToken,
  signAccessToken,
  createSessionAndCookies,
  issueAuthCookie,
  clearAuthCookie,
  revokeSessionById,
  revokeAllUserSessions,
  verifyRequestToken,
  protect,
  optionalAuth,
};
