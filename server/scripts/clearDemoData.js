const mongoose = require('mongoose');
const Course = require('../models/Course');
const ModuleModel = require('../models/Module');
const Lecture = require('../models/Lecture');
const LectureProgress = require('../models/LectureProgress');
const Assignment = require('../models/Assignment');
const AssignmentQuestion = require('../models/AssignmentQuestion');
const AssignmentSubmission = require('../models/AssignmentSubmission');
const Quiz = require('../models/Quiz');
const QuizQuestion = require('../models/QuizQuestion');
const QuizAttempt = require('../models/QuizAttempt');
const Contest = require('../models/Contest');
const ContestQuestion = require('../models/ContestQuestion');
const ContestSubmission = require('../models/ContestSubmission');
const MockInterview = require('../models/MockInterview');
const AssessmentComponent = require('../models/AssessmentComponent');
const Scorecard = require('../models/Scorecard');
const Attendance = require('../models/Attendance');
const CalendarEvent = require('../models/CalendarEvent');
const Announcement = require('../models/Announcement');
const StudentTarget = require('../models/StudentTarget');
const StudentRequest = require('../models/StudentRequest');
const Notification = require('../models/Notification');
const QuestionOfTheDay = require('../models/QuestionOfTheDay');
const Bookmark = require('../models/Bookmark');
const User = require('../models/User');
const StudentProfile = require('../models/StudentProfile');
const XPTransaction = require('../models/XPTransaction');

const DEMO_EMAILS = [
  'aarav.sharma@vashisth.edu',
  'ananya.verma@vashisth.edu',
  'rohan.kapoor@vashisth.edu',
  'diya.patel@vashisth.edu',
];

async function clearDemoData(uri) {
  await mongoose.connect(uri);
  console.log('[CLEANUP] Connected to MongoDB:', uri);

  const demoUsers = await User.find({ email: { $in: DEMO_EMAILS } }).select('_id').lean();
  const demoUserIds = demoUsers.map((u) => u._id);

  await Promise.all([
    Course.deleteMany({}),
    ModuleModel.deleteMany({}),
    Lecture.deleteMany({}),
    LectureProgress.deleteMany({}),
    Assignment.deleteMany({}),
    AssignmentQuestion.deleteMany({}),
    AssignmentSubmission.deleteMany({}),
    Quiz.deleteMany({}),
    QuizQuestion.deleteMany({}),
    QuizAttempt.deleteMany({}),
    Contest.deleteMany({}),
    ContestQuestion.deleteMany({}),
    ContestSubmission.deleteMany({}),
    MockInterview.deleteMany({}),
    AssessmentComponent.deleteMany({}),
    Scorecard.deleteMany({}),
    Attendance.deleteMany({}),
    CalendarEvent.deleteMany({}),
    Announcement.deleteMany({}),
    StudentTarget.deleteMany({}),
    StudentRequest.deleteMany({}),
    Notification.deleteMany({}),
    QuestionOfTheDay.deleteMany({}),
    Bookmark.deleteMany({}),
    XPTransaction.deleteMany({}),
  ]);

  if (demoUserIds.length > 0) {
    await User.deleteMany({ _id: { $in: demoUserIds } });
    await StudentProfile.deleteMany({ userId: { $in: demoUserIds } });
  }

  // Reset XP on any remaining real student profiles cleanly
  await StudentProfile.updateMany({}, { $set: { totalXP: 0 } });

  console.log('[CLEANUP] Removed all demo content and demo student accounts while preserving Classes 1–12, Subjects, Admin, and real registered students.');
  await mongoose.disconnect();
}

const targetUri = process.argv[2];
if (!targetUri) {
  console.error('Usage: node server/scripts/clearDemoData.js <mongodb_uri>');
  process.exit(1);
}

clearDemoData(targetUri)
  .then(() => process.exit(0))
  .catch((err) => {
    console.error(err);
    process.exit(1);
  });
