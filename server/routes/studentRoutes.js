const express = require('express');
const router = express.Router();
const studentController = require('../controllers/studentController');
const academicController = require('../controllers/academicController');
const { protect } = require('../middleware/auth');
const { requireRole } = require('../middleware/rbac');
const { validateRequest, objectIdString, z } = require('../middleware/validate');
const upload = require('../middleware/upload');

// Every student route requires valid JWT session AND an authorized portal role
router.use(protect, requireRole('student', 'teacher', 'admin'));

const idParams = z.object({ id: objectIdString });
const subjectParams = z.object({ subjectId: objectIdString });

// Student dashboard & subject portal
router.get('/dashboard', studentController.getDashboard);
router.get('/subjects/:subjectId', validateRequest({ params: subjectParams }), studentController.getSubjectDashboard);
router.get('/timeline', studentController.getTimeline);
router.get('/targets', studentController.getTargets);
router.post(
  '/targets',
  validateRequest({
    body: z.object({
      title: z.string().trim().min(1).max(200),
      metricType: z.enum(['lectures', 'assignments', 'quiz_score', 'xp', 'custom']).optional().default('custom'),
      targetValue: z.coerce.number().finite().positive().max(100000),
      deadline: z.string().optional(),
      subjectId: objectIdString.nullable().optional(),
      weekLabel: z.string().trim().max(60).optional(),
    }),
  }),
  studentController.createTarget
);
router.patch(
  '/targets/:id',
  validateRequest({
    params: idParams,
    body: z.object({
      currentValue: z.coerce.number().finite().min(0).max(100000).optional(),
      completed: z.boolean().optional(),
    }),
  }),
  studentController.updateTarget
);
router.delete('/targets/:id', validateRequest({ params: idParams }), studentController.deleteTarget);
router.get('/calendar', studentController.getCalendar);
router.get('/requests', studentController.getRequests);
router.post(
  '/requests',
  validateRequest({
    body: z.object({
      category: z.enum([
        'Attendance Waiver',
        'Missed Contest Request',
        'Doubt Clarification',
        'Assignment Extension',
        'Technical Issue',
        'Academic Support',
        'Other Requests',
      ]),
      subjectId: objectIdString.nullable().optional(),
      title: z.string().trim().min(2).max(200),
      description: z.string().trim().min(2).max(4000),
    }),
  }),
  studentController.createRequest
);
router.get('/leaderboard', studentController.getLeaderboard);
router.get('/notifications', studentController.getNotifications);
router.patch('/notifications/:id/read', validateRequest({ params: idParams }), studentController.markNotificationRead);
router.post('/notifications/read-all', studentController.markAllNotificationsRead);
router.get('/qotd', studentController.getQOTD);
router.post(
  '/qotd/:id/submit',
  validateRequest({
    params: idParams,
    body: z.object({
      selectedOption: z.string().trim().min(1).max(20),
    }),
  }),
  studentController.submitQOTD
);
router.post(
  '/bookmarks/toggle',
  validateRequest({
    body: z.object({
      itemType: z.enum(['lecture', 'assignment', 'contest']),
      itemId: objectIdString,
    }),
  }),
  studentController.toggleBookmark
);
router.post(
  '/mock-interviews/:id/submit',
  validateRequest({
    params: idParams,
    body: z.object({
      responses: z
        .array(
          z.object({
            questionIndex: z.coerce.number().int().min(0).max(100),
            answerText: z.string().max(10000).optional().default(''),
            codeText: z.string().max(20000).optional().default(''),
          })
        )
        .max(100)
        .optional()
        .default([]),
    }),
  }),
  studentController.submitMockInterview
);

// Lectures
router.get('/lectures', academicController.getLectures);
router.get('/lectures/:id', validateRequest({ params: idParams }), academicController.getLectureById);
router.post(
  '/lectures/:id/progress',
  validateRequest({
    params: idParams,
    body: z.object({
      watchedSeconds: z.coerce.number().finite().min(0).max(86400).optional().default(0),
      completed: z.boolean().optional().default(false),
    }),
  }),
  academicController.updateLectureProgress
);

// Assignments
router.get('/assignments', academicController.getAssignments);
router.get('/assignments/:id', validateRequest({ params: idParams }), academicController.getAssignmentById);
router.post('/assignments/:id/submit', validateRequest({ params: idParams }), upload.array('files', 5), academicController.submitAssignment);

// Quizzes
router.get('/quizzes', academicController.getQuizzes);
router.get('/quizzes/:id', validateRequest({ params: idParams }), academicController.getQuizDetail);
router.post(
  '/quizzes/:id/submit',
  validateRequest({
    params: idParams,
    body: z.object({
      answers: z
        .array(
          z.object({
            questionId: objectIdString,
            selectedOptions: z.array(z.string().max(50)).max(20).optional().default([]),
            textAnswer: z.string().max(5000).optional().default(''),
          })
        )
        .max(200)
        .optional()
        .default([]),
    }),
  }),
  academicController.submitQuiz
);

// Contests
router.get('/contests', academicController.getContests);
router.get('/contests/:id', validateRequest({ params: idParams }), academicController.getContestDetail);
router.post(
  '/contests/:id/submit',
  validateRequest({
    params: idParams,
    body: z.object({
      answers: z
        .array(
          z.object({
            questionId: objectIdString,
            selectedOption: z.string().max(50).optional().default(''),
            codeOrTextAnswer: z.string().max(30000).optional().default(''),
          })
        )
        .max(200)
        .optional()
        .default([]),
      timeTakenSeconds: z.coerce.number().finite().min(0).max(86400).optional().default(0),
    }),
  }),
  academicController.submitContest
);

// Scorecards
router.get('/scorecards', academicController.getMyScorecards);

module.exports = router;
