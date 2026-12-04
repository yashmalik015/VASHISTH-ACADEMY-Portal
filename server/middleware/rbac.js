const env = require('../config/env');
const ApiError = require('../utils/ApiError');
const Subject = require('../models/Subject');
const AcademySetting = require('../models/AcademySetting');

async function isAuthorizedAdminEmail(email) {
  const normalized = String(email || '').toLowerCase().trim();
  if (!normalized) return false;
  if (normalized === env.ADMIN_EMAIL) return true;

  const settings = await AcademySetting.findOne({ key: 'global' }).select('adminEmails').lean();
  const list = Array.isArray(settings?.adminEmails) ? settings.adminEmails : [];
  return list.some((item) => String(item || '').toLowerCase().trim() === normalized);
}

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

async function requireAdmin(req, res, next) {
  try {
    if (!req.user) {
      return next(new ApiError(401, 'Authentication required.'));
    }
    if (req.user.role !== 'admin' || !(await isAuthorizedAdminEmail(req.user.email))) {
      return next(new ApiError(403, 'Administrator access denied.'));
    }
    next();
  } catch (err) {
    next(err);
  }
}

async function verifySubjectAccess(user, subjectId) {
  if (!user) return false;
  if (user.role === 'admin' && (await isAuthorizedAdminEmail(user.email))) return true;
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
  isAuthorizedAdminEmail,
};
