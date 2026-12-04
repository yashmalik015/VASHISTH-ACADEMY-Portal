import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { ToastProvider } from './context/ToastContext';
import { AuthProvider } from './context/AuthContext';
import { GuestOnly, RequireAdmin, RequireAuth, RequireOnboarding } from './routes/ProtectedRoute';

import LandingPage from './pages/LandingPage';
import ClassDetailPage from './pages/ClassDetailPage';
import {
  ForgotPasswordPage,
  LoginPage,
  RegisterPage,
  ResetPasswordPage,
  StudentOnboardingPage,
  VerifyEmailPage,
} from './pages/AuthPages';

import StudentLayout from './layouts/StudentLayout';
import StudentDashboard from './student/StudentDashboard';
import SubjectDashboardPage from './student/SubjectDashboardPage';
import LecturePlayerPage from './student/LecturePlayerPage';
import AssignmentDetailPage from './student/AssignmentDetailPage';
import QuizPlayerPage from './student/QuizPlayerPage';
import ContestArenaPage from './student/ContestArenaPage';
import AllLecturesPage from './student/AllLecturesPage';
import {
  AllAssignmentsPage,
  AllContestsPage,
  AllQuizzesPage,
} from './student/AllWorkspacesPages';
import ScorecardPage from './student/ScorecardPage';
import CalendarPage from './student/CalendarPage';
import RequestsPage from './student/RequestsPage';
import {
  LeaderboardPage,
  NotificationsPage,
  ProfilePage,
  QOTDPage,
  TargetsPage,
  TimelinePage,
} from './student/StudentExtrasPages';

import AdminLayout from './layouts/AdminLayout';
import AdminOverviewPage from './admin/AdminOverviewPage';
import {
  AdminClassesPage,
  AdminStudentsPage,
  AdminSubjectsPage,
} from './admin/AdminPeopleAcademicPages';
import {
  AdminAssignmentsPage,
  AdminContestsPage,
  AdminLecturesPage,
  AdminMockInterviewsPage,
  AdminQuestionsPage,
  AdminQuizzesPage,
} from './admin/AdminContentPages';
import {
  AdminAccessPage,
  AdminAnnouncementsPage,
  AdminAttendancePage,
  AdminCalendarPage,
  AdminRequestsPage,
  AdminScorecardsPage,
  AdminSettingsPage,
} from './admin/AdminOperationsPages';

export default function App() {
  return (
    <ToastProvider>
      <AuthProvider>
        <BrowserRouter>
          <Routes>
            {/* Public Pages */}
            <Route path="/" element={<LandingPage />} />
            <Route path="/classes/:idOrSlug" element={<ClassDetailPage />} />
            <Route path="/verify-email" element={<VerifyEmailPage />} />

            <Route element={<GuestOnly />}>
              <Route path="/login" element={<LoginPage />} />
              <Route path="/register" element={<RegisterPage />} />
              <Route path="/forgot-password" element={<ForgotPasswordPage />} />
              <Route path="/reset-password" element={<ResetPasswordPage />} />
            </Route>

            <Route element={<RequireOnboarding />}>
              <Route path="/onboarding" element={<StudentOnboardingPage />} />
            </Route>

            {/* Student Portal */}
            <Route element={<RequireAuth />}>
              <Route path="/student" element={<StudentLayout />}>
                <Route index element={<StudentDashboard />} />
                <Route path="courses" element={<Navigate to="/student" replace />} />
                <Route path="subjects/:subjectId" element={<SubjectDashboardPage />} />
                <Route path="lectures" element={<AllLecturesPage />} />
                <Route path="lectures/:id" element={<LecturePlayerPage />} />
                <Route path="assignments" element={<AllAssignmentsPage />} />
                <Route path="assignments/:id" element={<AssignmentDetailPage />} />
                <Route path="quizzes" element={<AllQuizzesPage />} />
                <Route path="quizzes/:id" element={<QuizPlayerPage />} />
                <Route path="contests" element={<AllContestsPage />} />
                <Route path="contests/:id" element={<ContestArenaPage />} />
                <Route path="scorecard" element={<ScorecardPage />} />
                <Route path="timeline" element={<TimelinePage />} />
                <Route path="targets" element={<TargetsPage />} />
                <Route path="calendar" element={<CalendarPage />} />
                <Route path="requests" element={<RequestsPage />} />
                <Route path="leaderboard" element={<LeaderboardPage />} />
                <Route path="qotd" element={<QOTDPage />} />
                <Route path="notifications" element={<NotificationsPage />} />
                <Route path="profile" element={<ProfilePage />} />
              </Route>
            </Route>

            {/* Administrator Console (/admin) */}
            <Route element={<RequireAdmin />}>
              <Route path="/admin" element={<AdminLayout />}>
                <Route index element={<AdminOverviewPage />} />
                <Route path="students" element={<AdminStudentsPage />} />
                <Route path="classes" element={<AdminClassesPage />} />
                <Route path="subjects" element={<AdminSubjectsPage />} />
                <Route path="courses" element={<Navigate to="/admin" replace />} />
                <Route path="lectures" element={<AdminLecturesPage />} />
                <Route path="assignments" element={<AdminAssignmentsPage />} />
                <Route path="questions" element={<AdminQuestionsPage />} />
                <Route path="quizzes" element={<AdminQuizzesPage />} />
                <Route path="contests" element={<AdminContestsPage />} />
                <Route path="mock-interviews" element={<AdminMockInterviewsPage />} />
                <Route path="scorecards" element={<AdminScorecardsPage />} />
                <Route path="attendance" element={<AdminAttendancePage />} />
                <Route path="calendar" element={<AdminCalendarPage />} />
                <Route path="announcements" element={<AdminAnnouncementsPage />} />
                <Route path="requests" element={<AdminRequestsPage />} />
                <Route path="notifications" element={<AdminAnnouncementsPage />} />
                <Route path="leaderboard" element={<LeaderboardPage />} />
                <Route path="access" element={<AdminAccessPage />} />
                <Route path="settings" element={<AdminSettingsPage />} />
              </Route>
            </Route>

            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </BrowserRouter>
      </AuthProvider>
    </ToastProvider>
  );
}
