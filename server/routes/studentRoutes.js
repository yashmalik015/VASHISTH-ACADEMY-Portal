const express = require('express');
const router = express.Router();
const studentController = require('../controllers/studentController');
const academicController = require('../controllers/academicController');
const { protect } = require('../middleware/auth');
const upload = require('../middleware/upload');

router.use(protect);

// Student dashboard & subject portal
router.get('/dashboard', studentController.getDashboard);
router.get('/subjects/:subjectId', studentController.getSubjectDashboard);
router.get('/timeline', studentController.getTimeline);
router.get('/targets', studentController.getTargets);
router.post('/targets', studentController.createTarget);
router.patch('/targets/:id', studentController.updateTarget);
router.delete('/targets/:id', studentController.deleteTarget);
router.get('/calendar', studentController.getCalendar);
router.get('/requests', studentController.getRequests);
router.post('/requests', studentController.createRequest);
router.get('/leaderboard', studentController.getLeaderboard);
router.get('/notifications', studentController.getNotifications);
router.patch('/notifications/:id/read', studentController.markNotificationRead);
router.post('/notifications/read-all', studentController.markAllNotificationsRead);
router.get('/qotd', studentController.getQOTD);
router.post('/qotd/:id/submit', studentController.submitQOTD);
router.post('/bookmarks/toggle', studentController.toggleBookmark);
router.post('/mock-interviews/:id/submit', studentController.submitMockInterview);

// Lectures
router.get('/lectures', academicController.getLectures);
router.get('/lectures/:id', academicController.getLectureById);
router.post('/lectures/:id/progress', academicController.updateLectureProgress);

// Assignments
router.get('/assignments', academicController.getAssignments);
router.get('/assignments/:id', academicController.getAssignmentById);
router.post('/assignments/:id/submit', upload.array('files', 5), academicController.submitAssignment);

// Quizzes
router.get('/quizzes', academicController.getQuizzes);
router.get('/quizzes/:id', academicController.getQuizDetail);
router.post('/quizzes/:id/submit', academicController.submitQuiz);

// Contests
router.get('/contests', academicController.getContests);
router.get('/contests/:id', academicController.getContestDetail);
router.post('/contests/:id/submit', academicController.submitContest);

// Scorecards
router.get('/scorecards', academicController.getMyScorecards);

module.exports = router;
