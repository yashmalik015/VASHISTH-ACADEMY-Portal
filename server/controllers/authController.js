const crypto = require('crypto');
const { OAuth2Client } = require('google-auth-library');
const env = require('../config/env');
const { sendMail } = require('../config/mailer');
const { uploadAsset } = require('../config/cloudinary');
const User = require('../models/User');
const StudentProfile = require('../models/StudentProfile');
const ClassModel = require('../models/Class');
const Subject = require('../models/Subject');
const Notification = require('../models/Notification');
const { issueAuthCookie, clearAuthCookie } = require('../middleware/auth');
const { issueCsrfCookie } = require('../middleware/csrf');
const { isAuthorizedAdminEmail } = require('../middleware/rbac');
const { generateStudentId } = require('../services/studentIdService');
const { syncAttendedLectureRewards } = require('../services/xpService');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');

const googleClient = env.GOOGLE_CLIENT_ID ? new OAuth2Client(env.GOOGLE_CLIENT_ID) : null;

async function buildUserPayload(user) {
  const populated = await User.findById(user._id)
    .populate('classId', 'number name slug levelBadge accentColor')
    .populate('enrolledSubjects', 'name code icon color teacherName credits attendanceCutoff provisionalScorecardVisible');

  let profile = null;
  if (populated.role === 'student') {
    await syncAttendedLectureRewards(populated._id);
    profile = await StudentProfile.findOne({ userId: populated._id }).lean();
  }
  const unreadNotifications = await Notification.countDocuments({
    userId: populated._id,
    isRead: false,
  });

  return {
    user: populated.toSafeJSON(),
    profile,
    unreadNotifications,
  };
}

exports.register = asyncHandler(async (req, res) => {
  const { fullName, email, password, phone, guardianName = '', guardianPhone = '', classId, classNumber } = req.body;

  if (!fullName || !email || !password) {
    throw new ApiError(400, 'Full name, email, and password are required.');
  }
  if (password.length < 8) {
    throw new ApiError(400, 'Password must be at least 8 characters long.');
  }

  const normalizedEmail = email.toLowerCase().trim();
  if (await isAuthorizedAdminEmail(normalizedEmail)) {
    throw new ApiError(403, 'This email is reserved for the academy administrator.');
  }

  const existing = await User.findOne({ email: normalizedEmail });
  if (existing) {
    throw new ApiError(409, 'An account with this email already exists.');
  }

  let targetClass = null;
  if (classId) {
    targetClass = await ClassModel.findById(classId);
  } else if (classNumber) {
    targetClass = await ClassModel.findOne({ number: Number(classNumber) });
  }
  if (!targetClass) {
    targetClass = await ClassModel.findOne({ number: 12 }) || await ClassModel.findOne().sort({ number: 1 });
  }

  const classSubjects = targetClass
    ? await Subject.find({ classId: targetClass._id, isActive: true }).select('_id').lean()
    : [];

  const studentId = await generateStudentId();
  const passwordHash = await User.hashPassword(password);
  const rawVerifyToken = crypto.randomBytes(24).toString('hex');
  const hashedVerifyToken = crypto.createHash('sha256').update(rawVerifyToken).digest('hex');

  const user = await User.create({
    fullName: fullName.trim(),
    email: normalizedEmail,
    passwordHash,
    phone: phone ? String(phone).trim() : '',
    role: 'student', // Strictly enforced: public registration never creates admin
    classId: targetClass ? targetClass._id : null,
    studentId,
    enrolledSubjects: classSubjects.map((s) => s._id),
    emailVerificationToken: hashedVerifyToken,
    isEmailVerified: false,
    lastLoginAt: new Date(),
  });

  await StudentProfile.create({
    userId: user._id,
    studentId,
    classId: targetClass ? targetClass._id : null,
    guardianName: String(guardianName || '').trim(),
    guardianPhone: String(guardianPhone || '').trim(),
    totalXP: 0,
    streakDays: 1,
  });

  const verifyUrl = `${env.PRIMARY_CLIENT_URL}/verify-email?token=${rawVerifyToken}`;
  await sendMail({
    to: normalizedEmail,
    subject: 'Verify your Vashisth Academy student account',
    html: `<p>Welcome to Vashisth Academy, ${user.fullName}!</p><p>Your Student ID is <strong>${studentId}</strong>.</p><p>Verify your email: <a href="${verifyUrl}">${verifyUrl}</a></p>`,
    text: `Welcome to Vashisth Academy! Student ID: ${studentId}. Verify at: ${verifyUrl}`,
  });

  const token = issueAuthCookie(res, user._id);
  const csrfToken = issueCsrfCookie(res);
  const payload = await buildUserPayload(user);

  res.status(201).json({
    success: true,
    message: 'Registration successful! Welcome to Vashisth Academy.',
    token,
    csrfToken,
    ...payload,
  });
});

async function resolveTargetClass(classId, classNumber) {
  if (classId && /^[0-9a-fA-F]{24}$/.test(String(classId))) {
    const byId = await ClassModel.findById(classId);
    if (byId) return byId;
  }
  if (classNumber || (classId && /^\d+$/.test(String(classId)))) {
    const byNum = await ClassModel.findOne({ number: Number(classNumber || classId) });
    if (byNum) return byNum;
  }
  return null;
}

async function applyStudentClassSelection(user, classId, classNumber) {
  if (!user || user.role !== 'student') return;
  const targetClass = await resolveTargetClass(classId, classNumber);
  if (!targetClass) return;

  const classSubjects = await Subject.find({ classId: targetClass._id, isActive: true }).select('_id').lean();
  user.classId = targetClass._id;
  user.enrolledSubjects = classSubjects.map((s) => s._id);
  await StudentProfile.findOneAndUpdate(
    { userId: user._id },
    { classId: targetClass._id }
  );
}

exports.login = asyncHandler(async (req, res) => {
  const { email, password, classId, classNumber } = req.body;
  if (!email || !password) {
    throw new ApiError(400, 'Email and password are required.');
  }

  const normalizedEmail = email.toLowerCase().trim();
  const user = await User.findOne({ email: normalizedEmail }).select('+passwordHash');

  if (!user || !(await user.comparePassword(password))) {
    throw new ApiError(401, 'Invalid email or password.');
  }

  if (!user.isActive) {
    throw new ApiError(403, 'Your account is deactivated. Please contact administration.');
  }

  if (user.role === 'admin' && !(await isAuthorizedAdminEmail(user.email))) {
    throw new ApiError(403, 'Administrator access has been revoked for this email.');
  }

  await applyStudentClassSelection(user, classId, classNumber);
  user.lastLoginAt = new Date();
  await user.save();

  const token = issueAuthCookie(res, user._id);
  const csrfToken = issueCsrfCookie(res);
  const payload = await buildUserPayload(user);

  res.json({
    success: true,
    message: 'Signed in successfully.',
    token,
    csrfToken,
    ...payload,
  });
});

exports.googleLogin = asyncHandler(async (req, res) => {
  const { credential, classId, classNumber } = req.body;
  if (!credential) {
    throw new ApiError(400, 'Google credential token is required.');
  }
  if (!googleClient || !env.GOOGLE_CLIENT_ID) {
    throw new ApiError(
      503,
      'Google OAuth is not configured on this server. Set GOOGLE_CLIENT_ID in environment variables.'
    );
  }

  let ticket;
  try {
    ticket = await googleClient.verifyIdToken({
      idToken: credential,
      audience: env.GOOGLE_CLIENT_ID,
    });
  } catch {
    throw new ApiError(401, 'Invalid or expired Google credential.');
  }

  const googlePayload = ticket.getPayload();
  if (!googlePayload || !googlePayload.email || !googlePayload.email_verified) {
    throw new ApiError(401, 'Google account email must be verified.');
  }

  const normalizedEmail = googlePayload.email.toLowerCase().trim();
  let user = await User.findOne({ email: normalizedEmail });

  if (!user) {
    // Primary admin must already be bootstrapped; delegated admin emails can provision on first Google login
    if (normalizedEmail === env.ADMIN_EMAIL) {
      throw new ApiError(403, 'Administrator account is not initialized.');
    }

    if (await isAuthorizedAdminEmail(normalizedEmail)) {
      user = await User.create({
        fullName: googlePayload.name || normalizedEmail.split('@')[0],
        email: normalizedEmail,
        googleId: googlePayload.sub,
        avatar: googlePayload.picture || '',
        role: 'admin',
        isEmailVerified: true,
        lastLoginAt: new Date(),
      });
    } else {
      let targetClass = await resolveTargetClass(classId, classNumber);
      if (!targetClass) {
        targetClass = await ClassModel.findOne({ number: 12 }) || await ClassModel.findOne().sort({ number: 1 });
      }
      const classSubjects = targetClass
        ? await Subject.find({ classId: targetClass._id, isActive: true }).select('_id').lean()
        : [];

      const studentId = await generateStudentId();
      user = await User.create({
        fullName: googlePayload.name || normalizedEmail.split('@')[0],
        email: normalizedEmail,
        googleId: googlePayload.sub,
        avatar: googlePayload.picture || '',
        role: 'student',
        isEmailVerified: true,
        classId: targetClass ? targetClass._id : null,
        studentId,
        enrolledSubjects: classSubjects.map((s) => s._id),
        lastLoginAt: new Date(),
      });

      await StudentProfile.create({
        userId: user._id,
        studentId,
        classId: targetClass ? targetClass._id : null,
        totalXP: 0,
      });
    }
  } else {
    if (!user.isActive) {
      throw new ApiError(403, 'Your account is deactivated.');
    }
    // Verify admin email against authorized admin list
    if (user.role === 'admin' && !(await isAuthorizedAdminEmail(normalizedEmail))) {
      throw new ApiError(403, 'Unauthorized administrator email.');
    }
    user.googleId = user.googleId || googlePayload.sub;
    if (!user.avatar && googlePayload.picture) {
      user.avatar = googlePayload.picture;
    }
    await applyStudentClassSelection(user, classId, classNumber);
    user.isEmailVerified = true;
    user.lastLoginAt = new Date();
    await user.save();
  }

  const token = issueAuthCookie(res, user._id);
  const csrfToken = issueCsrfCookie(res);
  const payload = await buildUserPayload(user);

  res.json({
    success: true,
    message: 'Signed in with Google successfully.',
    token,
    csrfToken,
    ...payload,
  });
});

exports.logout = asyncHandler(async (_req, res) => {
  clearAuthCookie(res);
  res.json({ success: true, message: 'Signed out successfully.' });
});

exports.me = asyncHandler(async (req, res) => {
  const csrfToken = issueCsrfCookie(res);
  const payload = await buildUserPayload(req.user);
  res.json({
    success: true,
    csrfToken,
    ...payload,
  });
});

exports.changePassword = asyncHandler(async (req, res) => {
  const { currentPassword, newPassword } = req.body;
  if (!currentPassword || !newPassword) {
    throw new ApiError(400, 'Current password and new password are required.');
  }
  if (newPassword.length < 8) {
    throw new ApiError(400, 'New password must be at least 8 characters long.');
  }
  if (currentPassword === newPassword) {
    throw new ApiError(400, 'New password must be different from your current password.');
  }

  const user = await User.findById(req.user._id).select('+passwordHash');
  if (!user) throw new ApiError(404, 'User not found.');

  if (user.passwordHash) {
    const valid = await user.comparePassword(currentPassword);
    if (!valid) {
      throw new ApiError(401, 'Current password is incorrect.');
    }
  }

  user.passwordHash = await User.hashPassword(newPassword);
  user.mustChangePassword = false;
  await user.save();

  res.json({
    success: true,
    message: 'Password updated successfully.',
    mustChangePassword: false,
  });
});

exports.updateProfile = asyncHandler(async (req, res) => {
  const { fullName, phone, bio, guardianName, guardianPhone, address } = req.body;
  const user = await User.findById(req.user._id);
  if (!user) throw new ApiError(404, 'User not found.');

  if (fullName) user.fullName = fullName.trim();
  if (phone !== undefined) user.phone = String(phone).trim();

  if (req.file) {
    const uploaded = await uploadAsset(req.file, 'vashisth-academy/avatars');
    if (uploaded) user.avatar = uploaded.url;
  }

  await user.save();

  if (user.role === 'student') {
    await StudentProfile.findOneAndUpdate(
      { userId: user._id },
      {
        ...(bio !== undefined ? { bio } : {}),
        ...(guardianName !== undefined ? { guardianName } : {}),
        ...(guardianPhone !== undefined ? { guardianPhone } : {}),
        ...(address !== undefined ? { address } : {}),
      },
      { upsert: true, new: true }
    );
  }

  const payload = await buildUserPayload(user);
  res.json({
    success: true,
    message: 'Profile updated successfully.',
    ...payload,
  });
});

exports.verifyEmail = asyncHandler(async (req, res) => {
  const { token } = req.query;
  if (!token) throw new ApiError(400, 'Verification token is required.');

  const hashed = crypto.createHash('sha256').update(String(token)).digest('hex');
  const user = await User.findOne({ emailVerificationToken: hashed });
  if (!user) throw new ApiError(400, 'Invalid or expired verification token.');

  user.isEmailVerified = true;
  user.emailVerificationToken = undefined;
  await user.save();

  res.json({ success: true, message: 'Email verified successfully.' });
});

exports.forgotPassword = asyncHandler(async (req, res) => {
  const { email } = req.body;
  if (!email) throw new ApiError(400, 'Email is required.');

  const user = await User.findOne({ email: email.toLowerCase().trim() });
  if (user) {
    const rawToken = crypto.randomBytes(24).toString('hex');
    user.resetPasswordToken = crypto.createHash('sha256').update(rawToken).digest('hex');
    user.resetPasswordExpires = new Date(Date.now() + 60 * 60 * 1000);
    await user.save();

    const resetUrl = `${env.PRIMARY_CLIENT_URL}/reset-password?token=${rawToken}`;
    await sendMail({
      to: user.email,
      subject: 'Vashisth Academy - Password Reset Request',
      html: `<p>Hello ${user.fullName},</p><p>Reset your password using this link (valid for 1 hour): <a href="${resetUrl}">${resetUrl}</a></p>`,
      text: `Reset your password: ${resetUrl}`,
    });
  }

  res.json({
    success: true,
    message: 'If an account matches that email, password reset instructions have been sent.',
  });
});

exports.resetPassword = asyncHandler(async (req, res) => {
  const { token, newPassword } = req.body;
  if (!token || !newPassword) {
    throw new ApiError(400, 'Reset token and new password are required.');
  }
  if (newPassword.length < 8) {
    throw new ApiError(400, 'Password must be at least 8 characters long.');
  }

  const hashed = crypto.createHash('sha256').update(String(token)).digest('hex');
  const user = await User.findOne({
    resetPasswordToken: hashed,
    resetPasswordExpires: { $gt: new Date() },
  }).select('+passwordHash');

  if (!user) {
    throw new ApiError(400, 'Invalid or expired reset token.');
  }

  user.passwordHash = await User.hashPassword(newPassword);
  user.resetPasswordToken = undefined;
  user.resetPasswordExpires = undefined;
  user.mustChangePassword = false;
  await user.save();

  res.json({ success: true, message: 'Password reset successful. You can now sign in.' });
});
