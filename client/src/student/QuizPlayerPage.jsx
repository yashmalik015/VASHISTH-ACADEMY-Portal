import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, CheckCircle2, Clock, RotateCcw, XCircle, Zap } from 'lucide-react';
import api from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { LoadingSpinner } from '../components/ui/StatusBadge';

export default function QuizPlayerPage() {
  const { id } = useParams();
  const toast = useToast();
  const { refreshMe } = useAuth();

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [answers, setAnswers] = useState({});
  const [textAnswers, setTextAnswers] = useState({});
  const [secondsLeft, setSecondsLeft] = useState(0);
  const [mode, setMode] = useState('attempt'); // 'attempt' | 'review'
  const [activeResult, setActiveResult] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  const loadQuiz = async () => {
    setLoading(true);
    try {
      const res = await api.get(`/students/quizzes/${id}`);
      setData(res.data);
      setSecondsLeft((res.data.quiz?.durationMinutes || 20) * 60);
      if (res.data.attempts?.length > 0 && res.data.reviewQuestions) {
        setActiveResult(res.data.attempts[0]);
        setMode('review');
      } else {
        setMode('attempt');
      }
    } catch (err) {
      toast.error(err.friendlyMessage);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadQuiz();
  }, [id]);

  useEffect(() => {
    if (mode !== 'attempt' || secondsLeft <= 0) return;
    const timer = setInterval(() => {
      setSecondsLeft((s) => Math.max(0, s - 1));
    }, 1000);
    return () => clearInterval(timer);
  }, [mode, secondsLeft]);

  const toggleOption = (questionId, label, isMulti) => {
    setAnswers((prev) => {
      const cur = prev[questionId] || [];
      if (!isMulti) return { ...prev, [questionId]: [label] };
      const exists = cur.includes(label);
      return {
        ...prev,
        [questionId]: exists ? cur.filter((l) => l !== label) : [...cur, label],
      };
    });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!data?.questions) return;
    setSubmitting(true);
    try {
      const payload = data.questions.map((q) => ({
        questionId: q._id,
        selectedOptions: answers[q._id] || [],
        textAnswer: textAnswers[q._id] || '',
      }));
      const res = await api.post(`/students/quizzes/${id}/submit`, { answers: payload });
      toast.success(res.data.message);
      await refreshMe();
      setActiveResult(res.data.attempt);
      setData((prev) => ({
        ...prev,
        reviewQuestions: res.data.reviewQuestions,
        attempts: [res.data.attempt, ...(prev?.attempts || [])],
      }));
      setMode('review');
    } catch (err) {
      toast.error(err.friendlyMessage);
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) return <LoadingSpinner label="Loading quiz..." />;
  if (!data?.quiz) return null;

  const { quiz, questions, attempts, reviewQuestions } = data;
  const displayQuestions = mode === 'review' && reviewQuestions ? reviewQuestions : questions;
  const mins = Math.floor(secondsLeft / 60);
  const secs = secondsLeft % 60;

  const startRetake = () => {
    setAnswers({});
    setTextAnswers({});
    setSecondsLeft((quiz.durationMinutes || 20) * 60);
    setMode('attempt');
  };

  return (
    <div className="max-w-5xl mx-auto space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          to={`/student/subjects/${quiz.subjectId?._id}?tab=quiz`}
          className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-600 hover:text-slate-900"
        >
          <ArrowLeft className="w-4 h-4" /> Back to {quiz.subjectId?.name} Quizzes
        </Link>

        {mode === 'review' && (
          <button
            type="button"
            onClick={startRetake}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold"
          >
            <RotateCcw className="w-3.5 h-3.5" /> Revise / Retake
          </button>
        )}
      </div>

      <h1 className="font-display text-2xl font-extrabold text-slate-900">{quiz.title}</h1>

      {quiz.mode === 'pen_paper' || questions.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-2">
          <span className="inline-flex px-2.5 py-1 rounded-full bg-amber-100 text-amber-800 text-xs font-bold">
            Pen &amp; Paper (Offline Quiz)
          </span>
          <p className="text-sm text-slate-700 pt-1">
            Subject: <strong>{quiz.subjectId?.name || 'Subject'}</strong>
            {quiz.topic ? ` • Topic: ${quiz.topic}` : ''} • Total Marks: <strong>{quiz.totalMarks}</strong>
          </p>
          <p className="text-xs text-slate-500">
            Scheduled Date: {new Date(quiz.startDate).toLocaleString()}
            {quiz.endDate ? ` • Deadline: ${new Date(quiz.endDate).toLocaleString()}` : ''}. This quiz is conducted offline on paper—no online questions need to be submitted here. Your marks will be updated in your{' '}
            <Link to="/student/scorecard" className="text-[#3F22D3] font-semibold underline">
              Scorecard
            </Link>
            .
          </p>
        </div>
      ) : (
      <div className="grid lg:grid-cols-12 gap-6 items-start">
        {/* Left Sticky Summary Card matching Reference Image 10 */}
        <aside className="lg:col-span-4 bg-slate-100/80 border border-slate-200 rounded-2xl p-5 space-y-4 lg:sticky lg:top-20">
          <div>
            <p className="text-xs text-slate-500 font-medium">Total Questions</p>
            <p className="text-lg font-extrabold text-slate-900">{displayQuestions.length} Questions</p>
          </div>
          <div>
            <p className="text-xs text-slate-500 font-medium">Test Date</p>
            <p className="text-base font-bold text-slate-900">{new Date(quiz.startDate).toLocaleDateString()}</p>
          </div>
          <div>
            <p className="text-xs text-slate-500 font-medium">Your XP</p>
            <p className="text-base font-bold text-slate-900 inline-flex items-center gap-1.5">
              <Zap className="w-4 h-4 text-[#E5A413]" /> {activeResult?.xpAwarded || 0}/{quiz.xpReward}
            </p>
          </div>

          {mode === 'attempt' ? (
            <div className="p-3 rounded-xl bg-white border border-slate-200 flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-600 flex items-center gap-1.5">
                <Clock className="w-4 h-4 text-[#F73918]" /> Time Remaining
              </span>
              <span className="font-mono font-extrabold text-sm text-slate-900">
                {String(mins).padStart(2, '0')}:{String(secs).padStart(2, '0')}
              </span>
            </div>
          ) : activeResult && (
            <div className="p-3.5 rounded-xl bg-white border border-emerald-200">
              <p className="text-xs font-semibold text-slate-500">Latest Result</p>
              <p className="text-xl font-extrabold text-emerald-700 mt-0.5">
                {activeResult.score}/{activeResult.totalMarks} ({activeResult.percentage}%)
              </p>
            </div>
          )}

          {/* Question Navigator */}
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-2">Question Navigation</p>
            <div className="flex flex-wrap gap-1.5">
              {displayQuestions.map((q, idx) => {
                const answered = (answers[q._id]?.length > 0) || Boolean(textAnswers[q._id]);
                return (
                  <a
                    key={q._id}
                    href={`#quiz-q-${idx}`}
                    className={`w-8 h-8 rounded-lg text-xs font-bold flex items-center justify-center border ${
                      answered
                        ? 'bg-[#3F22D3] text-white border-[#3F22D3]'
                        : 'bg-white text-slate-700 border-slate-200'
                    }`}
                  >
                    {idx + 1}
                  </a>
                );
              })}
            </div>
          </div>

          {attempts?.length > 0 && (
            <div className="pt-3 border-t border-slate-200 space-y-1.5">
              <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Attempt History</p>
              {attempts.slice(0, 4).map((att, idx) => (
                <button
                  key={att._id}
                  type="button"
                  onClick={() => {
                    setActiveResult(att);
                    setMode('review');
                  }}
                  className="w-full flex items-center justify-between text-xs p-2 rounded-lg bg-white border border-slate-200 hover:border-[#3F22D3]"
                >
                  <span>Attempt {attempts.length - idx}</span>
                  <span className="font-bold text-slate-900">{att.percentage}%</span>
                </button>
              ))}
            </div>
          )}
        </aside>

        {/* Questions Stack */}
        <form onSubmit={handleSubmit} className="lg:col-span-8 space-y-6">
          {displayQuestions.map((q, idx) => {
            const gradedAns =
              mode === 'review' && activeResult
                ? activeResult.answers?.find((a) => a.questionId === q._id)
                : null;
            const chosenLabels = mode === 'review' ? gradedAns?.selectedOptions || [] : answers[q._id] || [];

            return (
              <div
                key={q._id}
                id={`quiz-q-${idx}`}
                className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4"
              >
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                    Question {idx + 1}/{displayQuestions.length} • {q.type.replace('_', ' ')}
                  </span>
                  <span className="text-xs font-bold text-amber-700">
                    ⚡ {gradedAns ? gradedAns.marksAwarded : 0}/{q.marks}
                  </span>
                </div>

                <p className="text-base font-bold text-slate-900">{q.questionText}</p>
                {q.codeSnippet && (
                  <pre className="p-3.5 rounded-xl bg-slate-950 text-pink-300 font-mono text-xs overflow-x-auto">
                    {q.codeSnippet}
                  </pre>
                )}

                {q.type === 'short_answer' ? (
                  <div className="space-y-2">
                    <input
                      type="text"
                      disabled={mode === 'review'}
                      value={mode === 'review' ? gradedAns?.textAnswer || '' : textAnswers[q._id] || ''}
                      onChange={(e) => setTextAnswers({ ...textAnswers, [q._id]: e.target.value })}
                      placeholder="Type your exact short answer..."
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
                    />
                    {mode === 'review' && q.explanation && (
                      <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-700">
                        <strong>Expected:</strong> {q.correctTextAnswer}. {q.explanation}
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {(q.options || []).map((opt) => {
                      const isChosen = chosenLabels.includes(opt.label);
                      const isCorrect = mode === 'review' && opt.isCorrect;
                      const isWrongChosen = mode === 'review' && isChosen && !opt.isCorrect;

                      return (
                        <button
                          key={opt.label}
                          type="button"
                          disabled={mode === 'review'}
                          onClick={() => toggleOption(q._id, opt.label, q.type === 'multi_select')}
                          className={`w-full text-left p-3.5 rounded-xl border transition-all ${
                            isCorrect
                              ? 'bg-slate-100 border-emerald-400'
                              : isWrongChosen
                                ? 'bg-rose-50 border-rose-300'
                                : isChosen
                                  ? 'bg-indigo-50 border-[#3F22D3]'
                                  : 'bg-white border-slate-200 hover:bg-slate-50'
                          }`}
                        >
                          <div className="flex items-start gap-3">
                            <span className="w-6 h-6 rounded-md border border-slate-300 bg-white text-xs font-bold flex items-center justify-center shrink-0">
                              {isCorrect ? (
                                <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                              ) : isWrongChosen ? (
                                <XCircle className="w-4 h-4 text-rose-600" />
                              ) : (
                                opt.label
                              )}
                            </span>
                            <div className="flex-1">
                              <p className="text-sm font-medium text-slate-900">{opt.text}</p>
                              {mode === 'review' && isCorrect && q.explanation && (
                                <p className="mt-2 pt-2 border-t border-slate-200 text-xs text-slate-600">
                                  <strong>Explanation:</strong> {q.explanation}
                                </p>
                              )}
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}

                {mode === 'review' && gradedAns && (
                  <div className="text-right">
                    <span className={`text-[11px] font-bold uppercase ${gradedAns.isCorrect ? 'text-emerald-600' : 'text-rose-600'}`}>
                      {gradedAns.isCorrect ? 'Correct' : gradedAns.selectedOptions?.length ? 'Incorrect' : 'Not Attempted'}
                    </span>
                  </div>
                )}
              </div>
            );
          })}

          {mode === 'attempt' && (
            <button
              type="submit"
              disabled={submitting}
              className="w-full py-3.5 rounded-xl bg-[#3F22D3] hover:bg-[#331BB3] text-white font-bold text-sm shadow-md transition-colors disabled:opacity-60"
            >
              {submitting ? 'Evaluating Quiz...' : 'Submit Quiz & View Explanations'}
            </button>
          )}
        </form>
      </div>
      )}
    </div>
  );
}
