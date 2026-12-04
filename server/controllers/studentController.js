const mongoose = require('mongoose');
const User = require('../models/User');
const StudentProfile = require('../models/StudentProfile');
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
const MockInterview = require('../models/MockInterview');
const Scorecard = require('../models/Scorecard');
const CalendarEvent = require('../models/CalendarEvent');
const Announcement = require('../models/Announcement');
const Notification = require('../models/Notification');
const StudentRequest = require('../models/StudentRequest');
const StudentTarget = require('../models/StudentTarget');
const XPTransaction = require('../models/XPTransaction');
const Bookmark = require('../models/Bookmark');
const QuestionOfTheDay = require('../models/QuestionOfTheDay');
const { verifySubjectAccess } = require('../middleware/rbac');
const { awardXP, syncAttendedLectureRewards } = require('../services/xpService');
const { isValidObjectId } = require('../utils/sanitize');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');

function getStudentSubjectIds(user) {
  return (user.enrolledSubjects || []).map((id) => new mongoose.Types.ObjectId(id));
}

exports.getDashboard = asyncHandler(async (req, res) => {
  const user = req.user;
  const subjectIds = getStudentSubjectIds(user);
  await syncAttendedLectureRewards(user._id);

  const [
    profile,
    subjects,
    courses,
    lectures,
    lectureProgresses,
    assignments,
    submissions,
    quizzes,
    quizAttempts,
    contests,
    contestSubmissions,
    scorecards,
    events,
    announcements,
    qotd,
    xpHistory,
  ] = await Promise.all([
    StudentProfile.findOne({ userId: user._id }).lean(),
    Subject.find({ _id: { $in: subjectIds }, isActive: true }).lean(),
    Course.find({ subjectId: { $in: subjectIds }, isPublished: true }).lean(),
    Lecture.find({ subjectId: { $in: subjectIds }, isPublished: true }).sort({ releaseDate: -1 }).lean(),
    LectureProgress.find({ studentId: user._id }).lean(),
    Assignment.find({ subjectId: { $in: subjectIds }, isPublished: true }).sort({ releaseDate: -1 }).lean(),
    AssignmentSubmission.find({ studentId: user._id }).lean(),
    Quiz.find({ subjectId: { $in: subjectIds }, isPublished: true }).sort({ startDate: -1 }).lean(),
    QuizAttempt.find({ studentId: user._id, status: 'submitted' }).lean(),
    Contest.find({ subjectId: { $in: subjectIds }, isPublished: true }).sort({ startTime: -1 }).lean(),
    ContestSubmission.find({ studentId: user._id }).lean(),
    Scorecard.find({ studentId: user._id, subjectId: { $in: subjectIds } }).lean(),
    CalendarEvent.find({
      $or: [{ classId: user.classId }, { classId: null }],
      startTime: { $gte: new Date(Date.now() - 24 * 3600000) },
    })
      .populate('subjectId', 'name code')
      .sort({ startTime: 1 })
      .limit(10)
      .lean(),
    Announcement.find({
      isPublished: true,
      $or: [{ scope: 'all' }, { scope: 'class', classId: user.classId }],
    })
      .sort({ createdAt: -1 })
      .limit(5)
      .lean(),
    QuestionOfTheDay.findOne({ isActive: true }).sort({ createdAt: -1 }).lean(),
    XPTransaction.find({ studentId: user._id }).sort({ createdAt: -1 }).limit(60).lean(),
  ]);

  const progressByLecture = new Map(lectureProgresses.map((p) => [p.lectureId.toString(), p]));
  const subByAssignment = new Map();
  for (const sub of submissions) {
    subByAssignment.set(sub.assignmentId.toString(), sub);
  }
  const attemptByQuiz = new Map();
  for (const att of quizAttempts) {
    const key = att.quizId.toString();
    const prev = attemptByQuiz.get(key);
    if (!prev || att.percentage > prev.percentage) {
      attemptByQuiz.set(key, att);
    }
  }
  const contestSubSet = new Set(contestSubmissions.map((c) => c.contestId.toString()));
  const scorecardBySubject = new Map(scorecards.map((sc) => [sc.subjectId.toString(), sc]));
  const subjectMap = new Map(subjects.map((s) => [s._id.toString(), s]));

  const completedLectures = lectures.filter((l) => {
    const p = progressByLecture.get(l._id.toString());
    return Boolean(p?.completed || p?.attended);
  }).length;
  const completedAssignments = submissions.filter((s) =>
    ['Submitted', 'Under Review', 'Completed'].includes(s.status)
  ).length;
  const pendingAssignments = Math.max(0, assignments.length - completedAssignments);

  const quizAvg = quizAttempts.length
    ? Math.round(quizAttempts.reduce((acc, a) => acc + (a.percentage || 0), 0) / quizAttempts.length)
    : 0;

  const lecturePct = lectures.length ? Math.round((completedLectures / lectures.length) * 100) : 0;
  const assignmentPct = assignments.length ? Math.round((completedAssignments / assignments.length) * 100) : 0;
  const contestPct = contests.length ? Math.round((contestSubSet.size / contests.length) * 100) : 0;
  const overallProgress = Math.round(
    (lecturePct + assignmentPct + quizAvg + contestPct) /
      Math.max(1, [lectures.length > 0, assignments.length > 0, quizAttempts.length > 0, contests.length > 0].filter(Boolean).length)
  );

  // Per-subject cards
  const subjectCards = subjects.map((subj) => {
    const sid = subj._id.toString();
    const subjLectures = lectures.filter((l) => l.subjectId.toString() === sid);
    const subjCompletedLectures = subjLectures.filter((l) => {
      const p = progressByLecture.get(l._id.toString());
      return Boolean(p?.completed || p?.attended);
    }).length;
    const subjAssignments = assignments.filter((a) => a.subjectId.toString() === sid);
    const subjCompletedAssignments = subjAssignments.filter((a) =>
      ['Submitted', 'Under Review', 'Completed'].includes(subByAssignment.get(a._id.toString())?.status)
    ).length;
    const totalTasks = subjLectures.length + subjAssignments.length;
    const doneTasks = subjCompletedLectures + subjCompletedAssignments;
    const progress = totalTasks > 0 ? Math.round((doneTasks / totalTasks) * 100) : 0;
    const sc = scorecardBySubject.get(sid);

    return {
      ...subj,
      totalLectures: subjLectures.length,
      completedLectures: subjCompletedLectures,
      totalAssignments: subjAssignments.length,
      completedAssignments: subjCompletedAssignments,
      progress,
      currentGrade: sc && (sc.isPublished || sc.allowProvisionalView) ? sc.grade : '-',
      enrollmentStatus: 'Enrolled',
    };
  });

  // Latest Released feed (assignments and quizzes only — lectures live in Your lectures)
  const latestReleased = [
    ...assignments.slice(0, 6).map((a) => {
      const sub = subByAssignment.get(a._id.toString());
      return {
        id: a._id,
        itemType: 'assignment',
        subjectName: subjectMap.get(a.subjectId.toString())?.name || 'Subject',
        subjectId: a.subjectId,
        badge: a.type,
        title: a.title,
        deadline: a.deadline,
        releaseDate: a.releaseDate,
        xpReward: a.xpReward,
        xpMultiplier: a.xpMultiplier || 2,
        xpEarned: sub?.xpAwarded || 0,
        solved: ['Submitted', 'Under Review', 'Completed'].includes(sub?.status),
        link: `/student/assignments/${a._id}`,
      };
    }),
    ...quizzes.slice(0, 4).map((q) => {
      const att = attemptByQuiz.get(q._id.toString());
      return {
        id: q._id,
        itemType: 'quiz',
        subjectName: subjectMap.get(q.subjectId.toString())?.name || 'Subject',
        subjectId: q.subjectId,
        badge: 'Quiz',
        title: q.title,
        deadline: q.endDate,
        releaseDate: q.startDate,
        xpReward: q.xpReward,
        xpMultiplier: 1,
        xpEarned: att?.xpAwarded || 0,
        solved: Boolean(att),
        link: `/student/quizzes/${q._id}`,
      };
    }),
  ]
    .sort((a, b) => new Date(b.releaseDate) - new Date(a.releaseDate))
    .slice(0, 8);

  // Upcoming Deadlines
  const now = new Date();
  const upcomingDeadlines = [
    ...assignments
      .filter((a) => new Date(a.deadline) >= now && !['Submitted', 'Completed'].includes(subByAssignment.get(a._id.toString())?.status))
      .map((a) => ({
        id: a._id,
        itemType: 'assignment',
        subjectName: subjectMap.get(a.subjectId.toString())?.name || 'Subject',
        subjectId: a.subjectId,
        badge: a.type,
        title: a.title,
        deadline: a.deadline,
        xpReward: a.xpReward,
        xpMultiplier: a.xpMultiplier || 2,
        link: `/student/assignments/${a._id}`,
      })),
    ...contests
      .filter((c) => new Date(c.endTime) >= now && !contestSubSet.has(c._id.toString()))
      .map((c) => ({
        id: c._id,
        itemType: 'contest',
        subjectName: subjectMap.get(c.subjectId.toString())?.name || 'Subject',
        subjectId: c.subjectId,
        badge: 'Contest',
        title: c.title,
        deadline: c.endTime,
        xpReward: c.xpReward,
        xpMultiplier: 2,
        link: `/student/contests/${c._id}`,
      })),
    ...quizzes
      .filter((q) => new Date(q.endDate) >= now && !attemptByQuiz.get(q._id.toString()))
      .map((q) => ({
        id: q._id,
        itemType: 'quiz',
        subjectName: subjectMap.get(q.subjectId.toString())?.name || 'Subject',
        subjectId: q.subjectId,
        badge: 'Quiz',
        title: q.title,
        deadline: q.endDate,
        xpReward: q.xpReward,
        xpMultiplier: 1,
        link: `/student/quizzes/${q._id}`,
      })),
  ]
    .sort((a, b) => new Date(a.deadline) - new Date(b.deadline))
    .slice(0, 6);

  // Weekly learning activity (last 7 days from XPTransactions)
  const dayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const weeklyActivity = [];
  for (let i = 6; i >= 0; i--) {
    const d = new Date();
    d.setHours(0, 0, 0, 0);
    d.setDate(d.getDate() - i);
    const nextD = new Date(d);
    nextD.setDate(d.getDate() + 1);
    const dayXp = xpHistory
      .filter((tx) => new Date(tx.createdAt) >= d && new Date(tx.createdAt) < nextD)
      .reduce((sum, tx) => sum + tx.amount, 0);
    const tasksCount = xpHistory.filter(
      (tx) => new Date(tx.createdAt) >= d && new Date(tx.createdAt) < nextD
    ).length;
    weeklyActivity.push({
      day: dayNames[d.getDay()],
      xp: dayXp,
      activities: tasksCount,
    });
  }

  // QOTD summary
  let qotdSummary = null;
  if (qotd) {
    const myAttempt = qotd.attempts?.find((a) => a.studentId.toString() === user._id.toString());
    qotdSummary = {
      _id: qotd._id,
      title: qotd.title,
      subjectTag: qotd.subjectTag,
      xpReward: qotd.xpReward,
      expiresAt: qotd.expiresAt,
      attemptCount: qotd.attempts?.length || 0,
      attempted: Boolean(myAttempt),
      isCorrect: myAttempt?.isCorrect || false,
    };
  }

  res.json({
    success: true,
    stats: {
      totalXP: profile?.totalXP || 0,
      streakDays: profile?.streakDays || 1,
      completedLectures,
      totalLectures: lectures.length,
      pendingAssignments,
      completedAssignments,
      totalAssignments: assignments.length,
      quizPerformance: quizAvg,
      quizzesAttempted: quizAttempts.length,
      totalQuizzes: quizzes.length,
      contestParticipation: contestSubSet.size,
      totalContests: contests.length,
      overallProgress: Number.isNaN(overallProgress) ? 0 : overallProgress,
    },
    subjects: subjectCards,
    courses,
    latestReleased,
    upcomingDeadlines,
    recentLectures: lectures.slice(0, 4).map((l) => ({
      ...l,
      subjectName: subjectMap.get(l.subjectId.toString())?.name || 'Subject',
      progress: progressByLecture.get(l._id.toString()) || null,
    })),
    charts: {
      weeklyActivity,
      subjectPerformance: subjectCards.map((s) => ({
        subject: s.code || s.name,
        progress: s.progress,
        lectures: s.totalLectures ? Math.round((s.completedLectures / s.totalLectures) * 100) : 0,
        assignments: s.totalAssignments ? Math.round((s.completedAssignments / s.totalAssignments) * 100) : 0,
      })),
      quizScores: quizAttempts.slice(0, 6).map((a, idx) => ({
        name: `Quiz ${idx + 1}`,
        score: a.percentage,
      })),
    },
    events,
    announcements,
    qotd: qotdSummary,
  });
});

exports.getSubjectDashboard = asyncHandler(async (req, res) => {
  const { subjectId } = req.params;
  const hasAccess = await verifySubjectAccess(req.user, subjectId);
  if (!hasAccess) {
    throw new ApiError(403, 'You are not enrolled in this subject.');
  }
  await syncAttendedLectureRewards(req.user._id);

  const subject = await Subject.findById(subjectId).populate('classId', 'number name slug').lean();
  if (!subject) throw new ApiError(404, 'Subject not found.');

  const [
    courses,
    modules,
    lectures,
    lectureProgresses,
    assignments,
    submissions,
    quizzes,
    quizAttempts,
    contests,
    contestSubmissions,
    mockInterviews,
    bookmarks,
  ] = await Promise.all([
    Course.find({ subjectId, isPublished: true }).lean(),
    ModuleModel.find({ subjectId }).sort({ order: 1 }).lean(),
    Lecture.find({ subjectId, isPublished: true }).populate('moduleId', 'title').sort({ releaseDate: -1 }).lean(),
    LectureProgress.find({ studentId: req.user._id, subjectId }).lean(),
    Assignment.find({ subjectId, isPublished: true }).populate('moduleId', 'title').sort({ releaseDate: -1 }).lean(),
    AssignmentSubmission.find({ studentId: req.user._id, subjectId }).lean(),
    Quiz.find({ subjectId, isPublished: true }).sort({ startDate: -1 }).lean(),
    QuizAttempt.find({ studentId: req.user._id, subjectId, status: 'submitted' }).lean(),
    Contest.find({ subjectId, isPublished: true }).sort({ startTime: -1 }).lean(),
    ContestSubmission.find({ studentId: req.user._id, subjectId }).lean(),
    MockInterview.find({ subjectId, isPublished: true }).lean(),
    Bookmark.find({ userId: req.user._id }).lean(),
  ]);

  const progMap = new Map(lectureProgresses.map((p) => [p.lectureId.toString(), p]));
  const subMap = new Map(submissions.map((s) => [s.assignmentId.toString(), s]));
  const bookmarkSet = new Set(bookmarks.map((b) => `${b.itemType}:${b.itemId.toString()}`));
  const quizAttemptMap = new Map();
  for (const att of quizAttempts) {
    const k = att.quizId.toString();
    if (!quizAttemptMap.has(k) || att.percentage > quizAttemptMap.get(k).percentage) {
      quizAttemptMap.set(k, att);
    }
  }
  const contestSubMap = new Map(contestSubmissions.map((c) => [c.contestId.toString(), c]));

  const completedLectures = lectures.filter((l) => {
    const p = progMap.get(l._id.toString());
    return Boolean(p?.completed || p?.attended);
  }).length;
  const attendedLectures = lectures.filter((l) => Boolean(progMap.get(l._id.toString())?.attended)).length;
  const completedAssignments = submissions.filter((s) =>
    ['Submitted', 'Under Review', 'Completed'].includes(s.status)
  ).length;
  const quizAvg = quizAttempts.length
    ? Math.round(quizAttempts.reduce((acc, a) => acc + a.percentage, 0) / quizAttempts.length)
    : 0;
  const contestCompleted = contestSubMap.size;

  const totalItems = lectures.length + assignments.length + quizzes.length + contests.length;
  const doneItems = completedLectures + completedAssignments + quizAttemptMap.size + contestCompleted;
  const subjectProgress = totalItems > 0 ? Math.round((doneItems / totalItems) * 100) : 0;

  const enrichedLectures = lectures.map((l) => {
    const p = progMap.get(l._id.toString());
    return {
      ...l,
      watchedSeconds: p?.watchedSeconds || 0,
      completed: Boolean(p?.completed),
      attended: Boolean(p?.attended),
      xpAwarded: p?.xpAwarded || 0,
      bookmarked: bookmarkSet.has(`lecture:${l._id.toString()}`),
    };
  });

  const enrichedAssignments = assignments.map((a) => {
    const sub = subMap.get(a._id.toString());
    const isOverdue = !sub && new Date(a.deadline) < new Date();
    return {
      ...a,
      submissionStatus: sub ? sub.status : isOverdue ? 'Overdue' : 'Not Started',
      marksObtained: sub?.marksObtained ?? null,
      teacherFeedback: sub?.teacherFeedback || '',
      xpAwarded: sub?.xpAwarded || 0,
      bookmarked: bookmarkSet.has(`assignment:${a._id.toString()}`),
    };
  });

  const enrichedQuizzes = quizzes.map((q) => ({
    ...q,
    bestAttempt: quizAttemptMap.get(q._id.toString()) || null,
  }));

  const now = new Date();
  const enrichedContests = contests.map((c) => {
    const status = now < new Date(c.startTime) ? 'upcoming' : now <= new Date(c.endTime) ? 'live' : 'past';
    return {
      ...c,
      status,
      mySubmission: contestSubMap.get(c._id.toString()) || null,
      bookmarked: bookmarkSet.has(`contest:${c._id.toString()}`),
    };
  });

  const enrichedMocks = mockInterviews.map((m) => {
    const myAttempt = m.attempts?.find((a) => a.studentId.toString() === req.user._id.toString());
    return {
      _id: m._id,
      title: m.title,
      category: m.category,
      difficulty: m.difficulty,
      instructions: m.instructions,
      questionsCount: m.questions?.length || 0,
      questions: (m.questions || []).map((q) => ({
        _id: q._id,
        prompt: q.prompt,
        codingChallenge: q.codingChallenge,
        marks: q.marks,
      })),
      totalMarks: m.totalMarks,
      xpReward: m.xpReward,
      myAttempt: myAttempt || null,
    };
  });

  res.json({
    success: true,
    subject,
    courses,
    modules,
    overview: {
      subjectProgress,
      totalLectures: lectures.length,
      completedLectures,
      attendedLectures,
      totalAssignments: assignments.length,
      completedAssignments,
      pendingAssignments: Math.max(0, assignments.length - completedAssignments),
      quizAverage: quizAvg,
      quizzesCompleted: quizAttemptMap.size,
      totalQuizzes: quizzes.length,
      contestsCompleted: contestCompleted,
      totalContests: contests.length,
    },
    lectures: enrichedLectures,
    assignments: enrichedAssignments,
    quizzes: enrichedQuizzes,
    contests: enrichedContests,
    mockInterviews: enrichedMocks,
  });
});

exports.getTimeline = asyncHandler(async (req, res) => {
  const userId = req.user._id;
  await syncAttendedLectureRewards(userId);
  const subjectIds = getStudentSubjectIds(req.user);

  const [
    lectures,
    lectureProgs,
    assignments,
    assignSubs,
    quizzes,
    quizAttempts,
    contests,
    contestSubs,
    mockInterviews,
    xpTxs,
  ] = await Promise.all([
    Lecture.find({ subjectId: { $in: subjectIds }, isPublished: true }).populate('subjectId', 'name code').lean(),
    LectureProgress.find({ studentId: userId }).lean(),
    Assignment.find({ subjectId: { $in: subjectIds }, isPublished: true }).populate('subjectId', 'name code').lean(),
    AssignmentSubmission.find({ studentId: userId }).lean(),
    Quiz.find({ subjectId: { $in: subjectIds }, isPublished: true }).populate('subjectId', 'name code').lean(),
    QuizAttempt.find({ studentId: userId, status: 'submitted' }).lean(),
    Contest.find({ subjectId: { $in: subjectIds }, isPublished: true }).populate('subjectId', 'name code').lean(),
    ContestSubmission.find({ studentId: userId }).lean(),
    MockInterview.find({ subjectId: { $in: subjectIds }, isPublished: true }).populate('subjectId', 'name code').lean(),
    XPTransaction.find({ studentId: userId }).sort({ createdAt: -1 }).limit(50).lean(),
  ]);

  const progMap = new Map(lectureProgs.map((p) => [p.lectureId.toString(), p]));
  const subMap = new Map(assignSubs.map((s) => [s.assignmentId.toString(), s]));
  const quizBestMap = new Map();
  for (const att of quizAttempts) {
    const k = att.quizId.toString();
    const prev = quizBestMap.get(k);
    if (!prev || (att.xpAwarded || 0) > (prev.xpAwarded || 0)) quizBestMap.set(k, att);
  }
  const conMap = new Map(contestSubs.map((c) => [c.contestId.toString(), c]));
  const now = new Date();

  const items = [
    ...lectures.map((l) => {
      const p = progMap.get(l._id.toString());
      const isDone = Boolean(p?.completed || p?.attended);
      return {
        id: `lec-${l._id}`,
        type: 'lecture',
        subjectId: l.subjectId?._id || l.subjectId,
        subjectName: l.subjectId?.name || '',
        name: l.title,
        subtitle: l.topic && l.topic !== l.title ? l.topic : '',
        status: isDone ? 'completed' : 'pending',
        xpEarned: p?.xpAwarded || 0,
        xpTotal: l.xpReward || 30,
        xpMultiplier: l.xpMultiplier || 1,
        link: `/student/lectures/${l._id}`,
        date: p?.completedAt || l.releaseDate || l.createdAt,
      };
    }),
    ...assignments.map((a) => {
      const s = subMap.get(a._id.toString());
      const isDone = s && ['Submitted', 'Under Review', 'Completed'].includes(s.status);
      const isMissed = !isDone && a.deadline && new Date(a.deadline) < now;
      return {
        id: `asg-${a._id}`,
        type: 'assignment',
        subjectId: a.subjectId?._id || a.subjectId,
        subjectName: a.subjectId?.name || '',
        name: a.title,
        subtitle: a.topic || '',
        status: isDone ? 'completed' : isMissed ? 'missed' : 'pending',
        xpEarned: s?.xpAwarded || 0,
        xpTotal: a.xpReward || 50,
        xpMultiplier: a.xpMultiplier || 1,
        link: `/student/assignments/${a._id}`,
        date: s?.submittedAt || a.releaseDate || a.createdAt,
      };
    }),
    ...quizzes.map((q) => {
      const att = quizBestMap.get(q._id.toString());
      const isMissed = !att && q.endDate && new Date(q.endDate) < now;
      return {
        id: `quiz-${q._id}`,
        type: 'quiz',
        subjectId: q.subjectId?._id || q.subjectId,
        subjectName: q.subjectId?.name || '',
        name: q.title,
        subtitle: q.topic || '',
        status: att ? 'completed' : isMissed ? 'missed' : 'pending',
        xpEarned: att?.xpAwarded || 0,
        xpTotal: q.xpReward || 50,
        xpMultiplier: 1,
        link: `/student/quizzes/${q._id}`,
        date: att?.submittedAt || q.startDate || q.createdAt,
      };
    }),
    ...contests.map((c) => {
      const sub = conMap.get(c._id.toString());
      const isMissed = !sub && c.endTime && new Date(c.endTime) < now;
      return {
        id: `con-${c._id}`,
        type: 'contest',
        subjectId: c.subjectId?._id || c.subjectId,
        subjectName: c.subjectId?.name || '',
        name: c.title,
        subtitle: c.topic || '',
        status: sub ? 'completed' : isMissed ? 'missed' : 'pending',
        xpEarned: sub?.xpAwarded || 0,
        xpTotal: c.xpReward || 100,
        xpMultiplier: 1,
        link: `/student/contests/${c._id}`,
        date: sub?.submittedAt || c.startTime || c.createdAt,
      };
    }),
    ...mockInterviews.map((m) => {
      const mySub = m.submissions?.find((s) => s.studentId?.toString() === userId.toString());
      const isEvaluated = mySub && mySub.status === 'Evaluated';
      return {
        id: `mock-${m._id}`,
        type: 'mock_interview',
        subjectId: m.subjectId?._id || m.subjectId,
        subjectName: m.subjectId?.name || '',
        name: m.title,
        subtitle: mySub ? `Status: ${mySub.status}` : 'Mock Interview',
        status: isEvaluated ? 'completed' : mySub ? 'pending' : 'pending',
        xpEarned: 0,
        xpTotal: m.xpReward || 50,
        xpMultiplier: 1,
        link: `/student/subjects/${m.subjectId?._id || m.subjectId}?tab=mock`,
        date: mySub?.submittedAt || m.scheduledAt || m.createdAt,
      };
    }),
  ].sort((a, b) => new Date(b.date) - new Date(a.date));

  res.json({ success: true, timeline: items, xpTransactions: xpTxs });
});

exports.getTargets = asyncHandler(async (req, res) => {
  const rows = await StudentTarget.find({ studentId: req.user._id })
    .populate('subjectId', 'name code')
    .populate('assignedBy', 'fullName')
    .sort({ createdAt: -1 })
    .lean();

  // Compute dynamic current progress for metric-based targets
  const [completedLectures, completedAssignments, quizAttempts, profile] = await Promise.all([
    LectureProgress.countDocuments({ studentId: req.user._id, completed: true }),
    AssignmentSubmission.countDocuments({ studentId: req.user._id, status: { $in: ['Submitted', 'Under Review', 'Completed'] } }),
    QuizAttempt.find({ studentId: req.user._id, status: 'submitted' }).select('percentage').lean(),
    StudentProfile.findOne({ userId: req.user._id }).select('totalXP').lean(),
  ]);

  const bestQuiz = quizAttempts.length ? Math.max(...quizAttempts.map((q) => q.percentage)) : 0;

  const enriched = rows.map((t) => {
    let current = t.currentValue;
    if (t.metricType === 'lectures') current = completedLectures;
    else if (t.metricType === 'assignments') current = completedAssignments;
    else if (t.metricType === 'quiz_score') current = bestQuiz;
    else if (t.metricType === 'xp') current = profile?.totalXP || 0;

    return {
      ...t,
      currentValue: current,
      progressPct: Math.min(100, Math.round((current / Math.max(1, t.targetValue || 1)) * 100)),
    };
  });

  res.json({
    success: true,
    targets: enriched.filter((t) => t.kind !== 'advice'),
    advice: enriched.filter((t) => t.kind === 'advice'),
  });
});

exports.createTarget = asyncHandler(async (req, res) => {
  const { title, metricType = 'custom', targetValue, deadline, subjectId = null, weekLabel = 'This Week' } = req.body;
  if (!title || !targetValue) {
    throw new ApiError(400, 'Target title and target value are required.');
  }

  if (subjectId && !(await verifySubjectAccess(req.user, subjectId))) {
    throw new ApiError(403, 'Access denied to this subject.');
  }

  const target = await StudentTarget.create({
    studentId: req.user._id,
    kind: 'target',
    subjectId: subjectId || null,
    weekLabel: String(weekLabel || 'This Week').trim(),
    title: String(title).trim(),
    metricType,
    targetValue: Number(targetValue),
    deadline: deadline ? new Date(deadline) : new Date(Date.now() + 7 * 86400000),
    xpReward: 25,
  });

  res.status(201).json({ success: true, target });
});

exports.updateTarget = asyncHandler(async (req, res) => {
  const target = await StudentTarget.findOne({ _id: req.params.id, studentId: req.user._id });
  if (!target) throw new ApiError(404, 'Target not found.');

  if (target.kind !== 'target' || target.metricType !== 'custom') {
    throw new ApiError(403, 'System metric and mentor-assigned targets are updated automatically.');
  }

  if (req.body.currentValue !== undefined) {
    target.currentValue = Math.max(0, Number(req.body.currentValue));
  }
  if (req.body.completed !== undefined) {
    target.completed = Boolean(req.body.completed);
  }
  if (target.currentValue >= target.targetValue) {
    target.completed = true;
  }

  if (target.completed && !target.xpAwarded) {
    const xpRes = await awardXP({
      studentId: req.user._id,
      amount: target.xpReward,
      sourceType: 'target',
      sourceId: target._id,
      description: `Completed target: ${target.title}`,
    });
    if (xpRes.awarded) target.xpAwarded = true;
  }

  await target.save();
  res.json({ success: true, target });
});

exports.deleteTarget = asyncHandler(async (req, res) => {
  const deleted = await StudentTarget.findOneAndDelete({ _id: req.params.id, studentId: req.user._id });
  if (!deleted) throw new ApiError(404, 'Target not found.');
  res.json({ success: true, message: 'Target removed.' });
});

exports.getCalendar = asyncHandler(async (req, res) => {
  const user = req.user;
  const subjectIds = getStudentSubjectIds(user);

  const [events, lectures, lectureProgresses, assignments, quizzes, contests] = await Promise.all([
    CalendarEvent.find({
      $or: [{ classId: user.classId }, { classId: null }],
    })
      .populate('subjectId', 'name code color')
      .populate('lectureId', 'title topic description notesUrl notesName')
      .sort({ startTime: 1 })
      .lean(),
    Lecture.find({ subjectId: { $in: subjectIds }, isPublished: true }).sort({ order: 1, releaseDate: 1 }).lean(),
    LectureProgress.find({ studentId: user._id }).lean(),
    Assignment.find({ subjectId: { $in: subjectIds }, isPublished: true })
      .populate('subjectId', 'name code color')
      .lean(),
    Quiz.find({ subjectId: { $in: subjectIds }, isPublished: true })
      .populate('subjectId', 'name code color')
      .lean(),
    Contest.find({ subjectId: { $in: subjectIds }, isPublished: true })
      .populate('subjectId', 'name code color')
      .lean(),
  ]);

  const progressByLecture = new Map(lectureProgresses.map((p) => [p.lectureId.toString(), p]));

  const buildTopicsForEvent = (ev) => {
    const rawTopicStr = ev.topic || ev.lectureId?.topic || '';
    const parsedNames = rawTopicStr
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    const linkedId = ev.lectureId?._id ? ev.lectureId._id.toString() : ev.lectureId?.toString();
    const linkedProg = linkedId ? progressByLecture.get(linkedId) : null;
    const subjId = ev.subjectId?._id ? ev.subjectId._id.toString() : ev.subjectId?.toString();
    const subjLectures = subjId ? lectures.filter((l) => l.subjectId.toString() === subjId) : [];

    if (parsedNames.length > 0) {
      return parsedNames.map((tName) => {
        const matchedLec = subjLectures.find((l) => (l.topic || '').toLowerCase() === tName.toLowerCase());
        const matchedProg = matchedLec ? progressByLecture.get(matchedLec._id.toString()) : null;
        return {
          title: tName,
          completed: Boolean(matchedProg?.completed || linkedProg?.completed),
          description: matchedLec?.description || ev.description || ev.lectureId?.description || '',
          lectureId: matchedLec?._id || linkedId || null,
        };
      });
    }

    if (subjLectures.length > 0 && ev.type === 'lecture') {
      return subjLectures.map((l) => ({
        title: l.topic || l.title,
        completed: Boolean(progressByLecture.get(l._id.toString())?.completed),
        description: l.description || '',
        lectureId: l._id,
      }));
    }

    return [
      {
        title: ev.title,
        completed: Boolean(linkedProg?.completed),
        description: ev.description || '',
        lectureId: linkedId || null,
      },
    ];
  };

  const combined = [
    ...events.map((e) => ({
      _id: e._id,
      title: e.title,
      topic: e.topic || e.lectureId?.topic || '',
      description: e.description || e.lectureId?.description || '',
      type: e.type,
      subject: e.subjectId,
      subjectId: e.subjectId,
      lectureId: e.lectureId?._id || e.lectureId || null,
      notesUrl: e.lectureId?.notesUrl || '',
      notesName: e.lectureId?.notesName || '',
      roomNo: e.roomNo || '',
      meetingUrl: e.meetingUrl || '',
      topics: buildTopicsForEvent(e),
      startTime: e.startTime,
      endTime: e.endTime,
      linkUrl: e.linkUrl || (e.lectureId?._id ? `/student/lectures/${e.lectureId._id}` : e.subjectId?._id ? `/student/subjects/${e.subjectId._id}` : ''),
    })),
    ...assignments.map((a) => ({
      _id: `asg-${a._id}`,
      title: `Deadline: ${a.title}`,
      topic: a.topic || '',
      description: a.description,
      type: 'assignment',
      subject: a.subjectId,
      topics: [{ title: a.title, completed: false, description: a.description || '' }],
      startTime: a.deadline,
      endTime: a.deadline,
      linkUrl: `/student/assignments/${a._id}`,
    })),
    ...quizzes.map((q) => ({
      _id: `quiz-${q._id}`,
      title: `Quiz: ${q.title}`,
      topic: q.topic || '',
      description: q.description,
      type: 'quiz',
      subject: q.subjectId,
      topics: q.topic ? [{ title: q.topic, completed: false, description: q.description || '' }] : [],
      startTime: q.startDate,
      endTime: q.endDate,
      linkUrl: `/student/quizzes/${q._id}`,
    })),
    ...contests.map((c) => ({
      _id: `con-${c._id}`,
      title: `Contest: ${c.title}`,
      topic: c.topic || '',
      description: c.description,
      type: 'contest',
      subject: c.subjectId,
      topics: c.topic ? [{ title: c.topic, completed: false, description: c.description || '' }] : [],
      startTime: c.startTime,
      endTime: c.endTime,
      linkUrl: `/student/contests/${c._id}`,
    })),
  ].sort((a, b) => new Date(a.startTime) - new Date(b.startTime));

  res.json({ success: true, events: combined });
});

exports.getRequests = asyncHandler(async (req, res) => {
  const requests = await StudentRequest.find({ studentId: req.user._id })
    .populate('subjectId', 'name code')
    .sort({ createdAt: -1 })
    .lean();
  res.json({ success: true, requests });
});

exports.createRequest = asyncHandler(async (req, res) => {
  const { category, subjectId, title, description } = req.body;
  if (!category || !title || !description) {
    throw new ApiError(400, 'Category, title, and description are required.');
  }
  if (subjectId && !(await verifySubjectAccess(req.user, subjectId))) {
    throw new ApiError(403, 'Access denied to this subject.');
  }

  const request = await StudentRequest.create({
    studentId: req.user._id,
    classId: req.user.classId || null,
    subjectId: subjectId || null,
    category,
    title: String(title).trim(),
    description: String(description).trim(),
  });

  res.status(201).json({ success: true, request });
});

exports.getLeaderboard = asyncHandler(async (req, res) => {
  const { classId, period = 'month' } = req.query;
  const userFilter = { role: 'student', isActive: true };
  if (classId && classId !== 'all') {
    if (!isValidObjectId(String(classId))) {
      throw new ApiError(400, 'Invalid classId filter.');
    }
    userFilter.classId = classId;
  }

  const now = new Date();
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
  const monthShort = now.toLocaleDateString('en-US', { month: 'short' });
  const monthFull = now.toLocaleDateString('en-US', { month: 'long' });
  const yearFull = now.getFullYear();
  const yearShort = String(yearFull).slice(-2);

  const students = await User.find(userFilter)
    .select('fullName studentId avatar classId')
    .populate('classId', 'number name')
    .lean();

  const studentIds = students.map((s) => s._id);
  const [profiles, assignCounts, contestScores, monthlyXPs, latestTxs] = await Promise.all([
    StudentProfile.find({ userId: { $in: studentIds } }).lean(),
    AssignmentSubmission.aggregate([
      { $match: { studentId: { $in: studentIds }, status: { $in: ['Submitted', 'Under Review', 'Completed'] } } },
      { $group: { _id: '$studentId', count: { $sum: 1 } } },
    ]),
    ContestSubmission.aggregate([
      { $match: { studentId: { $in: studentIds } } },
      { $group: { _id: '$studentId', totalScore: { $sum: '$totalScore' } } },
    ]),
    XPTransaction.aggregate([
      { $match: { studentId: { $in: studentIds }, createdAt: { $gte: monthStart } } },
      { $group: { _id: '$studentId', xp: { $sum: '$amount' }, latestAt: { $max: '$createdAt' } } },
    ]),
    XPTransaction.aggregate([
      { $match: { studentId: { $in: studentIds } } },
      { $group: { _id: '$studentId', latestAt: { $max: '$createdAt' } } },
    ]),
  ]);

  const profMap = new Map(profiles.map((p) => [p.userId.toString(), p]));
  const asgMap = new Map(assignCounts.map((a) => [a._id.toString(), a.count]));
  const conMap = new Map(contestScores.map((c) => [c._id.toString(), c.totalScore]));
  const monthMap = new Map(monthlyXPs.map((m) => [m._id.toString(), m]));
  const latestMap = new Map(latestTxs.map((l) => [l._id.toString(), l.latestAt]));

  const rows = students
    .map((s) => {
      const id = s._id.toString();
      const prof = profMap.get(id);
      const totalXP = prof?.totalXP || 0;
      const monthlyXP = monthMap.get(id)?.xp ?? totalXP;
      const displayXP = period === 'all' ? totalXP : monthlyXP;
      return {
        userId: s._id,
        fullName: s.fullName,
        studentId: s.studentId,
        avatar: s.avatar,
        classInfo: s.classId,
        totalXP,
        monthlyXP,
        displayXP,
        streakDays: prof?.streakDays || 1,
        assignmentsSolved: asgMap.get(id) || 0,
        contestScore: conMap.get(id) || 0,
        latestSubmissionAt: monthMap.get(id)?.latestAt || latestMap.get(id) || null,
      };
    })
    .sort((a, b) => b.displayXP - a.displayXP || b.totalXP - a.totalXP || b.contestScore - a.contestScore)
    .map((row, index) => ({ ...row, rank: index + 1 }));

  res.json({
    success: true,
    period,
    monthTitle: `${monthFull}'${yearShort}`,
    monthShortLabel: `${monthShort} ${yearShort}`,
    contestHeader: `${monthFull.toUpperCase()} ${yearFull} CONTEST`,
    leaderboard: rows,
  });
});

exports.getNotifications = asyncHandler(async (req, res) => {
  const notifications = await Notification.find({ userId: req.user._id })
    .sort({ createdAt: -1 })
    .limit(50)
    .lean();
  res.json({ success: true, notifications });
});

exports.markNotificationRead = asyncHandler(async (req, res) => {
  const notif = await Notification.findOneAndUpdate(
    { _id: req.params.id, userId: req.user._id },
    { isRead: true },
    { new: true }
  );
  if (!notif) throw new ApiError(404, 'Notification not found.');
  res.json({ success: true, notification: notif });
});

exports.markAllNotificationsRead = asyncHandler(async (req, res) => {
  await Notification.updateMany({ userId: req.user._id, isRead: false }, { isRead: true });
  res.json({ success: true, message: 'All notifications marked as read.' });
});

exports.getQOTD = asyncHandler(async (req, res) => {
  const qotdList = await QuestionOfTheDay.find({ isActive: true }).sort({ createdAt: -1 }).limit(10).lean();
  const formatted = qotdList.map((q) => {
    const myAttempt = q.attempts?.find((a) => a.studentId.toString() === req.user._id.toString());
    return {
      _id: q._id,
      title: q.title,
      prompt: q.prompt,
      subjectTag: q.subjectTag,
      xpReward: q.xpReward,
      expiresAt: q.expiresAt,
      attemptCount: q.attempts?.length || 0,
      options: q.options.map((opt) => ({
        label: opt.label,
        text: opt.text,
        ...(myAttempt ? { isCorrect: opt.isCorrect } : {}),
      })),
      explanation: myAttempt ? q.explanation : '',
      myAttempt: myAttempt || null,
    };
  });

  res.json({ success: true, questions: formatted });
});

exports.submitQOTD = asyncHandler(async (req, res) => {
  const { selectedOption } = req.body;
  const qotd = await QuestionOfTheDay.findById(req.params.id);
  if (!qotd || !qotd.isActive || (qotd.expiresAt && qotd.expiresAt <= new Date())) {
    throw new ApiError(404, 'Question of the day is unavailable or expired.');
  }

  const existing = qotd.attempts.find((a) => a.studentId.toString() === req.user._id.toString());
  if (existing) {
    throw new ApiError(400, 'You have already attempted this Question of the Day.');
  }

  const chosen = qotd.options.find((o) => o.label === selectedOption);
  if (!chosen) throw new ApiError(400, 'Invalid option selected.');

  const isCorrect = Boolean(chosen.isCorrect);
  qotd.attempts.push({
    studentId: req.user._id,
    selectedOption,
    isCorrect,
    attemptedAt: new Date(),
  });
  await qotd.save();

  let xpEarned = 0;
  if (isCorrect) {
    const xpRes = await awardXP({
      studentId: req.user._id,
      amount: qotd.xpReward,
      sourceType: 'qotd',
      sourceId: qotd._id,
      description: `Solved Question of the Day: ${qotd.title}`,
    });
    xpEarned = xpRes.amount || 0;
  }

  res.json({
    success: true,
    isCorrect,
    xpEarned,
    explanation: qotd.explanation,
    options: qotd.options,
  });
});

exports.toggleBookmark = asyncHandler(async (req, res) => {
  const { itemType, itemId } = req.body;
  if (!['lecture', 'assignment', 'contest'].includes(itemType) || !itemId) {
    throw new ApiError(400, 'Valid itemType and itemId are required.');
  }

  const existing = await Bookmark.findOne({ userId: req.user._id, itemType, itemId });
  if (existing) {
    await existing.deleteOne();
    return res.json({ success: true, bookmarked: false });
  }

  await Bookmark.create({ userId: req.user._id, itemType, itemId });
  res.json({ success: true, bookmarked: true });
});

exports.submitMockInterview = asyncHandler(async (req, res) => {
  const { responses } = req.body;
  const interview = await MockInterview.findById(req.params.id);
  if (!interview || (req.user.role === 'student' && !interview.isPublished)) {
    throw new ApiError(404, 'Mock interview not found.');
  }

  const hasAccess = await verifySubjectAccess(req.user, interview.subjectId);
  if (!hasAccess) throw new ApiError(403, 'Access denied.');

  const existingIdx = interview.attempts.findIndex(
    (a) => a.studentId.toString() === req.user._id.toString()
  );

  const attemptPayload = {
    studentId: req.user._id,
    responses: responses || [],
    score: null,
    feedback: 'Submitted for mentor evaluation.',
    status: 'Submitted',
    attemptedAt: new Date(),
  };

  if (existingIdx >= 0) {
    interview.attempts[existingIdx] = attemptPayload;
  } else {
    interview.attempts.push(attemptPayload);
  }

  await interview.save();

  const xpRes = await awardXP({
    studentId: req.user._id,
    amount: interview.xpReward,
    sourceType: 'mock_interview',
    sourceId: interview._id,
    description: `Completed Mock Interview: ${interview.title}`,
  });

  res.json({
    success: true,
    message: 'Mock interview submitted successfully.',
    xpEarned: xpRes.amount || 0,
    attempt: attemptPayload,
  });
});
