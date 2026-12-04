const env = require('../config/env');
const ApiError = require('../utils/ApiError');
const Subject = require('../models/Subject');
const User = require('../models/User');
const AcademySetting = require('../models/AcademySetting');
const { isValidObjectId } = require('../utils/sanitize');
const { logSecurityEvent } = require('../services/auditService');

async function isAuthorizedAdminEmail(email) {
  const normalized = String(email || '').toLowerCase().trim();
  if (!normalized) return false;
  if (env.ADMIN_EMAIL && normalized === env.ADMIN_EMAIL) return true;

  const settings = await AcademySetting.findOne({ key: 'global' }).select('adminEmails').lean();
  const list = Array.isArray(settings?.adminEmails) ? settings.adminEmails : [];
  return list.some((item) => String(item || '').toLowerCase().trim() === normalized);
}

function requireRole(...roles) {
  return async (req, _res, next) => {
    if (!req.user) {
      return next(new ApiError(401, 'Authentication required.'));
    }
    if (!roles.includes(req.user.role)) {
      await logSecurityEvent({
        event: 'RBAC_ACCESS_DENIED',
        severity: 'high',
        outcome: 'blocked',
        req,
        details: { requiredRoles: roles, actualRole: req.user.role },
      });
      return next(new ApiError(403, 'You do not have permission to perform this action.'));
    }
    next();
  };
}

async function requireAdmin(req, _res, next) {
  try {
    if (!req.user) {
      return next(new ApiError(401, 'Authentication required.'));
    }
    if (req.user.role !== 'admin' || !(await isAuthorizedAdminEmail(req.user.email))) {
      await logSecurityEvent({
        event: 'RBAC_ACCESS_DENIED',
        severity: 'high',
        outcome: 'blocked',
        req,
        details: { reason: 'Non-admin or unauthorized admin email' },
      });
      return next(new ApiError(403, 'Administrator access denied.'));
    }
    next();
  } catch (err) {
    next(err);
  }
}

async function verifySubjectAccess(user, subjectId) {
  if (!user || !subjectId) return false;
  const sid = String(subjectId);
  if (!isValidObjectId(sid)) return false;

  if (user.role === 'admin' && (await isAuthorizedAdminEmail(user.email))) return true;

  const isEnrolled = user.enrolledSubjects?.some((id) => id.toString() === sid);

  if (user.role === 'teacher') {
    if (isEnrolled) return true;
    const subject = await Subject.findById(sid).select('classId teacherEmail').lean();
    if (!subject) return false;
    if (subject.teacherEmail && subject.teacherEmail.toLowerCase().trim() === user.email.toLowerCase().trim()) {
      return true;
    }
    if (user.classId && subject.classId?.toString() === user.classId.toString()) {
      return true;
    }
    return false;
  }

  if (isEnrolled) return true;

  if (user.classId) {
    const subject = await Subject.findById(sid).select('classId').lean();
    if (subject && subject.classId?.toString() === user.classId.toString()) {
      return true;
    }
  }

  return false;
}

async function verifyStudentRecordAccess(actor, targetStudentId) {
  if (!actor || !targetStudentId) return false;
  const tid = String(targetStudentId);
  if (!isValidObjectId(tid)) return false;

  if (actor.role === 'admin' && (await isAuthorizedAdminEmail(actor.email))) {
    return true;
  }
  if (actor.role === 'student') {
    return actor._id.toString() === tid;
  }
  if (actor.role === 'teacher') {
    const target = await User.findOne({ _id: tid, role: 'student' }).select('classId enrolledSubjects').lean();
    if (!target) return false;
    if (actor.classId && target.classId && actor.classId.toString() === target.classId.toString()) {
      return true;
    }
    const actorSubjIds = new Set((actor.enrolledSubjects || []).map((id) => id.toString()));
    if ((target.enrolledSubjects || []).some((id) => actorSubjIds.has(id.toString()))) {
      return true;
    }
    const teacherSubjects = await Subject.find({ teacherEmail: actor.email.toLowerCase().trim() })
      .select('_id')
      .lean();
    const teacherSubjSet = new Set(teacherSubjects.map((s) => s._id.toString()));
    return (target.enrolledSubjects || []).some((id) => teacherSubjSet.has(id.toString()));
  }

  return false;
}

module.exports = {
  requireRole,
  requireAdmin,
  verifySubjectAccess,
  verifyStudentRecordAccess,
  isAuthorizedAdminEmail,
};
