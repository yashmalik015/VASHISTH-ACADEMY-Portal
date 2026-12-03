import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Bell,
  Calendar as CalendarIcon,
  CheckCircle2,
  Crown,
  HelpCircle,
  History,
  Info,
  MessageSquarePlus,
  Play,
  Plus,
  Target,
  Trash2,
  Trophy,
  User as UserIcon,
  XCircle,
  Zap,
} from 'lucide-react';
import api, { resolveAssetUrl } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import Modal from '../components/ui/Modal';
import { EmptyState, LoadingSpinner, StatusBadge } from '../components/ui/StatusBadge';

const LB_AVATAR_COLORS = ['bg-teal-600', 'bg-rose-700', 'bg-indigo-600', 'bg-amber-600', 'bg-emerald-600'];
function getStudentColor(name = '') {
  let sum = 0;
  for (let i = 0; i < name.length; i += 1) sum += name.charCodeAt(i);
  return LB_AVATAR_COLORS[sum % LB_AVATAR_COLORS.length];
}
function getNameInitials(name = '') {
  return (name || 'VA').split(' ').map((n) => n[0]).join('').slice(0, 2).toUpperCase();
}
function formatTimelineDateLabel(dateValue) {
  const dt = new Date(dateValue);
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const target = new Date(dt.getFullYear(), dt.getMonth(), dt.getDate());
  const diffDays = Math.round((today - target) / 86400000);
  if (diffDays === 0) return 'Today';
  if (diffDays === 1) return 'Yesterday';
  return dt.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
}
function formatRelativeAgo(dateValue) {
  if (!dateValue) return '-';
  const diffMs = Math.max(0, Date.now() - new Date(dateValue).getTime());
  const mins = Math.floor(diffMs / 60000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins} min ago`;
  const hrs = Math.floor(mins / 60);
  const remMins = mins % 60;
  if (hrs < 24) return remMins > 0 ? `${hrs} hr ${remMins} min ago` : `${hrs} hr ago`;
  const days = Math.floor(hrs / 24);
  return `${days} day${days === 1 ? '' : 's'} ago`;
}

// 1. MY TIMELINE (Matching reference screenshot with Filters, Date grouping & XP Earned)
export function TimelinePage() {
  const { user } = useAuth();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [typeFilter, setTypeFilter] = useState('all'); // 'all' | 'lecture' | 'assignment' | 'contest' | 'quiz'
  const [subjectFilter, setSubjectFilter] = useState('all');

  useEffect(() => {
    const loadTimeline = (silent = false) => {
      api
        .get('/students/timeline')
        .then((res) => setData(res.data))
        .finally(() => {
          if (!silent) setLoading(false);
        });
    };
    loadTimeline(false);
    const onRefresh = () => loadTimeline(true);
    window.addEventListener('portal:refresh', onRefresh);
    return () => window.removeEventListener('portal:refresh', onRefresh);
  }, []);

  const subjects = user?.enrolledSubjects || [];

  const filteredItems = useMemo(() => {
    const raw = data?.timeline || [];
    return raw.filter((item) => {
      if (typeFilter !== 'all' && item.type !== typeFilter) return false;
      if (subjectFilter !== 'all' && String(item.subjectId) !== subjectFilter) return false;
      return true;
    });
  }, [data, typeFilter, subjectFilter]);

  if (loading) return <LoadingSpinner label="Loading timeline..." />;

  const badgeStyles = {
    lecture: { label: 'Lecture', cls: 'bg-[#0EA5E9] text-white' },
    assignment: { label: 'Assignment', cls: 'bg-[#F59E0B] text-white' },
    contest: { label: 'Contest', cls: 'bg-[#10B981] text-white' },
    quiz: { label: 'Quiz', cls: 'bg-[#7C3AED] text-white' },
    mock_interview: { label: 'Mock Interview', cls: 'bg-emerald-50 text-emerald-700 border border-emerald-200' },
  };

  let lastDateLabel = null;

  return (
    <div className="max-w-5xl mx-auto space-y-5">
      {/* Subject Filter Bar matching top dropdown */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <select
          aria-label="Filter timeline by subject"
          value={subjectFilter}
          onChange={(e) => setSubjectFilter(e.target.value)}
          className="px-3.5 py-2 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-800"
        >
          <option value="all">{user?.classId?.name || 'Class 12'} • All Subjects</option>
          {subjects.map((s) => (
            <option key={s._id} value={s._id}>{s.name} ({s.code})</option>
          ))}
        </select>
      </div>

      {/* Filters Card */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 space-y-3">
        <p className="text-xs font-bold text-slate-800">Filters</p>
        <div className="flex flex-wrap gap-2">
          {[
            { key: 'all', label: 'All' },
            { key: 'lecture', label: 'Lectures' },
            { key: 'assignment', label: 'Assignments' },
            { key: 'contest', label: 'Contests' },
            { key: 'quiz', label: 'Quizzes' },
          ].map((f) => (
            <button
              key={f.key}
              type="button"
              onClick={() => setTypeFilter(f.key)}
              className={`px-3.5 py-1.5 rounded-lg border text-xs font-semibold transition-colors ${
                typeFilter === f.key
                  ? 'border-[#2563EB] bg-[#EFF6FF] text-[#2563EB]'
                  : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      {/* Timeline Table */}
      {filteredItems.length === 0 ? (
        <EmptyState icon={History} title="No Activity Yet" description="Scheduled lectures, assignments, quizzes, and contests will appear here." />
      ) : (
        <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
          <div className="grid grid-cols-12 px-5 py-3 border-b border-slate-100 text-xs font-bold text-slate-700">
            <div className="col-span-3 sm:col-span-2">Date</div>
            <div className="col-span-3 sm:col-span-2" />
            <div className="col-span-6 sm:col-span-5">Name</div>
            <div className="hidden sm:block sm:col-span-1 text-center">Completed</div>
            <div className="hidden sm:block sm:col-span-2 text-right">XP Earned</div>
          </div>

          <div className="divide-y divide-slate-100">
            {filteredItems.map((item) => {
              const dateLabel = formatTimelineDateLabel(item.date);
              const showDate = dateLabel !== lastDateLabel;
              lastDateLabel = dateLabel;
              const pill = badgeStyles[item.type] || { label: item.type, cls: 'bg-slate-700 text-white' };

              return (
                <div key={item.id} className="grid grid-cols-12 items-center px-5 py-3.5 hover:bg-slate-50/70 gap-2">
                  <div className="col-span-3 sm:col-span-2 text-xs font-medium text-slate-600">
                    {showDate ? dateLabel : ''}
                  </div>
                  <div className="col-span-3 sm:col-span-2">
                    <span className={`inline-block px-2.5 py-1 rounded-md text-[11px] font-bold text-center min-w-[82px] ${pill.cls}`}>
                      {pill.label}
                    </span>
                  </div>
                  <div className="col-span-6 sm:col-span-5 min-w-0">
                    <Link
                      to={item.link || '/student'}
                      className="inline-flex items-center gap-1.5 text-sm font-medium text-[#2563EB] hover:underline truncate max-w-full"
                    >
                      {item.type !== 'lecture' && item.type !== 'mock_interview' && (
                        <Play className="w-2.5 h-2.5 fill-current shrink-0" />
                      )}
                      <span className="truncate">{item.name}</span>
                    </Link>
                    {(item.subjectName || item.subtitle) && (
                      <p className="text-[11px] text-slate-500 truncate mt-0.5">
                        {item.subjectName}{item.subtitle ? ` • ${item.subtitle}` : ''}
                      </p>
                    )}
                  </div>
                  <div className="hidden sm:flex sm:col-span-1 justify-center">
                    {item.status === 'completed' ? (
                      <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                    ) : item.status === 'missed' ? (
                      <XCircle className="w-4 h-4 text-rose-500" />
                    ) : (
                      <span className="text-slate-400 text-xs font-bold">–</span>
                    )}
                  </div>
                  <div className="hidden sm:flex sm:col-span-2 items-center justify-end gap-1.5 text-xs font-bold text-slate-800 tabular-nums">
                    {item.xpMultiplier > 1 && (
                      <span className="px-1.5 py-0.5 rounded bg-amber-50 text-amber-700 text-[10px] font-bold">
                        {item.xpMultiplier}x
                      </span>
                    )}
                    <span className="w-4 h-4 rounded-full bg-[#F59E0B] text-white flex items-center justify-center shrink-0">
                      <Zap className="w-2.5 h-2.5 fill-current" />
                    </span>
                    <span>{item.xpEarned || 0}/{item.xpTotal || 30}</span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

// 2. MY TARGET (Targets & Advice matching Newton reference)
export function TargetsPage() {
  const toast = useToast();
  const { user, refreshMe } = useAuth();
  const [targets, setTargets] = useState([]);
  const [adviceList, setAdviceList] = useState([]);
  const [loading, setLoading] = useState(true);

  const [activeTab, setActiveTab] = useState('targets'); // 'targets' | 'advice'
  const [subjectFilter, setSubjectFilter] = useState('all');
  const [weekFilter, setWeekFilter] = useState('all');
  const [createOpen, setCreateOpen] = useState(false);
  const [form, setForm] = useState({
    title: '',
    subjectId: '',
    weekLabel: 'This Week',
    metricType: 'lectures',
    targetValue: 5,
  });

  const load = () => {
    api
      .get('/students/targets')
      .then((res) => {
        setTargets(res.data.targets || []);
        setAdviceList(res.data.advice || []);
      })
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    load();
  }, []);

  const handleCreate = async (e) => {
    e.preventDefault();
    try {
      await api.post('/students/targets', form);
      toast.success('Target added!');
      setCreateOpen(false);
      setForm({ title: '', subjectId: '', weekLabel: 'This Week', metricType: 'lectures', targetValue: 5 });
      load();
    } catch (err) {
      toast.error(err.friendlyMessage);
    }
  };

  const markDone = async (target) => {
    try {
      await api.patch(`/students/targets/${target._id}`, { completed: true, currentValue: target.targetValue });
      toast.success('Target completed! +25 XP earned.');
      await refreshMe();
      load();
    } catch (err) {
      toast.error(err.friendlyMessage);
    }
  };

  const remove = async (id) => {
    await api.delete(`/students/targets/${id}`);
    load();
  };

  const subjects = user?.enrolledSubjects || [];
  const weekOptions = useMemo(() => {
    const allWeeks = new Set(['This Week', 'Next Week']);
    [...targets, ...adviceList].forEach((item) => {
      if (item.weekLabel) allWeeks.add(item.weekLabel);
    });
    return Array.from(allWeeks);
  }, [targets, adviceList]);

  const filteredTargets = useMemo(
    () =>
      targets.filter((t) => {
        const sid = t.subjectId?._id || t.subjectId;
        if (subjectFilter !== 'all' && String(sid) !== subjectFilter) return false;
        if (weekFilter !== 'all' && (t.weekLabel || 'This Week') !== weekFilter) return false;
        return true;
      }),
    [targets, subjectFilter, weekFilter]
  );

  const filteredAdvice = useMemo(
    () =>
      adviceList.filter((a) => {
        const sid = a.subjectId?._id || a.subjectId;
        if (subjectFilter !== 'all' && String(sid) !== subjectFilter) return false;
        if (weekFilter !== 'all' && (a.weekLabel || 'This Week') !== weekFilter) return false;
        return true;
      }),
    [adviceList, subjectFilter, weekFilter]
  );

  if (loading) return <LoadingSpinner label="Loading targets & advice..." />;

  return (
    <div className="min-h-[calc(100dvh-3.5rem)] bg-white">
      {/* Warm Cream Banner matching reference */}
      <div className="bg-[#FEF3C7]/65 border-b border-amber-200/60 px-6 sm:px-8 py-6">
        <div className="max-w-6xl mx-auto flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="font-display text-xl sm:text-2xl font-extrabold text-slate-900">
              Targets &amp; Advice
            </h1>
            <p className="text-xs sm:text-sm text-slate-600 mt-1">
              Finish your targets on time and keep your mentor&apos;s advice close.
            </p>
          </div>

          {/* Segmented Tabs ("My targets" | "Mentor's advice") */}
          <div className="inline-flex rounded-xl bg-amber-100/80 p-1 border border-amber-200/70">
            <button
              type="button"
              onClick={() => setActiveTab('targets')}
              className={`px-4 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                activeTab === 'targets'
                  ? 'bg-white text-[#2563EB] shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              My targets
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('advice')}
              className={`px-4 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                activeTab === 'advice'
                  ? 'bg-white text-[#2563EB] shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Mentor&apos;s advice
            </button>
          </div>
        </div>
      </div>

      {/* Main Content Area */}
      <div className="max-w-6xl mx-auto px-6 sm:px-8 py-6 space-y-5">
        {/* Filter Bar Card matching screenshot */}
        <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 flex flex-wrap items-end justify-between gap-4">
          <div className="flex flex-wrap items-end gap-4">
            <div className="min-w-[190px]">
              <label htmlFor="tgt-filter-subject" className="block text-[11px] font-medium text-slate-500 mb-1.5">
                Select subject:
              </label>
              <select
                id="tgt-filter-subject"
                value={subjectFilter}
                onChange={(e) => setSubjectFilter(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-medium text-slate-800"
              >
                <option value="all">All</option>
                {subjects.map((s) => (
                  <option key={s._id} value={s._id}>
                    {s.name} ({s.code})
                  </option>
                ))}
              </select>
            </div>

            <div className="min-w-[190px]">
              <label htmlFor="tgt-filter-week" className="block text-[11px] font-medium text-slate-500 mb-1.5">
                Select week:
              </label>
              <select
                id="tgt-filter-week"
                value={weekFilter}
                onChange={(e) => setWeekFilter(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-medium text-slate-800"
              >
                <option value="all">All</option>
                {weekOptions.map((wk) => (
                  <option key={wk} value={wk}>
                    {wk}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {activeTab === 'targets' && (
            <button
              type="button"
              onClick={() => setCreateOpen(true)}
              className="px-3.5 py-2 rounded-xl border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-slate-700 inline-flex items-center gap-1.5"
            >
              <Plus className="w-3.5 h-3.5" /> Add Personal Target
            </button>
          )}
        </div>

        {/* Active Tab View */}
        {activeTab === 'targets' ? (
          filteredTargets.length === 0 ? (
            <div className="bg-white rounded-2xl border border-slate-200 py-14 px-6 text-center space-y-1">
              <p className="text-sm font-bold text-slate-900">No targets yet</p>
              <p className="text-xs text-slate-500">
                When your mentor assigns you a target, it&apos;ll show up here.
              </p>
            </div>
          ) : (
            <div className="grid sm:grid-cols-2 gap-4">
              {filteredTargets.map((t) => (
                <div key={t._id} className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded bg-indigo-50 text-[#3F22D3]">
                          {t.metricType}
                        </span>
                        {t.subjectId?.name && (
                          <span className="text-[10px] font-semibold px-2 py-0.5 rounded bg-slate-100 text-slate-700">
                            {t.subjectId.name}
                          </span>
                        )}
                        {t.weekLabel && (
                          <span className="text-[10px] font-medium text-slate-500">{t.weekLabel}</span>
                        )}
                      </div>
                      <h2 className="font-bold text-base text-slate-900 mt-1.5">{t.title}</h2>
                    </div>
                    <button type="button" onClick={() => remove(t._id)} aria-label="Delete target" className="text-slate-400 hover:text-rose-600">
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>

                  <div>
                    <div className="flex justify-between text-xs font-semibold mb-1">
                      <span>{t.currentValue} / {t.targetValue}</span>
                      <span>{t.progressPct}%</span>
                    </div>
                    <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                      <div className="h-full bg-emerald-500 transition-all" style={{ width: `${t.progressPct}%` }} />
                    </div>
                  </div>

                  <div className="flex items-center justify-between pt-2">
                    <span className="text-xs font-bold text-amber-700">⚡ +{t.xpReward} XP</span>
                    {t.completed ? (
                      <StatusBadge status="Completed" />
                    ) : (
                      <button
                        type="button"
                        onClick={() => markDone(t)}
                        className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-[#3F22D3] text-white text-xs font-semibold"
                      >
                        Mark Achieved
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )
        ) : filteredAdvice.length === 0 ? (
          <div className="bg-white rounded-2xl border border-slate-200 py-14 px-6 text-center space-y-1">
            <p className="text-sm font-bold text-slate-900">No mentor advice yet</p>
            <p className="text-xs text-slate-500">
              When your mentor shares feedback or study advice, it&apos;ll appear here.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {filteredAdvice.map((adv) => (
              <div key={adv._id} className="bg-white rounded-2xl border border-slate-200 p-5 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-2">
                    <span className="px-2.5 py-0.5 rounded-full bg-amber-50 border border-amber-200 text-amber-800 font-bold">
                      Mentor&apos;s Advice
                    </span>
                    {adv.subjectId?.name && (
                      <span className="font-semibold text-[#2563EB]">{adv.subjectId.name}</span>
                    )}
                    {adv.weekLabel && <span className="text-slate-500">• {adv.weekLabel}</span>}
                  </div>
                  <span className="text-slate-400">{new Date(adv.createdAt).toLocaleDateString()}</span>
                </div>
                <h2 className="font-bold text-base text-slate-900">{adv.title}</h2>
                {adv.mentorAdvice && <p className="text-sm text-slate-700">{adv.mentorAdvice}</p>}
                {adv.assignedBy?.fullName && (
                  <p className="text-xs text-slate-500">— {adv.assignedBy.fullName}</p>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Add Personal Target Modal */}
      <Modal isOpen={createOpen} onClose={() => setCreateOpen(false)} title="Add Personal Study Target" maxWidth="max-w-lg">
        <form onSubmit={handleCreate} className="space-y-4">
          <div>
            <label htmlFor="tgt-title" className="block text-xs font-bold text-slate-700 mb-1">Target Title</label>
            <input
              id="tgt-title"
              required
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
              placeholder="e.g., Complete 5 lectures this week"
              className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="tgt-subj" className="block text-xs font-bold text-slate-700 mb-1">Subject (Optional)</label>
              <select
                id="tgt-subj"
                value={form.subjectId}
                onChange={(e) => setForm({ ...form, subjectId: e.target.value })}
                className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm bg-white"
              >
                <option value="">All Subjects</option>
                {subjects.map((s) => (
                  <option key={s._id} value={s._id}>{s.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="tgt-week" className="block text-xs font-bold text-slate-700 mb-1">Week</label>
              <input
                id="tgt-week"
                value={form.weekLabel}
                onChange={(e) => setForm({ ...form, weekLabel: e.target.value })}
                placeholder="e.g., This Week"
                className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm"
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="tgt-type" className="block text-xs font-bold text-slate-700 mb-1">Metric</label>
              <select
                id="tgt-type"
                value={form.metricType}
                onChange={(e) => setForm({ ...form, metricType: e.target.value })}
                className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm bg-white"
              >
                <option value="lectures">Lectures</option>
                <option value="assignments">Assignments</option>
                <option value="quiz_score">Quiz %</option>
                <option value="xp">Total XP</option>
                <option value="custom">Custom</option>
              </select>
            </div>
            <div>
              <label htmlFor="tgt-val" className="block text-xs font-bold text-slate-700 mb-1">Goal</label>
              <input
                id="tgt-val"
                type="number"
                min={1}
                required
                value={form.targetValue}
                onChange={(e) => setForm({ ...form, targetValue: e.target.value })}
                className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm"
              />
            </div>
          </div>
          <button type="submit" className="w-full py-2.5 rounded-xl bg-[#3F22D3] text-white text-sm font-bold">
            Create Target
          </button>
        </form>
      </Modal>
    </div>
  );
}

// 3. CALENDAR (Month / Week / Day views)
export function CalendarPage() {
  const [events, setEvents] = useState([]);
  const [view, setView] = useState('month');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api.get('/students/calendar').then((res) => setEvents(res.data.events || [])).finally(() => setLoading(false));
  }, []);

  if (loading) return <LoadingSpinner label="Loading schedule..." />;

  const now = new Date();
  const filtered = events.filter((e) => {
    const dt = new Date(e.startTime);
    if (view === 'day') return dt.toDateString() === now.toDateString();
    if (view === 'week') {
      const diff = (dt - now) / 86400000;
      return diff >= -1 && diff <= 7;
    }
    return true;
  });

  return (
    <div className="max-w-5xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-extrabold text-slate-900">Academic Calendar</h1>
          <p className="text-sm text-slate-500">Lectures, assignment deadlines, quizzes, contests, and academy events.</p>
        </div>
        <div className="inline-flex rounded-xl border border-slate-200 bg-white p-1">
          {['month', 'week', 'day'].map((v) => (
            <button
              key={v}
              type="button"
              onClick={() => setView(v)}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-bold capitalize ${
                view === v ? 'bg-[#3F22D3] text-white' : 'text-slate-600'
              }`}
            >
              {v}
            </button>
          ))}
        </div>
      </div>

      {filtered.length === 0 ? (
        <EmptyState icon={CalendarIcon} title={`No Events in ${view} View`} description="Switch views or check back when new sessions are scheduled." />
      ) : (
        <div className="space-y-3">
          {filtered.map((ev) => (
            <div key={ev._id} className="bg-white rounded-2xl border border-slate-200 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-start gap-4">
                <div className="w-12 h-12 rounded-xl bg-indigo-50 text-[#3F22D3] flex flex-col items-center justify-center shrink-0">
                  <span className="text-sm font-extrabold leading-none">{new Date(ev.startTime).getDate()}</span>
                  <span className="text-[10px] font-bold uppercase">
                    {new Date(ev.startTime).toLocaleDateString(undefined, { month: 'short' })}
                  </span>
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded bg-slate-100 text-slate-700">{ev.type}</span>
                    {ev.subject && <span className="text-xs font-semibold text-[#3F22D3]">{ev.subject.name}</span>}
                  </div>
                  <h2 className="font-bold text-sm text-slate-900 mt-1">{ev.title}</h2>
                  <p className="text-xs text-slate-500">{new Date(ev.startTime).toLocaleString()}</p>
                </div>
              </div>
              {ev.linkUrl && (
                <Link to={ev.linkUrl} className="px-3.5 py-2 rounded-xl bg-slate-900 text-white text-xs font-bold shrink-0">
                  Open
                </Link>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// 4. MY REQUESTS
export function RequestsPage() {
  const { user } = useAuth();
  const toast = useToast();
  const [requests, setRequests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [form, setForm] = useState({ category: 'Doubt Clarification', subjectId: '', title: '', description: '' });

  const load = () => {
    api.get('/students/requests').then((res) => setRequests(res.data.requests || [])).finally(() => setLoading(false));
  };

  useEffect(() => {
    load();
  }, []);

  const handleSubmit = async (e) => {
    e.preventDefault();
    try {
      await api.post('/students/requests', form);
      toast.success('Request submitted to Vashisth Academy.');
      setForm({ category: 'Doubt Clarification', subjectId: '', title: '', description: '' });
      load();
    } catch (err) {
      toast.error(err.friendlyMessage);
    }
  };

  if (loading) return <LoadingSpinner label="Loading requests..." />;

  return (
    <div className="max-w-4xl space-y-6">
      <div>
        <h1 className="font-display text-2xl font-extrabold text-slate-900">My Requests & Support</h1>
        <p className="text-sm text-slate-500">Submit doubt clarifications, extension requests, or technical issues.</p>
      </div>

      <form onSubmit={handleSubmit} className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
        <div className="grid sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="req-cat" className="block text-xs font-bold text-slate-700 mb-1">Category</label>
            <select
              id="req-cat"
              value={form.category}
              onChange={(e) => setForm({ ...form, category: e.target.value })}
              className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm bg-white"
            >
              <option value="Doubt Clarification">Doubt Clarification</option>
              <option value="Assignment Extension">Assignment Extension</option>
              <option value="Technical Issue">Technical Issue</option>
              <option value="Academic Support">Academic Support</option>
            </select>
          </div>
          <div>
            <label htmlFor="req-subj" className="block text-xs font-bold text-slate-700 mb-1">Subject (Optional)</label>
            <select
              id="req-subj"
              value={form.subjectId}
              onChange={(e) => setForm({ ...form, subjectId: e.target.value })}
              className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm bg-white"
            >
              <option value="">General</option>
              {(user?.enrolledSubjects || []).map((s) => (
                <option key={s._id} value={s._id}>{s.name}</option>
              ))}
            </select>
          </div>
        </div>

        <div>
          <label htmlFor="req-title" className="block text-xs font-bold text-slate-700 mb-1">Title</label>
          <input
            id="req-title"
            required
            value={form.title}
            onChange={(e) => setForm({ ...form, title: e.target.value })}
            className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm"
          />
        </div>

        <div>
          <label htmlFor="req-desc" className="block text-xs font-bold text-slate-700 mb-1">Details</label>
          <textarea
            id="req-desc"
            required
            rows={3}
            value={form.description}
            onChange={(e) => setForm({ ...form, description: e.target.value })}
            className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm"
          />
        </div>

        <button type="submit" className="px-5 py-2.5 rounded-xl bg-[#3F22D3] text-white text-xs font-bold">
          Submit Request
        </button>
      </form>

      <div className="space-y-3">
        {requests.map((r) => (
          <div key={r._id} className="bg-white rounded-2xl border border-slate-200 p-5 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-[#3F22D3]">{r.category}</span>
              <StatusBadge status={r.status} />
            </div>
            <h2 className="font-bold text-base text-slate-900">{r.title}</h2>
            <p className="text-sm text-slate-600">{r.description}</p>
            {r.adminResponse && (
              <div className="p-3 rounded-xl bg-indigo-50 border border-indigo-100 text-xs text-slate-800">
                <strong>Academy Response:</strong> {r.adminResponse}
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

// 5. LEADERBOARD (Dark Hero Podium + Ranking Table + Pinned User Row)
export function LeaderboardPage() {
  const { user } = useAuth();
  const [lbPayload, setLbPayload] = useState(null);
  const [classes, setClasses] = useState([]);
  const [classFilter, setClassFilter] = useState('all');
  const [period, setPeriod] = useState('month'); // 'month' | 'all'
  const [howItWorksOpen, setHowItWorksOpen] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api.get('/public/classes').then((res) => setClasses(res.data.classes || []));
  }, []);

  useEffect(() => {
    setLoading(true);
    api
      .get(`/students/leaderboard?classId=${classFilter}&period=${period}`)
      .then((res) => setLbPayload(res.data))
      .finally(() => setLoading(false));
  }, [classFilter, period]);

  const rows = lbPayload?.leaderboard || [];
  const top1 = rows[0] || null;
  const top2 = rows[1] || null;
  const top3 = rows[2] || null;
  const myRow = rows.find((r) => r.userId === user?._id);

  const monthShortLabel =
    lbPayload?.monthShortLabel ||
    `${new Date().toLocaleDateString('en-US', { month: 'short' })} ${String(new Date().getFullYear()).slice(-2)}`;
  const contestHeader =
    period === 'all'
      ? 'ALL TIME CHAMPIONS'
      : lbPayload?.contestHeader ||
        `${new Date().toLocaleDateString('en-US', { month: 'long' }).toUpperCase()} ${new Date().getFullYear()} CONTEST`;

  return (
    <div className="min-h-[calc(100dvh-3.5rem)] bg-slate-50 pb-10">
      {/* Dark Deep-Purple Hero Podium matching screenshot */}
      <div
        className="relative px-4 sm:px-8 pt-6 pb-16 text-white overflow-hidden"
        style={{
          backgroundImage:
            'radial-gradient(circle at 50% 0%, rgba(124, 58, 237, 0.35), transparent 65%), linear-gradient(180deg, #160A38 0%, #241257 65%, #1A0B40 100%)',
        }}
      >
        <div
          className="pointer-events-none absolute inset-0 opacity-15"
          style={{
            backgroundImage:
              'linear-gradient(to right, rgba(255,255,255,0.2) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,0.2) 1px, transparent 1px)',
            backgroundSize: '36px 36px',
          }}
        />

        <div className="relative max-w-5xl mx-auto space-y-6">
          {/* Top Controls Row */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <div className="inline-flex rounded-lg bg-white/10 p-0.5 border border-white/15">
                <button
                  type="button"
                  onClick={() => setPeriod('all')}
                  className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors ${
                    period === 'all' ? 'bg-white text-slate-900' : 'text-white/80 hover:text-white'
                  }`}
                >
                  All Time
                </button>
                <button
                  type="button"
                  onClick={() => setPeriod('month')}
                  className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors ${
                    period === 'month' ? 'bg-white text-slate-900' : 'text-white/80 hover:text-white'
                  }`}
                >
                  {monthShortLabel}
                </button>
              </div>

              <select
                aria-label="Filter leaderboard by class"
                value={classFilter}
                onChange={(e) => setClassFilter(e.target.value)}
                className="px-3 py-1.5 rounded-lg border border-white/20 bg-white/10 text-white text-xs font-semibold backdrop-blur-xs"
              >
                <option value="all" className="text-slate-900">All Classes</option>
                {classes.map((c) => (
                  <option key={c._id} value={c._id} className="text-slate-900">{c.name}</option>
                ))}
              </select>
            </div>

            <button
              type="button"
              onClick={() => setHowItWorksOpen(true)}
              className="px-3.5 py-1.5 rounded-lg bg-white text-slate-900 hover:bg-slate-100 text-xs font-bold shadow-xs"
            >
              How It Works
            </button>
          </div>

          {/* Center Title */}
          <div className="text-center space-y-1">
            <Crown className="w-5 h-5 text-white/85 mx-auto" />
            <p className="text-[11px] font-bold uppercase tracking-[0.22em] text-indigo-200">
              {contestHeader}
            </p>
            <h1 className="font-display text-3xl sm:text-4xl font-extrabold tracking-tight text-white">
              Leaderboard
            </h1>
          </div>

          {/* Top 3 Podium */}
          {!loading && rows.length > 0 && (
            <div className="flex items-end justify-center gap-6 sm:gap-12 pt-3 pb-2">
              {/* #2 Silver */}
              {top2 && (
                <div className="flex flex-col items-center text-center w-28 sm:w-32 pt-5">
                  <div className="relative">
                    {top2.avatar ? (
                      <img src={resolveAssetUrl(top2.avatar)} alt={top2.fullName} className="w-16 h-16 rounded-full object-cover border-2 border-slate-200 shadow-lg" />
                    ) : (
                      <div className={`w-16 h-16 rounded-full ${getStudentColor(top2.fullName)} border-2 border-slate-200 flex items-center justify-center text-xl font-extrabold text-white shadow-lg`}>
                        {getNameInitials(top2.fullName)}
                      </div>
                    )}
                    <span className="absolute -bottom-2 left-1/2 -translate-x-1/2 inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-slate-200 text-slate-900 text-[10px] font-extrabold shadow">
                      <Crown className="w-3 h-3" /> 2
                    </span>
                  </div>
                  <p className="mt-4 text-xs font-bold text-white truncate max-w-full">{top2.fullName}</p>
                  <p className="mt-0.5 inline-flex items-center gap-1 text-xs font-bold text-amber-300 tabular-nums">
                    <Zap className="w-3 h-3 fill-current" /> {(top2.displayXP ?? top2.totalXP ?? 0).toLocaleString()}
                  </p>
                </div>
              )}

              {/* #1 Gold */}
              {top1 && (
                <div className="flex flex-col items-center text-center w-32 sm:w-36">
                  <div className="relative">
                    {top1.avatar ? (
                      <img src={resolveAssetUrl(top1.avatar)} alt={top1.fullName} className="w-20 h-20 rounded-full object-cover border-2 border-amber-300 shadow-xl" />
                    ) : (
                      <div className="w-20 h-20 rounded-full bg-teal-500 border-2 border-amber-300 flex items-center justify-center text-2xl font-extrabold text-white shadow-xl">
                        {getNameInitials(top1.fullName)}
                      </div>
                    )}
                    <span className="absolute -bottom-2 left-1/2 -translate-x-1/2 inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-300 text-slate-900 text-[11px] font-extrabold shadow">
                      <Crown className="w-3 h-3" /> 1
                    </span>
                  </div>
                  <p className="mt-4 text-sm font-extrabold text-white truncate max-w-full">{top1.fullName}</p>
                  <p className="mt-0.5 inline-flex items-center gap-1 text-xs font-extrabold text-amber-300 tabular-nums">
                    <Zap className="w-3.5 h-3.5 fill-current" /> {(top1.displayXP ?? top1.totalXP ?? 0).toLocaleString()}
                  </p>
                </div>
              )}

              {/* #3 Bronze */}
              {top3 && (
                <div className="flex flex-col items-center text-center w-28 sm:w-32 pt-6">
                  <div className="relative">
                    {top3.avatar ? (
                      <img src={resolveAssetUrl(top3.avatar)} alt={top3.fullName} className="w-15 h-15 rounded-full object-cover border-2 border-orange-300 shadow-lg" />
                    ) : (
                      <div className={`w-15 h-15 rounded-full ${getStudentColor(top3.fullName)} border-2 border-orange-300 flex items-center justify-center text-lg font-extrabold text-white shadow-lg`}>
                        {getNameInitials(top3.fullName)}
                      </div>
                    )}
                    <span className="absolute -bottom-2 left-1/2 -translate-x-1/2 inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-orange-300 text-slate-900 text-[10px] font-extrabold shadow">
                      <Crown className="w-3 h-3" /> 3
                    </span>
                  </div>
                  <p className="mt-4 text-xs font-bold text-white truncate max-w-full">{top3.fullName}</p>
                  <p className="mt-0.5 inline-flex items-center gap-1 text-xs font-bold text-amber-300 tabular-nums">
                    <Zap className="w-3 h-3 fill-current" /> {(top3.displayXP ?? top3.totalXP ?? 0).toLocaleString()}
                  </p>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Main White Card overlapping bottom of Hero */}
      <div className="relative max-w-5xl mx-auto px-4 sm:px-6 -mt-8">
        <div className="bg-white rounded-2xl border border-slate-200 shadow-lg overflow-hidden">
          {/* Purple CTA Banner inside Card */}
          <div className="m-4 rounded-xl bg-gradient-to-r from-[#5B21B6] to-[#7C3AED] text-white p-4 sm:px-6 flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-sm font-bold">Increase your XP to climb the leaderboard!</p>
              <p className="text-xs text-indigo-100 mt-0.5">
                Solve assignments, attend lectures, and complete contests &amp; quizzes.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Link
                to="/student/assignments"
                className="px-3.5 py-2 rounded-lg bg-white text-slate-900 hover:bg-slate-100 text-xs font-bold"
              >
                Solve Assignments
              </Link>
              <Link
                to="/student/contests"
                className="px-3.5 py-2 rounded-lg bg-white text-slate-900 hover:bg-slate-100 text-xs font-bold"
              >
                Go To Arena
              </Link>
            </div>
          </div>

          {loading ? (
            <div className="p-8">
              <LoadingSpinner label="Calculating rankings..." />
            </div>
          ) : rows.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500">No students found in this ranking view.</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                    <th className="py-3 px-4">RANK</th>
                    <th className="py-3 px-3">CHANGE</th>
                    <th className="py-3 px-4">NAME</th>
                    <th className="py-3 px-4 text-right">{period === 'all' ? 'TOTAL XP' : 'XP THIS MONTH'}</th>
                    <th className="py-3 px-4 text-right">LATEST SUBMISSION</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {rows.map((r) => (
                    <tr key={r.userId} className="hover:bg-slate-50/70">
                      <td className="py-3 px-4 font-bold">
                        {r.rank <= 3 ? (
                          <span
                            className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-extrabold ${
                              r.rank === 1
                                ? 'bg-amber-200 text-amber-900'
                                : r.rank === 2
                                  ? 'bg-slate-200 text-slate-800'
                                  : 'bg-orange-200 text-orange-900'
                            }`}
                          >
                            <Crown className="w-3 h-3" /> {r.rank}
                          </span>
                        ) : (
                          <span className="text-slate-700 font-bold pl-2">{r.rank}</span>
                        )}
                      </td>
                      <td className="py-3 px-3 text-slate-400 font-semibold">–</td>
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-2.5">
                          {r.avatar ? (
                            <img src={resolveAssetUrl(r.avatar)} alt="" className="w-7 h-7 rounded-full object-cover shrink-0" />
                          ) : (
                            <span className={`w-7 h-7 rounded-full ${getStudentColor(r.fullName)} text-white text-[10px] font-bold flex items-center justify-center shrink-0`}>
                              {getNameInitials(r.fullName)}
                            </span>
                          )}
                          <div>
                            <p className="font-semibold text-slate-900">
                              {r.fullName}
                              {r.userId === user?._id && (
                                <span className="ml-2 px-1.5 py-0.5 rounded bg-indigo-100 text-[#3F22D3] text-[10px] font-bold">You</span>
                              )}
                            </p>
                            {r.classInfo?.name && (
                              <p className="text-[10px] text-slate-400">{r.classInfo.name}</p>
                            )}
                          </div>
                        </div>
                      </td>
                      <td className="py-3 px-4 text-right font-bold text-slate-900 tabular-nums">
                        <span className="inline-flex items-center justify-end gap-1.5">
                          <span className="w-4 h-4 rounded-full bg-[#F59E0B] text-white flex items-center justify-center shrink-0">
                            <Zap className="w-2.5 h-2.5 fill-current" />
                          </span>
                          {(r.displayXP ?? r.totalXP ?? 0).toLocaleString()}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right text-slate-500">
                        {formatRelativeAgo(r.latestSubmissionAt)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>

              {/* Sticky Current User Highlight Row at Bottom */}
              {myRow && (
                <div className="grid grid-cols-12 items-center px-4 py-3 bg-[#FEF3C7]/80 border-t border-amber-200 text-xs">
                  <div className="col-span-2 font-extrabold text-slate-900 flex items-center gap-2">
                    <span className="pl-2">{myRow.rank}</span>
                    <span className="text-emerald-600 text-[10px] font-bold">▲</span>
                  </div>
                  <div className="col-span-5 flex items-center gap-2.5 min-w-0">
                    {myRow.avatar ? (
                      <img src={resolveAssetUrl(myRow.avatar)} alt="" className="w-7 h-7 rounded-full object-cover shrink-0" />
                    ) : (
                      <span className={`w-7 h-7 rounded-full ${getStudentColor(myRow.fullName)} text-white text-[10px] font-bold flex items-center justify-center shrink-0`}>
                        {getNameInitials(myRow.fullName)}
                      </span>
                    )}
                    <span className="font-bold text-slate-900 truncate">{myRow.fullName}</span>
                  </div>
                  <div className="col-span-3 text-right font-extrabold text-slate-900 tabular-nums">
                    {(myRow.displayXP ?? myRow.totalXP ?? 0).toLocaleString()}
                  </div>
                  <div className="col-span-2 text-right text-slate-600 truncate">
                    {formatRelativeAgo(myRow.latestSubmissionAt)}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      <Modal isOpen={howItWorksOpen} onClose={() => setHowItWorksOpen(false)} title="How the Leaderboard Works" maxWidth="max-w-md">
        <div className="space-y-3 text-xs text-slate-600">
          <p className="text-slate-700 font-medium">
            Rankings update dynamically based on the XP earned during the selected month or all time:
          </p>
          <ul className="space-y-2 bg-slate-50 border border-slate-200 rounded-xl p-3.5">
            <li className="flex justify-between"><span>Classroom Lecture Attendance</span><strong className="text-slate-900">+30 XP</strong></li>
            <li className="flex justify-between"><span>Assignments Submitted</span><strong className="text-slate-900">+40 to +120 XP</strong></li>
            <li className="flex justify-between"><span>Quizzes &amp; Contests</span><strong className="text-slate-900">+50 to +200 XP</strong></li>
            <li className="flex justify-between"><span>Question of the Day</span><strong className="text-slate-900">+20 XP</strong></li>
          </ul>
        </div>
      </Modal>
    </div>
  );
}

// 6. QUESTION OF THE DAY
export function QOTDPage() {
  const toast = useToast();
  const { refreshMe } = useAuth();
  const [questions, setQuestions] = useState([]);
  const [selected, setSelected] = useState({});
  const [loading, setLoading] = useState(true);

  const load = () => {
    api.get('/students/qotd').then((res) => setQuestions(res.data.questions || [])).finally(() => setLoading(false));
  };

  useEffect(() => {
    load();
  }, []);

  const submit = async (qId) => {
    const choice = selected[qId];
    if (!choice) return toast.error('Select an option first.');
    try {
      const res = await api.post(`/students/qotd/${qId}/submit`, { selectedOption: choice });
      if (res.data.isCorrect) {
        toast.success(`Correct! +${res.data.xpEarned} XP earned.`);
      } else {
        toast.info('Submitted! Review the explanation below.');
      }
      await refreshMe();
      load();
    } catch (err) {
      toast.error(err.friendlyMessage);
    }
  };

  if (loading) return <LoadingSpinner label="Loading Question of the Day..." />;

  return (
    <div className="max-w-3xl space-y-6">
      <div>
        <h1 className="font-display text-2xl font-extrabold text-slate-900">Question of the Day</h1>
        <p className="text-sm text-slate-500">Solve today’s featured challenge to earn bonus XP.</p>
      </div>

      {questions.length === 0 ? (
        <EmptyState icon={HelpCircle} title="No Active QOTD" description="Check back soon for today's challenge." />
      ) : (
        questions.map((q) => (
          <div key={q._id} className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
            <div className="flex items-center justify-between">
              <span className="px-2.5 py-1 rounded-full bg-indigo-50 text-[#3F22D3] text-xs font-bold">{q.subjectTag}</span>
              <span className="text-xs font-bold text-amber-700">⚡ +{q.xpReward} XP</span>
            </div>
            <h2 className="font-display text-lg font-bold text-slate-900">{q.title}</h2>
            <p className="text-sm text-slate-800">{q.prompt}</p>

            <div className="space-y-2">
              {q.options.map((o) => {
                const isMine = q.myAttempt?.selectedOption === o.label || selected[q._id] === o.label;
                return (
                  <button
                    key={o.label}
                    type="button"
                    disabled={Boolean(q.myAttempt)}
                    onClick={() => setSelected({ ...selected, [q._id]: o.label })}
                    className={`w-full text-left p-3.5 rounded-xl border text-sm flex items-center justify-between ${
                      q.myAttempt && o.isCorrect
                        ? 'bg-emerald-50 border-emerald-400 font-semibold'
                        : isMine
                          ? 'bg-indigo-50 border-[#3F22D3] font-semibold'
                          : 'border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    <span><strong>{o.label}.</strong> {o.text}</span>
                    {q.myAttempt && o.isCorrect && <CheckCircle2 className="w-4 h-4 text-emerald-600" />}
                  </button>
                );
              })}
            </div>

            {q.myAttempt ? (
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-700">
                <strong>Explanation:</strong> {q.explanation}
              </div>
            ) : (
              <button
                type="button"
                onClick={() => submit(q._id)}
                className="px-5 py-2.5 rounded-xl bg-[#3F22D3] text-white text-xs font-bold"
              >
                Submit Answer
              </button>
            )}
          </div>
        ))
      )}
    </div>
  );
}

// 7. NOTIFICATIONS
export function NotificationsPage() {
  const { clearUnread, decrementUnread } = useAuth();
  const [notifications, setNotifications] = useState([]);
  const [loading, setLoading] = useState(true);

  const load = () => {
    api.get('/students/notifications').then((res) => setNotifications(res.data.notifications || [])).finally(() => setLoading(false));
  };

  useEffect(() => {
    load();
  }, []);

  const markAll = async () => {
    await api.post('/students/notifications/read-all');
    clearUnread();
    load();
  };

  const markOne = async (id) => {
    await api.patch(`/students/notifications/${id}/read`);
    decrementUnread(1);
    load();
  };

  if (loading) return <LoadingSpinner label="Loading notifications..." />;

  return (
    <div className="max-w-3xl space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="font-display text-2xl font-extrabold text-slate-900">Notifications</h1>
          <p className="text-sm text-slate-500">Live updates on lectures, deadlines, results, and announcements.</p>
        </div>
        {notifications.some((n) => !n.isRead) && (
          <button type="button" onClick={markAll} className="px-4 py-2 rounded-xl border border-slate-200 bg-white text-xs font-bold hover:bg-slate-50">
            Mark all as read
          </button>
        )}
      </div>

      {notifications.length === 0 ? (
        <EmptyState icon={Bell} title="No Notifications" description="You're all caught up!" />
      ) : (
        <div className="space-y-2.5">
          {notifications.map((n) => (
            <div
              key={n._id}
              className={`rounded-2xl border p-4 flex items-start justify-between gap-4 ${
                n.isRead ? 'bg-white border-slate-200' : 'bg-indigo-50/60 border-indigo-200'
              }`}
            >
              <div>
                <p className="text-sm font-bold text-slate-900">{n.title}</p>
                <p className="text-xs text-slate-600 mt-0.5">{n.message}</p>
                <p className="text-[11px] text-slate-400 mt-1">{new Date(n.createdAt).toLocaleString()}</p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {!n.isRead && (
                  <button type="button" onClick={() => markOne(n._id)} className="text-xs font-bold text-[#3F22D3] hover:underline">
                    Mark read
                  </button>
                )}
                {n.link && (
                  <Link to={n.link} className="px-3 py-1 rounded-lg bg-slate-900 text-white text-xs font-semibold">
                    Open
                  </Link>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// 8. PROFILE
export function ProfilePage() {
  const { user, profile, refreshMe, changePassword } = useAuth();
  const toast = useToast();
  const [form, setForm] = useState({
    fullName: user?.fullName || '',
    phone: user?.phone || '',
    bio: profile?.bio || '',
    guardianName: profile?.guardianName || '',
    guardianPhone: profile?.guardianPhone || '',
    address: profile?.address || '',
  });
  const [avatarFile, setAvatarFile] = useState(null);
  const [saving, setSaving] = useState(false);

  const [pwdForm, setPwdForm] = useState({ currentPassword: '', newPassword: '' });

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const fd = new FormData();
      Object.entries(form).forEach(([k, v]) => fd.append(k, v));
      if (avatarFile) fd.append('avatar', avatarFile);
      await api.put('/auth/profile', fd, { headers: { 'Content-Type': 'multipart/form-data' } });
      await refreshMe();
      toast.success('Profile saved to MongoDB!');
    } catch (err) {
      toast.error(err.friendlyMessage);
    } finally {
      setSaving(false);
    }
  };

  const handlePasswordChange = async (e) => {
    e.preventDefault();
    try {
      await changePassword(pwdForm.currentPassword, pwdForm.newPassword);
      setPwdForm({ currentPassword: '', newPassword: '' });
      toast.success('Password updated successfully.');
    } catch (err) {
      toast.error(err.friendlyMessage);
    }
  };

  return (
    <div className="max-w-3xl space-y-6">
      <div className="bg-white rounded-2xl border border-slate-200 p-6 flex items-center gap-4">
        {user?.avatar ? (
          <img src={resolveAssetUrl(user.avatar)} alt="" className="w-16 h-16 rounded-full object-cover ring-2 ring-[#3F22D3]" />
        ) : (
          <div className="w-16 h-16 rounded-full bg-[#3F22D3] text-white flex items-center justify-center">
            <UserIcon className="w-7 h-7" />
          </div>
        )}
        <div>
          <h1 className="font-display text-xl font-extrabold text-slate-900">{user?.fullName}</h1>
          <p className="text-xs text-slate-500">
            {user?.email} • Student ID: <strong>{user?.studentId}</strong> • {user?.classId?.name}
          </p>
        </div>
      </div>

      <form onSubmit={handleSaveProfile} className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
        <h2 className="font-display text-lg font-bold text-slate-900">Personal Details</h2>
        <div className="grid sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="prof-name" className="block text-xs font-bold text-slate-700 mb-1">Full Name</label>
            <input id="prof-name" required value={form.fullName} onChange={(e) => setForm({ ...form, fullName: e.target.value })} className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm" />
          </div>
          <div>
            <label htmlFor="prof-phone" className="block text-xs font-bold text-slate-700 mb-1">Phone</label>
            <input id="prof-phone" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm" />
          </div>
          <div>
            <label htmlFor="prof-gname" className="block text-xs font-bold text-slate-700 mb-1">Guardian Name</label>
            <input id="prof-gname" value={form.guardianName} onChange={(e) => setForm({ ...form, guardianName: e.target.value })} className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm" />
          </div>
          <div>
            <label htmlFor="prof-gphone" className="block text-xs font-bold text-slate-700 mb-1">Guardian Phone</label>
            <input id="prof-gphone" value={form.guardianPhone} onChange={(e) => setForm({ ...form, guardianPhone: e.target.value })} className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm" />
          </div>
        </div>
        <div>
          <label htmlFor="prof-bio" className="block text-xs font-bold text-slate-700 mb-1">Bio</label>
          <textarea id="prof-bio" rows={2} value={form.bio} onChange={(e) => setForm({ ...form, bio: e.target.value })} className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm" />
        </div>
        <div>
          <label htmlFor="prof-avatar" className="block text-xs font-bold text-slate-700 mb-1">Profile Picture</label>
          <input id="prof-avatar" type="file" accept="image/*" onChange={(e) => setAvatarFile(e.target.files?.[0] || null)} className="text-xs" />
        </div>
        <button type="submit" disabled={saving} className="px-5 py-2.5 rounded-xl bg-[#3F22D3] text-white text-xs font-bold">
          {saving ? 'Saving...' : 'Save Profile'}
        </button>
      </form>

      <form onSubmit={handlePasswordChange} className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
        <h2 className="font-display text-lg font-bold text-slate-900">Change Password</h2>
        <div className="grid sm:grid-cols-2 gap-4">
          <input
            type="password"
            required
            placeholder="Current Password"
            value={pwdForm.currentPassword}
            onChange={(e) => setPwdForm({ ...pwdForm, currentPassword: e.target.value })}
            className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm"
          />
          <input
            type="password"
            required
            minLength={8}
            placeholder="New Password (min 8 chars)"
            value={pwdForm.newPassword}
            onChange={(e) => setPwdForm({ ...pwdForm, newPassword: e.target.value })}
            className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm"
          />
        </div>
        <button type="submit" className="px-5 py-2.5 rounded-xl bg-slate-900 text-white text-xs font-bold">
          Update Password
        </button>
      </form>
    </div>
  );
}
