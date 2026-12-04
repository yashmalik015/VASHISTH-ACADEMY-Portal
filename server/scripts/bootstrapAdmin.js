const crypto = require('crypto');
const env = require('../config/env');
const User = require('../models/User');

async function bootstrapAdmin() {
  if (!env.ADMIN_EMAIL) {
    return { created: false, skipped: true };
  }

  const existingAdmin = await User.findOne({ email: env.ADMIN_EMAIL });
  if (existingAdmin) {
    if (existingAdmin.role !== 'admin') {
      existingAdmin.role = 'admin';
      existingAdmin.isActive = true;
      existingAdmin.isEmailVerified = true;
      await existingAdmin.save();
    }
    return { created: false, email: existingAdmin.email };
  }

  let initialPassword = env.ADMIN_INITIAL_PASSWORD;
  if (!initialPassword || initialPassword.length < 10) {
    if (env.IS_PRODUCTION) {
      throw new Error(
        '[SECURITY FATAL] ADMIN_INITIAL_PASSWORD (10+ strong chars) is required to provision initial admin in production.'
      );
    }
    initialPassword = `Va#${crypto.randomBytes(12).toString('base64url')}9!`;
    console.warn(
      '[BOOTSTRAP WARNING] ADMIN_INITIAL_PASSWORD not configured; generated ephemeral dev admin credential (set ADMIN_INITIAL_PASSWORD in server/.env).'
    );
  }

  const passwordHash = await User.hashPassword(initialPassword);
  await User.create({
    fullName: 'Vashisth Academy Administrator',
    email: env.ADMIN_EMAIL,
    passwordHash,
    phone: '',
    role: 'admin',
    isEmailVerified: true,
    isActive: true,
    mustChangePassword: true,
  });

  console.log(`[BOOTSTRAP] Provisioned authorized administrator account (${env.ADMIN_EMAIL}).`);
  return { created: true, email: env.ADMIN_EMAIL };
}

module.exports = { bootstrapAdmin };
