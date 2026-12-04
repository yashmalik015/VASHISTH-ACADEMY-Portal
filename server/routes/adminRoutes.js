const express = require('express');
const router = express.Router();
const adminCore = require('../controllers/adminCoreController');
const adminAssess = require('../controllers/adminAssessmentController');
const studentController = require('../controllers/studentController');
const { protect } = require('../middleware/auth');
const { requireAdmin } = require('../middleware/rbac');
const { validateRequest, objectIdString, z } = require('../middleware/validate');
const upload = require('../middleware/upload');

// Every admin endpoint independently enforces JWT session auth + authorized admin role/email
router.use(protect, requireAdmin);

const idParams = z.object({ id: objectIdString });
const submissionParams = z.object({ submissionId: objectIdString });
const allOrIdParams = z.object({
  id: z.union([z.literal('all'), objectIdString]),
});

router.get('/dashboard', adminCore.getOverview);
router.get('/audit-logs', adminCore.getAuditLogs);

// Students
router.get('/students', adminCore.getStudents);
router.post('/students', adminCore.createStudent);
router.put('/students/:id', validateRequest({ params: idParams }), adminCore.updateStudent);
router.post('/students/:id/reset-password', validateRequest({ params: idParams }), adminCore.resetStudentPassword);
router.get('/students/:id/performance', validateRequest({ params: idParams }), adminCore.getStudentPerformance);
router.post('/students/:id/targets', validateRequest({ params: idParams }), adminCore.assignStudentTarget);

// Classes
router.get('/classes', adminCore.getClasses);
router.post('/classes', adminCore.createClass);
router.put('/classes/:id', validateRequest({ params: idParams }), adminCore.updateClass);
router.delete('/classes/:id', validateRequest({ params: idParams }), adminCore.deleteClass);

// Subjects
router.get('/subjects', adminCore.getSubjects);
router.post('/subjects', upload.single('iconFile'), adminCore.createSubject);
router.put('/subjects/:id', validateRequest({ params: idParams }), upload.single('iconFile'), adminCore.updateSubject);
router.delete('/subjects/:id', validateRequest({ params: idParams }), adminCore.deleteSubject);

// Courses & Modules
router.get('/courses', adminCore.getCourses);
router.post('/courses', adminCore.createCourse);
router.put('/courses/:id', validateRequest({ params: idParams }), adminCore.updateCourse);
router.delete('/courses/:id', validateRequest({ params: idParams }), adminCore.deleteCourse);
router.post('/modules', adminCore.createModule);

// Lectures
router.get('/lectures', adminCore.getLectures);
router.post(
  '/lectures',
  upload.fields([
    { name: 'thumbnail', maxCount: 1 },
    { name: 'notes', maxCount: 1 },
  ]),
  adminCore.createLecture
);
router.put(
  '/lectures/:id',
  validateRequest({ params: idParams }),
  upload.fields([
    { name: 'thumbnail', maxCount: 1 },
    { name: 'notes', maxCount: 1 },
  ]),
  adminCore.updateLecture
);
router.delete('/lectures/:id', validateRequest({ params: idParams }), adminCore.deleteLecture);

// Assignments & Submissions
router.get('/assignments', adminAssess.getAssignments);
router.post('/assignments', upload.array('attachments', 5), adminAssess.createAssignment);
router.put('/assignments/:id', validateRequest({ params: idParams }), adminAssess.updateAssignment);
router.delete('/assignments/:id', validateRequest({ params: idParams }), adminAssess.deleteAssignment);
router.get('/assignments/:id/submissions', validateRequest({ params: allOrIdParams }), adminAssess.getAssignmentSubmissions);
router.post('/submissions/:submissionId/evaluate', validateRequest({ params: submissionParams }), adminAssess.evaluateSubmission);

// Quizzes
router.get('/quizzes', adminAssess.getQuizzes);
router.post('/quizzes', adminAssess.createQuiz);
router.put('/quizzes/:id', validateRequest({ params: idParams }), adminAssess.updateQuiz);
router.delete('/quizzes/:id', validateRequest({ params: idParams }), adminAssess.deleteQuiz);

// Contests
router.get('/contests', adminAssess.getContests);
router.post('/contests', adminAssess.createContest);
router.delete('/contests/:id', validateRequest({ params: idParams }), adminAssess.deleteContest);

// Mock Interviews
router.get('/mock-interviews', adminAssess.getMockInterviews);
router.post('/mock-interviews', adminAssess.createMockInterview);
router.post('/mock-interviews/:id/evaluate', validateRequest({ params: idParams }), adminAssess.evaluateMockInterview);

// Scorecards & Assessment Components
router.get('/assessment-components', adminAssess.getAssessmentComponents);
router.post('/assessment-components', adminAssess.upsertAssessmentComponent);
router.delete('/assessment-components/:id', validateRequest({ params: idParams }), adminAssess.deleteAssessmentComponent);
router.get('/scorecards', adminAssess.getScorecards);
router.post('/scorecards', adminAssess.upsertStudentScorecard);
router.post('/scorecards/bulk-component', adminAssess.bulkSaveScorecardComponent);
router.post('/scorecards/:id/publish', validateRequest({ params: idParams }), adminAssess.publishScorecard);
router.post('/scorecards/import-csv', adminAssess.importScorecardsCSV);
router.get('/scorecards/export-csv', adminAssess.exportScorecardsCSV);

// Attendance
router.get('/attendance', adminCore.getAttendance);
router.post('/attendance', adminCore.markAttendance);

// Calendar, Announcements, Requests, QOTD, Leaderboard, Settings
router.get('/calendar', adminCore.getCalendarEvents);
router.post('/calendar', adminCore.createCalendarEvent);
router.delete('/calendar/:id', validateRequest({ params: idParams }), adminCore.deleteCalendarEvent);

router.get('/announcements', adminCore.getAnnouncements);
router.post('/announcements', adminCore.createAnnouncement);
router.delete('/announcements/:id', validateRequest({ params: idParams }), adminCore.deleteAnnouncement);

router.get('/requests', adminCore.getAllRequests);
router.post('/requests/:id/respond', validateRequest({ params: idParams }), adminCore.respondToRequest);

router.get('/qotd', adminCore.getQOTDs);
router.post('/qotd', adminCore.createQOTD);

router.get('/leaderboard', studentController.getLeaderboard);

router.get('/settings', adminCore.getSettings);
router.put('/settings', upload.single('logo'), adminCore.updateSettings);

router.get('/access', adminCore.getAdminAccessList);
router.post('/access', adminCore.grantAdminAccess);
router.delete('/access', adminCore.revokeAdminAccess);

module.exports = router;
