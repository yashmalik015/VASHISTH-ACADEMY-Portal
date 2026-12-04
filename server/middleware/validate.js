const { z } = require('zod');
const ApiError = require('../utils/ApiError');
const { sanitizePlainObject } = require('../utils/sanitize');

function sanitizeInputMiddleware(req, _res, next) {
  if (req.body && typeof req.body === 'object' && !Buffer.isBuffer(req.body)) {
    req.body = sanitizePlainObject(req.body);
  }
  if (req.query && typeof req.query === 'object') {
    const cleanQuery = sanitizePlainObject(req.query);
    for (const k of Object.keys(req.query)) {
      if (!(k in cleanQuery)) {
        delete req.query[k];
      } else {
        req.query[k] = cleanQuery[k];
      }
    }
  }
  next();
}

function formatZodIssues(error) {
  const issues = error?.issues || error?.errors || [];
  if (!issues.length) return 'Invalid request input.';
  return issues
    .slice(0, 3)
    .map((issue) => {
      const path = issue.path?.length ? `${issue.path.join('.')}: ` : '';
      return `${path}${issue.message}`;
    })
    .join('; ');
}

function validateRequest(schemas = {}) {
  return (req, _res, next) => {
    try {
      if (schemas.params) {
        const parsed = schemas.params.safeParse(req.params);
        if (!parsed.success) {
          return next(new ApiError(400, formatZodIssues(parsed.error)));
        }
        req.params = parsed.data;
      }
      if (schemas.query) {
        const parsed = schemas.query.safeParse(req.query);
        if (!parsed.success) {
          return next(new ApiError(400, formatZodIssues(parsed.error)));
        }
        req.query = parsed.data;
      }
      if (schemas.body) {
        const parsed = schemas.body.safeParse(req.body);
        if (!parsed.success) {
          return next(new ApiError(400, formatZodIssues(parsed.error)));
        }
        req.body = parsed.data;
      }
      next();
    } catch (err) {
      next(err);
    }
  };
}

const objectIdString = z
  .string()
  .trim()
  .regex(/^[0-9a-fA-F]{24}$/, 'Invalid identifier format');

module.exports = {
  sanitizeInputMiddleware,
  validateRequest,
  objectIdString,
  z,
};
