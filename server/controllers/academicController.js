const mongoose = require('mongoose');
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
const Scorecard = require('../models/Scorecard');
const Bookmark = require('../models/Bookmark');
const User = require('../models/User');
const { uploadAsset } = require('../config/cloudinary');
const { verifySubjectAccess } = require('../middleware/rbac');
const { awardXP, syncAttendedLectureRewards } = require('../services/xpService');
const { isValidObjectId } = require('../utils/sanitize');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');

// ---------------- LECTURES ----------------
exports.getLectures = asyncHandler(async (req, res) => {
  if (req.user.role === 'student') {
    await syncAttendedLectureRewards(req.user._id);
  }
  const subjectIds = (req.user.enrolledSubjects || []).map((id) => new mongoose.Types.ObjectId(id));
  const filter = { isPublished: true };

  if (req.query.subjectId) {
    if (!isValidObjectId(String(req.query.subjectId))) {
      throw new ApiError(400, 'Invalid subjectId parameter.');
    }
    if (req.user.role === 'student' && !(await verifySubjectAccess(req.user, req.query.subjectId))) {
      throw new ApiError(403, 'Access denied to this subject.');
    }
    filter.subjectId = req.query.subjectId;
  } else if (req.user.role === 'student') {
    filter.subjectId = { $in: subjectIds };
  }

  const [lectures, progresses, bookmarks] = await Promise.all([
    Lecture.find(filter)
      .populate('subjectId', 'name code color')
      .populate('moduleId', 'title')
      .sort({ releaseDate: -1 })
      .lean(),
    LectureProgress.find({ studentId: req.user._id }).lean(),
    Bookmark.find({ userId: req.user._id, itemType: 'lecture' }).lean(),
  ]);

  const progMap = new Map(progresses.map((p) => [p.lectureId.toString(), p]));
  const bmSet = new Set(bookmarks.map((b) => b.itemId.toString()));

  const result = lectures.map((l) => {
    const p = progMap.get(l._id.toString());
    return {
      ...l,
      watchedSeconds: p?.watchedSeconds || 0,
      completed: Boolean(p?.completed),
      attended: Boolean(p?.attended),
      xpAwarded: p?.xpAwarded || 0,
      bookmarked: bmSet.has(l._id.toString()),
    };
  });

  res.json({ success: true, lectures: result });
});

exports.getLectureById = asyncHandler(async (req, res) => {
  const lecture = await Lecture.findById(req.params.id)
    .populate('subjectId', 'name code teacherName color')
    .populate('moduleId', 'title')
    .lean();
  if (!lecture || (req.user.role === 'student' && !lecture.isPublished)) {
    throw new ApiError(404, 'Lecture not found.');
  }

  const hasAccess = await verifySubjectAccess(req.user, lecture.subjectId._id);
  if (!hasAccess) throw new ApiError(403, 'Access denied to this lecture.');

  const [progress, bookmark, siblingLectures] = await Promise.all([
    LectureProgress.findOne({ studentId: req.user._id, lectureId: lecture._id }).lean(),
    Bookmark.findOne({ userId: req.user._id, itemType: 'lecture', itemId: lecture._id }).lean(),
    Lecture.find({ subjectId: lecture.subjectId._id, isPublished: true })
      .select('_id title order releaseDate durationLabel')
      .sort({ order: 1, releaseDate: 1 })
      .lean(),
  ]);

  const idx = siblingLectures.findIndex((s) => s._id.toString() === lecture._id.toString());
  const prevLecture = idx > 0 ? siblingLectures[idx - 1] : null;
  const nextLecture = idx >= 0 && idx < siblingLectures.length - 1 ? siblingLectures[idx + 1] : null;

  res.json({
    success: true,
    lecture: {
      ...lecture,
      watchedSeconds: progress?.watchedSeconds || 0,
      completed: Boolean(progress?.completed),
      attended: Boolean(progress?.attended),
      xpAwarded: progress?.xpAwarded || 0,
      bookmarked: Boolean(bookmark),
    },
    prevLecture,
    nextLecture,
    playlist: siblingLectures,
  });
});

exports.updateLectureProgress = asyncHandler(async (req, res) => {
  const { watchedSeconds = 0, completed = false } = req.body;
  const lecture = await Lecture.findById(req.params.id);
  if (!lecture || (req.user.role === 'student' && !lecture.isPublished)) {
    throw new ApiError(404, 'Lecture not found.');
  }

  const hasAccess = await verifySubjectAccess(req.user, lecture.subjectId);
  if (!hasAccess) throw new ApiError(403, 'Access denied.');

  let progress = await LectureProgress.findOne({
    studentId: req.user._id,
    lectureId: lecture._id,
  });

  if (!progress) {
    progress = new LectureProgress({
      studentId: req.user._id,
      lectureId: lecture._id,
      subjectId: lecture.subjectId,
      durationSeconds: lecture.durationSeconds,
    });
  }

  const safeWatched = Math.max(0, Math.min(Number(watchedSeconds) || 0, (lecture.durationSeconds || 3600) * 2));
  progress.watchedSeconds = Math.max(progress.watchedSeconds, safeWatched);
  if (progress.watchedSeconds >= lecture.durationSeconds * 0.8 || completed) {
    progress.completed = true;
    progress.attended = true;
    progress.completedAt = progress.completedAt || new Date();
  }

  let xpEarned = 0;
  if (progress.completed && progress.xpAwarded === 0) {
    const xpRes = await awardXP({
      studentId: req.user._id,
      amount: lecture.xpReward,
      sourceType: 'lecture',
      sourceId: lecture._id,
      description: `Completed Lecture: ${lecture.title}`,
    });
    if (xpRes.awarded) {
      progress.xpAwarded = xpRes.amount;
      xpEarned = xpRes.amount;
    }
  }

  await progress.save();

  res.json({
    success: true,
    progress,
    xpEarned,
    message: xpEarned > 0 ? `Lecture completed! +${xpEarned} XP earned.` : 'Progress saved.',
  });
});

// ---------------- ASSIGNMENTS ----------------
exports.getAssignments = asyncHandler(async (req, res) => {
  const subjectIds = (req.user.enrolledSubjects || []).map((id) => new mongoose.Types.ObjectId(id));
  const filter = { isPublished: true };

  if (req.query.subjectId) {
    if (!isValidObjectId(String(req.query.subjectId))) {
      throw new ApiError(400, 'Invalid subjectId parameter.');
    }
    if (req.user.role === 'student' && !(await verifySubjectAccess(req.user, req.query.subjectId))) {
      throw new ApiError(403, 'Access denied.');
    }
    filter.subjectId = req.query.subjectId;
  } else if (req.user.role === 'student') {
    filter.subjectId = { $in: subjectIds };
  }

  const assignments = await Assignment.find(filter)
    .populate('subjectId', 'name code color')
    .populate('moduleId', 'title')
    .sort({ releaseDate: -1 })
    .lean();

  const assignmentIds = assignments.map((a) => a._id);
  const [questions, submissions, bookmarks] = await Promise.all([
    AssignmentQuestion.find({ assignmentId: { $in: assignmentIds } }).sort({ order: 1 }).lean(),
    AssignmentSubmission.find({ studentId: req.user._id, assignmentId: { $in: assignmentIds } }).lean(),
    Bookmark.find({ userId: req.user._id, itemType: 'assignment' }).lean(),
  ]);

  const qByAssign = {};
  for (const q of questions) {
    const k = q.assignmentId.toString();
    if (!qByAssign[k]) qByAssign[k] = [];
    qByAssign[k].push(q);
  }
  const subMap = new Map(submissions.map((s) => [s.assignmentId.toString(), s]));
  const bmSet = new Set(bookmarks.map((b) => b.itemId.toString()));

  // Calculate solved-by stats across students
  const solvedCounts = await AssignmentSubmission.aggregate([
    { $match: { assignmentId: { $in: assignmentIds }, status: { $in: ['Submitted', 'Under Review', 'Completed'] } } },
    { $group: { _id: '$assignmentId', count: { $sum: 1 } } },
  ]);
  const totalStudents = Math.max(1, await User.countDocuments({ role: 'student', isActive: true }));
  const solvedMap = new Map(solvedCounts.map((s) => [s._id.toString(), s.count]));

  const result = assignments.map((a) => {
    const sub = subMap.get(a._id.toString());
    const solvedCount = solvedMap.get(a._id.toString()) || 0;
    const isOverdue = !sub && new Date(a.deadline) < new Date();
    return {
      ...a,
      questions: qByAssign[a._id.toString()] || [],
      submission: sub || null,
      submissionStatus: sub ? sub.status : isOverdue ? 'Overdue' : 'Not Started',
      solvedByCount: solvedCount,
      solvedByPercentage: Math.min(100, Math.round((solvedCount / totalStudents) * 100)),
      bookmarked: bmSet.has(a._id.toString()),
    };
  });

  res.json({ success: true, assignments: result });
});

exports.getAssignmentById = asyncHandler(async (req, res) => {
  const assignment = await Assignment.findById(req.params.id)
    .populate('subjectId', 'name code teacherName color')
    .populate('moduleId', 'title')
    .lean();
  if (!assignment || (req.user.role === 'student' && !assignment.isPublished)) {
    throw new ApiError(404, 'Assignment not found.');
  }

  const hasAccess = await verifySubjectAccess(req.user, assignment.subjectId._id);
  if (!hasAccess) throw new ApiError(403, 'Access denied.');

  const [questions, submissions] = await Promise.all([
    AssignmentQuestion.find({ assignmentId: assignment._id }).sort({ order: 1 }).lean(),
    AssignmentSubmission.find({ assignmentId: assignment._id, studentId: req.user._id })
      .sort({ createdAt: -1 })
      .lean(),
  ]);

  res.json({
    success: true,
    assignment,
    questions,
    submissions,
    latestSubmission: submissions[0] || null,
  });
});

exports.submitAssignment = asyncHandler(async (req, res) => {
  const assignment = await Assignment.findById(req.params.id);
  if (!assignment || (req.user.role === 'student' && !assignment.isPublished)) {
    throw new ApiError(404, 'Assignment not found.');
  }

  const hasAccess = await verifySubjectAccess(req.user, assignment.subjectId);
  if (!hasAccess) throw new ApiError(403, 'Access denied.');

  const { textResponse = '', codeResponse = '', codeLanguage = 'javascript', questionAnswers } = req.body;

  const attachments = [];
  if (req.files && req.files.length > 0) {
    for (const file of req.files) {
      const uploaded = await uploadAsset(file, 'vashisth-academy/submissions');
      if (uploaded) {
        attachments.push({
          name: uploaded.originalName,
          url: uploaded.url,
          mimeType: uploaded.mimeType,
        });
      }
    }
  } else if (req.file) {
    const uploaded = await uploadAsset(req.file, 'vashisth-academy/submissions');
    if (uploaded) {
      attachments.push({
        name: uploaded.originalName,
        url: uploaded.url,
        mimeType: uploaded.mimeType,
      });
    }
  }

  let parsedQuestions = [];
  if (questionAnswers) {
    try {
      const rawParsed = typeof questionAnswers === 'string' ? JSON.parse(questionAnswers) : questionAnswers;
      if (!Array.isArray(rawParsed)) {
        throw new Error('questionAnswers must be an array');
      }
      parsedQuestions = rawParsed
        .filter((item) => item && isValidObjectId(String(item.questionId || '')))
        .map((item) => ({
          questionId: item.questionId,
          answerText: item.answerText ? String(item.answerText).slice(0, 15000) : '',
          codeText: item.codeText ? String(item.codeText).slice(0, 30000) : '',
        }));
    } catch {
      throw new ApiError(400, 'Invalid questionAnswers payload.');
    }
  }

  const prevCount = await AssignmentSubmission.countDocuments({
    assignmentId: assignment._id,
    studentId: req.user._id,
  });

  const xpRes = await awardXP({
    studentId: req.user._id,
    amount: assignment.xpReward,
    sourceType: 'assignment',
    sourceId: assignment._id,
    description: `Submitted Assignment: ${assignment.title}`,
  });

  const submission = await AssignmentSubmission.create({
    assignmentId: assignment._id,
    studentId: req.user._id,
    subjectId: assignment.subjectId,
    textResponse,
    codeResponse,
    codeLanguage,
    questionAnswers: parsedQuestions,
    attachments,
    status: 'Submitted',
    xpAwarded: xpRes.amount || 0,
    submittedAt: new Date(),
    attemptNumber: prevCount + 1,
  });

  res.status(201).json({
    success: true,
    message: xpRes.awarded
      ? `Assignment submitted! +${xpRes.amount} XP earned.`
      : 'Assignment submission updated!',
    submission,
    xpEarned: xpRes.amount || 0,
  });
});

// ---------------- QUIZZES ----------------
exports.getQuizzes = asyncHandler(async (req, res) => {
  const subjectIds = (req.user.enrolledSubjects || []).map((id) => new mongoose.Types.ObjectId(id));
  const filter = { isPublished: true };
  if (req.query.subjectId) {
    if (!isValidObjectId(String(req.query.subjectId))) {
      throw new ApiError(400, 'Invalid subjectId parameter.');
    }
    if (req.user.role === 'student' && !(await verifySubjectAccess(req.user, req.query.subjectId))) {
      throw new ApiError(403, 'Access denied to this subject.');
    }
    filter.subjectId = req.query.subjectId;
  } else if (req.user.role === 'student') {
    filter.subjectId = { $in: subjectIds };
  }

  const [quizzes, attempts] = await Promise.all([
    Quiz.find(filter).populate('subjectId', 'name code color').sort({ startDate: -1 }).lean(),
    QuizAttempt.find({ studentId: req.user._id, status: 'submitted' }).sort({ createdAt: -1 }).lean(),
  ]);

  const attByQuiz = {};
  for (const att of attempts) {
    const k = att.quizId.toString();
    if (!attByQuiz[k]) attByQuiz[k] = [];
    attByQuiz[k].push(att);
  }

  res.json({
    success: true,
    quizzes: quizzes.map((q) => ({
      ...q,
      attempts: attByQuiz[q._id.toString()] || [],
    })),
  });
});

exports.getQuizDetail = asyncHandler(async (req, res) => {
  const quiz = await Quiz.findById(req.params.id).populate('subjectId', 'name code color').lean();
  if (!quiz || (req.user.role === 'student' && !quiz.isPublished)) {
    throw new ApiError(404, 'Quiz not found.');
  }

  const hasAccess = await verifySubjectAccess(req.user, quiz.subjectId._id);
  if (!hasAccess) throw new ApiError(403, 'Access denied.');

  const [questions, attempts] = await Promise.all([
    QuizQuestion.find({ quizId: quiz._id }).sort({ order: 1 }).lean(),
    QuizAttempt.find({ quizId: quiz._id, studentId: req.user._id, status: 'submitted' })
      .sort({ submittedAt: -1 })
      .lean(),
  ]);

  // Never leak correct answers while taking quiz unless already submitted and reviewing
  const sanitizedQuestions = questions.map((q) => ({
    _id: q._id,
    type: q.type,
    questionText: q.questionText,
    codeSnippet: q.codeSnippet,
    marks: q.marks,
    order: q.order,
    options: q.options.map((o) => ({ label: o.label, text: o.text })),
  }));

  res.json({
    success: true,
    quiz,
    questions: sanitizedQuestions,
    attempts,
    reviewQuestions: attempts.length > 0 ? questions : null,
  });
});

exports.submitQuiz = asyncHandler(async (req, res) => {
  const { answers = [] } = req.body;
  const quiz = await Quiz.findById(req.params.id);
  if (!quiz || (req.user.role === 'student' && !quiz.isPublished)) {
    throw new ApiError(404, 'Quiz not found.');
  }

  const hasAccess = await verifySubjectAccess(req.user, quiz.subjectId);
  if (!hasAccess) throw new ApiError(403, 'Access denied.');

  const questions = await QuizQuestion.find({ quizId: quiz._id }).sort({ order: 1 }).lean();
  const answerMap = new Map(answers.map((a) => [String(a.questionId), a]));

  let score = 0;
  let totalMarks = 0;
  const gradedAnswers = [];

  for (const q of questions) {
    totalMarks += q.marks;
    const given = answerMap.get(q._id.toString()) || {};
    const selected = Array.isArray(given.selectedOptions) ? given.selectedOptions : [];
    const textAns = given.textAnswer ? String(given.textAnswer).trim() : '';

    let isCorrect = false;
    if (q.type === 'short_answer') {
      isCorrect = Boolean(
        q.correctTextAnswer && textAns.toLowerCase() === q.correctTextAnswer.trim().toLowerCase()
      );
    } else {
      const correctLabels = q.options.filter((o) => o.isCorrect).map((o) => o.label).sort();
      const chosenSorted = [...selected].sort();
      isCorrect =
        correctLabels.length > 0 &&
        correctLabels.length === chosenSorted.length &&
        correctLabels.every((val, i) => val === chosenSorted[i]);
    }

    let marksAwarded = 0;
    if (isCorrect) {
      marksAwarded = q.marks;
    } else if ((selected.length > 0 || textAns) && quiz.negativeMarking > 0) {
      marksAwarded = -quiz.negativeMarking;
    }

    score += marksAwarded;
    gradedAnswers.push({
      questionId: q._id,
      selectedOptions: selected,
      textAnswer: textAns,
      isCorrect,
      marksAwarded,
    });
  }

  score = Math.max(0, score);
  const percentage = totalMarks > 0 ? Math.round((score / totalMarks) * 100) : 0;

  const xpRes = await awardXP({
    studentId: req.user._id,
    amount: quiz.xpReward,
    sourceType: 'quiz',
    sourceId: quiz._id,
    description: `Completed Quiz: ${quiz.title} (${percentage}%)`,
  });

  const attempt = await QuizAttempt.create({
    quizId: quiz._id,
    studentId: req.user._id,
    subjectId: quiz.subjectId,
    answers: gradedAnswers,
    score,
    totalMarks,
    percentage,
    startedAt: new Date(),
    submittedAt: new Date(),
    status: 'submitted',
    xpAwarded: xpRes.amount || 0,
  });

  res.status(201).json({
    success: true,
    message: xpRes.awarded
      ? `Quiz evaluated! Score: ${score}/${totalMarks} (+${xpRes.amount} XP)`
      : `Quiz evaluated! Score: ${score}/${totalMarks}`,
    attempt,
    reviewQuestions: questions,
  });
});

// ---------------- CONTESTS ----------------
exports.getContests = asyncHandler(async (req, res) => {
  const subjectIds = (req.user.enrolledSubjects || []).map((id) => new mongoose.Types.ObjectId(id));
  const filter = { isPublished: true };
  if (req.query.subjectId) {
    if (!isValidObjectId(String(req.query.subjectId))) {
      throw new ApiError(400, 'Invalid subjectId parameter.');
    }
    if (req.user.role === 'student' && !(await verifySubjectAccess(req.user, req.query.subjectId))) {
      throw new ApiError(403, 'Access denied to this subject.');
    }
    filter.subjectId = req.query.subjectId;
  } else if (req.user.role === 'student') {
    filter.subjectId = { $in: subjectIds };
  }

  const [contests, submissions] = await Promise.all([
    Contest.find(filter).populate('subjectId', 'name code color').sort({ startTime: -1 }).lean(),
    ContestSubmission.find({ studentId: req.user._id }).lean(),
  ]);

  const subMap = new Map(submissions.map((s) => [s.contestId.toString(), s]));
  const now = new Date();

  const enriched = contests.map((c) => {
    const status = now < new Date(c.startTime) ? 'upcoming' : now <= new Date(c.endTime) ? 'live' : 'past';
    return {
      ...c,
      status,
      mySubmission: subMap.get(c._id.toString()) || null,
    };
  });

  res.json({ success: true, contests: enriched });
});

exports.getContestDetail = asyncHandler(async (req, res) => {
  const contest = await Contest.findById(req.params.id).populate('subjectId', 'name code color').lean();
  if (!contest || (req.user.role === 'student' && !contest.isPublished)) {
    throw new ApiError(404, 'Contest not found.');
  }

  const hasAccess = await verifySubjectAccess(req.user, contest.subjectId._id);
  if (!hasAccess) throw new ApiError(403, 'Access denied.');

  const [questions, mySubmission, leaderboard] = await Promise.all([
    ContestQuestion.find({ contestId: contest._id }).sort({ order: 1 }).lean(),
    ContestSubmission.findOne({ contestId: contest._id, studentId: req.user._id }).lean(),
    ContestSubmission.find({ contestId: contest._id })
      .populate('studentId', 'fullName studentId avatar')
      .sort({ totalScore: -1, timeTakenSeconds: 1 })
      .limit(25)
      .lean(),
  ]);

  const now = new Date();
  const status = now < new Date(contest.startTime) ? 'upcoming' : now <= new Date(contest.endTime) ? 'live' : 'past';
  const hideQuestions = req.user.role === 'student' && status === 'upcoming';

  res.json({
    success: true,
    contest: { ...contest, status },
    questions: hideQuestions
      ? []
      : questions.map((q) => ({
          ...q,
          options: (q.options || []).map((o) => ({ label: o.label, text: o.text })),
        })),
    mySubmission,
    leaderboard,
  });
});

exports.submitContest = asyncHandler(async (req, res) => {
  const { answers = [], timeTakenSeconds = 0 } = req.body;
  const contest = await Contest.findById(req.params.id);
  if (!contest || (req.user.role === 'student' && !contest.isPublished)) {
    throw new ApiError(404, 'Contest not found.');
  }

  const hasAccess = await verifySubjectAccess(req.user, contest.subjectId);
  if (!hasAccess) throw new ApiError(403, 'Access denied.');

  const now = new Date();
  if (req.user.role === 'student' && now < new Date(contest.startTime)) {
    throw new ApiError(403, 'Contest has not started yet.');
  }

  const questions = await ContestQuestion.find({ contestId: contest._id }).sort({ order: 1 }).lean();
  const ansMap = new Map(answers.map((a) => [String(a.questionId), a]));

  let totalScore = 0;
  let totalMarks = 0;
  const graded = [];

  for (const q of questions) {
    totalMarks += q.marks;
    const given = ansMap.get(q._id.toString()) || {};
    let isCorrect = false;
    if (q.options && q.options.length > 0) {
      const correctOpt = q.options.find((o) => o.isCorrect);
      isCorrect = Boolean(correctOpt && given.selectedOption === correctOpt.label);
    } else if (given.codeOrTextAnswer && given.codeOrTextAnswer.trim().length > 10) {
      isCorrect = true;
    }

    const marksAwarded = isCorrect ? q.marks : 0;
    totalScore += marksAwarded;
    graded.push({
      questionId: q._id,
      selectedOption: given.selectedOption || '',
      codeOrTextAnswer: given.codeOrTextAnswer || '',
      isCorrect,
      marksAwarded,
    });
  }

  const xpRes = await awardXP({
    studentId: req.user._id,
    amount: contest.xpReward,
    sourceType: 'contest',
    sourceId: contest._id,
    description: `Participated in Contest: ${contest.title}`,
  });

  const existing = await ContestSubmission.findOne({ contestId: contest._id, studentId: req.user._id });
  if (existing) {
    existing.answers = graded;
    existing.totalScore = totalScore;
    existing.totalMarks = totalMarks;
    existing.timeTakenSeconds = Number(timeTakenSeconds) || 0;
    existing.submittedAt = new Date();
    await existing.save();
    return res.json({ success: true, message: 'Contest submission updated!', submission: existing });
  }

  const submission = await ContestSubmission.create({
    contestId: contest._id,
    studentId: req.user._id,
    subjectId: contest.subjectId,
    answers: graded,
    totalScore,
    totalMarks,
    xpAwarded: xpRes.amount || 0,
    timeTakenSeconds: Number(timeTakenSeconds) || 0,
    submittedAt: new Date(),
  });

  res.status(201).json({
    success: true,
    message: xpRes.awarded
      ? `Contest submitted! Score: ${totalScore}/${totalMarks} (+${xpRes.amount} XP)`
      : `Contest submitted! Score: ${totalScore}/${totalMarks}`,
    submission,
  });
});

// ---------------- SCORECARDS ----------------
exports.getMyScorecards = asyncHandler(async (req, res) => {
  const subjectIds = (req.user.enrolledSubjects || []).map((id) => new mongoose.Types.ObjectId(id));
  const scorecards = await Scorecard.find({
    studentId: req.user._id,
    subjectId: { $in: subjectIds },
  })
    .populate('subjectId', 'name code credits attendanceCutoff provisionalScorecardVisible teacherName')
    .sort({ updatedAt: -1 })
    .lean();

  // Only expose published scorecards or explicitly provisional-visible ones
  const visible = scorecards
    .filter((sc) => sc.isPublished || sc.allowProvisionalView || sc.subjectId?.provisionalScorecardVisible)
    .map((sc) => {
      const components = (sc.components || []).map((c) => {
        const pct =
          c.marksObtained !== null && c.marksObtained !== undefined && c.totalMarks > 0
            ? Number(((c.marksObtained / c.totalMarks) * 100).toFixed(2))
            : null;
        return { ...c, percentage: pct };
      });
      const attendancePct =
        sc.attendanceTotal > 0 ? Number(((sc.attendanceAttended / sc.attendanceTotal) * 100).toFixed(2)) : 100;
      return {
        ...sc,
        components,
        attendancePercentage: attendancePct,
        statusLabel: sc.isPublished ? 'Published' : 'Provisional',
      };
    });

  const publishedOrScored = visible.filter((s) => s.weightedPercentage !== null);
  const overallPct = publishedOrScored.length
    ? Number(
        (publishedOrScored.reduce((sum, s) => sum + s.weightedPercentage, 0) / publishedOrScored.length).toFixed(2)
      )
    : null;
  const overallGPA = publishedOrScored.length
    ? Number(
        (publishedOrScored.reduce((sum, s) => sum + (s.gpa || 0), 0) / publishedOrScored.length).toFixed(2)
      )
    : null;

  res.json({
    success: true,
    scorecards: visible,
    summary: {
      subjectsCount: visible.length,
      overallPercentage: overallPct,
      overallGPA,
      hasProvisional: visible.some((s) => !s.isPublished),
    },
  });
});
