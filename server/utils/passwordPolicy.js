const COMMON_WEAK_PASSWORDS = new Set([
  '12345678',
  '123456789',
  '1234567890',
  'password',
  'password1',
  'password123',
  'qwerty123',
  'admin123',
  'admin@123',
  'welcome123',
  'letmein123',
  'vashisth123',
  '11111111',
  '00000000',
  'abcdefgh',
]);

function validatePasswordStrength(password, contextHints = []) {
  if (typeof password !== 'string') {
    return { valid: false, message: 'Password must be a valid string.' };
  }
  if (password.length < 8) {
    return { valid: false, message: 'Password must be at least 8 characters long.' };
  }
  if (password.length > 128) {
    return { valid: false, message: 'Password must not exceed 128 characters.' };
  }

  const normalized = password.trim().toLowerCase();
  if (COMMON_WEAK_PASSWORDS.has(normalized)) {
    return {
      valid: false,
      message: 'This password is too common and easily guessed. Choose a stronger password.',
    };
  }

  const hasLower = /[a-z]/.test(password);
  const hasUpper = /[A-Z]/.test(password);
  const hasDigit = /\d/.test(password);
  const hasSpecial = /[^A-Za-z0-9]/.test(password);
  const categories = [hasLower, hasUpper, hasDigit, hasSpecial].filter(Boolean).length;

  if (!((hasLower || hasUpper) && hasDigit) && categories < 3) {
    return {
      valid: false,
      message: 'Password must include both letters and numbers (mixed case and symbols recommended).',
    };
  }

  for (const hint of contextHints) {
    const clean = String(hint || '').toLowerCase().trim();
    if (clean.length >= 4 && normalized.includes(clean)) {
      return {
        valid: false,
        message: 'Password must not contain your email prefix or personal identifier.',
      };
    }
  }

  return { valid: true };
}

module.exports = {
  validatePasswordStrength,
  COMMON_WEAK_PASSWORDS,
};
