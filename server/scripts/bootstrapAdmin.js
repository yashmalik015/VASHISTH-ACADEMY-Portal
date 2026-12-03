const env = require('../config/env');
const User = require('../models/User');

async function bootstrapAdmin() {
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

  const passwordHash = await User.hashPassword(env.ADMIN_INITIAL_PASSWORD);
  await User.create({
    fullName: 'Vashisth Academy Administrator',
    email: env.ADMIN_EMAIL,
    passwordHash,
    phone: '+91 9800000000',
    role: 'admin',
    isEmailVerified: true,
    isActive: true,
    mustChangePassword: true,
  });

  console.log(`[BOOTSTRAP] Provisioned authorized administrator account (${env.ADMIN_EMAIL}).`);
  return { created: true, email: env.ADMIN_EMAIL };
}

module.exports = { bootstrapAdmin };
