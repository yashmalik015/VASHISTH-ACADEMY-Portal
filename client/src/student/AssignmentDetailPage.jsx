import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, CheckCircle2, FileText, Upload, Zap } from 'lucide-react';
import api, { resolveAssetUrl } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { LoadingSpinner, StatusBadge } from '../components/ui/StatusBadge';

export default function AssignmentDetailPage() {
  const { id } = useParams();
  const toast = useToast();
  const { refreshMe } = useAuth();

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [textResponse, setTextResponse] = useState('');
  const [codeResponse, setCodeResponse] = useState('');
  const [files, setFiles] = useState([]);
  const [submitting, setSubmitting] = useState(false);

  const loadAssignment = async () => {
    setLoading(true);
    try {
      const res = await api.get(`/students/assignments/${id}`);
      setData(res.data);
      if (res.data.latestSubmission) {
        setTextResponse(res.data.latestSubmission.textResponse || '');
        setCodeResponse(res.data.latestSubmission.codeResponse || '');
      }
    } catch (err) {
      toast.error(err.friendlyMessage);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAssignment();
  }, [id]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const formData = new FormData();
      formData.append('textResponse', textResponse);
      formData.append('codeResponse', codeResponse);
      for (const f of files) {
        formData.append('files', f);
      }
      const res = await api.post(`/students/assignments/${id}/submit`, formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      toast.success(res.data.message);
      setFiles([]);
      await refreshMe();
      loadAssignment();
    } catch (err) {
      toast.error(err.friendlyMessage);
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) return <LoadingSpinner label="Loading assignment..." />;
  if (!data?.assignment) return null;

  const { assignment, questions, submissions, latestSubmission } = data;

  return (
    <div className="space-y-6 max-w-5xl mx-auto">
      <Link
        to={`/student/subjects/${assignment.subjectId?._id}?tab=assignments`}
        className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-600 hover:text-slate-900"
      >
        <ArrowLeft className="w-4 h-4" /> Back to Assignments
      </Link>

      <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-bold text-[#3F22D3]">{assignment.subjectId?.name}</span>
              <StatusBadge status={assignment.difficulty} />
              <StatusBadge status={latestSubmission?.status || 'Not Started'} />
            </div>
            <h1 className="font-display text-2xl font-extrabold text-slate-900 mt-2">{assignment.title}</h1>
            <p className="text-xs text-slate-500 mt-1">
              Total Marks: <strong>{assignment.totalMarks}</strong> • Deadline: <strong>{new Date(assignment.deadline).toLocaleString()}</strong>
            </p>
          </div>

          <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-amber-50 border border-amber-200 text-xs font-bold text-amber-800">
            <Zap className="w-3.5 h-3.5 text-[#E5A413]" /> {assignment.xpReward} XP Reward
          </span>
        </div>

        <p className="text-sm text-slate-700 leading-relaxed">{assignment.description}</p>

        {assignment.instructions && (
          <div className="rounded-xl bg-slate-50 border border-slate-200 p-4 text-xs text-slate-700">
            <strong className="block text-slate-900 mb-1">Instructions:</strong>
            {assignment.instructions}
          </div>
        )}

        {(assignment.attachments || []).length > 0 && (
          <div className="flex flex-wrap gap-2">
            {assignment.attachments.map((att, i) => (
              <a
                key={i}
                href={resolveAssetUrl(att.url)}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs font-semibold text-slate-800 hover:bg-indigo-50"
              >
                <FileText className="w-4 h-4 text-[#3F22D3]" /> {att.name}
              </a>
            ))}
          </div>
        )}
      </div>

      {/* Questions */}
      {questions.length > 0 && (
        <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
          <h2 className="font-display text-lg font-bold text-slate-900">Assignment Questions ({questions.length})</h2>
          <div className="space-y-3">
            {questions.map((q, idx) => (
              <div key={q._id} className="p-4 rounded-xl border border-slate-200 bg-slate-50/50 space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-[#3F22D3]">Question {idx + 1}</span>
                  <div className="flex items-center gap-2">
                    <StatusBadge status={q.difficulty} />
                    <span className="text-xs font-bold text-slate-700">{q.marks} Marks</span>
                  </div>
                </div>
                <h3 className="text-sm font-bold text-slate-900">{q.title}</h3>
                <p className="text-sm text-slate-700">{q.prompt}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Teacher Evaluation Feedback */}
      {latestSubmission && (latestSubmission.marksObtained !== null || latestSubmission.teacherFeedback) && (
        <div className="rounded-2xl bg-emerald-50 border border-emerald-200 p-5 space-y-2">
          <div className="flex items-center gap-2 text-emerald-900 font-bold text-sm">
            <CheckCircle2 className="w-5 h-5 text-emerald-600" />
            Teacher Evaluation
          </div>
          <p className="text-sm font-bold text-slate-900">
            Marks Obtained: {latestSubmission.marksObtained ?? '-'} / {assignment.totalMarks}
          </p>
          {latestSubmission.teacherFeedback && (
            <p className="text-sm text-slate-700">Feedback: {latestSubmission.teacherFeedback}</p>
          )}
        </div>
      )}

      {/* Submission Interface */}
      <form onSubmit={handleSubmit} className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
        <h2 className="font-display text-lg font-bold text-slate-900">Submit Your Work</h2>

        {assignment.allowTextResponse !== false && (
          <div>
            <label htmlFor="asg-text" className="block text-sm font-semibold text-slate-700 mb-1">
              Written Answer / Reasoning
            </label>
            <textarea
              id="asg-text"
              rows={5}
              value={textResponse}
              onChange={(e) => setTextResponse(e.target.value)}
              placeholder="Write your detailed solution or summary..."
              className="w-full p-3.5 rounded-xl border border-slate-300 text-sm"
            />
          </div>
        )}

        {assignment.allowCodeSubmission && (
          <div>
            <label htmlFor="asg-code" className="block text-sm font-semibold text-slate-700 mb-1">
              Code Solution
            </label>
            <textarea
              id="asg-code"
              rows={6}
              value={codeResponse}
              onChange={(e) => setCodeResponse(e.target.value)}
              placeholder="// Paste or write your code solution here..."
              className="w-full p-3.5 rounded-xl border border-slate-300 font-mono text-xs bg-slate-950 text-emerald-300"
            />
          </div>
        )}

        {assignment.allowFileUpload !== false && (
          <div>
            <label htmlFor="asg-files" className="block text-sm font-semibold text-slate-700 mb-1">
              Attach PDF / Images (Optional)
            </label>
            <label
              htmlFor="asg-files"
              className="flex items-center justify-center gap-2 p-4 rounded-xl border-2 border-dashed border-slate-300 hover:border-[#3F22D3] cursor-pointer text-xs font-semibold text-slate-600"
            >
              <Upload className="w-4 h-4 text-[#3F22D3]" />
              <span>{files.length > 0 ? `${files.length} file(s) selected` : 'Click to choose PDF or image files'}</span>
              <input
                id="asg-files"
                type="file"
                multiple
                accept=".pdf,image/*,.doc,.docx,.txt"
                onChange={(e) => setFiles(Array.from(e.target.files || []))}
                className="sr-only"
              />
            </label>
          </div>
        )}

        <button
          type="submit"
          disabled={submitting}
          className="px-6 py-3 rounded-xl bg-[#3F22D3] hover:bg-[#331BB3] text-white font-semibold text-sm transition-colors disabled:opacity-60"
        >
          {submitting ? 'Submitting Assignment...' : latestSubmission ? 'Resubmit Assignment' : 'Submit Assignment'}
        </button>
      </form>

      {/* Submission History */}
      {submissions.length > 0 && (
        <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-3">
          <h2 className="font-display text-base font-bold text-slate-900">Submission History</h2>
          <div className="space-y-2">
            {submissions.map((s) => (
              <div key={s._id} className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-xl bg-slate-50 border border-slate-100 text-xs">
                <div>
                  <span className="font-bold text-slate-900">Attempt #{s.attemptNumber}</span>
                  <span className="text-slate-500 ml-2">{new Date(s.submittedAt).toLocaleString()}</span>
                </div>
                <div className="flex items-center gap-3">
                  {(s.attachments || []).map((att, i) => (
                    <a key={i} href={resolveAssetUrl(att.url)} target="_blank" rel="noreferrer" className="text-[#3F22D3] underline">
                      {att.name}
                    </a>
                  ))}
                  <StatusBadge status={s.status} />
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
