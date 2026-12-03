import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowRight,
  Bookmark,
  BookOpen,
  Calendar,
  CheckCircle2,
  Clock,
  Download,
  FileText,
  Zap,
} from 'lucide-react';
import api, { resolveAssetUrl } from '../services/api';
import { useToast } from '../context/ToastContext';
import { useAuth } from '../context/AuthContext';
import { LoadingSpinner } from '../components/ui/StatusBadge';

export default function LecturePlayerPage() {
  const { id } = useParams();
  const toast = useToast();
  const { refreshMe } = useAuth();

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const fetchLecture = async () => {
    setLoading(true);
    try {
      const res = await api.get(`/students/lectures/${id}`);
      setData(res.data);
    } catch (err) {
      toast.error(err.friendlyMessage);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchLecture();
  }, [id]);

  const markCompleted = async () => {
    if (!data?.lecture) return;
    setSaving(true);
    try {
      const res = await api.post(`/students/lectures/${id}/progress`, {
        watchedSeconds: data.lecture.durationSeconds || 2700,
        completed: true,
      });
      if (res.data.xpEarned > 0) {
        toast.success(res.data.message);
        await refreshMe();
      } else {
        toast.info('Lecture marked as completed.');
      }
      setData((prev) =>
        prev
          ? {
              ...prev,
              lecture: {
                ...prev.lecture,
                completed: res.data.progress.completed,
                xpAwarded: res.data.progress.xpAwarded,
              },
            }
          : prev
      );
    } catch (err) {
      toast.error(err.friendlyMessage);
    } finally {
      setSaving(false);
    }
  };

  const toggleBookmark = async () => {
    const res = await api.post('/students/bookmarks/toggle', { itemType: 'lecture', itemId: id });
    setData((prev) => ({ ...prev, lecture: { ...prev.lecture, bookmarked: res.data.bookmarked } }));
    toast.success(res.data.bookmarked ? 'Lecture bookmarked' : 'Bookmark removed');
  };

  if (loading) return <LoadingSpinner label="Loading lecture session..." />;
  if (!data?.lecture) return null;

  const { lecture, prevLecture, nextLecture, playlist } = data;

  return (
    <div className="space-y-6 max-w-6xl mx-auto">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          to={`/student/subjects/${lecture.subjectId?._id}?tab=lectures`}
          className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-600 hover:text-slate-900"
        >
          <ArrowLeft className="w-4 h-4" /> Back to {lecture.subjectId?.name} Lectures
        </Link>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={toggleBookmark}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-semibold ${
              lecture.bookmarked ? 'border-[#2563EB] bg-blue-50 text-[#2563EB]' : 'border-slate-200 bg-white text-slate-700'
            }`}
          >
            <Bookmark className={`w-3.5 h-3.5 ${lecture.bookmarked ? 'fill-current' : ''}`} />
            {lecture.bookmarked ? 'Bookmarked' : 'Bookmark'}
          </button>

          <button
            type="button"
            disabled={saving}
            onClick={markCompleted}
            className={`inline-flex items-center gap-1.5 px-4 py-1.5 rounded-xl text-xs font-bold transition-colors ${
              lecture.completed
                ? 'bg-emerald-600 text-white'
                : 'bg-[#0D0F14] hover:bg-[#3F22D3] text-white'
            }`}
          >
            <CheckCircle2 className="w-4 h-4" />
            {lecture.completed ? 'Completed' : 'Mark as Completed'}
          </button>
        </div>
      </div>

      <div className="grid lg:grid-cols-12 gap-6 items-start">
        {/* Session Details & Study Notes */}
        <div className="lg:col-span-8 space-y-5">
          <div className="rounded-2xl bg-[#0D0F14] text-white p-6 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <span className="px-2.5 py-1 rounded-lg bg-white/10 text-xs font-bold text-indigo-300">
                {lecture.subjectId?.name} • {lecture.topic}
              </span>
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-500/20 text-amber-300 text-xs font-bold">
                <Zap className="w-3.5 h-3.5" /> {lecture.xpAwarded}/{lecture.xpReward} XP
              </span>
            </div>
            <h1 className="font-display text-2xl font-extrabold">{lecture.title}</h1>
            <div className="flex flex-wrap items-center gap-4 text-xs text-slate-300">
              <span className="inline-flex items-center gap-1.5">
                <Calendar className="w-3.5 h-3.5" />
                {new Date(lecture.releaseDate).toLocaleDateString()}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5" />
                Session Duration: {lecture.durationLabel}
              </span>
              {lecture.moduleId?.title && (
                <span className="inline-flex items-center gap-1.5">
                  <BookOpen className="w-3.5 h-3.5" />
                  {lecture.moduleId.title}
                </span>
              )}
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
            <h2 className="text-sm font-bold text-slate-900">Lecture Overview & Notes</h2>
            <p className="text-sm text-slate-700 leading-relaxed whitespace-pre-wrap">
              {lecture.description || 'Review the attached study material and mark this lecture session complete once finished.'}
            </p>

            {(lecture.notesUrl || (lecture.attachments && lecture.attachments.length > 0)) && (
              <div className="pt-4 border-t border-slate-100 space-y-2">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">Downloadable Notes & Materials</h3>
                <div className="flex flex-wrap gap-2">
                  {lecture.notesUrl && (
                    <a
                      href={resolveAssetUrl(lecture.notesUrl)}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-slate-200 bg-slate-50 hover:bg-blue-50 text-xs font-semibold text-slate-800"
                    >
                      <Download className="w-4 h-4 text-[#2563EB]" />
                      {lecture.notesName || 'Download Lecture Notes (PDF)'}
                    </a>
                  )}
                  {(lecture.attachments || []).map((att, idx) => (
                    <a
                      key={idx}
                      href={resolveAssetUrl(att.url)}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs font-semibold text-slate-800"
                    >
                      <FileText className="w-4 h-4" /> {att.name}
                    </a>
                  ))}
                </div>
              </div>
            )}

            <div className="pt-4 border-t border-slate-100 flex items-center justify-between gap-3">
              {prevLecture ? (
                <Link
                  to={`/student/lectures/${prevLecture._id}`}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-700 hover:bg-slate-50"
                >
                  <ArrowLeft className="w-3.5 h-3.5" /> Previous: {prevLecture.title}
                </Link>
              ) : <div />}

              {nextLecture && (
                <Link
                  to={`/student/lectures/${nextLecture._id}`}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#0D0F14] hover:bg-[#3F22D3] text-white text-xs font-bold"
                >
                  Next: {nextLecture.title} <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              )}
            </div>
          </div>
        </div>

        {/* Playlist */}
        <aside className="lg:col-span-4 bg-white rounded-2xl border border-slate-200 p-4 space-y-3">
          <h2 className="font-display text-sm font-bold text-slate-900">Subject Lecture Sessions</h2>
          <div className="space-y-1.5">
            {(playlist || []).map((item, idx) => (
              <Link
                key={item._id}
                to={`/student/lectures/${item._id}`}
                className={`flex items-center justify-between gap-2 p-3 rounded-xl text-xs transition-colors ${
                  item._id === lecture._id
                    ? 'bg-[#EFF6FF] text-[#2563EB] font-bold'
                    : 'hover:bg-slate-50 text-slate-700 font-medium'
                }`}
              >
                <span className="truncate">
                  {idx + 1}. {item.title}
                </span>
                <span className="text-[10px] text-slate-500 shrink-0">{item.durationLabel}</span>
              </Link>
            ))}
          </div>
        </aside>
      </div>
    </div>
  );
}
