const crypto = require('crypto');
const path = require('path');
const dotenv = require('dotenv');

dotenv.config({ path: path.resolve(__dirname, '../.env') });

const DEV_JWT_FALLBACK = 'vashisth_academy_dev_ephemeral_secret_do_not_use_in_prod';
const isProductionEnv = process.env.NODE_ENV === 'production' || Boolean(process.env.VERCEL);

const rawClientUrl = process.env.CLIENT_URL || 'http://localhost:5173';
const primaryClientUrl = rawClientUrl.split(',')[0].trim().replace(/\/+$/, '');

let jwtSecret = (process.env.JWT_SECRET || '').trim();
if (isProductionEnv) {
  if (
    !jwtSecret ||
    jwtSecret.length < 32 ||
    jwtSecret === DEV_JWT_FALLBACK ||
    jwtSecret === 'vashisth_academy_fallback_dev_secret_change_in_prod' ||
    jwtSecret === 'change_this_to_a_long_random_64_char_secret'
  ) {
    throw new Error(
      '[SECURITY FATAL] A cryptographically strong JWT_SECRET (minimum 32 characters) is required in production.'
    );
  }
} else if (!jwtSecret) {
  // Unique ephemeral dev secret per process if unset, instead of a static predictable string
  jwtSecret = crypto.randomBytes(32).toString('hex');
}

const env = {
  NODE_ENV: process.env.NODE_ENV || 'development',
  IS_PRODUCTION: isProductionEnv,
  PORT: Number(process.env.PORT) || 5000,
  CLIENT_URL: rawClientUrl,
  PRIMARY_CLIENT_URL: primaryClientUrl,
  ALLOWED_ORIGIN_PATTERNS: process.env.ALLOWED_ORIGIN_PATTERNS || '',
  MONGODB_URI: process.env.MONGODB_URI || '',
  JWT_SECRET: jwtSecret,
  ACCESS_TOKEN_EXPIRES_IN: process.env.ACCESS_TOKEN_EXPIRES_IN || '15m',
  REFRESH_TOKEN_EXPIRES_DAYS: Math.max(1, Number(process.env.REFRESH_TOKEN_EXPIRES_DAYS) || 7),
  JWT_EXPIRES_IN: process.env.JWT_EXPIRES_IN || '15m',
  MFA_ENCRYPTION_KEY: (process.env.MFA_ENCRYPTION_KEY || jwtSecret).trim(),
  GOOGLE_CLIENT_ID: process.env.GOOGLE_CLIENT_ID || '',
  GOOGLE_CLIENT_SECRET: process.env.GOOGLE_CLIENT_SECRET || '',
  CLOUDINARY_CLOUD_NAME: process.env.CLOUDINARY_CLOUD_NAME || '',
  CLOUDINARY_API_KEY: process.env.CLOUDINARY_API_KEY || '',
  CLOUDINARY_API_SECRET: process.env.CLOUDINARY_API_SECRET || '',
  SMTP_HOST: process.env.SMTP_HOST || '',
  SMTP_PORT: Number(process.env.SMTP_PORT) || 587,
  SMTP_USER: process.env.SMTP_USER || '',
  SMTP_PASS: process.env.SMTP_PASS || '',
  SMTP_FROM: process.env.SMTP_FROM || 'Vashisth Academy <no-reply@vashisthacademy.edu>',
  ADMIN_EMAIL: (process.env.ADMIN_EMAIL || '').toLowerCase().trim(),
  ADMIN_INITIAL_PASSWORD: process.env.ADMIN_INITIAL_PASSWORD || '',
};

module.exports = env;
