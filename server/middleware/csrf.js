const crypto = require('crypto');
const env = require('../config/env');
const ApiError = require('../utils/ApiError');

const CSRF_COOKIE = 'va_csrf';
const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);
const PUBLIC_AUTH_PATHS = new Set([
  '/api/auth/login',
  '/api/auth/register',
  '/api/auth/google',
  '/api/auth/forgot-password',
  '/api/auth/reset-password',
  '/api/auth/verify-email',
  '/auth/login',
  '/auth/register',
  '/auth/google',
  '/auth/forgot-password',
  '/auth/reset-password',
  '/auth/verify-email',
]);

function timingSafeMatch(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || !a || !b) return false;
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function issueCsrfCookie(res) {
  const token = crypto.randomBytes(24).toString('hex');
  const isProd = env.IS_PRODUCTION;
  res.cookie(CSRF_COOKIE, token, {
    httpOnly: false,
    sameSite: isProd ? 'none' : 'lax',
    secure: isProd,
    maxAge: env.REFRESH_TOKEN_EXPIRES_DAYS * 24 * 60 * 60 * 1000,
    path: '/',
  });
  return token;
}

function csrfProtection(req, res, next) {
  if (SAFE_METHODS.has(req.method)) return next();
  const cleanOriginal = (req.originalUrl || '').split('?')[0];
  if (PUBLIC_AUTH_PATHS.has(req.path) || PUBLIC_AUTH_PATHS.has(cleanOriginal)) return next();

  // Only enforce double-submit CSRF when authenticating via browser cookies
  const hasAuthCookie = Boolean(req.cookies?.va_token || req.cookies?.va_refresh);
  if (!hasAuthCookie) return next();

  // Allow graceful logout even if session already expired, provided CSRF matches when cookie exists
  const cookieToken = req.cookies?.[CSRF_COOKIE];
  const headerToken = req.headers['x-csrf-token'];

  if (!timingSafeMatch(cookieToken, headerToken)) {
    return next(new ApiError(403, 'Invalid or missing CSRF token.'));
  }

  next();
}

module.exports = {
  CSRF_COOKIE,
  issueCsrfCookie,
  csrfProtection,
};
