import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Calendar,
  GraduationCap,
  Lock,
  Megaphone,
  Users,
} from 'lucide-react';
import api from '../services/api';
import { useAuth } from '../context/AuthContext';
import PublicNavbar from '../components/layout/PublicNavbar';
import { LoadingSpinner, StatusBadge } from '../components/ui/StatusBadge';

export default function ClassDetailPage() {
  const { idOrSlug } = useParams();
  const { user } = useAuth();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    setLoading(true);
    api
      .get(`/public/classes/${idOrSlug}`)
      .then((res) => setData(res.data))
      .catch((err) => setError(err.friendlyMessage || 'Class not found.'))
      .finally(() => setLoading(false));
  }, [idOrSlug]);

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-50">
        <PublicNavbar />
        <LoadingSpinner label="Loading class details..." />
      </div>
    );
  }

  if (error || !data?.classInfo) {
    return (
      <div className="min-h-screen bg-slate-50">
        <PublicNavbar />
        <div className="max-w-3xl mx-auto px-4 py-16 text-center">
          <h1 className="text-2xl font-bold text-slate-900">Class Not Found</h1>
          <p className="text-slate-600 mt-2">{error}</p>
          <Link to="/" className="mt-6 inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#3F22D3] text-white text-sm font-semibold">
            <ArrowLeft className="w-4 h-4" /> Back to Home
          </Link>
        </div>
      </div>
    );
  }

  const { classInfo, subjects, courses, announcements } = data;
  const isEnrolledInThisClass = user?.classId?._id === classInfo._id || user?.classId === classInfo._id;

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      <PublicNavbar />

      <div className="bg-[#0D0F14] text-white border-b border-slate-800">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
          <Link to="/" className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-400 hover:text-white mb-5">
            <ArrowLeft className="w-3.5 h-3.5" /> Back to All Classes (1–12)
          </Link>

          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
            <div className="space-y-3 max-w-2xl">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/10 text-xs font-semibold text-indigo-300">
                <GraduationCap className="w-3.5 h-3.5" />
                {classInfo.levelBadge}
              </div>
              <h1 className="font-display text-3xl sm:text-4xl font-extrabold">
                {classInfo.name} — Vashisth Academy
              </h1>
              <p className="text-slate-300 text-sm sm:text-base leading-relaxed">
                {classInfo.description}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3 shrink-0">
              {user ? (
                <Link
                  to={user.role === 'admin' ? '/admin' : '/student'}
                  className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-[#3F22D3] hover:bg-[#331BB3] text-white font-semibold text-sm transition-colors"
                >
                  <span>{isEnrolledInThisClass ? 'Open My Class Portal' : 'Go to My Dashboard'}</span>
                  <ArrowRight className="w-4 h-4" />
                </Link>
              ) : (
                <>
                  <Link
                    to={`/register?classId=${classInfo._id}`}
                    className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-[#3F22D3] hover:bg-[#331BB3] text-white font-semibold text-sm transition-colors"
                  >
                    <span>Enroll in {classInfo.name}</span>
                    <ArrowRight className="w-4 h-4" />
                  </Link>
                  <Link
                    to="/login"
                    className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-white/10 hover:bg-white/20 text-white font-semibold text-sm transition-colors"
                  >
                    <span>Student Login</span>
                  </Link>
                </>
              )}
            </div>
          </div>
        </div>
      </div>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 w-full space-y-10">
        {/* Protected notice for unauthorized visitors */}
        {!user && (
          <div className="rounded-2xl bg-amber-50 border border-amber-200 px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-3">
              <Lock className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
              <div>
                <p className="text-sm font-semibold text-amber-950">
                  Restricted Course Lectures, Assignments, Quizzes & Scorecards
                </p>
                <p className="text-xs text-amber-800 mt-0.5">
                  Sign in or register as a {classInfo.name} student to unlock video lectures, graded submissions, and live contests.
                </p>
              </div>
            </div>
            <Link
              to={`/register?classId=${classInfo._id}`}
              className="shrink-0 px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold"
            >
              Register for {classInfo.name}
            </Link>
          </div>
        )}

        {/* Subjects */}
        <section>
          <h2 className="font-display text-2xl font-bold text-slate-900 mb-4 flex items-center gap-2">
            <BookOpen className="w-5 h-5 text-[#3F22D3]" />
            Subjects ({subjects.length})
          </h2>
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {subjects.map((subj) => (
              <div key={subj._id} className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className="px-2.5 py-1 rounded-lg text-xs font-bold text-white"
                      style={{ backgroundColor: subj.color || '#3F22D3' }}
                    >
                      {subj.code}
                    </span>
                    <span className="text-xs font-medium text-slate-500">{subj.credits} Credits</span>
                  </div>
                  <h3 className="mt-3 text-lg font-bold text-slate-900">{subj.name}</h3>
                  <p className="mt-1.5 text-sm text-slate-600">{subj.description}</p>
                </div>
                <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
                  <span>Faculty: <strong className="text-slate-800">{subj.teacherName}</strong></span>
                  {isEnrolledInThisClass && (
                    <Link to={`/student/subjects/${subj._id}`} className="text-[#3F22D3] font-semibold hover:underline">
                      Open Subject →
                    </Link>
                  )}
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Published Courses */}
        <section>
          <h2 className="font-display text-2xl font-bold text-slate-900 mb-4 flex items-center gap-2">
            <Calendar className="w-5 h-5 text-[#F73918]" />
            Available Courses ({courses.length})
          </h2>
          {courses.length === 0 ? (
            <div className="bg-white rounded-2xl border border-slate-200 p-6 text-sm text-slate-600">
              Curriculum modules for {classInfo.name} are managed by Vashisth Academy faculty upon enrollment.
            </div>
          ) : (
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
              {courses.map((course) => (
                <div key={course._id} className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-xs">
                  <div className="h-24 bg-gradient-to-br from-indigo-50 to-slate-100 flex items-center justify-center">
                    <span className="font-display text-xl font-extrabold text-[#3F22D3]">
                      {course.subjectId?.code || course.code}
                    </span>
                  </div>
                  <div className="p-5">
                    <h3 className="font-bold text-slate-900">{course.title}</h3>
                    <p className="text-xs text-slate-500 mt-1">Instructor: {course.instructorName}</p>
                    <p className="text-sm text-slate-600 mt-2 line-clamp-2">{course.description}</p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Faculty & Announcements */}
        <div className="grid lg:grid-cols-2 gap-6">
          <section className="bg-white rounded-2xl border border-slate-200 p-6">
            <h2 className="font-display text-xl font-bold text-slate-900 mb-4 flex items-center gap-2">
              <Users className="w-5 h-5 text-[#3F22D3]" />
              Class Faculty Mentors
            </h2>
            <div className="space-y-3">
              {(classInfo.faculty || []).map((f, idx) => (
                <div key={idx} className="flex items-center gap-3 p-3 rounded-xl bg-slate-50 border border-slate-100">
                  <div className="w-10 h-10 rounded-full bg-[#3F22D3] text-white font-bold flex items-center justify-center text-sm">
                    {f.name.split(' ').map((n) => n[0]).join('').slice(0, 2)}
                  </div>
                  <div>
                    <p className="text-sm font-bold text-slate-900">{f.name}</p>
                    <p className="text-xs text-slate-600">
                      {f.subject} {f.qualification ? `• ${f.qualification}` : ''}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </section>

          <section className="bg-white rounded-2xl border border-slate-200 p-6">
            <h2 className="font-display text-xl font-bold text-slate-900 mb-4 flex items-center gap-2">
              <Megaphone className="w-5 h-5 text-[#F73918]" />
              Class Announcements
            </h2>
            {announcements.length === 0 ? (
              <p className="text-sm text-slate-500">No public announcements right now.</p>
            ) : (
              <div className="space-y-3">
                {announcements.map((a) => (
                  <div key={a._id} className="p-3.5 rounded-xl bg-slate-50 border border-slate-100">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-sm font-bold text-slate-900">{a.title}</p>
                      <StatusBadge status={a.priority === 'important' ? 'Under Review' : 'Published'} />
                    </div>
                    <p className="text-xs text-slate-600 mt-1">{a.message}</p>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      </main>
    </div>
  );
}
