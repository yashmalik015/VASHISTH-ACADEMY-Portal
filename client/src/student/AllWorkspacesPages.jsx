import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Bookmark, CheckCircle2, ChevronLeft, Zap } from 'lucide-react';
import api from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import ProgressRing from '../components/ui/ProgressRing';
import SearchFilterBar from '../components/ui/SearchFilterBar';
import { EmptyState, LoadingSpinner, StatusBadge } from '../components/ui/StatusBadge';

export function AllAssignmentsPage() {
  const { user } = useAuth();
  const toast = useToast();
  const [assignments, setAssignments] = useState([]);
  const [loading, setLoading] = useState(true);

  const [search, setSearch] = useState('');
  const [subjectFilter, setSubjectFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [difficultyFilter, setDifficultyFilter] = useState('all');

  useEffect(() => {
    api
      .get('/students/assignments')
      .then((res) => setAssignments(res.data.assignments || []))
      .catch((err) => toast.error(err.friendlyMessage))
      .finally(() => setLoading(false));
  }, []);

  const toggleBookmark = async (id) => {
    const res = await api.post('/students/bookmarks/toggle', { itemType: 'assignment', itemId: id });
    setAssignments((prev) => prev.map((a) => (a._id === id ? { ...a, bookmarked: res.data.bookmarked } : a)));
  };

  const filtered = useMemo(() => {
    return assignments.filter((a) => {
      if (search && !a.title.toLowerCase().includes(search.toLowerCase())) return false;
      if (subjectFilter !== 'all' && a.subjectId?._id !== subjectFilter) return false;
      if (statusFilter !== 'all' && a.submissionStatus !== statusFilter) return false;
      if (difficultyFilter !== 'all' && a.difficulty !== difficultyFilter) return false;
      return true;
    });
  }, [assignments, search, subjectFilter, statusFilter, difficultyFilter]);

  const solvedCount = assignments.filter((a) =>
    ['Submitted', 'Under Review', 'Completed'].includes(a.submissionStatus)
  ).length;
  const pct = assignments.length ? Math.round((solvedCount / assignments.length) * 100) : 0;

  if (loading) return <LoadingSpinner label="Loading assignments..." />;

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-6 space-y-5 bg-white">
      <Link to="/student" className="inline-flex items-center gap-1 text-xs font-semibold text-slate-600 hover:text-slate-900">
        <ChevronLeft className="w-4 h-4" /> Back
      </Link>

      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-xl font-extrabold text-slate-900">My Assignments</h1>
          <p className="text-xs text-slate-500">Finish your pending assignments to boost your academic score</p>
        </div>
        <div className="flex items-center gap-3 px-4 py-2 rounded-xl border border-slate-200/80 bg-slate-50/70">
          <ProgressRing percentage={pct} size={42} strokeWidth={4.5} color="#10B981" />
          <div>
            <p className="text-base font-extrabold text-slate-900 leading-none">{pct}%</p>
            <p className="text-[11px] text-slate-500 mt-1">{solvedCount}/{assignments.length} Solved</p>
          </div>
        </div>
      </div>

      <SearchFilterBar
        searchValue={search}
        onSearchChange={setSearch}
        searchPlaceholder="Search assignment questions"
        filters={[
          {
            key: 'subject',
            label: 'Subject',
            value: subjectFilter,
            onChange: setSubjectFilter,
            options: (user?.enrolledSubjects || []).map((s) => ({ value: s._id, label: s.name })),
          },
          {
            key: 'status',
            label: 'Status',
            value: statusFilter,
            onChange: setStatusFilter,
            options: ['Not Started', 'Submitted', 'Under Review', 'Completed', 'Rejected', 'Overdue'].map((s) => ({ value: s, label: s })),
          },
          {
            key: 'difficulty',
            label: 'Difficulty',
            value: difficultyFilter,
            onChange: setDifficultyFilter,
            options: [
              { value: 'easy', label: 'Easy' },
              { value: 'medium', label: 'Medium' },
              { value: 'hard', label: 'Hard' },
            ],
          },
        ]}
      />

      <div className="rounded-xl border border-slate-200 overflow-hidden bg-white">
        <div className="grid grid-cols-12 px-5 py-3 bg-slate-50 border-b border-slate-200 text-[11px] font-bold uppercase tracking-wider text-slate-500">
          <div className="col-span-1">Status</div>
          <div className="col-span-5">Assignment</div>
          <div className="col-span-2">Difficulty</div>
          <div className="col-span-2">XP Earned</div>
          <div className="col-span-2 text-right">Actions</div>
        </div>

        <div className="divide-y divide-slate-100">
          {filtered.map((a) => {
            const solved = ['Submitted', 'Under Review', 'Completed'].includes(a.submissionStatus);
            return (
              <div key={a._id} className="grid grid-cols-12 items-center px-5 py-3.5 hover:bg-slate-50/70 gap-2">
                <div className="col-span-1">
                  {solved ? <CheckCircle2 className="w-5 h-5 text-emerald-500" /> : <span className="text-slate-400">-</span>}
                </div>
                <div className="col-span-5 min-w-0">
                  <Link to={`/student/assignments/${a._id}`} className="text-sm font-semibold text-slate-900 hover:text-[#2563EB] block truncate">
                    {a.title}
                  </Link>
                  <p className="text-xs text-slate-500">
                    {a.subjectId?.name} • Due {new Date(a.deadline).toLocaleDateString()}
                  </p>
                </div>
                <div className="col-span-2"><StatusBadge status={a.difficulty} /></div>
                <div className="col-span-2 text-xs font-bold text-slate-800 inline-flex items-center gap-1">
                  <Zap className="w-3.5 h-3.5 text-[#F59E0B] fill-current" />
                  {a.submission?.xpAwarded || 0}/{a.xpReward}
                </div>
                <div className="col-span-2 flex items-center justify-end gap-2">
                  <button type="button" onClick={() => toggleBookmark(a._id)} className={a.bookmarked ? 'text-[#2563EB]' : 'text-slate-400'}>
                    <Bookmark className={`w-4 h-4 ${a.bookmarked ? 'fill-current' : ''}`} />
                  </button>
                  <Link to={`/student/assignments/${a._id}`} className="px-3 py-1 rounded-lg bg-[#0D0F14] text-white text-xs font-bold">
                    Solve
                  </Link>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

export function AllContestsPage() {
  const [contests, setContests] = useState([]);
  const [tab, setTab] = useState('all');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api.get('/students/contests').then((res) => setContests(res.data.contests || [])).finally(() => setLoading(false));
  }, []);

  if (loading) return <LoadingSpinner label="Loading contests..." />;

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-6 space-y-5 bg-white">
      <Link to="/student" className="inline-flex items-center gap-1 text-xs font-semibold text-slate-600 hover:text-slate-900">
        <ChevronLeft className="w-4 h-4" /> Back
      </Link>
      <div>
        <h1 className="font-display text-xl font-extrabold text-slate-900">Contests</h1>
        <p className="text-xs text-slate-500">Live, upcoming, and past contests across your enrolled subjects</p>
      </div>
      <div className="flex gap-2 border-b border-slate-200 pb-2">
        {['all', 'live', 'upcoming', 'past'].map((t) => (
          <button key={t} type="button" onClick={() => setTab(t)} className={`px-3.5 py-1.5 rounded-full text-xs font-bold capitalize ${tab === t ? 'bg-[#0D0F14] text-white' : 'bg-slate-100 text-slate-700'}`}>
            {t}
          </button>
        ))}
      </div>
      <div className="space-y-3">
        {contests.filter((c) => tab === 'all' || c.status === tab).map((c) => (
          <div key={c._id} className="rounded-xl border border-slate-200 p-4 flex items-center justify-between gap-4">
            <div>
              <div className="flex items-center gap-2">
                {c.isMashup && <span className="px-2 py-0.5 rounded bg-purple-100 text-purple-700 text-[10px] font-bold">MASH UP</span>}
                <span className="text-xs font-semibold text-slate-500">{c.subjectId?.name}</span>
                <StatusBadge status={c.status} />
              </div>
              <h2 className="text-sm font-bold text-slate-900 mt-1">{c.title}</h2>
              <p className="text-xs text-slate-500">{new Date(c.startTime).toLocaleString()} — {new Date(c.endTime).toLocaleString()}</p>
            </div>
            <Link to={`/student/contests/${c._id}`} className="px-4 py-2 rounded-lg bg-[#0D0F14] text-white text-xs font-bold">
              Enter Arena
            </Link>
          </div>
        ))}
      </div>
    </div>
  );
}

export function AllQuizzesPage() {
  const [quizzes, setQuizzes] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api.get('/students/quizzes').then((res) => setQuizzes(res.data.quizzes || [])).finally(() => setLoading(false));
  }, []);

  if (loading) return <LoadingSpinner label="Loading quizzes..." />;

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-6 space-y-5 bg-white">
      <Link to="/student" className="inline-flex items-center gap-1 text-xs font-semibold text-slate-600 hover:text-slate-900">
        <ChevronLeft className="w-4 h-4" /> Back
      </Link>
      <div>
        <h1 className="font-display text-xl font-extrabold text-slate-900">Quizzes & Assessments</h1>
        <p className="text-xs text-slate-500">Timed assessments across your enrolled subjects</p>
      </div>
      {quizzes.length === 0 ? (
        <EmptyState title="No Quizzes Published" description="Quizzes will appear here once published." />
      ) : (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {quizzes.map((qz) => (
            <div key={qz._id} className="rounded-2xl border border-slate-200 p-5 flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold text-[#2563EB]">{qz.subjectId?.name}</span>
                  <StatusBadge status={qz.attempts?.length ? 'Completed' : 'Not Started'} />
                </div>
                <h2 className="font-bold text-base text-slate-900 mt-2">{qz.title}</h2>
                <p className="text-xs text-slate-500 mt-1">{qz.durationMinutes} mins • {qz.totalMarks} Marks • ⚡ {qz.xpReward} XP</p>
              </div>
              <Link to={`/student/quizzes/${qz._id}`} className="mt-4 w-full text-center py-2 rounded-lg bg-[#0D0F14] text-white text-xs font-bold">
                {qz.attempts?.length ? 'Revise / Retake' : 'Start Quiz'}
              </Link>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
