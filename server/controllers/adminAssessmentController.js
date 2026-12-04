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
const Scorecard = require('../models/Scorecard');
const AssessmentComponent = require('../models/AssessmentComponent');
const Subject = require('../models/Subject');
const User = require('../models/User');
const { uploadAsset } = require('../config/cloudinary');
const { calculateScorecardMetrics } = require('../services/scorecardService');
const { createNotification, notifyClassOrAll } = require('../services/notificationService');
const { logSecurityEvent } = require('../services/auditService');
const { pickAllowedFields, csvEscapeCell } = require('../utils/sanitize');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');

// ---------------- ASSIGNMENTS ----------------
exports.getAssignments = asyncHandler(async (req, res) => {
  const filter = {};
  if (req.query.subjectId) filter.subjectId = req.query.subjectId;
  if (req.query.classId) filter.classId = req.query.classId;

  const assignments = await Assignment.find(filter)
    .populate('subjectId', 'name code')
    .populate('classId', 'number name')
    .sort({ createdAt: -1 })
    .lean();

  const [questions, subCounts] = await Promise.all([
    AssignmentQuestion.find({ assignmentId: { $in: assignments.map((a) => a._id) } }).sort({ order: 1 }).lean(),
    AssignmentSubmission.aggregate([
      { $group: { _id: '$assignmentId', count: { $sum: 1 } } },
    ]),
  ]);

  const qMap = {};
  for (const q of questions) {
    const k = q.assignmentId.toString();
    if (!qMap[k]) qMap[k] = [];
    qMap[k].push(q);
  }
  const cMap = new Map(subCounts.map((s) => [s._id.toString(), s.count]));

  res.json({
    success: true,
    assignments: assignments.map((a) => ({
      ...a,
      questions: qMap[a._id.toString()] || [],
      submissionsCount: cMap.get(a._id.toString()) || 0,
    })),
  });
});

exports.createAssignment = asyncHandler(async (req, res) => {
  const {
    title,
    description,
    instructions,
    subjectId,
    classId,
    moduleId,
    type,
    difficulty,
    totalMarks,
    xpReward,
    deadline,
    allowFileUpload,
    allowTextResponse,
    allowCodeSubmission,
    topics,
    questions,
    isPublished,
  } = req.body;

  if (!title || !subjectId || !classId || !deadline) {
    throw new ApiError(400, 'Title, subject, class, and deadline are required.');
  }

  const attachments = [];
  if (req.files && req.files.length > 0) {
    for (const file of req.files) {
      const up = await uploadAsset(file, 'vashisth-academy/assignments');
      if (up) attachments.push({ name: up.originalName, url: up.url, mimeType: up.mimeType });
    }
  }

  const parsedTopics = typeof topics === 'string'
    ? topics.split(',').map((t) => t.trim()).filter(Boolean)
    : Array.isArray(topics)
      ? topics
      : [];

  const assignment = await Assignment.create({
    title: title.trim(),
    description: description || '',
    instructions: instructions || '',
    subjectId,
    classId,
    moduleId: moduleId || null,
    type: type || 'In Class',
    difficulty: difficulty || 'medium',
    totalMarks: Number(totalMarks) || 100,
    xpReward: Number(xpReward) || 80,
    deadline: new Date(deadline),
    attachments,
    allowFileUpload: allowFileUpload !== 'false' && allowFileUpload !== false,
    allowTextResponse: allowTextResponse !== 'false' && allowTextResponse !== false,
    allowCodeSubmission: allowCodeSubmission === 'true' || allowCodeSubmission === true,
    topics: parsedTopics,
    isPublished: isPublished !== 'false' && isPublished !== false,
  });

  let parsedQuestions = [];
  if (questions) {
    try {
      parsedQuestions = typeof questions === 'string' ? JSON.parse(questions) : questions;
    } catch {
      throw new ApiError(400, 'Invalid questions JSON format.');
    }
  }
  if (Array.isArray(parsedQuestions) && parsedQuestions.length > 0) {
    await AssignmentQuestion.insertMany(
      parsedQuestions.map((q, idx) => ({
        assignmentId: assignment._id,
        title: q.title,
        prompt: q.prompt || q.title,
        difficulty: q.difficulty || assignment.difficulty,
        marks: Number(q.marks) || 40,
        xpReward: Number(q.xpReward) || 40,
        topics: q.topics || parsedTopics,
        starterCode: q.starterCode || '',
        order: idx + 1,
      }))
    );
  }

  if (assignment.isPublished) {
    await notifyClassOrAll({
      classId,
      subjectId,
      title: 'New Assignment Published',
      message: `${assignment.title} (Due ${new Date(assignment.deadline).toLocaleDateString()})`,
      type: 'assignment',
      link: `/student/assignments/${assignment._id}`,
    });
  }

  res.status(201).json({ success: true, assignment });
});

exports.updateAssignment = asyncHandler(async (req, res) => {
  const updates = pickAllowedFields(req.body, [
    'title',
    'description',
    'instructions',
    'subjectId',
    'classId',
    'moduleId',
    'type',
    'difficulty',
    'totalMarks',
    'xpReward',
    'deadline',
    'allowFileUpload',
    'allowTextResponse',
    'allowCodeSubmission',
    'topics',
    'isPublished',
  ]);
  const assignment = await Assignment.findByIdAndUpdate(req.params.id, updates, { new: true, runValidators: true });
  if (!assignment) throw new ApiError(404, 'Assignment not found.');
  res.json({ success: true, assignment });
});

exports.deleteAssignment = asyncHandler(async (req, res) => {
  const assignment = await Assignment.findByIdAndDelete(req.params.id);
  if (!assignment) throw new ApiError(404, 'Assignment not found.');
  await AssignmentQuestion.deleteMany({ assignmentId: assignment._id });
  await AssignmentSubmission.deleteMany({ assignmentId: assignment._id });
  res.json({ success: true, message: 'Assignment deleted.' });
});

exports.getAssignmentSubmissions = asyncHandler(async (req, res) => {
  const filter = {};
  if (req.params.id && req.params.id !== 'all') filter.assignmentId = req.params.id;
  if (req.query.status) filter.status = req.query.status;

  const submissions = await AssignmentSubmission.find(filter)
    .populate('studentId', 'fullName studentId email')
    .populate('assignmentId', 'title totalMarks subjectId')
    .populate('subjectId', 'name code')
    .sort({ submittedAt: -1 })
    .lean();

  res.json({ success: true, submissions });
});

exports.evaluateSubmission = asyncHandler(async (req, res) => {
  const { marksObtained, teacherFeedback, status } = req.body;
  const submission = await AssignmentSubmission.findById(req.params.submissionId).populate('assignmentId', 'title totalMarks');
  if (!submission) throw new ApiError(404, 'Submission not found.');

  if (marksObtained !== undefined && marksObtained !== null) {
    const marks = Number(marksObtained);
    if (marks < 0 || marks > (submission.assignmentId?.totalMarks || 100)) {
      throw new ApiError(400, 'Marks obtained must be within total marks range.');
    }
    submission.marksObtained = marks;
  }
  if (teacherFeedback !== undefined) submission.teacherFeedback = teacherFeedback;
  submission.status = status || 'Completed';
  submission.evaluatedBy = req.user._id;
  submission.evaluatedAt = new Date();

  await submission.save();

  await createNotification({
    userId: submission.studentId,
    title: `Assignment Evaluated: ${submission.assignmentId?.title}`,
    message: `Marks: ${submission.marksObtained ?? '-'}/${submission.assignmentId?.totalMarks || 100}. Status: ${submission.status}.`,
    type: 'assignment',
    link: `/student/assignments/${submission.assignmentId?._id}`,
  });

  res.json({ success: true, submission });
});

// ---------------- QUIZZES ----------------
exports.getQuizzes = asyncHandler(async (_req, res) => {
  const quizzes = await Quiz.find()
    .populate('subjectId', 'name code')
    .populate('classId', 'number name')
    .sort({ createdAt: -1 })
    .lean();

  const [questions, attempts] = await Promise.all([
    QuizQuestion.find().sort({ order: 1 }).lean(),
    QuizAttempt.aggregate([
      { $match: { status: 'submitted' } },
      { $group: { _id: '$quizId', attempts: { $sum: 1 }, avgPct: { $avg: '$percentage' } } },
    ]),
  ]);

  const qMap = {};
  for (const q of questions) {
    const k = q.quizId.toString();
    if (!qMap[k]) qMap[k] = [];
    qMap[k].push(q);
  }
  const aMap = new Map(attempts.map((a) => [a._id.toString(), a]));

  res.json({
    success: true,
    quizzes: quizzes.map((qz) => ({
      ...qz,
      questions: qMap[qz._id.toString()] || [],
      analytics: aMap.get(qz._id.toString()) || { attempts: 0, avgPct: 0 },
    })),
  });
});

exports.createQuiz = asyncHandler(async (req, res) => {
  const {
    title,
    description,
    subjectId,
    classId,
    mode = 'online',
    topic = '',
    durationMinutes,
    negativeMarking,
    xpReward,
    startDate,
    endDate,
    isPublished,
    totalMarks: explicitTotalMarks,
    questions = [],
  } = req.body;
  if (!title || !subjectId || !classId) {
    throw new ApiError(400, 'Title, subject, and class are required.');
  }

  const validQuestions = Array.isArray(questions)
    ? questions.filter((q) => q && q.questionText && String(q.questionText).trim())
    : [];

  const totalMarks =
    Number(explicitTotalMarks) ||
    validQuestions.reduce((sum, q) => sum + (Number(q.marks) || 2), 0) ||
    20;

  const quiz = await Quiz.create({
    title: title.trim(),
    description: description || '',
    subjectId,
    classId,
    mode: mode === 'pen_paper' ? 'pen_paper' : 'online',
    topic: String(topic || '').trim(),
    durationMinutes: Number(durationMinutes) || 30,
    totalMarks,
    negativeMarking: Number(negativeMarking) || 0,
    xpReward: Number(xpReward) || 50,
    startDate: startDate ? new Date(startDate) : new Date(),
    endDate: endDate ? new Date(endDate) : new Date(Date.now() + 14 * 86400000),
    isPublished: isPublished !== false,
  });

  if (mode !== 'pen_paper' && validQuestions.length > 0) {
    await QuizQuestion.insertMany(
      validQuestions.map((q, idx) => ({
        quizId: quiz._id,
        type: q.type || 'mcq',
        questionText: q.questionText,
        codeSnippet: q.codeSnippet || '',
        options: q.options || [],
        correctTextAnswer: q.correctTextAnswer || '',
        explanation: q.explanation || '',
        marks: Number(q.marks) || 2,
        order: idx + 1,
      }))
    );
  }

  if (quiz.isPublished) {
    await notifyClassOrAll({
      classId,
      subjectId,
      title: `New Quiz${quiz.mode === 'pen_paper' ? ' (Pen & Paper)' : ''} Scheduled`,
      message: `${quiz.title}${quiz.topic ? ` • Topic: ${quiz.topic}` : ''}`,
      type: 'quiz',
      link: `/student/quizzes/${quiz._id}`,
    });
  }

  res.status(201).json({ success: true, quiz });
});

exports.updateQuiz = asyncHandler(async (req, res) => {
  const updates = pickAllowedFields(req.body, [
    'title',
    'description',
    'subjectId',
    'classId',
    'mode',
    'topic',
    'durationMinutes',
    'totalMarks',
    'negativeMarking',
    'xpReward',
    'startDate',
    'endDate',
    'isPublished',
  ]);
  const quiz = await Quiz.findByIdAndUpdate(req.params.id, updates, { new: true, runValidators: true });
  if (!quiz) throw new ApiError(404, 'Quiz not found.');
  res.json({ success: true, quiz });
});

exports.deleteQuiz = asyncHandler(async (req, res) => {
  const quiz = await Quiz.findByIdAndDelete(req.params.id);
  if (!quiz) throw new ApiError(404, 'Quiz not found.');
  await QuizQuestion.deleteMany({ quizId: quiz._id });
  await QuizAttempt.deleteMany({ quizId: quiz._id });
  res.json({ success: true, message: 'Quiz deleted.' });
});

// ---------------- CONTESTS ----------------
exports.getContests = asyncHandler(async (_req, res) => {
  const contests = await Contest.find()
    .populate('subjectId', 'name code')
    .populate('classId', 'number name')
    .sort({ startTime: -1 })
    .lean();
  const [questions, subs] = await Promise.all([
    ContestQuestion.find().sort({ order: 1 }).lean(),
    ContestSubmission.aggregate([{ $group: { _id: '$contestId', participants: { $sum: 1 } } }]),
  ]);

  const qMap = {};
  for (const q of questions) {
    const k = q.contestId.toString();
    if (!qMap[k]) qMap[k] = [];
    qMap[k].push(q);
  }
  const sMap = new Map(subs.map((s) => [s._id.toString(), s.participants]));

  res.json({
    success: true,
    contests: contests.map((c) => ({
      ...c,
      questions: qMap[c._id.toString()] || [],
      participantsCount: sMap.get(c._id.toString()) || 0,
    })),
  });
});

exports.createContest = asyncHandler(async (req, res) => {
  const {
    title,
    description,
    subjectId,
    classId,
    contestType,
    mode = 'online',
    topic = '',
    startTime,
    endTime,
    durationMinutes,
    xpReward,
    isMashup,
    isPublished,
    totalMarks: explicitTotalMarks,
    questions = [],
  } = req.body;
  if (!title || !subjectId || !classId || !startTime || !endTime) {
    throw new ApiError(400, 'Title, subject, class, startTime, and endTime are required.');
  }

  const validQuestions = Array.isArray(questions)
    ? questions.filter((q) => q && q.title && String(q.title).trim())
    : [];

  const totalMarks =
    Number(explicitTotalMarks) ||
    validQuestions.reduce((sum, q) => sum + (Number(q.marks) || 40), 0) ||
    100;

  const contest = await Contest.create({
    title: title.trim(),
    description: description || '',
    subjectId,
    classId,
    contestType: contestType || 'assignment_contest',
    mode: mode === 'pen_paper' ? 'pen_paper' : 'online',
    topic: String(topic || '').trim(),
    startTime: new Date(startTime),
    endTime: new Date(endTime),
    durationMinutes: Number(durationMinutes) || 90,
    totalMarks,
    xpReward: Number(xpReward) || 200,
    isMashup: Boolean(isMashup),
    isPublished: isPublished !== false,
  });

  if (mode !== 'pen_paper' && validQuestions.length > 0) {
    await ContestQuestion.insertMany(
      validQuestions.map((q, idx) => ({
        contestId: contest._id,
        title: q.title,
        prompt: q.prompt || q.title,
        difficulty: q.difficulty || 'medium',
        marks: Number(q.marks) || 40,
        xpReward: Number(q.xpReward) || 40,
        topics: q.topics || (topic ? [topic] : []),
        options: q.options || [],
        order: idx + 1,
      }))
    );
  }

  if (contest.isPublished) {
    await notifyClassOrAll({
      classId,
      subjectId,
      title: `New Contest${contest.mode === 'pen_paper' ? ' (Pen & Paper)' : ''} Announced`,
      message: `${contest.title}${contest.topic ? ` • Topic: ${contest.topic}` : ''} (${new Date(contest.startTime).toLocaleString()})`,
      type: 'contest',
      link: `/student/contests/${contest._id}`,
    });
  }

  res.status(201).json({ success: true, contest });
});

exports.deleteContest = asyncHandler(async (req, res) => {
  const contest = await Contest.findByIdAndDelete(req.params.id);
  if (!contest) throw new ApiError(404, 'Contest not found.');
  await ContestQuestion.deleteMany({ contestId: contest._id });
  await ContestSubmission.deleteMany({ contestId: contest._id });
  res.json({ success: true, message: 'Contest deleted.' });
});

// ---------------- MOCK INTERVIEWS ----------------
exports.getMockInterviews = asyncHandler(async (_req, res) => {
  const interviews = await MockInterview.find()
    .populate('subjectId', 'name code')
    .populate('classId', 'number name')
    .populate('attempts.studentId', 'fullName studentId')
    .sort({ createdAt: -1 })
    .lean();
  res.json({ success: true, interviews });
});

exports.createMockInterview = asyncHandler(async (req, res) => {
  const { title, category, subjectId, classId, difficulty, instructions, questions = [], xpReward } = req.body;
  if (!title || !subjectId || !classId) {
    throw new ApiError(400, 'Title, subject, and class are required.');
  }
  const interview = await MockInterview.create({
    title: title.trim(),
    category: category || 'Conceptual Viva',
    subjectId,
    classId,
    difficulty: difficulty || 'medium',
    instructions: instructions || '',
    questions,
    totalMarks: questions.reduce((s, q) => s + (Number(q.marks) || 25), 0) || 100,
    xpReward: Number(xpReward) || 60,
  });
  res.status(201).json({ success: true, interview });
});

exports.evaluateMockInterview = asyncHandler(async (req, res) => {
  const { studentId, score, feedback } = req.body;
  const interview = await MockInterview.findById(req.params.id);
  if (!interview) throw new ApiError(404, 'Mock interview not found.');

  const attempt = interview.attempts.find((a) => a.studentId.toString() === studentId);
  if (!attempt) throw new ApiError(404, 'Student attempt not found.');

  attempt.score = Number(score);
  attempt.feedback = feedback || '';
  attempt.status = 'Evaluated';
  await interview.save();

  res.json({ success: true, interview });
});

// ---------------- SCORECARDS & ASSESSMENT COMPONENTS ----------------
exports.getAssessmentComponents = asyncHandler(async (req, res) => {
  const filter = {};
  if (req.query.subjectId) filter.subjectId = req.query.subjectId;
  if (req.query.classId) filter.classId = req.query.classId;
  const components = await AssessmentComponent.find(filter).sort({ order: 1, createdAt: 1 }).lean();
  res.json({ success: true, components });
});

exports.upsertAssessmentComponent = asyncHandler(async (req, res) => {
  const { classId, subjectId, name, topic = '', maxMarks, currentWeightage, finalWeightage, order } = req.body;
  if (!classId || !subjectId || !name) {
    throw new ApiError(400, 'classId, subjectId, and component name are required.');
  }

  const component = await AssessmentComponent.findOneAndUpdate(
    { subjectId, name: name.trim() },
    {
      classId,
      subjectId,
      name: name.trim(),
      topic: String(topic || '').trim(),
      maxMarks: Number(maxMarks) || 100,
      currentWeightage: Number(currentWeightage) || 10,
      finalWeightage: finalWeightage !== '' && finalWeightage !== null && finalWeightage !== undefined
        ? Number(finalWeightage)
        : null,
      order: Number(order) || 1,
    },
    { upsert: true, new: true }
  );

  res.status(201).json({ success: true, component });
});

exports.bulkSaveScorecardComponent = asyncHandler(async (req, res) => {
  const {
    classId,
    subjectId,
    componentName,
    topic = '',
    totalMarks = 100,
    currentWeightage = 10,
    isPublished = true,
    entries = [],
  } = req.body;

  if (!classId || !subjectId || !componentName || !Array.isArray(entries)) {
    throw new ApiError(400, 'classId, subjectId, componentName, and entries are required.');
  }

  const cleanName = componentName.trim();
  const cleanTopic = String(topic || '').trim();
  const maxM = Number(totalMarks) || 100;
  const weight = Number(currentWeightage) || 10;

  const templateComp = await AssessmentComponent.findOneAndUpdate(
    { subjectId, name: cleanName },
    {
      classId,
      subjectId,
      name: cleanName,
      topic: cleanTopic,
      maxMarks: maxM,
      currentWeightage: weight,
    },
    { upsert: true, new: true }
  );

  const subj = await Subject.findById(subjectId).select('name').lean();
  let updatedCount = 0;

  for (const entry of entries) {
    if (!entry.studentId) continue;
    const rawVal = entry.marksObtained;
    const marks = rawVal === '' || rawVal === null || rawVal === undefined ? null : Number(rawVal);

    let scorecard = await Scorecard.findOne({
      studentId: entry.studentId,
      subjectId,
      academicTerm: '2026-2027',
    });
    if (!scorecard) {
      scorecard = new Scorecard({
        studentId: entry.studentId,
        classId,
        subjectId,
        academicTerm: '2026-2027',
        components: [],
      });
    }

    const existingComp = scorecard.components.find(
      (c) => c.name.toLowerCase() === cleanName.toLowerCase()
    );
    if (existingComp) {
      existingComp.componentId = templateComp._id;
      existingComp.topic = cleanTopic;
      existingComp.marksObtained = marks;
      existingComp.totalMarks = maxM;
      existingComp.currentWeightage = weight;
    } else {
      scorecard.components.push({
        componentId: templateComp._id,
        name: cleanName,
        topic: cleanTopic,
        marksObtained: marks,
        totalMarks: maxM,
        currentWeightage: weight,
        finalWeightage: null,
      });
    }

    const metrics = await calculateScorecardMetrics(scorecard.components);
    scorecard.weightedPercentage = metrics.weightedPercentage;
    scorecard.grade = metrics.grade;
    scorecard.gpa = metrics.gpa;
    scorecard.allowProvisionalView = true;
    scorecard.lastUpdatedBy = req.user._id;
    if (typeof isPublished === 'boolean') {
      scorecard.isPublished = isPublished;
      if (isPublished) scorecard.publishedAt = new Date();
    }

    await scorecard.save();
    updatedCount++;

    if (isPublished && marks !== null) {
      await createNotification({
        userId: entry.studentId,
        title: `Marks Updated: ${cleanName}`,
        message: `${subj?.name || 'Subject'}${cleanTopic ? ` (${cleanTopic})` : ''}: ${marks}/${maxM}`,
        type: 'scorecard',
        link: '/student/scorecard',
      });
    }
  }

  await logSecurityEvent({
    event: 'ADMIN_SCORECARD_UPDATED',
    severity: 'medium',
    outcome: 'success',
    req,
    targetType: 'Subject',
    targetId: subjectId,
    details: { componentName: cleanName, updatedCount },
  });

  res.json({
    success: true,
    message: `Saved scorecard marks for ${updatedCount} student(s).`,
    updatedCount,
  });
});

exports.deleteAssessmentComponent = asyncHandler(async (req, res) => {
  await AssessmentComponent.findByIdAndDelete(req.params.id);
  res.json({ success: true, message: 'Assessment component removed.' });
});

exports.getScorecards = asyncHandler(async (req, res) => {
  const filter = {};
  if (req.query.classId) filter.classId = req.query.classId;
  if (req.query.subjectId) filter.subjectId = req.query.subjectId;
  if (req.query.studentId) filter.studentId = req.query.studentId;

  const scorecards = await Scorecard.find(filter)
    .populate('studentId', 'fullName studentId email')
    .populate('subjectId', 'name code credits attendanceCutoff')
    .populate('classId', 'number name')
    .sort({ updatedAt: -1 })
    .lean();

  res.json({ success: true, scorecards });
});

exports.upsertStudentScorecard = asyncHandler(async (req, res) => {
  const {
    studentId,
    classId,
    subjectId,
    components = [],
    attendanceAttended,
    attendanceTotal,
    attendanceCutoff,
    allowProvisionalView,
    isPublished,
  } = req.body;

  if (!studentId || !classId || !subjectId) {
    throw new ApiError(400, 'studentId, classId, and subjectId are required.');
  }

  const metrics = await calculateScorecardMetrics(components);

  let scorecard = await Scorecard.findOne({ studentId, subjectId, academicTerm: '2026-2027' });
  if (!scorecard) {
    scorecard = new Scorecard({ studentId, classId, subjectId, academicTerm: '2026-2027' });
  }

  scorecard.components = components;
  if (attendanceAttended !== undefined) scorecard.attendanceAttended = Number(attendanceAttended);
  if (attendanceTotal !== undefined) scorecard.attendanceTotal = Number(attendanceTotal);
  if (attendanceCutoff !== undefined) scorecard.attendanceCutoff = Number(attendanceCutoff);
  if (typeof allowProvisionalView === 'boolean') scorecard.allowProvisionalView = allowProvisionalView;
  if (typeof isPublished === 'boolean') {
    scorecard.isPublished = isPublished;
    if (isPublished) scorecard.publishedAt = new Date();
  }

  scorecard.weightedPercentage = metrics.weightedPercentage;
  scorecard.grade = metrics.grade;
  scorecard.gpa = metrics.gpa;
  scorecard.lastUpdatedBy = req.user._id;

  await scorecard.save();

  if (scorecard.isPublished) {
    const subj = await Subject.findById(subjectId).select('name').lean();
    await createNotification({
      userId: studentId,
      title: `Scorecard Published: ${subj?.name || 'Subject'}`,
      message: `Your result (${scorecard.weightedPercentage ?? '-'}% | Grade: ${scorecard.grade}) has been published.`,
      type: 'scorecard',
      link: '/student/scorecard',
    });
  }

  await logSecurityEvent({
    event: 'ADMIN_SCORECARD_PUBLISHED',
    severity: 'medium',
    outcome: 'success',
    req,
    targetType: 'Scorecard',
    targetId: scorecard._id,
    details: { isPublished: scorecard.isPublished },
  });

  res.json({ success: true, scorecard });
});

exports.publishScorecard = asyncHandler(async (req, res) => {
  const { isPublished = true } = req.body;
  const scorecard = await Scorecard.findById(req.params.id).populate('subjectId', 'name');
  if (!scorecard) throw new ApiError(404, 'Scorecard not found.');

  scorecard.isPublished = Boolean(isPublished);
  scorecard.publishedAt = isPublished ? new Date() : null;
  await scorecard.save();

  if (isPublished) {
    await createNotification({
      userId: scorecard.studentId,
      title: `Scorecard Published: ${scorecard.subjectId?.name || 'Subject'}`,
      message: `Weighted Score: ${scorecard.weightedPercentage ?? '-'}% | Grade: ${scorecard.grade}`,
      type: 'scorecard',
      link: '/student/scorecard',
    });
  }

  await logSecurityEvent({
    event: 'ADMIN_SCORECARD_PUBLISHED',
    severity: 'medium',
    outcome: 'success',
    req,
    targetType: 'Scorecard',
    targetId: scorecard._id,
    details: { isPublished: scorecard.isPublished },
  });

  res.json({ success: true, scorecard });
});

exports.importScorecardsCSV = asyncHandler(async (req, res) => {
  const { subjectId, classId, csvText } = req.body;
  if (!subjectId || !classId || !csvText) {
    throw new ApiError(400, 'subjectId, classId, and csvText are required.');
  }

  const lines = csvText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length < 2) {
    throw new ApiError(400, 'CSV must contain a header row and at least one data row.');
  }

  // Expected header: studentId,componentName,marksObtained,totalMarks,currentWeightage
  const templateComponents = await AssessmentComponent.find({ subjectId }).sort({ order: 1 }).lean();
  let updatedCount = 0;

  for (let i = 1; i < lines.length; i++) {
    const [studentCode, compName, marksStr, totalStr, weightStr] = lines[i].split(',').map((s) => s.trim());
    const student = await User.findOne({ studentId: studentCode, role: 'student' }).lean();
    if (!student || !compName) continue;

    let scorecard = await Scorecard.findOne({ studentId: student._id, subjectId, academicTerm: '2026-2027' });
    if (!scorecard) {
      scorecard = new Scorecard({
        studentId: student._id,
        classId,
        subjectId,
        components: templateComponents.map((tc) => ({
          componentId: tc._id,
          name: tc.name,
          marksObtained: null,
          totalMarks: tc.maxMarks,
          currentWeightage: tc.currentWeightage,
          finalWeightage: tc.finalWeightage,
        })),
      });
    }

    const marks = marksStr === '' || marksStr === '-' ? null : Number(marksStr);
    const existingComp = scorecard.components.find((c) => c.name.toLowerCase() === compName.toLowerCase());
    if (existingComp) {
      existingComp.marksObtained = marks;
      if (totalStr) existingComp.totalMarks = Number(totalStr);
      if (weightStr) existingComp.currentWeightage = Number(weightStr);
    } else {
      scorecard.components.push({
        name: compName,
        marksObtained: marks,
        totalMarks: Number(totalStr) || 100,
        currentWeightage: Number(weightStr) || 10,
        finalWeightage: null,
      });
    }

    const metrics = await calculateScorecardMetrics(scorecard.components);
    scorecard.weightedPercentage = metrics.weightedPercentage;
    scorecard.grade = metrics.grade;
    scorecard.gpa = metrics.gpa;
    scorecard.lastUpdatedBy = req.user._id;
    await scorecard.save();
    updatedCount++;
  }

  res.json({ success: true, message: `Imported marks for ${updatedCount} entries.`, updatedCount });
});

exports.exportScorecardsCSV = asyncHandler(async (req, res) => {
  const filter = {};
  if (req.query.subjectId) filter.subjectId = req.query.subjectId;
  if (req.query.classId) filter.classId = req.query.classId;

  const scorecards = await Scorecard.find(filter)
    .populate('studentId', 'fullName studentId email')
    .populate('subjectId', 'name code')
    .lean();

  const rows = ['Student ID,Student Name,Subject,Component,Marks Obtained,Total Marks,Current Weightage,Weighted %,Grade,Status'];
  for (const sc of scorecards) {
    for (const c of sc.components || []) {
      rows.push(
        [
          csvEscapeCell(sc.studentId?.studentId || ''),
          csvEscapeCell(sc.studentId?.fullName || ''),
          csvEscapeCell(sc.subjectId?.name || ''),
          csvEscapeCell(c.name || ''),
          csvEscapeCell(c.marksObtained ?? '-'),
          csvEscapeCell(c.totalMarks),
          csvEscapeCell(c.currentWeightage),
          csvEscapeCell(sc.weightedPercentage ?? 'NA'),
          csvEscapeCell(sc.grade || '-'),
          csvEscapeCell(sc.isPublished ? 'Published' : 'Provisional'),
        ].join(',')
      );
    }
  }

  await logSecurityEvent({
    event: 'ADMIN_SCORECARD_EXPORTED',
    severity: 'medium',
    outcome: 'success',
    req,
    details: { count: scorecards.length },
  });

  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Content-Disposition', 'attachment; filename="vashisth-scorecards.csv"');
  res.send(rows.join('\n'));
});
