import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Trophy, Zap } from 'lucide-react';
import api from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import DataTable from '../components/ui/DataTable';
import { LoadingSpinner, StatusBadge } from '../components/ui/StatusBadge';

export default function ContestArenaPage() {
  const { id } = useParams();
  const toast = useToast();
  const { refreshMe } = useAuth();

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [selectedOptions, setSelectedOptions] = useState({});
  const [textAnswers, setTextAnswers] = useState({});
  const [submitting, setSubmitting] = useState(false);

  const loadContest = async () => {
    setLoading(true);
    try {
      const res = await api.get(`/students/contests/${id}`);
      setData(res.data);
    } catch (err) {
      toast.error(err.friendlyMessage);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadContest();
  }, [id]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!data?.questions) return;
    setSubmitting(true);
    try {
      const answers = data.questions.map((q) => ({
        questionId: q._id,
        selectedOption: selectedOptions[q._id] || '',
        codeOrTextAnswer: textAnswers[q._id] || '',
      }));
      const res = await api.post(`/students/contests/${id}/submit`, {
        answers,
        timeTakenSeconds: 600,
      });
      toast.success(res.data.message);
      await refreshMe();
      loadContest();
    } catch (err) {
      toast.error(err.friendlyMessage);
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) return <LoadingSpinner label="Entering contest arena..." />;
  if (!data?.contest) return null;

  const { contest, questions, mySubmission, leaderboard } = data;

  return (
    <div className="max-w-5xl mx-auto space-y-6">
      <Link
        to={`/student/subjects/${contest.subjectId?._id}?tab=contest`}
        className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-600 hover:text-slate-900"
      >
        <ArrowLeft className="w-4 h-4" /> Back to Contests
      </Link>

      <div className="rounded-2xl bg-[#0D0F14] text-white p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <StatusBadge status={contest.status} />
            <span className="text-xs text-slate-400">
              {contest.mode === 'pen_paper' ? 'Pen & Paper (Offline)' : `${contest.durationMinutes} mins`} • {contest.totalMarks} Marks
            </span>
          </div>
          <h1 className="font-display text-2xl font-extrabold mt-2">{contest.title}</h1>
          {contest.topic && <p className="text-xs font-semibold text-indigo-300 mt-0.5">Topic: {contest.topic}</p>}
          <p className="text-xs text-slate-300 mt-1">{contest.description}</p>
        </div>
        <div className="text-right shrink-0">
          <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-amber-500/20 text-amber-300 text-xs font-bold">
            <Zap className="w-3.5 h-3.5" /> {contest.xpReward} XP
          </span>
          {mySubmission && (
            <p className="text-xs font-bold text-emerald-400 mt-2">
              Your Score: {mySubmission.totalScore}/{mySubmission.totalMarks}
            </p>
          )}
        </div>
      </div>

      {/* Questions or Pen & Paper Notice */}
      {contest.mode === 'pen_paper' || questions.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-2">
          <h2 className="font-display text-lg font-bold text-slate-900">Pen &amp; Paper Offline Contest</h2>
          <p className="text-sm text-slate-600">
            This contest is conducted offline in class ({contest.subjectId?.name || 'Subject'}
            {contest.topic ? ` • Topic: ${contest.topic}` : ''}). No online problem submission is required.
          </p>
          <p className="text-xs text-slate-500">
            Total Marks: <strong>{contest.totalMarks}</strong> • Schedule:{' '}
            {new Date(contest.startDate).toLocaleString()} – {new Date(contest.endDate).toLocaleString()}. Once evaluated, your marks will appear in your{' '}
            <Link to="/student/scorecard" className="text-[#3F22D3] font-semibold underline">
              Scorecard
            </Link>
            .
          </p>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4">
          {questions.map((q, idx) => (
            <div key={q._id} className="bg-white rounded-2xl border border-slate-200 p-6 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-[#3F22D3]">Problem {idx + 1}</span>
                <div className="flex items-center gap-2">
                  <StatusBadge status={q.difficulty} />
                  <span className="text-xs font-bold">{q.marks} Marks</span>
                </div>
              </div>
              <h2 className="font-bold text-base text-slate-900">{q.title}</h2>
              <p className="text-sm text-slate-700">{q.prompt}</p>

              {q.options && q.options.length > 0 ? (
                <div className="space-y-2 pt-2">
                  {q.options.map((o) => (
                    <label
                      key={o.label}
                      className={`flex items-center gap-3 p-3 rounded-xl border cursor-pointer text-sm ${
                        selectedOptions[q._id] === o.label
                          ? 'border-[#3F22D3] bg-indigo-50 font-semibold'
                          : 'border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      <input
                        type="radio"
                        name={`con-${q._id}`}
                        checked={selectedOptions[q._id] === o.label}
                        onChange={() => setSelectedOptions({ ...selectedOptions, [q._id]: o.label })}
                      />
                      <span>
                        <strong>{o.label}.</strong> {o.text}
                      </span>
                    </label>
                  ))}
                </div>
              ) : (
                <textarea
                  rows={4}
                  value={textAnswers[q._id] || ''}
                  onChange={(e) => setTextAnswers({ ...textAnswers, [q._id]: e.target.value })}
                  placeholder="Write your solution or algorithm explanation..."
                  className="w-full p-3 rounded-xl border border-slate-300 font-mono text-xs"
                />
              )}
            </div>
          ))}

          {contest.status !== 'upcoming' && (
            <button
              type="submit"
              disabled={submitting}
              className="w-full py-3 rounded-xl bg-[#3F22D3] hover:bg-[#331BB3] text-white font-bold text-sm"
            >
              {submitting ? 'Submitting Contest...' : mySubmission ? 'Update Contest Submission' : 'Submit Contest'}
            </button>
          )}
        </form>
      )}

      {/* Contest Leaderboard */}
      <section className="space-y-3">
        <h2 className="font-display text-lg font-bold text-slate-900 flex items-center gap-2">
          <Trophy className="w-5 h-5 text-[#E5A413]" /> Contest Leaderboard
        </h2>
        <DataTable
          caption="Contest leaderboard"
          columns={[
            { key: 'rank', label: 'Rank', render: (_r, idx) => <span className="font-bold">#{idx + 1}</span> },
            { key: 'student', label: 'Student', render: (r) => <span className="font-semibold">{r.studentId?.fullName || 'Student'}</span> },
            { key: 'studentId', label: 'ID', render: (r) => <span className="text-xs text-slate-500">{r.studentId?.studentId}</span> },
            { key: 'score', label: 'Score', render: (r) => <span className="font-bold text-[#3F22D3]">{r.totalScore}/{r.totalMarks}</span> },
          ]}
          data={leaderboard || []}
          emptyMessage="No contest submissions yet. Be the first on the leaderboard!"
        />
      </section>
    </div>
  );
}
