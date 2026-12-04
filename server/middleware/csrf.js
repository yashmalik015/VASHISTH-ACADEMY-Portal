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
  '/api/auth/logout',
  '/auth/login',
  '/auth/register',
  '/auth/google',
  '/auth/forgot-password',
  '/auth/reset-password',
  '/auth/verify-email',
  '/auth/logout',
]);

function issueCsrfCookie(res) {
  const token = crypto.randomBytes(24).toString('hex');
  const isProd = env.NODE_ENV === 'production';
  res.cookie(CSRF_COOKIE, token, {
    httpOnly: false,
    sameSite: isProd ? 'none' : 'lax',
    secure: isProd,
    maxAge: 7 * 24 * 60 * 60 * 1000,
    path: '/',
  });
  return token;
}

function csrfProtection(req, res, next) {
  if (SAFE_METHODS.has(req.method)) return next();
  const cleanOriginal = (req.originalUrl || '').split('?')[0];
  if (PUBLIC_AUTH_PATHS.has(req.path) || PUBLIC_AUTH_PATHS.has(cleanOriginal)) return next();

  // Only enforce double-submit CSRF when authenticating via browser cookies
  if (!req.cookies?.va_token) return next();

  const cookieToken = req.cookies?.[CSRF_COOKIE];
  const headerToken = req.headers['x-csrf-token'];

  if (!cookieToken || !headerToken || cookieToken !== headerToken) {
    return next(new ApiError(403, 'Invalid or missing CSRF token.'));
  }

  next();
}

module.exports = {
  CSRF_COOKIE,
  issueCsrfCookie,
  csrfProtection,
};
