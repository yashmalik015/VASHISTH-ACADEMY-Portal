const fs = require('fs');
const path = require('path');
const env = require('../config/env');
const ClassModel = require('../models/Class');
const Subject = require('../models/Subject');
const Course = require('../models/Course');
const ModuleModel = require('../models/Module');
const Lecture = require('../models/Lecture');
const LectureProgress = require('../models/LectureProgress');
const Assignment = require('../models/Assignment');
const AssignmentSubmission = require('../models/AssignmentSubmission');
const Quiz = require('../models/Quiz');
const QuizAttempt = require('../models/QuizAttempt');
const Contest = require('../models/Contest');
const ContestSubmission = require('../models/ContestSubmission');
const Scorecard = require('../models/Scorecard');
const Attendance = require('../models/Attendance');
const CalendarEvent = require('../models/CalendarEvent');
const Announcement = require('../models/Announcement');
const StudentRequest = require('../models/StudentRequest');
const StudentTarget = require('../models/StudentTarget');
const QuestionOfTheDay = require('../models/QuestionOfTheDay');
const AcademySetting = require('../models/AcademySetting');
const SecurityAuditLog = require('../models/SecurityAuditLog');
const User = require('../models/User');
const StudentProfile = require('../models/StudentProfile');
const XPTransaction = require('../models/XPTransaction');
const { uploadAsset } = require('../config/cloudinary');
const { generateStudentId } = require('../services/studentIdService');
const { createNotification, notifyClassOrAll, getSocketIO } = require('../services/notificationService');
const { awardXP } = require('../services/xpService');
const { DEFAULT_GRADING_SCALE } = require('../services/scorecardService');
const { revokeAllUserSessions } = require('../middleware/auth');
const { isAuthorizedAdminEmail } = require('../middleware/rbac');
const { logSecurityEvent } = require('../services/auditService');
const { validatePasswordStrength } = require('../utils/passwordPolicy');
const {
  escapeRegExp,
  pickAllowedFields,
  isValidObjectId,
  isSafeHttpOrRelativeUrl,
} = require('../utils/sanitize');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');

// ---------------- OVERVIEW ----------------
exports.getOverview = asyncHandler(async (_req, res) => {
  const now = new Date();
  const [
    totalStudents,
    activeStudents,
    totalClasses,
    totalSubjects,
    totalLectures,
    totalAssignments,
    pendingSubmissions,
    activeQuizzes,
    upcomingContests,
    openRequests,
    recentActivity,
    classes,
    studentProfiles,
  ] = await Promise.all([
    User.countDocuments({ role: 'student' }),
    User.countDocuments({ role: 'student', isActive: true }),
    ClassModel.countDocuments({ isActive: true }),
    Subject.countDocuments({ isActive: true }),
    Lecture.countDocuments(),
    Assignment.countDocuments(),
    AssignmentSubmission.countDocuments({ status: { $in: ['Submitted', 'Under Review'] } }),
    Quiz.countDocuments({ isPublished: true, endDate: { $gte: now } }),
    Contest.countDocuments({ isPublished: true, endTime: { $gte: now } }),
    StudentRequest.countDocuments({ status: { $in: ['Open', 'In Progress'] } }),
    XPTransaction.find()
      .populate('studentId', 'fullName studentId')
      .sort({ createdAt: -1 })
      .limit(10)
      .lean(),
    ClassModel.find().sort({ number: 1 }).lean(),
    StudentProfile.find().select('classId totalXP').lean(),
  ]);

  const studentsByClass = await User.aggregate([
    { $match: { role: 'student' } },
    { $group: { _id: '$classId', count: { $sum: 1 } } },
  ]);
  const countMap = new Map(studentsByClass.map((item) => [String(item._id), item.count]));

  const classDistribution = classes.map((c) => ({
    className: `Class ${c.number}`,
    students: countMap.get(String(c._id)) || 0,
  }));

  const quizStats = await QuizAttempt.aggregate([
    { $match: { status: 'submitted' } },
    { $group: { _id: null, avgPercentage: { $avg: '$percentage' }, count: { $sum: 1 } } },
  ]);

  res.json({
    success: true,
    stats: {
      totalStudents,
      activeStudents,
      totalClasses,
      totalSubjects,
      totalLectures,
      totalAssignments,
      pendingSubmissions,
      activeQuizzes,
      upcomingContests,
      openRequests,
      averageQuizPercentage: Math.round(quizStats[0]?.avgPercentage || 0),
      totalXPGranted: studentProfiles.reduce((sum, p) => sum + (p.totalXP || 0), 0),
    },
    classDistribution,
    recentActivity,
  });
});

// ---------------- STUDENTS ----------------
exports.getStudents = asyncHandler(async (req, res) => {
  const { search = '', classId = '', status = '', page = 1, limit = 50 } = req.query;
  const filter = { role: 'student' };
  if (classId && classId !== 'all') {
    if (!isValidObjectId(String(classId))) throw new ApiError(400, 'Invalid classId filter.');
    filter.classId = classId;
  }
  if (status === 'active') filter.isActive = true;
  if (status === 'inactive') filter.isActive = false;
  if (search) {
    const safeRegex = escapeRegExp(String(search).trim().slice(0, 80));
    if (safeRegex) {
      filter.$or = [
        { fullName: { $regex: safeRegex, $options: 'i' } },
        { email: { $regex: safeRegex, $options: 'i' } },
        { studentId: { $regex: safeRegex, $options: 'i' } },
        { phone: { $regex: safeRegex, $options: 'i' } },
      ];
    }
  }

  const pageNum = Math.max(1, parseInt(page, 10) || 1);
  const limitNum = Math.min(100, Math.max(1, parseInt(limit, 10) || 50));
  const skip = (pageNum - 1) * limitNum;

  const [students, total] = await Promise.all([
    User.find(filter)
      .select('-googleId -__v -resetPasswordToken -emailVerificationToken -mfaSecret -mfaRecoveryHashes')
      .populate('classId', 'number name')
      .populate('enrolledSubjects', 'name code')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limitNum)
      .lean(),
    User.countDocuments(filter),
  ]);

  const profiles = await StudentProfile.find({ userId: { $in: students.map((s) => s._id) } }).lean();
  const profMap = new Map(profiles.map((p) => [p.userId.toString(), p]));

  res.json({
    success: true,
    total,
    students: students.map((s) => {
      const prof = profMap.get(s._id.toString());
      return {
        ...s,
        totalXP: prof?.totalXP || 0,
        streakDays: prof?.streakDays || 1,
        guardianName: prof?.guardianName || '',
        guardianPhone: prof?.guardianPhone || '',
      };
    }),
  });
});

exports.createStudent = asyncHandler(async (req, res) => {
  const { fullName, email, password, phone, guardianName = '', guardianPhone = '', classId, enrolledSubjects } = req.body;
  if (!fullName || !email || !password) {
    throw new ApiError(400, 'Full name, email, and password are required.');
  }
  const normalizedEmail = String(email).toLowerCase().trim();
  const strength = validatePasswordStrength(password, [normalizedEmail.split('@')[0]]);
  if (!strength.valid) {
    throw new ApiError(400, strength.message);
  }
  if (await isAuthorizedAdminEmail(normalizedEmail)) {
    throw new ApiError(403, 'Cannot assign student account to an authorized administrator email.');
  }
  if (await User.findOne({ email: normalizedEmail })) {
    throw new ApiError(409, 'Email is already registered.');
  }

  let subjects = enrolledSubjects || [];
  if (classId && subjects.length === 0) {
    const classSubjects = await Subject.find({ classId, isActive: true }).select('_id').lean();
    subjects = classSubjects.map((s) => s._id);
  }

  const studentId = await generateStudentId();
  const passwordHash = await User.hashPassword(password);

  const student = await User.create({
    fullName: fullName.trim(),
    email: normalizedEmail,
    passwordHash,
    phone: phone || '',
    role: 'student',
    classId: classId || null,
    studentId,
    enrolledSubjects: subjects,
    isEmailVerified: true,
  });

  await StudentProfile.create({
    userId: student._id,
    studentId,
    classId: classId || null,
    guardianName: String(guardianName || '').trim(),
    guardianPhone: String(guardianPhone || '').trim(),
    totalXP: 0,
  });

  await logSecurityEvent({
    event: 'ADMIN_STUDENT_CREATED',
    severity: 'medium',
    outcome: 'success',
    req,
    targetType: 'User',
    targetId: student._id,
  });

  res.status(201).json({ success: true, student: student.toSafeJSON() });
});

exports.updateStudent = asyncHandler(async (req, res) => {
  const { fullName, phone, guardianName, guardianPhone, classId, enrolledSubjects, isActive } = req.body;
  const student = await User.findOne({ _id: req.params.id, role: 'student' });
  if (!student) throw new ApiError(404, 'Student not found.');

  if (fullName) student.fullName = String(fullName).trim();
  if (phone !== undefined) student.phone = String(phone);
  if (classId !== undefined) student.classId = classId || null;
  if (Array.isArray(enrolledSubjects)) student.enrolledSubjects = enrolledSubjects;
  if (typeof isActive === 'boolean') {
    student.isActive = isActive;
    if (!isActive) {
      await revokeAllUserSessions(student._id);
    }
  }

  await student.save();
  const profileUpdate = { classId: student.classId };
  if (guardianName !== undefined) profileUpdate.guardianName = String(guardianName || '').trim();
  if (guardianPhone !== undefined) profileUpdate.guardianPhone = String(guardianPhone || '').trim();

  await StudentProfile.findOneAndUpdate(
    { userId: student._id },
    profileUpdate,
    { upsert: true }
  );

  await logSecurityEvent({
    event: 'ADMIN_STUDENT_UPDATED',
    severity: 'medium',
    outcome: 'success',
    req,
    targetType: 'User',
    targetId: student._id,
  });

  res.json({ success: true, student: student.toSafeJSON() });
});

exports.resetStudentPassword = asyncHandler(async (req, res) => {
  const { newPassword } = req.body;
  if (!newPassword) {
    throw new ApiError(400, 'New password is required.');
  }
  const student = await User.findOne({ _id: req.params.id, role: 'student' });
  if (!student) throw new ApiError(404, 'Student not found.');

  const strength = validatePasswordStrength(newPassword, [student.email.split('@')[0]]);
  if (!strength.valid) {
    throw new ApiError(400, strength.message);
  }

  student.passwordHash = await User.hashPassword(newPassword);
  student.failedLoginAttempts = 0;
  student.lockUntil = null;
  await student.save();
  await revokeAllUserSessions(student._id);

  await logSecurityEvent({
    event: 'ADMIN_STUDENT_PASSWORD_RESET',
    severity: 'high',
    outcome: 'success',
    req,
    targetType: 'User',
    targetId: student._id,
  });

  res.json({ success: true, message: 'Student password reset successfully.' });
});

exports.getStudentPerformance = asyncHandler(async (req, res) => {
  const student = await User.findOne({ _id: req.params.id, role: 'student' })
    .select('-googleId -__v')
    .populate('classId', 'number name')
    .populate('enrolledSubjects', 'name code')
    .lean();
  if (!student) throw new ApiError(404, 'Student not found.');

  const [profile, lecturesCompleted, submissions, quizAttempts, contestSubs, scorecards] = await Promise.all([
    StudentProfile.findOne({ userId: student._id }).lean(),
    LectureProgress.countDocuments({ studentId: student._id, completed: true }),
    AssignmentSubmission.find({ studentId: student._id }).populate('assignmentId', 'title totalMarks').lean(),
    QuizAttempt.find({ studentId: student._id, status: 'submitted' }).populate('quizId', 'title').lean(),
    ContestSubmission.find({ studentId: student._id }).populate('contestId', 'title').lean(),
    Scorecard.find({ studentId: student._id }).populate('subjectId', 'name code credits').lean(),
  ]);

  res.json({
    success: true,
    student,
    profile,
    lecturesCompleted,
    submissions,
    quizAttempts,
    contestSubs,
    scorecards,
  });
});

exports.assignStudentTarget = asyncHandler(async (req, res) => {
  const { kind = 'target', title, mentorAdvice = '', subjectId = null, weekLabel = 'This Week', metricType = 'custom', targetValue = 1, deadline } = req.body;
  const student = await User.findOne({ _id: req.params.id, role: 'student' }).lean();
  if (!student) throw new ApiError(404, 'Student not found.');
  if (!title) throw new ApiError(400, 'Title is required.');

  const doc = await StudentTarget.create({
    studentId: student._id,
    kind: kind === 'advice' ? 'advice' : 'target',
    subjectId: subjectId || null,
    weekLabel: weekLabel || 'This Week',
    title: title.trim(),
    mentorAdvice: String(mentorAdvice || '').trim(),
    assignedBy: req.user._id,
    metricType,
    targetValue: Math.max(1, Number(targetValue) || 1),
    deadline: deadline ? new Date(deadline) : new Date(Date.now() + 7 * 86400000),
    xpReward: kind === 'advice' ? 0 : 25,
  });

  await createNotification({
    userId: student._id,
    title: kind === 'advice' ? 'New Mentor Advice' : 'New Target Assigned',
    message: title.trim(),
    type: 'system',
    link: '/student/targets',
  });

  res.status(201).json({ success: true, target: doc });
});

// ---------------- CLASSES ----------------
exports.getClasses = asyncHandler(async (_req, res) => {
  const classes = await ClassModel.find().sort({ number: 1 }).lean();
  const [subjectCounts, studentCounts] = await Promise.all([
    Subject.aggregate([{ $group: { _id: '$classId', count: { $sum: 1 } } }]),
    User.aggregate([{ $match: { role: 'student' } }, { $group: { _id: '$classId', count: { $sum: 1 } } }]),
  ]);
  const sMap = new Map(subjectCounts.map((i) => [String(i._id), i.count]));
  const stMap = new Map(studentCounts.map((i) => [String(i._id), i.count]));

  res.json({
    success: true,
    classes: classes.map((c) => ({
      ...c,
      subjectsCount: sMap.get(String(c._id)) || 0,
      studentsCount: stMap.get(String(c._id)) || 0,
    })),
  });
});

exports.createClass = asyncHandler(async (req, res) => {
  const { number, name, description, levelBadge, accentColor, faculty } = req.body;
  if (!number || !name || !description) {
    throw new ApiError(400, 'Class number, name, and description are required.');
  }
  const slug = `class-${number}`;
  const cls = await ClassModel.create({
    number: Number(number),
    name: name.trim(),
    slug,
    description,
    levelBadge: levelBadge || 'Academic Track',
    accentColor: accentColor || '#3F22D3',
    faculty: faculty || [],
  });
  res.status(201).json({ success: true, classInfo: cls });
});

exports.updateClass = asyncHandler(async (req, res) => {
  const updates = pickAllowedFields(req.body, [
    'number',
    'name',
    'description',
    'levelBadge',
    'accentColor',
    'faculty',
    'isActive',
  ]);
  const cls = await ClassModel.findByIdAndUpdate(req.params.id, updates, { new: true, runValidators: true });
  if (!cls) throw new ApiError(404, 'Class not found.');
  res.json({ success: true, classInfo: cls });
});

exports.deleteClass = asyncHandler(async (req, res) => {
  const cls = await ClassModel.findByIdAndDelete(req.params.id);
  if (!cls) throw new ApiError(404, 'Class not found.');
  res.json({ success: true, message: 'Class deleted successfully.' });
});

// ---------------- SUBJECTS ----------------
exports.getSubjects = asyncHandler(async (req, res) => {
  const filter = {};
  if (req.query.classId) filter.classId = req.query.classId;
  const subjects = await Subject.find(filter).populate('classId', 'number name').sort({ createdAt: -1 }).lean();
  res.json({ success: true, subjects });
});

exports.createSubject = asyncHandler(async (req, res) => {
  const { name, code, classId, description, icon, color, teacherName, teacherEmail, credits, attendanceCutoff, provisionalScorecardVisible } = req.body;
  if (!name || !code || !classId) {
    throw new ApiError(400, 'Subject name, code, and class are required.');
  }

  let iconUrl = '';
  if (req.file) {
    const uploaded = await uploadAsset(req.file, 'vashisth-academy/subjects');
    if (uploaded) iconUrl = uploaded.url;
  }

  const subject = await Subject.create({
    name: name.trim(),
    code: code.trim().toUpperCase(),
    classId,
    description: description || '',
    icon: icon || 'BookOpen',
    iconUrl,
    color: color || '#3F22D3',
    teacherName: teacherName || 'Vashisth Faculty',
    teacherEmail: teacherEmail || '',
    credits: Number(credits) || 4,
    attendanceCutoff: Number(attendanceCutoff) || 75,
    provisionalScorecardVisible: provisionalScorecardVisible !== 'false' && provisionalScorecardVisible !== false,
  });

  // Auto-enroll existing students of this class into the new subject
  await User.updateMany(
    { role: 'student', classId },
    { $addToSet: { enrolledSubjects: subject._id } }
  );

  res.status(201).json({ success: true, subject });
});

exports.updateSubject = asyncHandler(async (req, res) => {
  const updates = pickAllowedFields(req.body, [
    'name',
    'code',
    'classId',
    'description',
    'icon',
    'iconUrl',
    'color',
    'teacherName',
    'teacherEmail',
    'credits',
    'attendanceCutoff',
    'provisionalScorecardVisible',
    'isActive',
  ]);
  if (req.file) {
    const uploaded = await uploadAsset(req.file, 'vashisth-academy/subjects');
    if (uploaded) updates.iconUrl = uploaded.url;
  }
  const subject = await Subject.findByIdAndUpdate(req.params.id, updates, { new: true, runValidators: true });
  if (!subject) throw new ApiError(404, 'Subject not found.');
  res.json({ success: true, subject });
});

exports.deleteSubject = asyncHandler(async (req, res) => {
  const subject = await Subject.findByIdAndDelete(req.params.id);
  if (!subject) throw new ApiError(404, 'Subject not found.');
  await User.updateMany({}, { $pull: { enrolledSubjects: subject._id } });
  res.json({ success: true, message: 'Subject deleted.' });
});

// ---------------- COURSES & MODULES ----------------
exports.getCourses = asyncHandler(async (req, res) => {
  const filter = {};
  if (req.query.subjectId) filter.subjectId = req.query.subjectId;
  if (req.query.classId) filter.classId = req.query.classId;
  const [courses, modules] = await Promise.all([
    Course.find(filter).populate('subjectId', 'name code').populate('classId', 'number name').sort({ createdAt: -1 }).lean(),
    ModuleModel.find().sort({ order: 1 }).lean(),
  ]);
  const modMap = {};
  for (const m of modules) {
    const k = m.courseId.toString();
    if (!modMap[k]) modMap[k] = [];
    modMap[k].push(m);
  }
  res.json({
    success: true,
    courses: courses.map((c) => ({ ...c, modules: modMap[c._id.toString()] || [] })),
  });
});

exports.createCourse = asyncHandler(async (req, res) => {
  const { title, code, subjectId, classId, description, instructorName, featuredDark, isPublished } = req.body;
  if (!title || !subjectId || !classId) {
    throw new ApiError(400, 'Title, subject, and class are required.');
  }
  const course = await Course.create({
    title: title.trim(),
    code: code || '',
    subjectId,
    classId,
    description: description || '',
    instructorName: instructorName || 'Vashisth Faculty',
    featuredDark: Boolean(featuredDark),
    isPublished: isPublished !== false,
  });
  res.status(201).json({ success: true, course });
});

exports.updateCourse = asyncHandler(async (req, res) => {
  const updates = pickAllowedFields(req.body, [
    'title',
    'code',
    'subjectId',
    'classId',
    'description',
    'instructorName',
    'featuredDark',
    'isPublished',
  ]);
  const course = await Course.findByIdAndUpdate(req.params.id, updates, { new: true, runValidators: true });
  if (!course) throw new ApiError(404, 'Course not found.');
  res.json({ success: true, course });
});

exports.deleteCourse = asyncHandler(async (req, res) => {
  const course = await Course.findByIdAndDelete(req.params.id);
  if (!course) throw new ApiError(404, 'Course not found.');
  await ModuleModel.deleteMany({ courseId: course._id });
  res.json({ success: true, message: 'Course deleted.' });
});

exports.createModule = asyncHandler(async (req, res) => {
  const { title, description, courseId, subjectId, order } = req.body;
  if (!title || !courseId || !subjectId) {
    throw new ApiError(400, 'Module title, courseId, and subjectId are required.');
  }
  const mod = await ModuleModel.create({
    title: title.trim(),
    description: description || '',
    courseId,
    subjectId,
    order: Number(order) || 1,
  });
  res.status(201).json({ success: true, module: mod });
});

// ---------------- LECTURES ----------------
exports.getLectures = asyncHandler(async (req, res) => {
  const filter = {};
  if (req.query.subjectId) filter.subjectId = req.query.subjectId;
  if (req.query.classId) filter.classId = req.query.classId;
  const lectures = await Lecture.find(filter)
    .populate('subjectId', 'name code')
    .populate('classId', 'number name')
    .populate('moduleId', 'title')
    .sort({ releaseDate: -1 })
    .lean();

  const lectureIds = lectures.map((l) => l._id);
  const calEvents = await CalendarEvent.find({ lectureId: { $in: lectureIds } }).lean();
  const calByLecture = new Map(calEvents.map((e) => [String(e.lectureId), e]));

  const enriched = lectures.map((l) => {
    const cal = calByLecture.get(String(l._id));
    return {
      ...l,
      calendarEventId: cal?._id || null,
      scheduledStart: cal?.startTime || l.releaseDate || l.createdAt,
      scheduledEnd: cal?.endTime || null,
      roomNo: cal?.roomNo || '',
    };
  });

  res.json({ success: true, lectures: enriched });
});

exports.createLecture = asyncHandler(async (req, res) => {
  const {
    title,
    description,
    subjectId,
    classId,
    courseId,
    moduleId,
    topic,
    durationSeconds,
    durationLabel,
    xpReward,
    xpMultiplier,
    releaseDate,
    startTime,
    endTime,
    roomNo = '',
    isPublished,
  } = req.body;

  if (!title || !subjectId || !classId) {
    throw new ApiError(400, 'Title, subject, and class are required.');
  }

  let thumbnailUrl = req.body.thumbnailUrl ? String(req.body.thumbnailUrl).trim() : '';
  let notesUrl = req.body.notesUrl ? String(req.body.notesUrl).trim() : '';
  if (thumbnailUrl && !isSafeHttpOrRelativeUrl(thumbnailUrl)) {
    throw new ApiError(400, 'Invalid thumbnailUrl protocol.');
  }
  if (notesUrl && !isSafeHttpOrRelativeUrl(notesUrl)) {
    throw new ApiError(400, 'Invalid notesUrl protocol.');
  }
  let notesName = '';

  if (req.files) {
    if (req.files.thumbnail?.[0]) {
      const up = await uploadAsset(req.files.thumbnail[0], 'vashisth-academy/thumbnails');
      if (up) thumbnailUrl = up.url;
    }
    if (req.files.notes?.[0]) {
      const up = await uploadAsset(req.files.notes[0], 'vashisth-academy/notes');
      if (up) {
        notesUrl = up.url;
        notesName = up.originalName;
      }
    }
  }

  const startDt = startTime ? new Date(startTime) : releaseDate ? new Date(releaseDate) : new Date();
  const endDt = endTime ? new Date(endTime) : new Date(startDt.getTime() + (Number(durationSeconds) || 2700) * 1000);
  const computedSecs = Math.max(900, Math.round((endDt - startDt) / 1000));
  const hrs = Math.floor(computedSecs / 3600);
  const mins = Math.floor((computedSecs % 3600) / 60);
  const computedLabel = `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:00`;

  const lecture = await Lecture.create({
    title: title.trim(),
    description: description || '',
    subjectId,
    classId,
    courseId: courseId || null,
    moduleId: moduleId || null,
    topic: topic || 'Core Concepts',
    videoUrl: '',
    thumbnailUrl,
    notesUrl,
    notesName,
    durationSeconds: Number(durationSeconds) || computedSecs,
    durationLabel: durationLabel || computedLabel,
    xpReward: Number(xpReward) || 30,
    xpMultiplier: Number(xpMultiplier) || 2,
    releaseDate: startDt,
    isPublished: isPublished !== 'false' && isPublished !== false,
  });

  if (startTime) {
    await CalendarEvent.create({
      title: lecture.title,
      topic: lecture.topic,
      description: lecture.description,
      type: 'lecture',
      classId,
      subjectId,
      lectureId: lecture._id,
      startTime: startDt,
      endTime: endDt,
      roomNo: String(roomNo || '').trim(),
      linkUrl: `/student/lectures/${lecture._id}`,
      createdBy: req.user._id,
    });
  }

  if (lecture.isPublished) {
    await notifyClassOrAll({
      classId,
      subjectId,
      title: 'New Lecture Scheduled',
      message: `${lecture.title} (${lecture.topic}) • ${startDt.toLocaleString()}`,
      type: 'lecture',
      link: `/student/lectures/${lecture._id}`,
    });
  }

  res.status(201).json({ success: true, lecture });
});

function removeLocalUploadIfUnused(assetUrl) {
  if (!assetUrl || !String(assetUrl).startsWith('/uploads/')) return;
  const filename = path.basename(assetUrl);
  const uploadBase = process.env.VERCEL ? '/tmp/va-uploads' : path.join(__dirname, '..', 'uploads');
  const fullPath = path.join(uploadBase, filename);
  if (fs.existsSync(fullPath)) {
    try {
      fs.unlinkSync(fullPath);
    } catch {
      // ignore disk cleanup errors
    }
  }
}

exports.updateLecture = asyncHandler(async (req, res) => {
  const existingLecture = await Lecture.findById(req.params.id);
  if (!existingLecture) throw new ApiError(404, 'Lecture not found.');

  const { startTime, endTime, roomNo, removeNotes, removeThumbnail } = req.body;
  const updates = pickAllowedFields(req.body, [
    'title',
    'description',
    'subjectId',
    'classId',
    'courseId',
    'moduleId',
    'topic',
    'durationSeconds',
    'durationLabel',
    'xpReward',
    'xpMultiplier',
    'isPublished',
    'releaseDate',
    'thumbnailUrl',
    'notesUrl',
    'notesName',
  ]);
  if (updates.thumbnailUrl && !isSafeHttpOrRelativeUrl(updates.thumbnailUrl)) {
    throw new ApiError(400, 'Invalid thumbnailUrl protocol.');
  }
  if (updates.notesUrl && !isSafeHttpOrRelativeUrl(updates.notesUrl)) {
    throw new ApiError(400, 'Invalid notesUrl protocol.');
  }
  if (updates.isPublished !== undefined) {
    updates.isPublished = updates.isPublished !== 'false' && updates.isPublished !== false;
  }
  if (updates.xpReward !== undefined) {
    updates.xpReward = Number(updates.xpReward) || 30;
  }

  if (removeThumbnail === 'true' || removeThumbnail === true) {
    removeLocalUploadIfUnused(existingLecture.thumbnailUrl);
    updates.thumbnailUrl = '';
  }
  if (removeNotes === 'true' || removeNotes === true) {
    removeLocalUploadIfUnused(existingLecture.notesUrl);
    updates.notesUrl = '';
    updates.notesName = '';
  }

  if (req.files) {
    if (req.files.thumbnail?.[0]) {
      const up = await uploadAsset(req.files.thumbnail[0], 'vashisth-academy/thumbnails');
      if (up) {
        removeLocalUploadIfUnused(existingLecture.thumbnailUrl);
        updates.thumbnailUrl = up.url;
      }
    }
    if (req.files.notes?.[0]) {
      const up = await uploadAsset(req.files.notes[0], 'vashisth-academy/notes');
      if (up) {
        removeLocalUploadIfUnused(existingLecture.notesUrl);
        updates.notesUrl = up.url;
        updates.notesName = up.originalName;
      }
    }
  }

  if (startTime) {
    updates.releaseDate = new Date(startTime);
    if (endTime) {
      updates.durationSeconds = Math.max(900, Math.round((new Date(endTime) - new Date(startTime)) / 1000));
    }
  }

  const lecture = await Lecture.findByIdAndUpdate(req.params.id, updates, { new: true });

  if (startTime || endTime || roomNo !== undefined || updates.title || updates.topic) {
    const existingCal = await CalendarEvent.findOne({ lectureId: lecture._id });
    if (existingCal) {
      if (updates.title) existingCal.title = updates.title;
      if (updates.topic) existingCal.topic = updates.topic;
      if (updates.description !== undefined) existingCal.description = updates.description;
      if (startTime) existingCal.startTime = new Date(startTime);
      if (endTime) existingCal.endTime = new Date(endTime);
      if (roomNo !== undefined) existingCal.roomNo = String(roomNo || '').trim();
      await existingCal.save();
    } else if (startTime) {
      const sDt = new Date(startTime);
      const eDt = endTime ? new Date(endTime) : new Date(sDt.getTime() + (lecture.durationSeconds || 2700) * 1000);
      await CalendarEvent.create({
        title: lecture.title,
        topic: lecture.topic,
        description: lecture.description,
        type: 'lecture',
        classId: lecture.classId,
        subjectId: lecture.subjectId,
        lectureId: lecture._id,
        startTime: sDt,
        endTime: eDt,
        roomNo: String(roomNo || '').trim(),
        linkUrl: `/student/lectures/${lecture._id}`,
        createdBy: req.user._id,
      });
    }
  }

  const io = getSocketIO();
  if (io) io.emit('portal:refresh', { type: 'lecture_updated', lectureId: lecture._id });

  res.json({ success: true, lecture });
});

exports.deleteLecture = asyncHandler(async (req, res) => {
  const lecture = await Lecture.findByIdAndDelete(req.params.id);
  if (!lecture) throw new ApiError(404, 'Lecture not found.');

  await Promise.all([
    LectureProgress.deleteMany({ lectureId: lecture._id }),
    CalendarEvent.deleteMany({ lectureId: lecture._id }),
    Attendance.deleteMany({ lectureId: lecture._id }),
  ]);

  // Re-sync scorecard attendance counts for students in that class
  const classStudents = await User.find({ classId: lecture.classId, role: 'student' }).select('_id').lean();
  const io = getSocketIO();
  for (const stu of classStudents) {
    const allAtt = await Attendance.find({ studentId: stu._id, subjectId: lecture.subjectId }).lean();
    const total = allAtt.length;
    const attended = allAtt.filter((a) => a.status === 'present' || a.status === 'late').length;
    await Scorecard.findOneAndUpdate(
      { studentId: stu._id, subjectId: lecture.subjectId },
      { attendanceAttended: attended, attendanceTotal: total }
    );
    if (io) io.to(`user:${stu._id.toString()}`).emit('portal:refresh', { type: 'lecture_cancelled', lectureId: lecture._id });
  }

  await notifyClassOrAll({
    classId: lecture.classId,
    subjectId: lecture.subjectId,
    title: 'Lecture Cancelled',
    message: `${lecture.title} (${lecture.topic}) has been cancelled and removed from the schedule.`,
    type: 'lecture',
    link: '/student/calendar',
  });

  res.json({ success: true, message: 'Lecture cancelled and removed from calendar, lectures & attendance.' });
});

// ---------------- ATTENDANCE ----------------
exports.getAttendance = asyncHandler(async (req, res) => {
  const filter = {};
  if (req.query.classId) filter.classId = req.query.classId;
  if (req.query.subjectId) filter.subjectId = req.query.subjectId;
  if (req.query.studentId) filter.studentId = req.query.studentId;
  if (req.query.lectureId) filter.lectureId = req.query.lectureId;

  const records = await Attendance.find(filter)
    .populate('studentId', 'fullName studentId')
    .populate('subjectId', 'name code attendanceCutoff')
    .populate('classId', 'number name')
    .populate('lectureId', 'title topic')
    .sort({ date: -1, createdAt: -1 })
    .limit(300)
    .lean();
  res.json({ success: true, records });
});

exports.markAttendance = asyncHandler(async (req, res) => {
  const { classId, subjectId, lectureId = null, calendarEventId = null, topic = '', date, entries = [] } = req.body;
  if (!classId || !subjectId || !date || !Array.isArray(entries)) {
    throw new ApiError(400, 'classId, subjectId, date, and entries are required.');
  }

  let resolvedLectureId = lectureId || null;
  if (!resolvedLectureId && calendarEventId) {
    const calEv = await CalendarEvent.findById(calendarEventId).select('lectureId').lean();
    if (calEv?.lectureId) resolvedLectureId = calEv.lectureId;
  }

  const lecture = resolvedLectureId
    ? await Lecture.findById(resolvedLectureId).select('title xpReward durationSeconds subjectId').lean()
    : null;

  const targetDate = new Date(date);
  targetDate.setHours(0, 0, 0, 0);
  const io = getSocketIO();

  for (const entry of entries) {
    const status = entry.status || 'present';
    const isAttended = status === 'present' || status === 'late';

    await Attendance.findOneAndUpdate(
      {
        studentId: entry.studentId,
        subjectId,
        date: targetDate,
        lectureId: resolvedLectureId || null,
      },
      {
        classId,
        calendarEventId: calendarEventId || null,
        topic: topic || '',
        status,
        remarks: entry.remarks || '',
        markedBy: req.user._id,
      },
      { upsert: true, new: true }
    );

    if (resolvedLectureId) {
      const existingProg = await LectureProgress.findOne({
        studentId: entry.studentId,
        lectureId: resolvedLectureId,
      }).lean();

      if (isAttended) {
        const reward = Number(lecture?.xpReward) > 0 ? Number(lecture.xpReward) : 30;
        const xpRes = await awardXP({
          studentId: entry.studentId,
          amount: reward,
          sourceType: 'lecture',
          sourceId: resolvedLectureId,
          description: `Attended Lecture: ${lecture?.title || topic || 'Lecture'}`,
        });

        let finalXpAwarded = existingProg?.xpAwarded || 0;
        if (xpRes.awarded) {
          finalXpAwarded = xpRes.amount;
        } else if (xpRes.duplicate) {
          const tx = await XPTransaction.findOne({
            studentId: entry.studentId,
            sourceType: 'lecture',
            sourceId: resolvedLectureId,
          }).lean();
          if (tx) finalXpAwarded = tx.amount;
        }

        await LectureProgress.findOneAndUpdate(
          { studentId: entry.studentId, lectureId: resolvedLectureId },
          {
            $set: {
              subjectId,
              attended: true,
              completed: true,
              completedAt: existingProg?.completedAt || new Date(),
              xpAwarded: finalXpAwarded,
            },
          },
          { upsert: true, new: true }
        );
      } else {
        const watchedComplete = Boolean(
          existingProg?.watchedSeconds >= (lecture?.durationSeconds || 2700) * 0.8
        );
        await LectureProgress.findOneAndUpdate(
          { studentId: entry.studentId, lectureId: resolvedLectureId },
          {
            $set: {
              subjectId,
              attended: false,
              completed: watchedComplete,
            },
          },
          { upsert: true, new: true }
        );
      }
    }

    // Sync attendance summary on student's scorecard for this subject
    const allAtt = await Attendance.find({ studentId: entry.studentId, subjectId }).lean();
    const total = allAtt.length;
    const attended = allAtt.filter((a) => a.status === 'present' || a.status === 'late').length;

    await Scorecard.findOneAndUpdate(
      { studentId: entry.studentId, subjectId },
      { attendanceAttended: attended, attendanceTotal: total },
      { new: true }
    );

    if (io) {
      io.to(`user:${entry.studentId.toString()}`).emit('portal:refresh', {
        type: 'attendance',
        subjectId,
        lectureId: resolvedLectureId,
        status,
      });
    }
  }

  await logSecurityEvent({
    event: 'ADMIN_ATTENDANCE_MARKED',
    severity: 'info',
    outcome: 'success',
    req,
    targetType: 'Subject',
    targetId: subjectId,
    details: { count: entries.length },
  });

  res.json({ success: true, message: 'Attendance recorded and synced to lectures, XP & scorecards.' });
});

// ---------------- CALENDAR, ANNOUNCEMENTS, REQUESTS, QOTD, SETTINGS ----------------
exports.getCalendarEvents = asyncHandler(async (_req, res) => {
  const events = await CalendarEvent.find()
    .populate('classId', 'number name')
    .populate('subjectId', 'name code')
    .populate('lectureId', 'title topic durationLabel')
    .sort({ startTime: 1 })
    .lean();
  res.json({ success: true, events });
});

exports.createCalendarEvent = asyncHandler(async (req, res) => {
  const { title, topic = '', description = '', type = 'lecture', classId, subjectId, startTime, endTime, xpReward = 30, roomNo = '', meetingUrl = '' } = req.body;
  const resolvedTitle = (title || topic || '').trim();
  if (!resolvedTitle || !startTime || !endTime) {
    throw new ApiError(400, 'Lecture title/topic, startTime, and endTime are required.');
  }

  const startDt = new Date(startTime);
  const endDt = new Date(endTime);
  const diffSecs = Math.max(900, Math.round((endDt - startDt) / 1000));
  const hrs = Math.floor(diffSecs / 3600);
  const mins = Math.floor((diffSecs % 3600) / 60);
  const durationLabel = `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:00`;

  let createdLecture = null;
  if (type === 'lecture' && classId && subjectId) {
    createdLecture = await Lecture.create({
      title: resolvedTitle,
      description: description || `Scheduled lecture on ${topic || resolvedTitle}`,
      subjectId,
      classId,
      topic: topic || resolvedTitle,
      videoUrl: '',
      durationSeconds: diffSecs,
      durationLabel,
      xpReward: Number(xpReward) || 30,
      xpMultiplier: 2,
      releaseDate: startDt,
      isPublished: true,
    });
  }

  const cleanMeetingUrl = String(meetingUrl || '').trim();
  if (cleanMeetingUrl && !isSafeHttpOrRelativeUrl(cleanMeetingUrl)) {
    throw new ApiError(400, 'Meeting URL must use http:// or https://.');
  }

  const event = await CalendarEvent.create({
    title: resolvedTitle,
    topic: (topic || resolvedTitle).trim(),
    description,
    type,
    classId: classId || null,
    subjectId: subjectId || null,
    lectureId: createdLecture ? createdLecture._id : null,
    startTime: startDt,
    endTime: endDt,
    linkUrl: createdLecture ? `/student/lectures/${createdLecture._id}` : '',
    roomNo: String(roomNo || '').trim(),
    meetingUrl: cleanMeetingUrl,
    createdBy: req.user._id,
  });

  if (createdLecture) {
    await notifyClassOrAll({
      classId,
      subjectId,
      title: `Lecture Scheduled: ${resolvedTitle}`,
      message: `Topic: ${topic || resolvedTitle} • ${startDt.toLocaleString()}`,
      type: 'lecture',
      link: `/student/lectures/${createdLecture._id}`,
    });
  }

  const populated = await CalendarEvent.findById(event._id)
    .populate('classId', 'number name')
    .populate('subjectId', 'name code')
    .populate('lectureId', 'title topic durationLabel')
    .lean();

  res.status(201).json({ success: true, event: populated, lecture: createdLecture });
});

exports.deleteCalendarEvent = asyncHandler(async (req, res) => {
  const ev = await CalendarEvent.findByIdAndDelete(req.params.id);
  if (ev?.lectureId) {
    await Promise.all([
      Lecture.findByIdAndDelete(ev.lectureId),
      LectureProgress.deleteMany({ lectureId: ev.lectureId }),
      Attendance.deleteMany({ lectureId: ev.lectureId }),
    ]);
  }
  const io = getSocketIO();
  if (io) io.emit('portal:refresh', { type: 'calendar_cancelled' });
  res.json({ success: true, message: 'Scheduled lecture/event cancelled & removed.' });
});

exports.getAnnouncements = asyncHandler(async (_req, res) => {
  const announcements = await Announcement.find()
    .populate('classId', 'number name')
    .populate('subjectId', 'name code')
    .sort({ createdAt: -1 })
    .lean();
  res.json({ success: true, announcements });
});

exports.createAnnouncement = asyncHandler(async (req, res) => {
  const { title, message, scope, classId, subjectId, priority, isPublished } = req.body;
  if (!title || !message) {
    throw new ApiError(400, 'Title and message are required.');
  }

  const announcement = await Announcement.create({
    title: title.trim(),
    message: message.trim(),
    scope: scope || 'all',
    classId: scope === 'class' || scope === 'subject' ? classId || null : null,
    subjectId: scope === 'subject' ? subjectId || null : null,
    priority: priority || 'normal',
    isPublished: isPublished !== false,
    createdBy: req.user._id,
  });

  if (announcement.isPublished) {
    await notifyClassOrAll({
      classId: announcement.classId,
      subjectId: announcement.subjectId,
      title: `Announcement: ${announcement.title}`,
      message: announcement.message,
      type: 'announcement',
      link: '/student/notifications',
    });
  }

  res.status(201).json({ success: true, announcement });
});

exports.deleteAnnouncement = asyncHandler(async (req, res) => {
  await Announcement.findByIdAndDelete(req.params.id);
  res.json({ success: true, message: 'Announcement deleted.' });
});

exports.getAllRequests = asyncHandler(async (_req, res) => {
  const requests = await StudentRequest.find()
    .populate('studentId', 'fullName studentId email')
    .populate('classId', 'number name')
    .populate('subjectId', 'name code')
    .sort({ createdAt: -1 })
    .lean();
  res.json({ success: true, requests });
});

exports.respondToRequest = asyncHandler(async (req, res) => {
  const { status, adminResponse } = req.body;
  const request = await StudentRequest.findById(req.params.id);
  if (!request) throw new ApiError(404, 'Request not found.');

  if (status) request.status = status;
  if (adminResponse !== undefined) request.adminResponse = adminResponse;
  request.respondedBy = req.user._id;
  request.respondedAt = new Date();
  await request.save();

  await createNotification({
    userId: request.studentId,
    title: `Request Updated: ${request.title}`,
    message: `Status: ${request.status}. ${adminResponse || ''}`,
    type: 'request',
    link: '/student/requests',
  });

  res.json({ success: true, request });
});

exports.getQOTDs = asyncHandler(async (_req, res) => {
  const questions = await QuestionOfTheDay.find().sort({ createdAt: -1 }).lean();
  res.json({ success: true, questions });
});

exports.createQOTD = asyncHandler(async (req, res) => {
  const { title, prompt, subjectTag, options, explanation, xpReward, expiresAt } = req.body;
  if (!title || !prompt || !Array.isArray(options) || options.length < 2) {
    throw new ApiError(400, 'Title, prompt, and at least 2 options are required.');
  }

  const qotd = await QuestionOfTheDay.create({
    title: title.trim(),
    prompt,
    subjectTag: subjectTag || 'Daily Challenge',
    options,
    explanation: explanation || '',
    xpReward: Number(xpReward) || 40,
    expiresAt: expiresAt ? new Date(expiresAt) : new Date(Date.now() + 24 * 3600000),
    isActive: true,
  });

  res.status(201).json({ success: true, question: qotd });
});

exports.getSettings = asyncHandler(async (_req, res) => {
  let settings = await AcademySetting.findOne({ key: 'global' }).lean();
  if (!settings) {
    settings = await AcademySetting.create({
      key: 'global',
      gradingScale: DEFAULT_GRADING_SCALE,
    });
  }
  res.json({ success: true, settings });
});

exports.updateSettings = asyncHandler(async (req, res) => {
  const updates = pickAllowedFields(req.body, [
    'academyName',
    'tagline',
    'logoUrl',
    'supportEmail',
    'defaultProvisionalVisible',
    'xpConfig',
    'gradingScale',
    'notificationPrefs',
  ]);
  if (req.file) {
    const up = await uploadAsset(req.file, 'vashisth-academy/branding');
    if (up) updates.logoUrl = up.url;
  }

  const settings = await AcademySetting.findOneAndUpdate(
    { key: 'global' },
    { $set: updates },
    { upsert: true, new: true }
  );

  await logSecurityEvent({
    event: 'ADMIN_SETTINGS_UPDATED',
    severity: 'medium',
    outcome: 'success',
    req,
    targetType: 'AcademySetting',
    targetId: 'global',
  });

  res.json({ success: true, settings });
});

exports.getAdminAccessList = asyncHandler(async (_req, res) => {
  let settings = await AcademySetting.findOne({ key: 'global' }).lean();
  if (!settings) {
    settings = await AcademySetting.create({
      key: 'global',
      gradingScale: DEFAULT_GRADING_SCALE,
    });
  }

  const delegated = Array.isArray(settings.adminEmails) ? settings.adminEmails : [];
  const allEmails = Array.from(
    new Set(
      [env.ADMIN_EMAIL, ...delegated]
        .map((e) => String(e || '').toLowerCase().trim())
        .filter(Boolean)
    )
  );

  const users = await User.find({ email: { $in: allEmails } })
    .select('fullName email role isActive lastLoginAt createdAt')
    .lean();
  const userByEmail = new Map(users.map((u) => [u.email.toLowerCase(), u]));

  const admins = allEmails.map((email) => {
    const u = userByEmail.get(email);
    return {
      email,
      fullName: u?.fullName || (email === env.ADMIN_EMAIL ? 'Primary Administrator' : ''),
      isPrimary: email === env.ADMIN_EMAIL,
      hasAccount: Boolean(u),
      role: u?.role || null,
      isActive: u ? u.isActive : true,
      lastLoginAt: u?.lastLoginAt || null,
      createdAt: u?.createdAt || null,
    };
  });

  res.json({
    success: true,
    primaryAdminEmail: env.ADMIN_EMAIL,
    admins,
  });
});

exports.grantAdminAccess = asyncHandler(async (req, res) => {
  const { email, fullName, password } = req.body;
  const normalizedEmail = String(email || '').toLowerCase().trim();

  if (!normalizedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
    throw new ApiError(400, 'Please enter a valid email address.');
  }
  if (password) {
    const strength = validatePasswordStrength(String(password), [normalizedEmail.split('@')[0]]);
    if (!strength.valid) {
      throw new ApiError(400, strength.message);
    }
  }

  let settings = await AcademySetting.findOne({ key: 'global' });
  if (!settings) {
    settings = await AcademySetting.create({
      key: 'global',
      gradingScale: DEFAULT_GRADING_SCALE,
      adminEmails: [],
    });
  }

  if (normalizedEmail !== env.ADMIN_EMAIL) {
    const existingList = (settings.adminEmails || []).map((e) => e.toLowerCase().trim());
    if (!existingList.includes(normalizedEmail)) {
      settings.adminEmails.push(normalizedEmail);
      await settings.save();
    }
  }

  let user = await User.findOne({ email: normalizedEmail }).select('+passwordHash');
  if (user) {
    if (normalizedEmail !== env.ADMIN_EMAIL && user.role !== 'admin') {
      user.role = 'admin';
    }
    user.isActive = true;
    user.isEmailVerified = true;
    if (fullName && fullName.trim().length >= 2) {
      user.fullName = fullName.trim();
    }
    if (password) {
      user.passwordHash = await User.hashPassword(String(password));
      user.mustChangePassword = false;
    }
    await user.save();
  } else if (password) {
    const derivedName =
      fullName && fullName.trim().length >= 2
        ? fullName.trim()
        : normalizedEmail.split('@')[0].slice(0, 60);
    user = await User.create({
      fullName: derivedName.length >= 2 ? derivedName : 'Academy Admin',
      email: normalizedEmail,
      passwordHash: await User.hashPassword(String(password)),
      role: 'admin',
      isActive: true,
      isEmailVerified: true,
      mustChangePassword: true,
    });
  }

  await logSecurityEvent({
    event: 'ADMIN_ACCESS_GRANTED',
    severity: 'high',
    outcome: 'success',
    req,
    targetType: 'AdminEmail',
    targetId: normalizedEmail,
  });

  res.status(201).json({
    success: true,
    message: user
      ? `Admin access granted to ${normalizedEmail}.`
      : `${normalizedEmail} is authorized for admin access (can sign in via Google OAuth or once an admin password is set).`,
  });
});

exports.revokeAdminAccess = asyncHandler(async (req, res) => {
  const rawEmail = req.body?.email || req.query?.email || '';
  const normalizedEmail = String(rawEmail).toLowerCase().trim();

  if (!normalizedEmail) {
    throw new ApiError(400, 'Email address is required.');
  }
  if (env.ADMIN_EMAIL && normalizedEmail === env.ADMIN_EMAIL) {
    throw new ApiError(403, 'Primary academy administrator access cannot be revoked.');
  }
  if (req.user?.email?.toLowerCase().trim() === normalizedEmail) {
    throw new ApiError(400, 'You cannot revoke your own active administrator access.');
  }

  await AcademySetting.findOneAndUpdate(
    { key: 'global' },
    { $pull: { adminEmails: normalizedEmail } }
  );

  const user = await User.findOne({ email: normalizedEmail });
  if (user && user.role === 'admin') {
    user.role = 'student';
    await user.save();
    await revokeAllUserSessions(user._id);
  }

  await logSecurityEvent({
    event: 'ADMIN_ACCESS_REVOKED',
    severity: 'high',
    outcome: 'success',
    req,
    targetType: 'AdminEmail',
    targetId: normalizedEmail,
  });

  res.json({
    success: true,
    message: `Admin access revoked for ${normalizedEmail}.`,
  });
});

exports.getAuditLogs = asyncHandler(async (req, res) => {
  const limit = Math.min(200, Math.max(1, parseInt(req.query.limit, 10) || 50));
  const filter = {};
  if (req.query.severity) filter.severity = String(req.query.severity);
  if (req.query.event) filter.event = String(req.query.event);

  const logs = await SecurityAuditLog.find(filter)
    .sort({ createdAt: -1 })
    .limit(limit)
    .lean();

  res.json({ success: true, logs });
});
