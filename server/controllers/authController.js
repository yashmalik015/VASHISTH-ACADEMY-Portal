const crypto = require('crypto');
const { OAuth2Client } = require('google-auth-library');
const env = require('../config/env');
const { sendMail } = require('../config/mailer');
const { uploadAsset } = require('../config/cloudinary');
const User = require('../models/User');
const Session = require('../models/Session');
const StudentProfile = require('../models/StudentProfile');
const ClassModel = require('../models/Class');
const Subject = require('../models/Subject');
const Notification = require('../models/Notification');
const {
  REFRESH_COOKIE_NAME,
  COOKIE_NAME,
  hashToken,
  signAccessToken,
  createSessionAndCookies,
  clearAuthCookie,
  revokeSessionById,
  revokeAllUserSessions,
  verifyRequestToken,
} = require('../middleware/auth');
const { issueCsrfCookie } = require('../middleware/csrf');
const { isAuthorizedAdminEmail } = require('../middleware/rbac');
const { generateStudentId } = require('../services/studentIdService');
const { syncAttendedLectureRewards } = require('../services/xpService');
const { logSecurityEvent } = require('../services/auditService');
const { validatePasswordStrength } = require('../utils/passwordPolicy');
const {
  generateTotpSecret,
  verifyTotp,
  buildOtpAuthUri,
  encryptSecret,
  decryptSecret,
} = require('../utils/totp');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');

const googleClient = env.GOOGLE_CLIENT_ID ? new OAuth2Client(env.GOOGLE_CLIENT_ID) : null;
const MAX_FAILED_LOGINS = 5;
const LOCK_DURATION_MS = 15 * 60 * 1000;

function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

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
  const { fullName, email, password, phone = '', guardianName = '', guardianPhone = '', classId, classNumber } = req.body;

  if (!fullName || !email || !password) {
    throw new ApiError(400, 'Full name, email, and password are required.');
  }

  const normalizedEmail = String(email).toLowerCase().trim();
  const emailPrefix = normalizedEmail.split('@')[0];
  const strength = validatePasswordStrength(password, [emailPrefix]);
  if (!strength.valid) {
    throw new ApiError(400, strength.message);
  }

  const [isReservedAdmin, existing] = await Promise.all([
    isAuthorizedAdminEmail(normalizedEmail),
    User.findOne({ email: normalizedEmail }).select('_id').lean(),
  ]);

  if (isReservedAdmin || existing) {
    await logSecurityEvent({
      event: 'AUTH_REGISTER_BLOCKED',
      severity: isReservedAdmin ? 'high' : 'low',
      outcome: 'blocked',
      req,
      actorEmail: normalizedEmail,
      details: { reason: isReservedAdmin ? 'reserved_admin_email' : 'duplicate_email' },
    });
    // Generic message avoids email & admin-account enumeration
    throw new ApiError(400, 'Unable to register with this email address. If you already have an account, please sign in.');
  }

  let targetClass = null;
  if (classId && /^[0-9a-fA-F]{24}$/.test(String(classId))) {
    targetClass = await ClassModel.findById(classId);
  } else if (classNumber) {
    targetClass = await ClassModel.findOne({ number: Number(classNumber) });
  }
  if (!targetClass) {
    targetClass = (await ClassModel.findOne({ number: 12 })) || (await ClassModel.findOne().sort({ number: 1 }));
  }

  const classSubjects = targetClass
    ? await Subject.find({ classId: targetClass._id, isActive: true }).select('_id').lean()
    : [];

  const studentId = await generateStudentId();
  const passwordHash = await User.hashPassword(password);
  const rawVerifyToken = crypto.randomBytes(32).toString('hex');
  const hashedVerifyToken = crypto.createHash('sha256').update(rawVerifyToken).digest('hex');

  const user = await User.create({
    fullName: String(fullName).trim(),
    email: normalizedEmail,
    passwordHash,
    phone: phone ? String(phone).trim() : '',
    role: 'student', // Strictly enforced: public registration never creates privileged roles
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
    html: `<p>Welcome to Vashisth Academy, ${escapeHtml(user.fullName)}!</p><p>Your Student ID is <strong>${escapeHtml(studentId)}</strong>.</p><p>Verify your email: <a href="${verifyUrl}">${verifyUrl}</a></p>`,
    text: `Welcome to Vashisth Academy! Student ID: ${studentId}. Verify at: ${verifyUrl}`,
  });

  const { token } = await createSessionAndCookies(req, res, user);
  const csrfToken = issueCsrfCookie(res);
  const payload = await buildUserPayload(user);

  await logSecurityEvent({
    event: 'AUTH_REGISTER_SUCCESS',
    severity: 'info',
    outcome: 'success',
    req,
    actor: user,
    targetType: 'User',
    targetId: user._id,
  });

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

exports.login = asyncHandler(async (req, res) => {
  const { email, password, totpCode, recoveryCode } = req.body;
  if (!email || !password) {
    throw new ApiError(400, 'Email and password are required.');
  }

  const normalizedEmail = String(email).toLowerCase().trim();
  const user = await User.findOne({ email: normalizedEmail }).select(
    '+passwordHash +failedLoginAttempts +lockUntil +mfaSecret +mfaRecoveryHashes'
  );

  if (user && user.lockUntil && user.lockUntil > new Date()) {
    await logSecurityEvent({
      event: 'AUTH_LOGIN_FAILED',
      severity: 'high',
      outcome: 'blocked',
      req,
      actor: user,
      details: { reason: 'account_locked' },
    });
    throw new ApiError(429, 'Account temporarily locked due to repeated failed attempts. Try again in 15 minutes.');
  }

  const passwordValid = user ? await user.comparePassword(password) : false;
  if (!user || !passwordValid) {
    if (user) {
      const attempts = (user.failedLoginAttempts || 0) + 1;
      user.failedLoginAttempts = attempts;
      if (attempts >= MAX_FAILED_LOGINS) {
        user.lockUntil = new Date(Date.now() + LOCK_DURATION_MS);
        await logSecurityEvent({
          event: 'AUTH_ACCOUNT_LOCKED',
          severity: 'high',
          outcome: 'blocked',
          req,
          actor: user,
          details: { attempts },
        });
      } else {
        await logSecurityEvent({
          event: 'AUTH_LOGIN_FAILED',
          severity: 'medium',
          outcome: 'failure',
          req,
          actor: user,
          details: { attempts },
        });
      }
      await user.save();
    } else {
      await logSecurityEvent({
        event: 'AUTH_LOGIN_FAILED',
        severity: 'low',
        outcome: 'failure',
        req,
        actorEmail: normalizedEmail,
        details: { reason: 'invalid_credentials' },
      });
    }
    throw new ApiError(401, 'Invalid email or password.');
  }

  if (!user.isActive) {
    await logSecurityEvent({
      event: 'AUTH_LOGIN_FAILED',
      severity: 'medium',
      outcome: 'blocked',
      req,
      actor: user,
      details: { reason: 'account_deactivated' },
    });
    throw new ApiError(403, 'Invalid email or password, or account inactive.');
  }

  if (user.role === 'admin' && !(await isAuthorizedAdminEmail(user.email))) {
    await logSecurityEvent({
      event: 'RBAC_ACCESS_DENIED',
      severity: 'high',
      outcome: 'blocked',
      req,
      actor: user,
      details: { reason: 'revoked_admin_login_attempt' },
    });
    throw new ApiError(403, 'Administrator access has been revoked for this email.');
  }

  // Enforce MFA when enabled on the account (recommended for privileged accounts)
  if (user.mfaEnabled && user.mfaSecret) {
    const plainSecret = decryptSecret(user.mfaSecret, env.MFA_ENCRYPTION_KEY);
    let mfaOk = false;

    if (totpCode && verifyTotp(plainSecret, totpCode)) {
      mfaOk = true;
    } else if (recoveryCode && Array.isArray(user.mfaRecoveryHashes) && user.mfaRecoveryHashes.length > 0) {
      const codeHash = hashToken(String(recoveryCode).trim().toUpperCase());
      const matchIdx = user.mfaRecoveryHashes.indexOf(codeHash);
      if (matchIdx >= 0) {
        user.mfaRecoveryHashes.splice(matchIdx, 1);
        mfaOk = true;
      }
    }

    if (!mfaOk) {
      if (totpCode || recoveryCode) {
        await logSecurityEvent({
          event: 'AUTH_MFA_FAILED',
          severity: 'high',
          outcome: 'failure',
          req,
          actor: user,
        });
        throw new ApiError(401, 'Invalid two-factor authentication code.');
      }
      return res.status(403).json({
        success: false,
        mfaRequired: true,
        message: 'Two-factor authentication code is required to sign in.',
      });
    }
  }

  // Transparently migrate legacy bcrypt hash to Argon2id on successful verification
  if (user.needsPasswordRehash()) {
    user.passwordHash = await User.hashPassword(password);
  }

  user.failedLoginAttempts = 0;
  user.lockUntil = null;
  user.lastLoginAt = new Date();
  await user.save();

  const { token } = await createSessionAndCookies(req, res, user);
  const csrfToken = issueCsrfCookie(res);
  const payload = await buildUserPayload(user);

  await logSecurityEvent({
    event: 'AUTH_LOGIN_SUCCESS',
    severity: user.role === 'admin' ? 'medium' : 'info',
    outcome: 'success',
    req,
    actor: user,
  });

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
    await logSecurityEvent({
      event: 'AUTH_GOOGLE_FAILED',
      severity: 'medium',
      outcome: 'failure',
      req,
      details: { reason: 'invalid_token' },
    });
    throw new ApiError(401, 'Invalid or expired Google credential.');
  }

  const googlePayload = ticket.getPayload();
  const validIssuer =
    googlePayload?.iss === 'https://accounts.google.com' ||
    googlePayload?.iss === 'accounts.google.com';
  const validAudience = googlePayload?.aud === env.GOOGLE_CLIENT_ID;
  const notExpired = Boolean(googlePayload?.exp && googlePayload.exp * 1000 > Date.now());

  if (!googlePayload || !validIssuer || !validAudience || !notExpired || !googlePayload.email || !googlePayload.email_verified) {
    await logSecurityEvent({
      event: 'AUTH_GOOGLE_FAILED',
      severity: 'high',
      outcome: 'blocked',
      req,
      details: { reason: 'claim_validation_failed' },
    });
    throw new ApiError(401, 'Google account token claims could not be verified.');
  }

  const normalizedEmail = googlePayload.email.toLowerCase().trim();
  let user = await User.findOne({ email: normalizedEmail }).select('+passwordHash');

  if (!user) {
    if (env.ADMIN_EMAIL && normalizedEmail === env.ADMIN_EMAIL) {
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
      const targetClass = await resolveTargetClass(classId, classNumber);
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
        needsOnboarding: true,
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
    if (user.role === 'admin' && !(await isAuthorizedAdminEmail(normalizedEmail))) {
      await logSecurityEvent({
        event: 'RBAC_ACCESS_DENIED',
        severity: 'high',
        outcome: 'blocked',
        req,
        actor: user,
        details: { reason: 'revoked_admin_google_attempt' },
      });
      throw new ApiError(403, 'Unauthorized administrator email.');
    }

    // Prevent Google `sub` mismatch takeover if already bound to a different Google subject ID
    if (user.googleId && user.googleId !== googlePayload.sub) {
      await logSecurityEvent({
        event: 'AUTH_GOOGLE_FAILED',
        severity: 'critical',
        outcome: 'blocked',
        req,
        actor: user,
        details: { reason: 'google_sub_mismatch' },
      });
      throw new ApiError(403, 'Google identity mismatch for this account.');
    }

    // Prevent unverified-account pre-hijacking: invalidate unverified password when owner claims via verified Google OAuth
    if (!user.isEmailVerified && user.passwordHash) {
      user.passwordHash = undefined;
      user.resetPasswordToken = undefined;
      user.resetPasswordExpires = undefined;
      user.emailVerificationToken = undefined;
      user.tokenVersion = (user.tokenVersion || 0) + 1;
    }

    user.googleId = user.googleId || googlePayload.sub;
    if (!user.avatar && googlePayload.picture) {
      user.avatar = googlePayload.picture;
    }
    user.isEmailVerified = true;
    user.lastLoginAt = new Date();
    await user.save();
  }

  const { token } = await createSessionAndCookies(req, res, user);
  const csrfToken = issueCsrfCookie(res);
  const payload = await buildUserPayload(user);

  await logSecurityEvent({
    event: 'AUTH_GOOGLE_SUCCESS',
    severity: user.role === 'admin' ? 'medium' : 'info',
    outcome: 'success',
    req,
    actor: user,
  });

  res.json({
    success: true,
    message: 'Signed in with Google successfully.',
    token,
    csrfToken,
    ...payload,
  });
});

exports.refreshSession = asyncHandler(async (req, res) => {
  const rawRefresh = req.cookies?.[REFRESH_COOKIE_NAME];
  if (!rawRefresh || typeof rawRefresh !== 'string' || !rawRefresh.includes('.')) {
    clearAuthCookie(res);
    throw new ApiError(401, 'Session expired. Please sign in again.');
  }

  const sessionId = rawRefresh.split('.')[0];
  const suppliedHash = hashToken(rawRefresh);
  const session = await Session.findOne({ sessionId }).select('+refreshTokenHash');

  if (!session) {
    clearAuthCookie(res);
    throw new ApiError(401, 'Session not found. Please sign in again.');
  }

  // Reuse detection: if an already revoked refresh token is presented, revoke all user sessions
  if (session.revokedAt !== null) {
    await revokeAllUserSessions(session.userId);
    await logSecurityEvent({
      event: 'AUTH_REFRESH_REUSE_DETECTED',
      severity: 'critical',
      outcome: 'blocked',
      req,
      targetType: 'User',
      targetId: session.userId,
      details: { sessionId },
    });
    clearAuthCookie(res);
    throw new ApiError(401, 'Security alert: session reuse detected. All sessions invalidated.');
  }

  if (session.expiresAt <= new Date()) {
    clearAuthCookie(res);
    throw new ApiError(401, 'Session expired. Please sign in again.');
  }

  const a = Buffer.from(session.refreshTokenHash, 'utf8');
  const b = Buffer.from(suppliedHash, 'utf8');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    await revokeAllUserSessions(session.userId);
    await logSecurityEvent({
      event: 'AUTH_REFRESH_REUSE_DETECTED',
      severity: 'critical',
      outcome: 'blocked',
      req,
      targetType: 'User',
      targetId: session.userId,
      details: { reason: 'hash_mismatch' },
    });
    clearAuthCookie(res);
    throw new ApiError(401, 'Invalid session credential. Please sign in again.');
  }

  const user = await User.findById(session.userId);
  if (!user || !user.isActive || (user.tokenVersion || 0) !== session.tokenVersion) {
    await revokeSessionById(session.sessionId);
    clearAuthCookie(res);
    throw new ApiError(401, 'Account unavailable or session invalidated.');
  }

  if (user.role === 'admin' && !(await isAuthorizedAdminEmail(user.email))) {
    await revokeAllUserSessions(user._id);
    clearAuthCookie(res);
    throw new ApiError(403, 'Administrator access has been revoked.');
  }

  // Rotate refresh token seamlessly inside the same session ID? Or issue brand-new session + revoke old!
  await revokeSessionById(session.sessionId);
  const { token } = await createSessionAndCookies(req, res, user);
  const csrfToken = issueCsrfCookie(res);

  await logSecurityEvent({
    event: 'AUTH_REFRESH_SUCCESS',
    severity: 'info',
    outcome: 'success',
    req,
    actor: user,
  });

  res.json({
    success: true,
    token,
    csrfToken,
    user: user.toSafeJSON(),
  });
});

exports.logout = asyncHandler(async (req, res) => {
  let actor = null;
  const rawToken =
    req.cookies?.[COOKIE_NAME] ||
    (req.headers.authorization?.startsWith('Bearer ') ? req.headers.authorization.split(' ')[1] : '');

  if (rawToken) {
    try {
      const verified = await verifyRequestToken(rawToken);
      actor = verified.user;
      if (verified.sessionId) {
        await revokeSessionById(verified.sessionId);
      }
    } catch {
      // Ignore expired token on logout
    }
  }

  const rawRefresh = req.cookies?.[REFRESH_COOKIE_NAME];
  if (rawRefresh && typeof rawRefresh === 'string' && rawRefresh.includes('.')) {
    await revokeSessionById(rawRefresh.split('.')[0]);
  }

  clearAuthCookie(res);

  if (actor) {
    await logSecurityEvent({
      event: 'AUTH_LOGOUT',
      severity: 'info',
      outcome: 'success',
      req,
      actor,
    });
  }

  res.json({ success: true, message: 'Signed out successfully.' });
});

exports.logoutAll = asyncHandler(async (req, res) => {
  await revokeAllUserSessions(req.user._id);
  clearAuthCookie(res);

  await logSecurityEvent({
    event: 'AUTH_LOGOUT_ALL',
    severity: 'medium',
    outcome: 'success',
    req,
    actor: req.user,
  });

  res.json({ success: true, message: 'All active sessions have been signed out.' });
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
  if (currentPassword === newPassword) {
    throw new ApiError(400, 'New password must be different from your current password.');
  }

  const user = await User.findById(req.user._id).select('+passwordHash');
  if (!user) throw new ApiError(404, 'User not found.');

  const emailPrefix = user.email.split('@')[0];
  const strength = validatePasswordStrength(newPassword, [emailPrefix]);
  if (!strength.valid) {
    throw new ApiError(400, strength.message);
  }

  if (user.passwordHash) {
    const valid = await user.comparePassword(currentPassword);
    if (!valid) {
      await logSecurityEvent({
        event: 'AUTH_PASSWORD_CHANGE_FAILED',
        severity: 'medium',
        outcome: 'failure',
        req,
        actor: user,
      });
      throw new ApiError(401, 'Current password is incorrect.');
    }
  }

  user.passwordHash = await User.hashPassword(newPassword);
  user.mustChangePassword = false;
  await user.save();

  // Invalidate all other active sessions, then re-issue a fresh session for current client
  await revokeAllUserSessions(user._id);
  const freshUser = await User.findById(user._id);
  const { token } = await createSessionAndCookies(req, res, freshUser);
  const csrfToken = issueCsrfCookie(res);

  await logSecurityEvent({
    event: 'AUTH_PASSWORD_CHANGED',
    severity: 'medium',
    outcome: 'success',
    req,
    actor: user,
  });

  res.json({
    success: true,
    message: 'Password updated successfully.',
    mustChangePassword: false,
    token,
    csrfToken,
  });
});

exports.updateProfile = asyncHandler(async (req, res) => {
  const { fullName, phone, bio, guardianName, guardianPhone, address } = req.body;
  const user = await User.findById(req.user._id);
  if (!user) throw new ApiError(404, 'User not found.');

  if (fullName) user.fullName = String(fullName).trim();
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
        ...(bio !== undefined ? { bio: String(bio).trim().slice(0, 500) } : {}),
        ...(guardianName !== undefined ? { guardianName: String(guardianName).trim().slice(0, 120) } : {}),
        ...(guardianPhone !== undefined ? { guardianPhone: String(guardianPhone).trim().slice(0, 30) } : {}),
        ...(address !== undefined ? { address: String(address).trim().slice(0, 300) } : {}),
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

  const normalizedEmail = String(email).toLowerCase().trim();
  const user = await User.findOne({ email: normalizedEmail });

  if (user && user.isActive) {
    const rawToken = crypto.randomBytes(32).toString('hex');
    user.resetPasswordToken = crypto.createHash('sha256').update(rawToken).digest('hex');
    user.resetPasswordExpires = new Date(Date.now() + 30 * 60 * 1000); // 30 min window
    await user.save();

    const resetUrl = `${env.PRIMARY_CLIENT_URL}/reset-password?token=${rawToken}`;
    await sendMail({
      to: user.email,
      subject: 'Vashisth Academy - Password Reset Request',
      html: `<p>Hello ${escapeHtml(user.fullName)},</p><p>Reset your password using this link (valid for 30 minutes, single use): <a href="${resetUrl}">${resetUrl}</a></p>`,
      text: `Reset your password (valid 30 min): ${resetUrl}`,
    });
  }

  await logSecurityEvent({
    event: 'AUTH_PASSWORD_RESET_REQUESTED',
    severity: 'info',
    outcome: 'success',
    req,
    actor: user || null,
    actorEmail: normalizedEmail,
  });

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

  const hashed = crypto.createHash('sha256').update(String(token)).digest('hex');
  const user = await User.findOne({
    resetPasswordToken: hashed,
    resetPasswordExpires: { $gt: new Date() },
  }).select('+passwordHash');

  if (!user) {
    await logSecurityEvent({
      event: 'AUTH_PASSWORD_RESET_FAILED',
      severity: 'medium',
      outcome: 'failure',
      req,
    });
    throw new ApiError(400, 'Invalid or expired reset token.');
  }

  const strength = validatePasswordStrength(newPassword, [user.email.split('@')[0]]);
  if (!strength.valid) {
    throw new ApiError(400, strength.message);
  }

  user.passwordHash = await User.hashPassword(newPassword);
  user.resetPasswordToken = undefined;
  user.resetPasswordExpires = undefined;
  user.mustChangePassword = false;
  user.failedLoginAttempts = 0;
  user.lockUntil = null;
  await user.save();

  // Single-use token invalidated AND all existing sessions revoked
  await revokeAllUserSessions(user._id);

  await logSecurityEvent({
    event: 'AUTH_PASSWORD_RESET_COMPLETED',
    severity: 'high',
    outcome: 'success',
    req,
    actor: user,
  });

  res.json({ success: true, message: 'Password reset successful. You can now sign in.' });
});

// ---------------- MFA (TOTP RFC 6238) ----------------
exports.setupMfa = asyncHandler(async (req, res) => {
  const user = await User.findById(req.user._id).select('+mfaSecret');
  if (!user) throw new ApiError(404, 'User not found.');
  if (user.mfaEnabled) {
    throw new ApiError(400, 'Two-factor authentication is already enabled on this account.');
  }

  const secret = generateTotpSecret();
  user.mfaSecret = encryptSecret(secret, env.MFA_ENCRYPTION_KEY);
  await user.save();

  const otpauthUri = buildOtpAuthUri({ secret, email: user.email });

  res.json({
    success: true,
    secret,
    otpauthUri,
    message: 'Scan or enter the secret in your authenticator app, then verify with a 6-digit code.',
  });
});

exports.verifyMfaSetup = asyncHandler(async (req, res) => {
  const { code } = req.body;
  if (!code) throw new ApiError(400, 'Verification code is required.');

  const user = await User.findById(req.user._id).select('+mfaSecret +mfaRecoveryHashes');
  if (!user || !user.mfaSecret) {
    throw new ApiError(400, 'MFA setup has not been initiated.');
  }

  const secret = decryptSecret(user.mfaSecret, env.MFA_ENCRYPTION_KEY);
  if (!verifyTotp(secret, code)) {
    throw new ApiError(400, 'Invalid authenticator code. Please try again.');
  }

  const recoveryCodes = Array.from({ length: 6 }, () =>
    crypto.randomBytes(4).toString('hex').toUpperCase()
  );
  user.mfaEnabled = true;
  user.mfaRecoveryHashes = recoveryCodes.map((c) => hashToken(c));
  await user.save();

  await logSecurityEvent({
    event: 'AUTH_MFA_ENABLED',
    severity: 'medium',
    outcome: 'success',
    req,
    actor: user,
  });

  res.json({
    success: true,
    mfaEnabled: true,
    recoveryCodes,
    message: 'Two-factor authentication enabled! Save these single-use recovery codes securely.',
  });
});

exports.disableMfa = asyncHandler(async (req, res) => {
  const { currentPassword, code } = req.body;
  const user = await User.findById(req.user._id).select('+passwordHash +mfaSecret');
  if (!user) throw new ApiError(404, 'User not found.');
  if (!user.mfaEnabled) {
    throw new ApiError(400, 'Two-factor authentication is not currently enabled.');
  }

  if (user.passwordHash) {
    if (!currentPassword || !(await user.comparePassword(currentPassword))) {
      throw new ApiError(401, 'Current password is required to disable MFA.');
    }
  } else {
    const secret = decryptSecret(user.mfaSecret, env.MFA_ENCRYPTION_KEY);
    if (!code || !verifyTotp(secret, code)) {
      throw new ApiError(401, 'Valid authenticator code is required to disable MFA.');
    }
  }

  user.mfaEnabled = false;
  user.mfaSecret = '';
  user.mfaRecoveryHashes = [];
  await user.save();

  await logSecurityEvent({
    event: 'AUTH_MFA_DISABLED',
    severity: 'high',
    outcome: 'success',
    req,
    actor: user,
  });

  res.json({ success: true, mfaEnabled: false, message: 'Two-factor authentication disabled.' });
});

exports.completeOnboarding = asyncHandler(async (req, res) => {
  const { fullName, phone, guardianName, guardianPhone, address = '', classId, classNumber } = req.body;
  const user = await User.findById(req.user._id);
  if (!user) throw new ApiError(404, 'User not found.');

  if (user.role !== 'student' || !user.needsOnboarding) {
    throw new ApiError(403, 'Onboarding is already completed. Contact administration to update your class.');
  }

  const targetClass = await resolveTargetClass(classId, classNumber);
  if (!targetClass) {
    throw new ApiError(400, 'Please select a valid Class (1–12).');
  }

  const classSubjects = await Subject.find({ classId: targetClass._id, isActive: true })
    .select('_id')
    .lean();

  if (fullName && String(fullName).trim().length >= 2) {
    user.fullName = String(fullName).trim();
  }
  user.phone = String(phone).trim();
  user.classId = targetClass._id;
  user.enrolledSubjects = classSubjects.map((s) => s._id);
  user.needsOnboarding = false;
  await user.save();

  await StudentProfile.findOneAndUpdate(
    { userId: user._id },
    {
      classId: targetClass._id,
      guardianName: String(guardianName).trim(),
      guardianPhone: String(guardianPhone).trim(),
      address: String(address || '').trim().slice(0, 300),
    },
    { upsert: true, new: true }
  );

  await logSecurityEvent({
    event: 'AUTH_ONBOARDING_COMPLETED',
    severity: 'info',
    outcome: 'success',
    req,
    actor: user,
    targetType: 'Class',
    targetId: targetClass._id,
  });

  const payload = await buildUserPayload(user);
  res.json({
    success: true,
    message: `Profile saved! Welcome to ${targetClass.name}.`,
    ...payload,
  });
});
