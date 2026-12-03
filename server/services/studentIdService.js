const User = require('../models/User');

async function generateStudentId() {
  const year = new Date().getFullYear();
  const prefix = `VA-${year}-`;
  const lastStudent = await User.findOne({ studentId: { $regex: `^${prefix}` } })
    .sort({ studentId: -1 })
    .select('studentId')
    .lean();

  let nextNum = 1;
  if (lastStudent && lastStudent.studentId) {
    const parts = lastStudent.studentId.split('-');
    const parsed = parseInt(parts[2], 10);
    if (!Number.isNaN(parsed)) {
      nextNum = parsed + 1;
    }
  }

  return `${prefix}${String(nextNum).padStart(4, '0')}`;
}

module.exports = { generateStudentId };
