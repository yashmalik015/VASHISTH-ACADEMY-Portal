import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Calendar as CalendarIcon,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  Clock,
  FileText,
  HelpCircle,
  Play,
  PlayCircle,
  Trophy,
  Zap,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import api from '../services/api';
import { useAuth } from '../context/AuthContext';
import { LoadingSpinner } from '../components/ui/StatusBadge';

function formatCountdown(expiresAt) {
  const diff = Math.max(0, new Date(expiresAt) - Date.now());
  const h = Math.floor(diff / 3600000);
  const m = Math.floor((diff % 3600000) / 60000);
  const s = Math.floor((diff % 60000) / 1000);
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export default function StudentDashboard() {
  const { user, refreshMe } = useAuth();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [countdown, setCountdown] = useState('06:28:04');

  const latestScrollRef = useRef(null);
  const deadlineScrollRef = useRef(null);

  useEffect(() => {
    const loadDashboard = (silent = false) => {
      api
        .get('/students/dashboard')
        .then((res) => {
          setData(res.data);
          refreshMe?.();
        })
        .catch(() => {})
        .finally(() => {
          if (!silent) setLoading(false);
        });
    };
    loadDashboard(false);

    const onRefresh = () => loadDashboard(true);
    const onVisible = () => {
      if (document.visibilityState === 'visible') loadDashboard(true);
    };
    window.addEventListener('portal:refresh', onRefresh);
    window.addEventListener('focus', onRefresh);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      window.removeEventListener('portal:refresh', onRefresh);
      window.removeEventListener('focus', onRefresh);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [refreshMe]);

  useEffect(() => {
    if (!data?.qotd?.expiresAt) return;
    setCountdown(formatCountdown(data.qotd.expiresAt));
    const t = setInterval(() => setCountdown(formatCountdown(data.qotd.expiresAt)), 1000);
    return () => clearInterval(t);
  }, [data?.qotd?.expiresAt]);

  const scrollRow = (ref, dir) => {
    if (!ref.current) return;
    ref.current.scrollBy({ left: dir * 300, behavior: 'smooth' });
  };

  if (loading) return <LoadingSpinner label="Loading your learning cockpit..." />;

  const stats = data?.stats || {};
  const latestReleased = (data?.latestReleased || []).filter(
    (item) => item.itemType === 'assignment' || item.itemType === 'quiz'
  );
  const upcomingDeadlines = data?.upcomingDeadlines || [];
  const recentLectures = data?.recentLectures || [];
  const charts = data?.charts || {};
  const events = data?.events || [];
  const qotd = data?.qotd || null;

  const lecturePct = stats.totalLectures ? Math.round((stats.completedLectures / stats.totalLectures) * 100) : 0;
  const assignPct = stats.totalAssignments ? Math.round((stats.completedAssignments / stats.totalAssignments) * 100) : 0;
  const contestPct = stats.totalContests ? Math.round((stats.contestParticipation / stats.totalContests) * 100) : 0;

  const todayEventsCount = events.filter(
    (e) => new Date(e.startTime).toDateString() === new Date().toDateString()
  ).length;

  // Group events by date for the right calendar timeline
  const groupedEvents = events.reduce((acc, ev) => {
    const dt = new Date(ev.startTime);
    const key = dt.toDateString();
    if (!acc[key]) acc[key] = { date: dt, items: [] };
    acc[key].items.push(ev);
    return acc;
  }, {});

  return (
    <div className="flex flex-col xl:flex-row min-h-[calc(100dvh-3.5rem)] bg-white">
      {/* Center Main Feed */}
      <div className="flex-1 min-w-0 px-5 sm:px-8 py-6 space-y-8">
        {/* Compact Welcome Header */}
        <div className="flex flex-wrap items-center justify-between gap-4 pb-5 border-b border-slate-100">
          <div>
            <h1 className="font-display text-xl font-bold text-slate-900">
              Welcome back, {user?.fullName}!
            </h1>
            <p className="text-xs text-slate-500 mt-0.5">
              {user?.classId?.name || 'Class 12'} • Overall Curriculum Progress:{' '}
              <strong className="text-[#2563EB]">{stats.overallProgress || 0}%</strong>
            </p>
          </div>
          <div className="flex items-center gap-3 text-xs">
            <div className="px-3 py-1.5 rounded-lg bg-slate-50 border border-slate-200 font-semibold text-slate-700">
              Completed Lectures: <strong className="text-slate-900">{stats.completedLectures || 0}/{stats.totalLectures || 0}</strong>
            </div>
            <div className="px-3 py-1.5 rounded-lg bg-slate-50 border border-slate-200 font-semibold text-slate-700">
              Pending Assignments: <strong className="text-[#F73918]">{stats.pendingAssignments || 0}</strong>
            </div>
          </div>
        </div>

        {/* 1. Latest Released (Exact horizontal card row with Backlog Zone card) */}
        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="w-7 h-7 rounded-lg bg-slate-100 text-slate-600 flex items-center justify-center">
                <Clock className="w-4 h-4" />
              </div>
              <div>
                <h2 className="text-sm font-bold text-slate-900">Latest Released</h2>
                <p className="text-xs text-slate-500">All your tasks released recently</p>
              </div>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => scrollRow(latestScrollRef, -1)}
                aria-label="Scroll latest released left"
                className="w-7 h-7 rounded-lg border border-slate-200 flex items-center justify-center text-slate-500 hover:bg-slate-50"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => scrollRow(latestScrollRef, 1)}
                aria-label="Scroll latest released right"
                className="w-7 h-7 rounded-lg border border-slate-200 flex items-center justify-center text-slate-500 hover:bg-slate-50"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div ref={latestScrollRef} className="flex gap-4 overflow-x-auto pb-2 no-scrollbar">
            {/* Backlog Zone Card (only shown when student actually has pending assignments) */}
            {(stats.pendingAssignments || 0) > 0 && (
              <div className="w-[240px] shrink-0 rounded-2xl p-4 bg-gradient-to-b from-[#FFEDD5] to-[#FED7AA]/70 border border-orange-200/80 flex flex-col justify-between text-center">
                <span className="self-center px-2.5 py-0.5 rounded-full bg-white text-[10px] font-bold text-slate-700 shadow-2xs">
                  Backlog zone
                </span>
                <div className="my-3">
                  <div className="w-11 h-11 rounded-full bg-gradient-to-tr from-amber-400 to-orange-500 mx-auto flex items-center justify-center text-white shadow-md">
                    <Zap className="w-5 h-5 fill-current" />
                  </div>
                  <p className="mt-2.5 text-xs font-extrabold text-[#C2410C] uppercase tracking-wide">
                    Time to lock in!
                  </p>
                  <p className="text-[11px] text-slate-700 mt-1 leading-snug">
                    You have {stats.pendingAssignments} pending assignment{stats.pendingAssignments === 1 ? '' : 's'}. Let’s start!
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <div className="flex-1 h-1.5 rounded-full bg-white/80 overflow-hidden">
                    <div
                      className="h-full bg-[#EA580C] rounded-full"
                      style={{
                        width: `${stats.totalAssignments ? Math.round(((stats.completedAssignments || 0) / stats.totalAssignments) * 100) : 0}%`,
                      }}
                    />
                  </div>
                  <span className="text-[11px] font-bold text-slate-700">
                    {stats.completedAssignments || 0}/{stats.totalAssignments || 0}
                  </span>
                </div>
              </div>
            )}

            {latestReleased.length === 0 ? (
              <div className="flex-1 rounded-2xl border border-dashed border-slate-200 p-6 flex items-center justify-center text-xs text-slate-500">
                No quizzes or assignments released yet.
              </div>
            ) : (
              latestReleased.map((item) => (
              <div
                key={`${item.itemType}-${item.id}`}
                className={`w-[255px] shrink-0 rounded-2xl border p-4 flex flex-col justify-between transition-colors ${
                  item.solved
                    ? 'bg-[#ECFDF5] border-emerald-200/80'
                    : 'bg-white border-slate-200 hover:border-slate-300'
                }`}
              >
                <div>
                  <div className="pb-2.5 mb-2.5 border-b border-slate-100 flex items-center justify-between">
                    <span className="text-[11px] font-semibold text-slate-700 truncate">{item.subjectName}</span>
                  </div>
                  <div className="flex items-center gap-1.5 text-[11px] text-slate-500 mb-1.5">
                    <FileText className={`w-3.5 h-3.5 ${item.badge === 'Post Class' ? 'text-amber-500' : 'text-emerald-600'}`} />
                    <span className="font-medium">{item.badge}</span>
                  </div>
                  <h3 className="text-sm font-bold text-slate-900 line-clamp-2 leading-snug">{item.title}</h3>
                  <p className="text-[11px] text-slate-500 mt-2">
                    {item.deadline
                      ? `Deadline is ${new Date(item.deadline).toLocaleDateString()} ${new Date(item.deadline).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`
                      : `Released ${new Date(item.releaseDate).toLocaleDateString()}`}
                  </p>
                  <p className="mt-2 inline-flex items-center gap-1 text-xs font-bold text-slate-800">
                    <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 text-[10px]">
                      {item.xpMultiplier || 2}x
                    </span>
                    <Zap className="w-3.5 h-3.5 text-[#F59E0B] fill-current" />
                    <span>{item.xpEarned}/{item.xpReward}</span>
                  </p>
                </div>

                <div className="mt-4 flex items-center justify-between">
                  <span className={`text-xs font-semibold ${item.solved ? 'text-emerald-700' : 'text-slate-500'}`}>
                    {item.solved ? '1/1 Solved' : '0/1 Solved'}
                  </span>
                  <Link
                    to={item.link}
                    className="px-5 py-1.5 rounded-lg bg-[#0D0F14] hover:bg-[#3F22D3] text-white text-xs font-bold transition-colors"
                  >
                    {item.solved ? 'Review' : item.itemType === 'lecture' ? 'Watch' : 'Solve'}
                  </Link>
                </div>
              </div>
            ))
            )}
          </div>
        </section>

        {/* 2. Upcoming Deadlines (Rose tinted cards with red 'due in X days' badge) */}
        <section className="pt-6 border-t border-slate-100 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="w-7 h-7 rounded-lg bg-slate-100 text-slate-600 flex items-center justify-center">
                <Clock className="w-4 h-4" />
              </div>
              <div>
                <h2 className="text-sm font-bold text-slate-900">Upcoming Deadlines</h2>
                <p className="text-xs text-slate-500">Tasks that are due</p>
              </div>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => scrollRow(deadlineScrollRef, -1)}
                aria-label="Scroll deadlines left"
                className="w-7 h-7 rounded-lg border border-slate-200 flex items-center justify-center text-slate-500 hover:bg-slate-50"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => scrollRow(deadlineScrollRef, 1)}
                aria-label="Scroll deadlines right"
                className="w-7 h-7 rounded-lg border border-slate-200 flex items-center justify-center text-slate-500 hover:bg-slate-50"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>

          {upcomingDeadlines.length === 0 ? (
            <p className="text-xs text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-xl px-4 py-3 font-medium">
              All upcoming deadlines are cleared!
            </p>
          ) : (
            <div ref={deadlineScrollRef} className="flex gap-4 overflow-x-auto pb-2 no-scrollbar">
              {upcomingDeadlines.map((d) => {
                const daysLeft = Math.max(0, Math.ceil((new Date(d.deadline) - new Date()) / 86400000));
                return (
                  <div
                    key={`${d.itemType}-${d.id}`}
                    className="w-[265px] shrink-0 rounded-2xl bg-[#FFF5F5] border border-rose-200/70 p-4 flex flex-col justify-between"
                  >
                    <div>
                      <div className="pb-2.5 mb-2.5 border-b border-rose-200/50 flex items-center justify-between gap-2">
                        <span className="text-[11px] font-semibold text-slate-700 truncate">{d.subjectName}</span>
                        <span className="px-2 py-0.5 rounded-md bg-[#E11D48] text-white text-[10px] font-bold shrink-0">
                          {daysLeft === 0 ? 'due today' : `due in ${daysLeft} days`}
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5 text-[11px] text-slate-500 mb-1.5">
                        <FileText className="w-3.5 h-3.5 text-amber-600" />
                        <span className="font-medium">{d.badge}</span>
                      </div>
                      <h3 className="text-sm font-bold text-slate-900 line-clamp-2">{d.title}</h3>
                      <p className="text-[11px] text-slate-500 mt-2">
                        Deadline is {new Date(d.deadline).toLocaleDateString()} {new Date(d.deadline).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                      </p>
                      <p className="mt-2 inline-flex items-center gap-1 text-xs font-bold text-slate-800">
                        <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 text-[10px]">
                          {d.xpMultiplier || 2}x
                        </span>
                        <Zap className="w-3.5 h-3.5 text-[#F59E0B] fill-current" />
                        <span>0/{d.xpReward}</span>
                      </p>
                    </div>

                    <div className="mt-4 flex items-center justify-between">
                      <span className="text-xs font-semibold text-slate-600">0/1 Solved</span>
                      <Link
                        to={d.link}
                        className="px-5 py-1.5 rounded-lg bg-[#0D0F14] hover:bg-[#3F22D3] text-white text-xs font-bold transition-colors"
                      >
                        Solve
                      </Link>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* 3. Your performance (Exact match to screenshot) */}
        <section className="pt-6 border-t border-slate-100 space-y-4">
          <h2 className="text-sm font-bold text-slate-900">Your performance</h2>

          {stats.pendingAssignments > 0 && (
            <div className="rounded-lg bg-[#FFF7ED] border border-orange-200/70 px-4 py-2.5 flex items-center justify-between gap-3">
              <p className="text-xs font-medium text-[#EA580C]">
                {stats.pendingAssignments} pending assignment(s), solve them to boost your academic score.
              </p>
              <Link
                to="/student/assignments"
                className="text-[11px] font-bold uppercase tracking-wide text-[#EA580C] hover:underline shrink-0"
              >
                MY ASSIGNMENTS
              </Link>
            </div>
          )}

          <div className="grid sm:grid-cols-2 gap-3.5">
            <Link
              to="/student/lectures"
              className="flex items-center justify-between p-4 rounded-xl border border-slate-200/90 bg-white hover:border-slate-300 transition-colors"
            >
              <div className="flex items-center gap-3.5">
                <div className="w-9 h-9 rounded-lg bg-slate-100 flex items-center justify-center text-slate-600">
                  <PlayCircle className="w-4 h-4" />
                </div>
                <div>
                  <p className="text-xs text-slate-500">Lecture</p>
                  <p className="text-sm font-extrabold text-slate-900 mt-0.5">
                    {lecturePct}% <span className="text-xs font-normal text-slate-500">({stats.completedLectures || 0}/{stats.totalLectures || 0})</span>
                  </p>
                </div>
              </div>
              <ChevronRight className="w-4 h-4 text-slate-400" />
            </Link>

            <Link
              to="/student/assignments"
              className="flex items-center justify-between p-4 rounded-xl border border-slate-200/90 bg-white hover:border-slate-300 transition-colors"
            >
              <div className="flex items-center gap-3.5">
                <div className="w-9 h-9 rounded-lg bg-slate-100 flex items-center justify-center text-slate-600">
                  <ClipboardList className="w-4 h-4" />
                </div>
                <div>
                  <p className="text-xs text-slate-500">My Assignments</p>
                  <p className="text-sm font-extrabold text-slate-900 mt-0.5">
                    {assignPct}% <span className="text-xs font-normal text-slate-500">({stats.completedAssignments || 0}/{stats.totalAssignments || 0})</span>
                  </p>
                </div>
              </div>
              <ChevronRight className="w-4 h-4 text-slate-400" />
            </Link>

            <Link
              to="/student/contests"
              className="flex items-center justify-between p-4 rounded-xl border border-slate-200/90 bg-white hover:border-slate-300 transition-colors"
            >
              <div className="flex items-center gap-3.5">
                <div className="w-9 h-9 rounded-lg bg-slate-100 flex items-center justify-center text-slate-600">
                  <Trophy className="w-4 h-4" />
                </div>
                <div>
                  <p className="text-xs text-slate-500">Contests</p>
                  <p className="text-sm font-extrabold text-slate-900 mt-0.5">
                    {contestPct}% <span className="text-xs font-normal text-slate-500">({stats.contestParticipation || 0}/{stats.totalContests || 0})</span>
                  </p>
                </div>
              </div>
              <ChevronRight className="w-4 h-4 text-slate-400" />
            </Link>

            <Link
              to="/student/quizzes"
              className="flex items-center justify-between p-4 rounded-xl border border-slate-200/90 bg-white hover:border-slate-300 transition-colors"
            >
              <div className="flex items-center gap-3.5">
                <div className="w-9 h-9 rounded-lg bg-slate-100 flex items-center justify-center text-slate-600">
                  <HelpCircle className="w-4 h-4" />
                </div>
                <div>
                  <p className="text-xs text-slate-500">Quizzes</p>
                  <p className="text-sm font-extrabold text-slate-900 mt-0.5">
                    {stats.quizPerformance || 0}% <span className="text-xs font-normal text-slate-500">({stats.quizzesAttempted || 0}/{stats.totalQuizzes || 0})</span>
                  </p>
                </div>
              </div>
              <ChevronRight className="w-4 h-4 text-slate-400" />
            </Link>
          </div>
        </section>

        {/* 4. Your lectures (Exact blue gradient thumbnails from screenshot) */}
        <section className="pt-6 border-t border-slate-100 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-sm font-bold text-slate-900">Your lectures</h2>
              <p className="text-xs text-slate-500">Review lecture sessions and study notes across your subjects</p>
            </div>
            <Link to="/student/lectures" className="text-xs font-bold text-[#2563EB] hover:underline">
              VIEW ALL
            </Link>
          </div>

          {recentLectures.length === 0 ? (
            <p className="text-xs text-slate-500 border border-dashed border-slate-200 rounded-xl p-5 text-center">
              No lecture sessions published yet.
            </p>
          ) : (
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {recentLectures.map((lec) => (
              <Link key={lec._id} to={`/student/lectures/${lec._id}`} className="group block">
                <div className="relative h-28 rounded-xl overflow-hidden bg-gradient-to-br from-[#0284C7] via-[#0369A1] to-[#0B172A] p-2.5 flex flex-col justify-between shadow-xs group-hover:shadow-md transition-all">
                  <span className="self-start px-2 py-0.5 rounded bg-black/55 text-white text-[10px] font-bold">
                    {lec.subjectName}
                  </span>
                  <div className="flex items-center justify-between">
                    <span className="w-6 h-6 rounded-full bg-white/20 text-white flex items-center justify-center group-hover:bg-white group-hover:text-slate-900 transition-colors">
                      <Play className="w-3 h-3 fill-current ml-0.5" />
                    </span>
                    <span className="px-2 py-0.5 rounded bg-black/60 text-white text-[10px] font-semibold tabular-nums">
                      {lec.durationLabel}
                    </span>
                  </div>
                </div>
                <h3 className="mt-2 text-xs font-bold text-slate-900 line-clamp-1 group-hover:text-[#2563EB]">
                  {lec.title}
                </h3>
                <p className="mt-1 inline-flex items-center gap-1 text-[11px] font-bold text-slate-700">
                  <span className="px-1 py-0.2 rounded bg-amber-100 text-amber-800 text-[10px]">
                    {lec.xpMultiplier || 2}x
                  </span>
                  <Zap className="w-3 h-3 text-[#F59E0B] fill-current" />
                  <span>{lec.progress?.xpAwarded || 0}/{lec.xpReward}</span>
                </p>
                <p className="text-[11px] text-slate-400 mt-0.5">
                  {new Date(lec.releaseDate).toLocaleDateString(undefined, {
                    month: 'long',
                    day: 'numeric',
                    year: 'numeric',
                  })}
                </p>
              </Link>
            ))}
          </div>
          )}
        </section>

        {/* 5. Learning Progress Charts */}
        <section className="pt-6 border-t border-slate-100 grid md:grid-cols-2 gap-5">
          <div className="rounded-xl border border-slate-200 p-4">
            <h3 className="text-xs font-bold text-slate-900 mb-3">Weekly Learning Activity (XP)</h3>
            <div className="h-48">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={charts.weeklyActivity || []}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#F1F5F9" />
                  <XAxis dataKey="day" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Area type="monotone" dataKey="xp" stroke="#2563EB" fill="#EFF6FF" strokeWidth={2} />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 p-4">
            <h3 className="text-xs font-bold text-slate-900 mb-3">Subject-wise Performance (%)</h3>
            <div className="h-48">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={charts.subjectPerformance || []}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#F1F5F9" />
                  <XAxis dataKey="subject" tick={{ fontSize: 11 }} />
                  <YAxis domain={[0, 100]} tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Bar dataKey="lectures" name="Lectures %" fill="#2563EB" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="assignments" name="Assignments %" fill="#F73918" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </section>
      </div>

      {/* Right Sidebar Column (Exact match to screenshot: Live QOTD + Calendar) */}
      <aside className="xl:w-[290px] shrink-0 border-t xl:border-t-0 xl:border-l border-slate-200/80 bg-white p-4 space-y-6">
        {qotd && (
          <div className="rounded-2xl bg-gradient-to-b from-[#EFF6FF] via-[#F8FAFC] to-white border border-slate-200/90 p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="px-2 py-0.5 rounded bg-[#E11D48] text-white text-[10px] font-extrabold uppercase">
                Live
              </span>
              <span className="px-2.5 py-0.5 rounded-full bg-[#2563EB] text-white text-[10px] font-bold tabular-nums">
                • ENDS IN {countdown}
              </span>
            </div>

            <div>
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Question of the Day</p>
              <h3 className="text-sm font-bold text-slate-900 mt-0.5">{qotd.title}</h3>
            </div>

            <div className="flex items-center gap-2">
              <div className="flex -space-x-1.5">
                {['AS', 'AV', 'RK'].map((init, i) => (
                  <span
                    key={init}
                    className={`w-6 h-6 rounded-full text-[9px] font-bold text-white flex items-center justify-center ring-2 ring-white ${
                      i === 0 ? 'bg-teal-600' : i === 1 ? 'bg-blue-600' : 'bg-emerald-600'
                    }`}
                  >
                    {init}
                  </span>
                ))}
              </div>
              <span className="text-[11px] text-slate-600 font-medium">
                {Math.max(11, qotd.attemptCount)} people have attempted
              </span>
            </div>

            <Link
              to="/student/qotd"
              className="block w-full text-center py-2.5 rounded-xl bg-[#0D0F14] hover:bg-[#3F22D3] text-white text-xs font-bold transition-colors"
            >
              {qotd.attempted ? 'View Explanation →' : 'Solve Now →'}
            </Link>
          </div>
        )}

        {/* Calendar Widget */}
        <div className="space-y-3.5">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-sm font-bold text-slate-900">Calendar</h3>
              <p className="text-[11px] text-slate-500">Your schedule for the next days</p>
            </div>
            <Link
              to="/student/calendar"
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              View <CalendarIcon className="w-3.5 h-3.5" />
            </Link>
          </div>

          <div className="rounded-xl bg-gradient-to-r from-[#F59E0B] via-[#EC4899] to-[#F43F5E] text-white px-3.5 py-2.5 text-xs font-bold shadow-xs">
            You have {todayEventsCount || events.length} {todayEventsCount === 1 ? 'event' : 'events'} upcoming
          </div>

          <div className="space-y-4">
            {Object.values(groupedEvents).slice(0, 4).map((group) => (
              <div key={group.date.toDateString()} className="flex gap-3">
                <div className="w-9 shrink-0 pt-0.5">
                  <p className="text-sm font-extrabold text-[#2563EB] leading-none">{group.date.getDate()}</p>
                  <p className="text-[10px] font-bold uppercase text-slate-400 mt-0.5">
                    {group.date.toLocaleDateString(undefined, { weekday: 'short' })}
                  </p>
                </div>
                <div className="flex-1 space-y-2.5 border-l border-slate-100 pl-3">
                  {group.items.map((ev) => (
                    <div key={ev._id}>
                      <p className="text-[11px] font-bold text-slate-700 truncate">{ev.subjectId?.name || ev.type}</p>
                      <p className="text-xs font-semibold text-slate-900 truncate">{ev.title}</p>
                      <p className="text-[11px] text-slate-400">
                        {new Date(ev.startTime).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} -{' '}
                        {new Date(ev.endTime).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      </aside>
    </div>
  );
}
