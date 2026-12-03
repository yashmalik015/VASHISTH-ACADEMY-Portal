import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  BookOpen,
  ClipboardList,
  GraduationCap,
  HelpCircle,
  MessageSquarePlus,
  PlayCircle,
  Trophy,
  Users,
  Zap,
} from 'lucide-react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import api from '../services/api';
import StatCard from '../components/ui/StatCard';
import { LoadingSpinner } from '../components/ui/StatusBadge';

export default function AdminOverviewPage() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api
      .get('/admin/dashboard')
      .then((res) => setData(res.data))
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <LoadingSpinner label="Loading academy analytics..." />;

  const stats = data?.stats || {};
  const classDistribution = data?.classDistribution || [];
  const recentActivity = data?.recentActivity || [];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-extrabold text-slate-900">Academy Overview</h1>
          <p className="text-sm text-slate-500">Real-time platform metrics across Vashisth Academy (Classes 1–12).</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link to="/admin/classes" className="px-3.5 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-800 text-xs font-bold">
            + Create Class
          </Link>
          <Link to="/admin/assignments" className="px-3.5 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-800 text-xs font-bold">
            + Create Assignment
          </Link>
          <Link to="/admin/quizzes" className="px-3.5 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-800 text-xs font-bold">
            + Create Quiz
          </Link>
          <Link to="/admin/contests" className="px-3.5 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-800 text-xs font-bold">
            + Create Contest
          </Link>
          <Link to="/admin/attendance" className="px-3.5 py-2 rounded-xl bg-slate-900 text-white text-xs font-bold">
            Mark Attendance
          </Link>
          <Link to="/admin/scorecards" className="px-3.5 py-2 rounded-xl bg-[#3F22D3] text-white text-xs font-bold">
            Contest & Scorecard Marks
          </Link>
        </div>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <StatCard icon={Users} label="Total Students" value={stats.totalStudents || 0} sublabel={`${stats.activeStudents || 0} active`} accent="indigo" />
        <StatCard icon={GraduationCap} label="Classes" value={stats.totalClasses || 0} sublabel="Classes 1 to 12" accent="gold" />
        <StatCard icon={BookOpen} label="Subjects" value={stats.totalSubjects || 0} sublabel="Active curriculum" accent="sky" />
        <StatCard icon={PlayCircle} label="Total Lectures" value={stats.totalLectures || 0} sublabel="Video sessions" accent="indigo" />
        <StatCard icon={ClipboardList} label="Pending Reviews" value={stats.pendingSubmissions || 0} sublabel={`Out of ${stats.totalAssignments || 0} assignments`} accent="flame" />
        <StatCard icon={HelpCircle} label="Active Quizzes" value={stats.activeQuizzes || 0} sublabel={`Avg score ${stats.averageQuizPercentage || 0}%`} accent="emerald" />
        <StatCard icon={Trophy} label="Active Contests" value={stats.upcomingContests || 0} sublabel="Live & upcoming" accent="gold" />
        <StatCard icon={MessageSquarePlus} label="Open Requests" value={stats.openRequests || 0} sublabel="Student support queue" accent="rose" />
      </div>

      <div className="grid lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 p-6">
          <h2 className="font-display text-base font-bold text-slate-900 mb-4">Student Distribution (Classes 1–12)</h2>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={classDistribution}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="className" tick={{ fontSize: 11 }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                <Tooltip />
                <Bar dataKey="students" name="Students" fill="#3F22D3" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
          <h2 className="font-display text-base font-bold text-slate-900 flex items-center gap-2">
            <Zap className="w-4 h-4 text-[#E5A413]" /> Recent Student Activity
          </h2>
          <div className="space-y-3 max-h-64 overflow-y-auto">
            {recentActivity.length === 0 ? (
              <p className="text-xs text-slate-500">No recent XP activity logged yet.</p>
            ) : (
              recentActivity.map((act) => (
                <div key={act._id} className="flex items-start justify-between gap-2 pb-2.5 border-b border-slate-100 last:border-0">
                  <div>
                    <p className="text-xs font-bold text-slate-900">
                      {act.studentId?.fullName || 'Student'} <span className="text-slate-400 font-normal">({act.studentId?.studentId})</span>
                    </p>
                    <p className="text-xs text-slate-600">{act.description}</p>
                  </div>
                  <span className="text-xs font-bold text-amber-700 shrink-0">+{act.amount} XP</span>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
