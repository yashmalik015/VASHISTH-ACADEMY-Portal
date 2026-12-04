const express = require('express');
const router = express.Router();
const adminCore = require('../controllers/adminCoreController');
const adminAssess = require('../controllers/adminAssessmentController');
const studentController = require('../controllers/studentController');
const { protect } = require('../middleware/auth');
const { requireAdmin } = require('../middleware/rbac');
const upload = require('../middleware/upload');

// Every admin endpoint independently enforces JWT auth + authorized admin email & role
router.use(protect, requireAdmin);

router.get('/dashboard', adminCore.getOverview);

// Students
router.get('/students', adminCore.getStudents);
router.post('/students', adminCore.createStudent);
router.put('/students/:id', adminCore.updateStudent);
router.post('/students/:id/reset-password', adminCore.resetStudentPassword);
router.get('/students/:id/performance', adminCore.getStudentPerformance);
router.post('/students/:id/targets', adminCore.assignStudentTarget);

// Classes
router.get('/classes', adminCore.getClasses);
router.post('/classes', adminCore.createClass);
router.put('/classes/:id', adminCore.updateClass);
router.delete('/classes/:id', adminCore.deleteClass);

// Subjects
router.get('/subjects', adminCore.getSubjects);
router.post('/subjects', upload.single('iconFile'), adminCore.createSubject);
router.put('/subjects/:id', upload.single('iconFile'), adminCore.updateSubject);
router.delete('/subjects/:id', adminCore.deleteSubject);

// Courses & Modules
router.get('/courses', adminCore.getCourses);
router.post('/courses', adminCore.createCourse);
router.put('/courses/:id', adminCore.updateCourse);
router.delete('/courses/:id', adminCore.deleteCourse);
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
  upload.fields([
    { name: 'thumbnail', maxCount: 1 },
    { name: 'notes', maxCount: 1 },
  ]),
  adminCore.updateLecture
);
router.delete('/lectures/:id', adminCore.deleteLecture);

// Assignments & Submissions
router.get('/assignments', adminAssess.getAssignments);
router.post('/assignments', upload.array('attachments', 5), adminAssess.createAssignment);
router.put('/assignments/:id', adminAssess.updateAssignment);
router.delete('/assignments/:id', adminAssess.deleteAssignment);
router.get('/assignments/:id/submissions', adminAssess.getAssignmentSubmissions);
router.post('/submissions/:submissionId/evaluate', adminAssess.evaluateSubmission);

// Quizzes
router.get('/quizzes', adminAssess.getQuizzes);
router.post('/quizzes', adminAssess.createQuiz);
router.put('/quizzes/:id', adminAssess.updateQuiz);
router.delete('/quizzes/:id', adminAssess.deleteQuiz);

// Contests
router.get('/contests', adminAssess.getContests);
router.post('/contests', adminAssess.createContest);
router.delete('/contests/:id', adminAssess.deleteContest);

// Mock Interviews
router.get('/mock-interviews', adminAssess.getMockInterviews);
router.post('/mock-interviews', adminAssess.createMockInterview);
router.post('/mock-interviews/:id/evaluate', adminAssess.evaluateMockInterview);

// Scorecards & Assessment Components
router.get('/assessment-components', adminAssess.getAssessmentComponents);
router.post('/assessment-components', adminAssess.upsertAssessmentComponent);
router.delete('/assessment-components/:id', adminAssess.deleteAssessmentComponent);
router.get('/scorecards', adminAssess.getScorecards);
router.post('/scorecards', adminAssess.upsertStudentScorecard);
router.post('/scorecards/bulk-component', adminAssess.bulkSaveScorecardComponent);
router.post('/scorecards/:id/publish', adminAssess.publishScorecard);
router.post('/scorecards/import-csv', adminAssess.importScorecardsCSV);
router.get('/scorecards/export-csv', adminAssess.exportScorecardsCSV);

// Attendance
router.get('/attendance', adminCore.getAttendance);
router.post('/attendance', adminCore.markAttendance);

// Calendar, Announcements, Requests, QOTD, Leaderboard, Settings
router.get('/calendar', adminCore.getCalendarEvents);
router.post('/calendar', adminCore.createCalendarEvent);
router.delete('/calendar/:id', adminCore.deleteCalendarEvent);

router.get('/announcements', adminCore.getAnnouncements);
router.post('/announcements', adminCore.createAnnouncement);
router.delete('/announcements/:id', adminCore.deleteAnnouncement);

router.get('/requests', adminCore.getAllRequests);
router.post('/requests/:id/respond', adminCore.respondToRequest);

router.get('/qotd', adminCore.getQOTDs);
router.post('/qotd', adminCore.createQOTD);

router.get('/leaderboard', studentController.getLeaderboard);

router.get('/settings', adminCore.getSettings);
router.put('/settings', upload.single('logo'), adminCore.updateSettings);

router.get('/access', adminCore.getAdminAccessList);
router.post('/access', adminCore.grantAdminAccess);
router.delete('/access', adminCore.revokeAdminAccess);

module.exports = router;
