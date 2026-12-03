import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  ArrowLeft,
  Bookmark,
  CheckCircle2,
  ChevronRight,
  ClipboardList,
  Clock,
  FileText,
  HelpCircle,
  MessageSquare,
  Play,
  PlayCircle,
  ShieldAlert,
  Trophy,
  Zap,
} from 'lucide-react';
import api, { resolveAssetUrl } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import ProgressRing from '../components/ui/ProgressRing';
import SearchFilterBar from '../components/ui/SearchFilterBar';
import Modal from '../components/ui/Modal';
import { EmptyState, LoadingSpinner, StatusBadge } from '../components/ui/StatusBadge';

const TABS = [
  { key: 'overview', label: 'Overview' },
  { key: 'lectures', label: 'Lectures' },
  { key: 'assignments', label: 'Assignments' },
  { key: 'quiz', label: 'Quiz' },
  { key: 'contest', label: 'Contest' },
  { key: 'mock', label: 'Mock Interviews' },
];

export default function SubjectDashboardPage() {
  const { subjectId } = useParams();
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const { user, refreshMe } = useAuth();
  const toast = useToast();

  const activeTab = searchParams.get('tab') || 'overview';
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  const [lecSearch, setLecSearch] = useState('');
  const [lecAttended, setLecAttended] = useState('all');
  const [lecWatched, setLecWatched] = useState('all');
  const [lecModule, setLecModule] = useState('all');
  const [lecTopic, setLecTopic] = useState('all');
  const [lecBookmarked, setLecBookmarked] = useState(false);

  const [asgSearch, setAsgSearch] = useState('');
  const [asgStatus, setAsgStatus] = useState('all');
  const [asgDifficulty, setAsgDifficulty] = useState('all');
  const [asgModule, setAsgModule] = useState('all');

  const [contestTab, setContestTab] = useState('all');
  const [activeMock, setActiveMock] = useState(null);
  const [mockResponses, setMockResponses] = useState({});
  const [mockSubmitting, setMockSubmitting] = useState(false);

  const loadSubject = async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const res = await api.get(`/students/subjects/${subjectId}`);
      setData(res.data);
      refreshMe?.();
    } catch (err) {
      if (!silent) toast.error(err.friendlyMessage);
    } finally {
      if (!silent) setLoading(false);
    }
  };

  useEffect(() => {
    loadSubject(false);
    const onRefresh = () => loadSubject(true);
    const onVisible = () => {
      if (document.visibilityState === 'visible') loadSubject(true);
    };
    window.addEventListener('portal:refresh', onRefresh);
    window.addEventListener('focus', onRefresh);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      window.removeEventListener('portal:refresh', onRefresh);
      window.removeEventListener('focus', onRefresh);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [subjectId]);

  const setTab = (tab) => setSearchParams({ tab });

  const toggleBookmark = async (itemType, itemId) => {
    try {
      const res = await api.post('/students/bookmarks/toggle', { itemType, itemId });
      toast.success(res.data.bookmarked ? 'Added to bookmarks' : 'Removed from bookmarks');
      loadSubject();
    } catch (err) {
      toast.error(err.friendlyMessage);
    }
  };

  const handleMockSubmit = async (e) => {
    e.preventDefault();
    if (!activeMock) return;
    setMockSubmitting(true);
    try {
      const formatted = (activeMock.questions || []).map((_, idx) => ({
        questionIndex: idx,
        answerText: mockResponses[`text-${idx}`] || '',
        codeText: mockResponses[`code-${idx}`] || '',
      }));
      const res = await api.post(`/students/mock-interviews/${activeMock._id}/submit`, {
        responses: formatted,
      });
      toast.success(res.data.message);
      setActiveMock(null);
      setMockResponses({});
      loadSubject();
    } catch (err) {
      toast.error(err.friendlyMessage);
    } finally {
      setMockSubmitting(false);
    }
  };

  const subject = data?.subject;
  const overview = data?.overview || {};
  const lectures = data?.lectures || [];
  const assignments = data?.assignments || [];
  const quizzes = data?.quizzes || [];
  const contests = data?.contests || [];
  const mockInterviews = data?.mockInterviews || [];
  const modules = data?.modules || [];

  const uniqueTopics = useMemo(
    () => [...new Set(lectures.map((l) => l.topic).filter(Boolean))],
    [lectures]
  );

  const filteredLectures = useMemo(() => {
    return lectures.filter((l) => {
      if (lecSearch && !l.title.toLowerCase().includes(lecSearch.toLowerCase())) return false;
      if (lecAttended === 'attended' && !l.attended) return false;
      if (lecAttended === 'unattended' && l.attended) return false;
      if (lecWatched === 'watched' && !l.completed) return false;
      if (lecWatched === 'unwatched' && l.completed) return false;
      if (lecModule !== 'all' && l.moduleId?._id !== lecModule) return false;
      if (lecTopic !== 'all' && l.topic !== lecTopic) return false;
      if (lecBookmarked && !l.bookmarked) return false;
      return true;
    });
  }, [lectures, lecSearch, lecAttended, lecWatched, lecModule, lecTopic, lecBookmarked]);

  const filteredAssignments = useMemo(() => {
    return assignments.filter((a) => {
      if (asgSearch && !a.title.toLowerCase().includes(asgSearch.toLowerCase())) return false;
      if (asgStatus !== 'all' && a.submissionStatus !== asgStatus) return false;
      if (asgDifficulty !== 'all' && a.difficulty !== asgDifficulty) return false;
      if (asgModule !== 'all' && a.moduleId?._id !== asgModule) return false;
      return true;
    });
  }, [assignments, asgSearch, asgStatus, asgDifficulty, asgModule]);

  if (loading) return <LoadingSpinner label="Loading subject workspace..." />;
  if (!subject) return <EmptyState title="Subject Not Found" description="You may not be enrolled in this subject." />;

  const lectureAttendedPct = overview.totalLectures
    ? Math.round((overview.attendedLectures / overview.totalLectures) * 100)
    : 0;
  const assignmentPct = overview.totalAssignments
    ? Math.round((overview.completedAssignments / overview.totalAssignments) * 100)
    : 0;
  const contestPct = overview.totalContests
    ? Math.round((overview.contestsCompleted / overview.totalContests) * 100)
    : 0;

  return (
    <div className="flex flex-col lg:flex-row min-h-[calc(100dvh-3.5rem)] bg-white">
      {/* Left Subject Sidebar (Exact match to Reference Image 5) */}
      <aside className="lg:w-[225px] shrink-0 border-b lg:border-b-0 lg:border-r border-slate-200/80 bg-white flex flex-col justify-between p-3">
        <div className="space-y-3">
          <div>
            <p className="text-xs font-bold text-slate-900">{subject.classId?.name || 'Class 12'}</p>
            <span className="inline-block mt-1 px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-600 text-[10px] font-bold">
              Enrolled
            </span>
          </div>

          <Link
            to="/student"
            className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-800 hover:bg-slate-50 transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" /> Back To Home
          </Link>

          <select
            aria-label="Switch subject"
            value={subject._id}
            onChange={(e) => navigate(`/student/subjects/${e.target.value}?tab=${activeTab}`)}
            className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-bold text-slate-900"
          >
            {(user?.enrolledSubjects || []).map((s) => (
              <option key={s._id} value={s._id}>
                {s.name} ({s.code})
              </option>
            ))}
          </select>

          <nav aria-label="Subject sections" className="flex lg:flex-col gap-1 overflow-x-auto no-scrollbar pt-1">
            {TABS.map((t) => (
              <button
                key={t.key}
                type="button"
                onClick={() => setTab(t.key)}
                className={`px-3 py-2 rounded-xl text-left text-[13px] font-semibold whitespace-nowrap transition-colors ${
                  activeTab === t.key
                    ? 'bg-slate-100 text-slate-900'
                    : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                }`}
              >
                {t.label}
              </button>
            ))}
          </nav>
        </div>

        <div className="hidden lg:block pt-4 border-t border-slate-100">
          <Link
            to="/student/requests"
            className="flex items-center gap-2 px-3 py-2 rounded-xl bg-emerald-50 text-emerald-700 text-xs font-semibold hover:bg-emerald-100 transition-colors"
          >
            <ShieldAlert className="w-4 h-4 shrink-0" />
            <span>Share a Concern</span>
          </Link>
        </div>
      </aside>

      {/* Main Subject Workspace */}
      <div className="flex-1 min-w-0 px-5 sm:px-8 py-6 space-y-6">
        {/* Subject Overview Tab */}
        {activeTab === 'overview' && (
          <div className="space-y-8">
            <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-100">
              <div>
                <span className="text-[11px] font-bold uppercase tracking-wider text-[#2563EB]">
                  {subject.code} • {subject.credits} Credits
                </span>
                <h1 className="font-display text-xl font-extrabold text-slate-900">{subject.name}</h1>
                <p className="text-xs text-slate-500">Faculty: {subject.teacherName}</p>
              </div>
              <span className="px-3 py-1 rounded-full bg-slate-100 text-xs font-bold text-slate-800">
                Overall Mastery: {overview.subjectProgress || 0}%
              </span>
            </div>

            {/* Latest Released for this subject */}
            <section className="space-y-3">
              <div className="flex items-center gap-2">
                <Clock className="w-4 h-4 text-slate-500" />
                <div>
                  <h2 className="text-sm font-bold text-slate-900">Latest Released</h2>
                  <p className="text-xs text-slate-500">All your tasks released recently in {subject.name}</p>
                </div>
              </div>
              <div className="flex gap-4 overflow-x-auto pb-2 no-scrollbar">
                {(overview.pendingAssignments || 0) > 0 && (
                  <div className="w-[235px] shrink-0 rounded-2xl p-4 bg-gradient-to-b from-[#FFEDD5] to-[#FED7AA]/70 border border-orange-200/80 text-center flex flex-col justify-between">
                    <span className="self-center px-2.5 py-0.5 rounded-full bg-white text-[10px] font-bold text-slate-700">
                      Almost there!
                    </span>
                    <div className="my-3">
                      <p className="text-xs font-extrabold text-[#C2410C] uppercase">A few more!</p>
                      <p className="text-[11px] text-slate-700 mt-1">
                        {overview.pendingAssignments} pending assignment{overview.pendingAssignments === 1 ? '' : 's'} in {subject.name}. Let’s lock in!
                      </p>
                    </div>
                    <div className="h-1.5 rounded-full bg-white/80 overflow-hidden">
                      <div className="h-full bg-[#EA580C]" style={{ width: `${overview.subjectProgress || 0}%` }} />
                    </div>
                  </div>
                )}

                {assignments.length === 0 && quizzes.length === 0 ? (
                  <div className="flex-1 rounded-2xl border border-dashed border-slate-200 p-6 flex items-center justify-center text-xs text-slate-500">
                    No quizzes or assignments released yet in {subject.name}.
                  </div>
                ) : (
                  <>
                    {assignments.slice(0, 4).map((a) => {
                      const isDone = ['Submitted', 'Under Review', 'Completed'].includes(a.submissionStatus);
                      return (
                        <div
                          key={a._id}
                          className={`w-[250px] shrink-0 rounded-2xl border p-4 flex flex-col justify-between ${
                            isDone ? 'bg-[#ECFDF5] border-emerald-200' : 'bg-white border-slate-200'
                          }`}
                        >
                          <div>
                            <p className="text-[11px] font-semibold text-slate-600 pb-2 mb-2 border-b border-slate-100">{subject.code}</p>
                            <p className="text-[11px] text-slate-500 font-medium">{a.type}</p>
                            <h3 className="text-sm font-bold text-slate-900 mt-1 line-clamp-2">{a.title}</h3>
                            <p className="text-[11px] text-slate-500 mt-2">
                              Deadline is {new Date(a.deadline).toLocaleDateString()}
                            </p>
                            <p className="text-xs font-bold text-slate-800 mt-2">
                              ⚡ {a.xpAwarded}/{a.xpReward}
                            </p>
                          </div>
                          <div className="mt-3 flex items-center justify-between">
                            <span className={`text-xs font-semibold ${isDone ? 'text-emerald-700' : 'text-slate-500'}`}>
                              {isDone ? '1/1 Solved' : '0/1 Solved'}
                            </span>
                            <Link to={`/student/assignments/${a._id}`} className="px-4 py-1.5 rounded-lg bg-[#0D0F14] text-white text-xs font-bold">
                              Solve
                            </Link>
                          </div>
                        </div>
                      );
                    })}
                    {quizzes.slice(0, 4).map((q) => {
                      const isDone = Boolean(q.bestAttempt);
                      return (
                        <div
                          key={q._id}
                          className={`w-[250px] shrink-0 rounded-2xl border p-4 flex flex-col justify-between ${
                            isDone ? 'bg-[#ECFDF5] border-emerald-200' : 'bg-white border-slate-200'
                          }`}
                        >
                          <div>
                            <p className="text-[11px] font-semibold text-slate-600 pb-2 mb-2 border-b border-slate-100">{subject.code}</p>
                            <p className="text-[11px] text-slate-500 font-medium">Quiz{q.mode === 'pen_paper' ? ' • Pen & Paper' : ''}</p>
                            <h3 className="text-sm font-bold text-slate-900 mt-1 line-clamp-2">{q.title}</h3>
                            <p className="text-[11px] text-slate-500 mt-2">
                              Deadline is {new Date(q.endDate).toLocaleDateString()}
                            </p>
                            <p className="text-xs font-bold text-slate-800 mt-2">
                              ⚡ {q.bestAttempt?.xpAwarded || 0}/{q.xpReward}
                            </p>
                          </div>
                          <div className="mt-3 flex items-center justify-between">
                            <span className={`text-xs font-semibold ${isDone ? 'text-emerald-700' : 'text-slate-500'}`}>
                              {isDone ? '1/1 Solved' : '0/1 Solved'}
                            </span>
                            <Link to={`/student/quizzes/${q._id}`} className="px-4 py-1.5 rounded-lg bg-[#0D0F14] text-white text-xs font-bold">
                              {isDone ? 'Review' : 'Open'}
                            </Link>
                          </div>
                        </div>
                      );
                    })}
                  </>
                )}
              </div>
            </section>

            {/* Your performance 2x2 Grid */}
            <section className="pt-6 border-t border-slate-100 space-y-4">
              <h2 className="text-sm font-bold text-slate-900">Your performance</h2>
              {overview.pendingAssignments > 0 && (
                <div className="rounded-lg bg-[#FFF7ED] border border-orange-200/70 px-4 py-2.5 flex items-center justify-between">
                  <span className="text-xs font-medium text-[#EA580C]">
                    {overview.pendingAssignments} pending assignment(s), solve them to boost your score.
                  </span>
                  <button type="button" onClick={() => setTab('assignments')} className="text-[11px] font-bold uppercase text-[#EA580C] hover:underline">
                    MY ASSIGNMENTS
                  </button>
                </div>
              )}

              <div className="grid sm:grid-cols-2 gap-3.5">
                <button type="button" onClick={() => setTab('lectures')} className="flex items-center justify-between p-4 rounded-xl border border-slate-200 hover:border-slate-300 text-left">
                  <div className="flex items-center gap-3">
                    <div className="w-9 h-9 rounded-lg bg-slate-100 flex items-center justify-center text-slate-600"><PlayCircle className="w-4 h-4" /></div>
                    <div>
                      <p className="text-xs text-slate-500">Lecture</p>
                      <p className="text-sm font-extrabold text-slate-900">{lectureAttendedPct}% <span className="text-xs font-normal text-slate-500">({overview.completedLectures}/{overview.totalLectures})</span></p>
                    </div>
                  </div>
                  <ChevronRight className="w-4 h-4 text-slate-400" />
                </button>

                <button type="button" onClick={() => setTab('assignments')} className="flex items-center justify-between p-4 rounded-xl border border-slate-200 hover:border-slate-300 text-left">
                  <div className="flex items-center gap-3">
                    <div className="w-9 h-9 rounded-lg bg-slate-100 flex items-center justify-center text-slate-600"><ClipboardList className="w-4 h-4" /></div>
                    <div>
                      <p className="text-xs text-slate-500">My Assignments</p>
                      <p className="text-sm font-extrabold text-slate-900">{assignmentPct}% <span className="text-xs font-normal text-slate-500">({overview.completedAssignments}/{overview.totalAssignments})</span></p>
                    </div>
                  </div>
                  <ChevronRight className="w-4 h-4 text-slate-400" />
                </button>

                <button type="button" onClick={() => setTab('contest')} className="flex items-center justify-between p-4 rounded-xl border border-slate-200 hover:border-slate-300 text-left">
                  <div className="flex items-center gap-3">
                    <div className="w-9 h-9 rounded-lg bg-slate-100 flex items-center justify-center text-slate-600"><Trophy className="w-4 h-4" /></div>
                    <div>
                      <p className="text-xs text-slate-500">Contests</p>
                      <p className="text-sm font-extrabold text-slate-900">{contestPct}% <span className="text-xs font-normal text-slate-500">({overview.contestsCompleted}/{overview.totalContests})</span></p>
                    </div>
                  </div>
                  <ChevronRight className="w-4 h-4 text-slate-400" />
                </button>

                <button type="button" onClick={() => setTab('quiz')} className="flex items-center justify-between p-4 rounded-xl border border-slate-200 hover:border-slate-300 text-left">
                  <div className="flex items-center gap-3">
                    <div className="w-9 h-9 rounded-lg bg-slate-100 flex items-center justify-center text-slate-600"><HelpCircle className="w-4 h-4" /></div>
                    <div>
                      <p className="text-xs text-slate-500">Quizzes</p>
                      <p className="text-sm font-extrabold text-slate-900">{overview.quizAverage || 0}% <span className="text-xs font-normal text-slate-500">({overview.quizzesCompleted}/{overview.totalQuizzes})</span></p>
                    </div>
                  </div>
                  <ChevronRight className="w-4 h-4 text-slate-400" />
                </button>
              </div>
            </section>

            {/* Your lectures blue gradient cards */}
            <section className="pt-6 border-t border-slate-100 space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-sm font-bold text-slate-900">Your lectures</h2>
                  <p className="text-xs text-slate-500">Review scheduled lecture topics and study notes in {subject.name}</p>
                </div>
                <button type="button" onClick={() => setTab('lectures')} className="text-xs font-bold text-[#2563EB] hover:underline">
                  VIEW ALL
                </button>
              </div>
              {lectures.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-slate-200 p-6 text-center text-xs text-slate-500">
                  No lectures scheduled yet in {subject.name}.
                </div>
              ) : (
                <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
                  {lectures.slice(0, 4).map((l) => (
                    <Link key={l._id} to={`/student/lectures/${l._id}`} className="group block">
                      <div className="relative h-28 rounded-xl overflow-hidden bg-gradient-to-br from-[#0284C7] via-[#0369A1] to-[#0B172A] p-2.5 flex flex-col justify-between">
                        <span className="self-start px-2 py-0.5 rounded bg-black/55 text-white text-[10px] font-bold">{subject.code}</span>
                        <div className="flex items-center justify-between">
                          <span className="w-6 h-6 rounded-full bg-white/20 text-white flex items-center justify-center group-hover:bg-white group-hover:text-slate-900">
                            <Play className="w-3 h-3 fill-current ml-0.5" />
                          </span>
                          <span className="px-2 py-0.5 rounded bg-black/60 text-white text-[10px] font-semibold">{l.durationLabel}</span>
                        </div>
                      </div>
                      <p className="mt-2 text-xs font-bold text-slate-900 line-clamp-1">{l.title}</p>
                      <p className="text-[11px] font-bold text-slate-700 mt-1">⚡ {l.xpAwarded}/{l.xpReward}</p>
                    </Link>
                  ))}
                </div>
              )}
            </section>
          </div>
        )}

        {/* Lectures Tab */}
        {activeTab === 'lectures' && (
          <div className="space-y-4">
            <div className="flex items-center justify-between pb-4 border-b border-slate-100">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-[#0D0F14] text-white flex items-center justify-center">
                  <PlayCircle className="w-5 h-5" />
                </div>
                <div>
                  <h1 className="font-display text-xl font-bold text-slate-900">Lectures</h1>
                  <p className="text-xs text-slate-500">{lectures.length} lectures</p>
                </div>
              </div>
              <div className="flex items-center gap-3">
                <ProgressRing percentage={lectureAttendedPct} />
                <div>
                  <p className="text-base font-extrabold text-slate-900 leading-none">{lectureAttendedPct}%</p>
                  <p className="text-xs text-slate-500 mt-1">{overview.attendedLectures}/{overview.totalLectures} Attended</p>
                </div>
              </div>
            </div>

            <SearchFilterBar
              searchValue={lecSearch}
              onSearchChange={setLecSearch}
              searchPlaceholder="Search lecture.."
              filters={[
                { key: 'attended', label: 'Session Attended', value: lecAttended, onChange: setLecAttended, options: [{ value: 'attended', label: 'Attended' }, { value: 'unattended', label: 'Not Attended' }] },
                { key: 'watched', label: 'Session Watched', value: lecWatched, onChange: setLecWatched, options: [{ value: 'watched', label: 'Watched' }, { value: 'unwatched', label: 'Unwatched' }] },
                { key: 'module', label: 'Module', value: lecModule, onChange: setLecModule, options: modules.map((m) => ({ value: m._id, label: m.title })) },
                { key: 'topic', label: 'Topic', value: lecTopic, onChange: setLecTopic, options: uniqueTopics.map((t) => ({ value: t, label: t })) },
                { key: 'bookmarked', type: 'toggle', label: 'Bookmarked', value: lecBookmarked, onChange: setLecBookmarked },
              ]}
            />

            <div className="rounded-xl border border-slate-200 overflow-hidden">
              <div className="grid grid-cols-12 px-5 py-3 bg-slate-50 border-b border-slate-200 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                <div className="col-span-7">Lecture</div>
                <div className="col-span-2 text-center">Attendance</div>
                <div className="col-span-3 text-right">XP Earned</div>
              </div>
              <div className="divide-y divide-slate-100">
                {filteredLectures.map((l) => (
                  <div key={l._id} className="grid grid-cols-12 items-center px-5 py-3.5 hover:bg-slate-50/70 gap-2">
                    <div className="col-span-7 flex items-center gap-3 min-w-0">
                      <Link to={`/student/lectures/${l._id}`} className="w-8 h-8 rounded-full border border-slate-200 flex items-center justify-center text-slate-700 hover:bg-[#0D0F14] hover:text-white shrink-0">
                        <Play className="w-3.5 h-3.5 fill-current ml-0.5" />
                      </Link>
                      <div className="min-w-0">
                        <Link to={`/student/lectures/${l._id}`} className="text-sm font-semibold text-slate-900 hover:text-[#2563EB] block truncate">{l.title}</Link>
                        <p className="text-xs text-slate-500 truncate">{subject.code} • {new Date(l.releaseDate).toLocaleDateString()} • {l.durationLabel}</p>
                      </div>
                    </div>
                    <div className="col-span-2 flex justify-center">
                      {l.attended ? <CheckCircle2 className="w-5 h-5 text-emerald-500" /> : <span className="text-slate-400">-</span>}
                    </div>
                    <div className="col-span-3 flex items-center justify-end gap-3">
                      <span className="text-xs font-bold text-slate-800">⚡ {l.xpAwarded}/{l.xpReward}</span>
                      {l.notesUrl && <a href={resolveAssetUrl(l.notesUrl)} target="_blank" rel="noreferrer" className="text-slate-400 hover:text-slate-700"><FileText className="w-4 h-4" /></a>}
                      <button type="button" onClick={() => toggleBookmark('lecture', l._id)} className={l.bookmarked ? 'text-[#2563EB]' : 'text-slate-400 hover:text-slate-700'}>
                        <Bookmark className={`w-4 h-4 ${l.bookmarked ? 'fill-current' : ''}`} />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* Assignments Tab */}
        {activeTab === 'assignments' && (
          <div className="space-y-4">
            <div className="flex items-center justify-between pb-4 border-b border-slate-100">
              <div>
                <h1 className="font-display text-xl font-bold text-slate-900">My Assignments</h1>
                <p className="text-xs text-slate-500">Finish your pending assignments to boost your academic score</p>
              </div>
              <div className="flex items-center gap-3">
                <ProgressRing percentage={assignmentPct} />
                <div>
                  <p className="text-base font-extrabold text-slate-900 leading-none">{assignmentPct}%</p>
                  <p className="text-xs text-slate-500 mt-1">{overview.completedAssignments}/{overview.totalAssignments} Solved</p>
                </div>
              </div>
            </div>

            <SearchFilterBar
              searchValue={asgSearch}
              onSearchChange={setAsgSearch}
              searchPlaceholder="Search assignment questions"
              filters={[
                { key: 'status', label: 'Status', value: asgStatus, onChange: setAsgStatus, options: ['Not Started', 'In Progress', 'Submitted', 'Under Review', 'Completed', 'Rejected', 'Overdue'].map((s) => ({ value: s, label: s })) },
                { key: 'difficulty', label: 'Difficulty', value: asgDifficulty, onChange: setAsgDifficulty, options: [{ value: 'easy', label: 'Easy' }, { value: 'medium', label: 'Medium' }, { value: 'hard', label: 'Hard' }] },
                { key: 'module', label: 'Module', value: asgModule, onChange: setAsgModule, options: modules.map((m) => ({ value: m._id, label: m.title })) },
              ]}
            />

            <div className="space-y-3">
              {filteredAssignments.map((a) => (
                <div key={a._id} className="rounded-xl border border-slate-200 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:border-slate-300">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-semibold text-slate-500">{subject.code}</span>
                      <StatusBadge status={a.difficulty} />
                      <StatusBadge status={a.submissionStatus} />
                    </div>
                    <Link to={`/student/assignments/${a._id}`} className="text-sm font-bold text-slate-900 hover:text-[#2563EB] mt-1 block">{a.title}</Link>
                    <p className="text-xs text-slate-500 mt-0.5">Release - {new Date(a.releaseDate).toLocaleDateString()} • Deadline - {new Date(a.deadline).toLocaleString()}</p>
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    <span className="text-xs font-bold text-slate-800">⚡ {a.xpAwarded}/{a.xpReward}</span>
                    <button type="button" onClick={() => toggleBookmark('assignment', a._id)} className={a.bookmarked ? 'text-[#2563EB]' : 'text-slate-400'}>
                      <Bookmark className={`w-4 h-4 ${a.bookmarked ? 'fill-current' : ''}`} />
                    </button>
                    <Link to={`/student/assignments/${a._id}`} className="px-4 py-1.5 rounded-lg bg-[#0D0F14] hover:bg-[#3F22D3] text-white text-xs font-bold">
                      {a.submissionStatus === 'Completed' ? 'View Feedback' : 'Solve'}
                    </Link>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Quiz Tab */}
        {activeTab === 'quiz' && (
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {quizzes.map((qz) => (
              <div key={qz._id} className="rounded-2xl border border-slate-200 p-5 flex flex-col justify-between">
                <div>
                  <div className="flex justify-between text-xs">
                    <span className="font-bold text-[#2563EB]">{qz.durationMinutes} mins</span>
                    <StatusBadge status={qz.bestAttempt ? 'Completed' : 'Not Started'} />
                  </div>
                  <h2 className="font-bold text-base text-slate-900 mt-2">{qz.title}</h2>
                  <p className="text-xs text-slate-500 mt-1">{qz.description}</p>
                  {qz.bestAttempt && <p className="text-xs font-bold text-emerald-700 mt-2">Best: {qz.bestAttempt.percentage}%</p>}
                </div>
                <Link to={`/student/quizzes/${qz._id}`} className="mt-4 w-full text-center py-2 rounded-lg bg-[#0D0F14] text-white text-xs font-bold">
                  {qz.bestAttempt ? 'Revise / Retake' : 'Start Quiz'}
                </Link>
              </div>
            ))}
          </div>
        )}

        {/* Contest Tab */}
        {activeTab === 'contest' && (
          <div className="space-y-4">
            <div className="flex flex-wrap gap-2 border-b border-slate-100 pb-3">
              {['all', 'live', 'upcoming', 'past'].map((st) => (
                <button key={st} type="button" onClick={() => setContestTab(st)} className={`px-3.5 py-1.5 rounded-full text-xs font-bold capitalize ${contestTab === st ? 'bg-[#0D0F14] text-white' : 'bg-slate-100 text-slate-700'}`}>
                  {st}
                </button>
              ))}
            </div>
            <div className="space-y-3">
              {contests.filter((c) => contestTab === 'all' || c.status === contestTab).map((c) => (
                <div key={c._id} className="rounded-xl border border-slate-200 p-4 flex items-center justify-between gap-4">
                  <div>
                    <div className="flex items-center gap-2">
                      {c.isMashup && <span className="px-2 py-0.5 rounded bg-purple-100 text-purple-700 text-[10px] font-bold">MASH UP</span>}
                      <StatusBadge status={c.status} />
                    </div>
                    <h2 className="font-bold text-sm text-slate-900 mt-1.5">{c.title}</h2>
                    <p className="text-xs text-slate-500">{new Date(c.startTime).toLocaleString()} — {new Date(c.endTime).toLocaleString()}</p>
                  </div>
                  <Link to={`/student/contests/${c._id}`} className="px-4 py-2 rounded-lg bg-[#0D0F14] text-white text-xs font-bold">
                    Enter Arena
                  </Link>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Mock Interviews Tab */}
        {activeTab === 'mock' && (
          <div className="grid sm:grid-cols-2 gap-4">
            {mockInterviews.map((m) => (
              <div key={m._id} className="rounded-2xl border border-slate-200 p-5 flex flex-col justify-between space-y-3">
                <div>
                  <span className="px-2.5 py-0.5 rounded-full bg-blue-50 text-[#2563EB] text-xs font-bold">{m.category}</span>
                  <h2 className="font-bold text-base text-slate-900 mt-2">{m.title}</h2>
                  <p className="text-xs text-slate-500 mt-1">{m.instructions}</p>
                </div>
                <button type="button" onClick={() => setActiveMock(m)} className="w-full py-2 rounded-lg bg-[#0D0F14] text-white text-xs font-bold">
                  {m.myAttempt ? 'View / Re-attempt' : 'Start Mock Interview'}
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      <Modal isOpen={Boolean(activeMock)} onClose={() => setActiveMock(null)} title={activeMock?.title || 'Mock Interview'}>
        {activeMock && (
          <form onSubmit={handleMockSubmit} className="space-y-4">
            {(activeMock.questions || []).map((q, idx) => (
              <div key={idx} className="space-y-2 p-4 rounded-xl border border-slate-200">
                <p className="text-sm font-bold text-slate-900">Q{idx + 1}. {q.prompt}</p>
                <textarea required rows={3} value={mockResponses[`text-${idx}`] || ''} onChange={(e) => setMockResponses({ ...mockResponses, [`text-${idx}`]: e.target.value })} placeholder="Write your response..." className="w-full p-3 rounded-xl border border-slate-300 text-sm" />
              </div>
            ))}
            <button type="submit" disabled={mockSubmitting} className="w-full py-2.5 rounded-xl bg-[#0D0F14] text-white font-bold text-sm">
              {mockSubmitting ? 'Submitting...' : 'Submit Mock Interview'}
            </button>
          </form>
        )}
      </Modal>
    </div>
  );
}
