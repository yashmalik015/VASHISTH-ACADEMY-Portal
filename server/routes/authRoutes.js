const express = require('express');
const router = express.Router();
const authController = require('../controllers/authController');
const { protect } = require('../middleware/auth');
const { authLimiter, authIpLimiter, refreshLimiter } = require('../middleware/rateLimiter');
const { validateRequest, z } = require('../middleware/validate');
const upload = require('../middleware/upload');

const registerBody = z.object({
  fullName: z.string().trim().min(2).max(120),
  email: z.string().trim().email().max(180),
  password: z.string().min(8).max(128),
  phone: z.string().trim().max(30).optional().default(''),
  guardianName: z.string().trim().max(120).optional().default(''),
  guardianPhone: z.string().trim().max(30).optional().default(''),
  classId: z.string().trim().max(40).optional().nullable(),
  classNumber: z.union([z.number().int().min(1).max(12), z.string().regex(/^\d{1,2}$/)]).optional().nullable(),
});

const loginBody = z.object({
  email: z.string().trim().email().max(180),
  password: z.string().min(1).max(128),
  totpCode: z.string().trim().max(12).optional(),
  recoveryCode: z.string().trim().max(24).optional(),
});

const googleBody = z.object({
  credential: z.string().min(20).max(5000),
  classId: z.string().trim().max(40).optional().nullable(),
  classNumber: z.union([z.number().int().min(1).max(12), z.string().regex(/^\d{1,2}$/)]).optional().nullable(),
});

const changePwdBody = z.object({
  currentPassword: z.string().min(1).max(128),
  newPassword: z.string().min(8).max(128),
});

const forgotPwdBody = z.object({
  email: z.string().trim().email().max(180),
});

const resetPwdBody = z.object({
  token: z.string().trim().min(16).max(200),
  newPassword: z.string().min(8).max(128),
});

router.post('/register', authIpLimiter, authLimiter, validateRequest({ body: registerBody }), authController.register);
router.post('/login', authIpLimiter, authLimiter, validateRequest({ body: loginBody }), authController.login);
router.post('/google', authIpLimiter, authLimiter, validateRequest({ body: googleBody }), authController.googleLogin);
router.post('/refresh', refreshLimiter, authController.refreshSession);
router.post('/logout', authController.logout);
router.post('/logout-all', protect, authController.logoutAll);
router.get('/me', protect, authController.me);
router.post(
  '/complete-onboarding',
  protect,
  validateRequest({
    body: z.object({
      fullName: z.string().trim().min(2).max(120).optional(),
      phone: z.string().trim().min(5).max(30),
      guardianName: z.string().trim().min(2).max(120),
      guardianPhone: z.string().trim().min(5).max(30),
      address: z.string().trim().max(300).optional().default(''),
      classId: z.string().trim().max(40).optional().nullable(),
      classNumber: z.union([z.number().int().min(1).max(12), z.string().regex(/^\d{1,2}$/)]).optional().nullable(),
    }),
  }),
  authController.completeOnboarding
);
router.post('/change-password', protect, validateRequest({ body: changePwdBody }), authController.changePassword);
router.put('/profile', protect, upload.single('avatar'), authController.updateProfile);
router.post('/forgot-password', authIpLimiter, authLimiter, validateRequest({ body: forgotPwdBody }), authController.forgotPassword);
router.post('/reset-password', authIpLimiter, authLimiter, validateRequest({ body: resetPwdBody }), authController.resetPassword);
router.get('/verify-email', authController.verifyEmail);

router.post('/mfa/setup', protect, authController.setupMfa);
router.post(
  '/mfa/verify',
  protect,
  validateRequest({ body: z.object({ code: z.string().trim().min(6).max(12) }) }),
  authController.verifyMfaSetup
);
router.post(
  '/mfa/disable',
  protect,
  validateRequest({
    body: z.object({
      currentPassword: z.string().max(128).optional(),
      code: z.string().trim().max(12).optional(),
    }),
  }),
  authController.disableMfa
);

module.exports = router;
