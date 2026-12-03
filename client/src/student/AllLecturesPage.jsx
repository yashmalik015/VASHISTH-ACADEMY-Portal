import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Bookmark,
  CheckCircle2,
  ChevronLeft,
  FileText,
  Play,
  PlayCircle,
  Zap,
} from 'lucide-react';
import api, { resolveAssetUrl } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import ProgressRing from '../components/ui/ProgressRing';
import SearchFilterBar from '../components/ui/SearchFilterBar';
import { LoadingSpinner } from '../components/ui/StatusBadge';

export default function AllLecturesPage() {
  const { user, refreshMe } = useAuth();
  const toast = useToast();
  const [lectures, setLectures] = useState([]);
  const [loading, setLoading] = useState(true);

  const [search, setSearch] = useState('');
  const [subjectFilter, setSubjectFilter] = useState('all');
  const [attendedFilter, setAttendedFilter] = useState('all');
  const [watchedFilter, setWatchedFilter] = useState('all');
  const [topicFilter, setTopicFilter] = useState('all');
  const [bookmarkedOnly, setBookmarkedOnly] = useState(false);

  const loadLectures = async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const res = await api.get('/students/lectures');
      setLectures(res.data.lectures || []);
      refreshMe?.();
    } catch (err) {
      if (!silent) toast.error(err.friendlyMessage);
    } finally {
      if (!silent) setLoading(false);
    }
  };

  useEffect(() => {
    loadLectures(false);
    const onRefresh = () => loadLectures(true);
    const onVisible = () => {
      if (document.visibilityState === 'visible') loadLectures(true);
    };
    window.addEventListener('portal:refresh', onRefresh);
    window.addEventListener('focus', onRefresh);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      window.removeEventListener('portal:refresh', onRefresh);
      window.removeEventListener('focus', onRefresh);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, []);

  const toggleBookmark = async (lectureId) => {
    try {
      const res = await api.post('/students/bookmarks/toggle', {
        itemType: 'lecture',
        itemId: lectureId,
      });
      setLectures((prev) =>
        prev.map((l) => (l._id === lectureId ? { ...l, bookmarked: res.data.bookmarked } : l))
      );
      toast.success(res.data.bookmarked ? 'Bookmarked lecture' : 'Bookmark removed');
    } catch (err) {
      toast.error(err.friendlyMessage);
    }
  };

  const uniqueTopics = useMemo(
    () => [...new Set(lectures.map((l) => l.topic).filter(Boolean))],
    [lectures]
  );

  const filteredLectures = useMemo(() => {
    return lectures.filter((l) => {
      if (search && !l.title.toLowerCase().includes(search.toLowerCase())) return false;
      if (subjectFilter !== 'all' && l.subjectId?._id !== subjectFilter) return false;
      if (attendedFilter === 'attended' && !l.attended) return false;
      if (attendedFilter === 'unattended' && l.attended) return false;
      if (watchedFilter === 'watched' && !l.completed) return false;
      if (watchedFilter === 'unwatched' && l.completed) return false;
      if (topicFilter !== 'all' && l.topic !== topicFilter) return false;
      if (bookmarkedOnly && !l.bookmarked) return false;
      return true;
    });
  }, [lectures, search, subjectFilter, attendedFilter, watchedFilter, topicFilter, bookmarkedOnly]);

  const attendedCount = lectures.filter((l) => l.attended).length;
  const attendedPct = lectures.length ? Math.round((attendedCount / lectures.length) * 100) : 0;

  if (loading) return <LoadingSpinner label="Loading all lectures..." />;

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-6 space-y-5 bg-white">
      <Link
        to="/student"
        className="inline-flex items-center gap-1 text-xs font-semibold text-slate-600 hover:text-slate-900"
      >
        <ChevronLeft className="w-4 h-4" /> Back
      </Link>

      {/* Header matching Image 4 */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <div className="w-11 h-11 rounded-xl bg-[#0D0F14] text-white flex items-center justify-center shadow-xs">
            <PlayCircle className="w-6 h-6" />
          </div>
          <div>
            <h1 className="font-display text-xl font-extrabold text-slate-900">Lectures</h1>
            <p className="text-xs text-slate-500">{lectures.length} lectures</p>
          </div>
        </div>

        <div className="flex items-center gap-3 px-4 py-2 rounded-xl border border-slate-200/80 bg-slate-50/70">
          <ProgressRing percentage={attendedPct} size={42} strokeWidth={4.5} color="#10B981" />
          <div>
            <p className="text-base font-extrabold text-slate-900 leading-none">{attendedPct}%</p>
            <p className="text-[11px] text-slate-500 mt-1">
              {attendedCount}/{lectures.length} Attended
            </p>
          </div>
        </div>
      </div>

      {/* Search & Filters */}
      <SearchFilterBar
        searchValue={search}
        onSearchChange={setSearch}
        searchPlaceholder="Search lecture.."
        filters={[
          {
            key: 'subject',
            label: 'Subject',
            value: subjectFilter,
            onChange: setSubjectFilter,
            options: (user?.enrolledSubjects || []).map((s) => ({
              value: s._id,
              label: s.name,
            })),
          },
          {
            key: 'attended',
            label: 'Session Attended',
            value: attendedFilter,
            onChange: setAttendedFilter,
            options: [
              { value: 'attended', label: 'Attended' },
              { value: 'unattended', label: 'Not Attended' },
            ],
          },
          {
            key: 'watched',
            label: 'Session Watched',
            value: watchedFilter,
            onChange: setWatchedFilter,
            options: [
              { value: 'watched', label: 'Watched' },
              { value: 'unwatched', label: 'Unwatched' },
            ],
          },
          {
            key: 'topic',
            label: 'Topic',
            value: topicFilter,
            onChange: setTopicFilter,
            options: uniqueTopics.map((t) => ({ value: t, label: t })),
          },
          {
            key: 'bookmarked',
            type: 'toggle',
            label: 'Bookmarked',
            value: bookmarkedOnly,
            onChange: setBookmarkedOnly,
          },
        ]}
      />

      {/* Lecture Table matching Image 4 */}
      <div className="rounded-xl border border-slate-200 overflow-hidden bg-white">
        <div className="grid grid-cols-12 px-5 py-3 bg-slate-50 border-b border-slate-200 text-[11px] font-bold uppercase tracking-wider text-slate-500">
          <div className="col-span-7">Lecture</div>
          <div className="col-span-2 text-center">Attendance</div>
          <div className="col-span-3 text-right pr-8">XP Earned</div>
        </div>

        {filteredLectures.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500">
            No lectures match your current search or filter criteria.
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {filteredLectures.map((l) => (
              <div
                key={l._id}
                className="grid grid-cols-12 items-center px-5 py-3.5 hover:bg-slate-50/70 transition-colors gap-2"
              >
                <div className="col-span-7 flex items-center gap-3.5 min-w-0">
                  <Link
                    to={`/student/lectures/${l._id}`}
                    aria-label={`Watch ${l.title}`}
                    className="w-8 h-8 rounded-full border border-slate-300 bg-white flex items-center justify-center text-slate-700 hover:bg-[#0D0F14] hover:text-white hover:border-[#0D0F14] shrink-0 transition-colors"
                  >
                    <Play className="w-3.5 h-3.5 fill-current ml-0.5" />
                  </Link>
                  <div className="min-w-0">
                    <Link
                      to={`/student/lectures/${l._id}`}
                      className="text-sm font-semibold text-slate-900 hover:text-[#2563EB] block truncate"
                    >
                      {l.title}
                    </Link>
                    <p className="text-xs text-slate-500 truncate mt-0.5">
                      {l.subjectId?.name || l.subjectId?.code || 'Subject'} •{' '}
                      {new Date(l.releaseDate).toLocaleDateString(undefined, {
                        month: 'short',
                        day: 'numeric',
                        year: 'numeric',
                      })}{' '}
                      • {l.durationLabel}
                      {l.notesUrl || l.notesName ? ' • Notes Included' : ''}
                    </p>
                  </div>
                </div>

                <div className="col-span-2 flex justify-center">
                  {l.attended ? (
                    <CheckCircle2 className="w-5 h-5 text-emerald-500" />
                  ) : (
                    <span className="text-slate-400 font-semibold">-</span>
                  )}
                </div>

                <div className="col-span-3 flex items-center justify-end gap-3">
                  <span className="inline-flex items-center gap-1 text-xs font-bold text-slate-800">
                    <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 text-[10px]">
                      {l.xpMultiplier || 2}x
                    </span>
                    <Zap className="w-3.5 h-3.5 text-[#F59E0B] fill-current" />
                    <span>
                      {l.xpAwarded}/{l.xpReward}
                    </span>
                  </span>

                  <div className="flex items-center gap-2 w-10 justify-end">
                    {l.notesUrl && (
                      <a
                        href={resolveAssetUrl(l.notesUrl)}
                        target="_blank"
                        rel="noreferrer"
                        aria-label="Lecture notes"
                        className="text-slate-400 hover:text-slate-700"
                      >
                        <FileText className="w-4 h-4" />
                      </a>
                    )}
                    <button
                      type="button"
                      onClick={() => toggleBookmark(l._id)}
                      aria-label="Bookmark lecture"
                      className={
                        l.bookmarked ? 'text-[#2563EB]' : 'text-slate-400 hover:text-slate-700'
                      }
                    >
                      <Bookmark className={`w-4 h-4 ${l.bookmarked ? 'fill-current' : ''}`} />
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
