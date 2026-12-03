const env = require('../config/env');
const ApiError = require('../utils/ApiError');
const Subject = require('../models/Subject');

function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.user) {
      return next(new ApiError(401, 'Authentication required.'));
    }
    if (!roles.includes(req.user.role)) {
      return next(new ApiError(403, 'You do not have permission to perform this action.'));
    }
    next();
  };
}

function requireAdmin(req, res, next) {
  if (!req.user) {
    return next(new ApiError(401, 'Authentication required.'));
  }
  if (req.user.role !== 'admin' || req.user.email.toLowerCase() !== env.ADMIN_EMAIL) {
    return next(new ApiError(403, 'Administrator access denied.'));
  }
  next();
}

async function verifySubjectAccess(user, subjectId) {
  if (!user) return false;
  if (user.role === 'admin' && user.email.toLowerCase() === env.ADMIN_EMAIL) return true;
  if (user.role === 'teacher') return true;

  const isEnrolled = user.enrolledSubjects?.some((id) => id.toString() === subjectId.toString());
  if (isEnrolled) return true;

  if (user.classId) {
    const subject = await Subject.findById(subjectId).select('classId').lean();
    if (subject && subject.classId?.toString() === user.classId.toString()) {
      return true;
    }
  }

  return false;
}

module.exports = {
  requireRole,
  requireAdmin,
  verifySubjectAccess,
};
