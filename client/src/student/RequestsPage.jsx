import { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Briefcase,
  ChevronLeft,
  FileText,
  HelpCircle,
  Info,
  Plus,
  Trophy,
} from 'lucide-react';
import api from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import Modal from '../components/ui/Modal';
import { LoadingSpinner, StatusBadge } from '../components/ui/StatusBadge';

const REQUEST_CATEGORIES = [
  {
    value: 'Attendance Waiver',
    title: 'Attendance waiver',
    description: 'Manage your attendance waiver requests and track their status.',
    icon: Briefcase,
    iconBg: 'bg-amber-50 text-amber-500',
  },
  {
    value: 'Missed Contest Request',
    title: 'Missed Contest Request',
    description: 'Manage your contest or quiz absence requests and track their status.',
    icon: Trophy,
    iconBg: 'bg-purple-50 text-purple-600',
  },
  {
    value: 'Doubt Clarification',
    title: 'Doubt & Academic Support',
    description: 'Request doubt clarification, assignment extension, or subject guidance.',
    icon: HelpCircle,
    iconBg: 'bg-blue-50 text-blue-600',
  },
  {
    value: 'Other Requests',
    title: 'Other requests',
    description: 'Submit requests for fees, documents, technical issues, and other concerns.',
    icon: Info,
    iconBg: 'bg-slate-100 text-slate-600',
  },
];

export default function RequestsPage() {
  const { user } = useAuth();
  const toast = useToast();
  const [requests, setRequests] = useState([]);
  const [loading, setLoading] = useState(true);

  const [modalOpen, setModalOpen] = useState(false);
  const [step, setStep] = useState(1);
  const [selectedCategory, setSelectedCategory] = useState('');
  const [subjectId, setSubjectId] = useState('');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const loadRequests = () => {
    setLoading(true);
    api
      .get('/students/requests')
      .then((res) => setRequests(res.data.requests || []))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadRequests();
  }, []);

  const openRaiseModal = () => {
    setStep(1);
    setSelectedCategory('');
    setSubjectId('');
    setTitle('');
    setDescription('');
    setModalOpen(true);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await api.post('/students/requests', {
        category: selectedCategory,
        subjectId,
        title,
        description,
      });
      toast.success('Request raised successfully!');
      setModalOpen(false);
      loadRequests();
    } catch (err) {
      toast.error(err.friendlyMessage);
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) return <LoadingSpinner label="Loading your requests..." />;

  return (
    <div className="min-h-[calc(100dvh-3.5rem)] bg-white flex flex-col justify-between">
      <div>
        {/* Soft Blue Top Header Banner matching screenshot 1 */}
        <div className="bg-[#EAF2FF] border-b border-blue-100 px-5 sm:px-8 py-6 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="font-display text-xl font-extrabold text-slate-900">My Requests</h1>
            <p className="text-xs text-slate-600 mt-1">
              Manage and track all your submitted user requests in one place
            </p>
          </div>
          <button
            type="button"
            onClick={openRaiseModal}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#0266FF] hover:bg-blue-700 text-white text-xs font-bold shadow-xs transition-colors"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Raise a request</span>
          </button>
        </div>

        {/* Body */}
        <div className="px-5 sm:px-8 py-10">
          {requests.length === 0 ? (
            <div className="max-w-md mx-auto py-12 text-center space-y-4">
              {/* Subtle document empty illustration matching screenshot 1 */}
              <div className="relative w-32 h-28 mx-auto flex items-center justify-center">
                <div className="w-20 h-24 rounded-2xl border border-dashed border-blue-300 bg-blue-50/40 flex flex-col items-center justify-center p-3 shadow-2xs">
                  <div className="w-5 h-5 rounded-full border border-blue-400 text-blue-500 text-[10px] font-bold flex items-center justify-center self-end mb-2">
                    !
                  </div>
                  <div className="w-10 h-1.5 rounded-full bg-blue-300/70 mb-1.5" />
                  <div className="w-8 h-1.5 rounded-full bg-blue-200/70 self-start ml-2" />
                </div>
              </div>

              <div>
                <h2 className="text-sm font-bold text-slate-900">No requests raised</h2>
                <p className="text-xs text-slate-500 mt-1">You can view all your raised requests here</p>
              </div>

              <button
                type="button"
                onClick={openRaiseModal}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-blue-400 text-[#0266FF] hover:bg-blue-50 text-xs font-bold transition-colors"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Raise a request</span>
              </button>
            </div>
          ) : (
            <div className="max-w-4xl space-y-3">
              {requests.map((r) => (
                <div key={r._id} className="rounded-xl border border-slate-200 p-5 space-y-2 bg-white hover:border-slate-300 transition-colors">
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2">
                      <span className="px-2.5 py-0.5 rounded-md bg-blue-50 text-[#0266FF] text-xs font-bold">
                        {r.category}
                      </span>
                      {r.subjectId?.name && (
                        <span className="text-xs font-medium text-slate-500">{r.subjectId.name}</span>
                      )}
                    </div>
                    <StatusBadge status={r.status} />
                  </div>
                  <h3 className="text-sm font-bold text-slate-900">{r.title}</h3>
                  <p className="text-xs text-slate-600">{r.description}</p>
                  {r.adminResponse && (
                    <div className="p-3 rounded-lg bg-blue-50/60 border border-blue-100 text-xs text-slate-800">
                      <strong>Academy Response:</strong> {r.adminResponse}
                    </div>
                  )}
                  <p className="text-[11px] text-slate-400">
                    Submitted {new Date(r.createdAt).toLocaleString()}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Footer matching screenshot 1 */}
      <footer className="border-t border-slate-100 px-5 sm:px-8 py-6 bg-white flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-xs text-slate-500">
        <div className="flex items-center gap-2.5">
          <img src="/logo.jpg" alt="Vashisth Academy" className="w-6 h-6 rounded object-contain" />
          <div>
            <p className="font-bold text-slate-800">Vashisth Academy</p>
            <p className="text-[11px] text-slate-400">
              Copyright © {new Date().getFullYear()} Vashisth Academy. All rights reserved.
            </p>
          </div>
        </div>
        <div className="flex flex-wrap gap-4 text-xs font-medium text-slate-600">
          <span>Support</span>
          <span>Terms & Conditions</span>
          <span>Privacy Policy</span>
        </div>
      </footer>

      {/* 2-Step Raise Request Modal matching screenshot 2 */}
      <Modal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        title="My requests"
        maxWidth="max-w-md"
      >
        {step === 1 ? (
          <div className="space-y-4">
            <p className="text-xs text-slate-500 -mt-2">
              View and track your attendance, contest, and academic requests.
            </p>

            <div className="space-y-2.5">
              {REQUEST_CATEGORIES.map((cat) => {
                const isSelected = selectedCategory === cat.value;
                return (
                  <button
                    key={cat.value}
                    type="button"
                    onClick={() => setSelectedCategory(cat.value)}
                    className={`w-full text-left p-3.5 rounded-xl border transition-all flex items-start gap-3 ${
                      isSelected
                        ? 'border-[#0266FF] bg-blue-50/40 ring-1 ring-[#0266FF]'
                        : 'border-slate-200 hover:border-slate-300 bg-white'
                    }`}
                  >
                    <div className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${cat.iconBg}`}>
                      <cat.icon className="w-4 h-4" />
                    </div>
                    <div>
                      <p className="text-sm font-bold text-slate-900">{cat.title}</p>
                      <p className="text-xs text-slate-500 mt-0.5 leading-snug">{cat.description}</p>
                    </div>
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              disabled={!selectedCategory}
              onClick={() => setStep(2)}
              className={`w-full py-2.5 rounded-lg text-xs font-bold transition-colors ${
                selectedCategory
                  ? 'bg-[#0266FF] hover:bg-blue-700 text-white'
                  : 'bg-slate-200 text-slate-400 cursor-not-allowed'
              }`}
            >
              Continue
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            <button
              type="button"
              onClick={() => setStep(1)}
              className="inline-flex items-center gap-1 text-xs font-semibold text-slate-600 hover:text-slate-900"
            >
              <ChevronLeft className="w-3.5 h-3.5" /> Back to categories ({selectedCategory})
            </button>

            <div>
              <label htmlFor="req-subj" className="block text-xs font-bold text-slate-700 mb-1">
                Subject (Optional)
              </label>
              <select
                id="req-subj"
                value={subjectId}
                onChange={(e) => setSubjectId(e.target.value)}
                className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm bg-white"
              >
                <option value="">General / All Subjects</option>
                {(user?.enrolledSubjects || []).map((s) => (
                  <option key={s._id} value={s._id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="req-title" className="block text-xs font-bold text-slate-700 mb-1">
                Request Title
              </label>
              <input
                id="req-title"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Brief summary of your request"
                className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm"
              />
            </div>

            <div>
              <label htmlFor="req-desc" className="block text-xs font-bold text-slate-700 mb-1">
                Details
              </label>
              <textarea
                id="req-desc"
                required
                rows={4}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Describe dates, reason, or supporting details..."
                className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-2.5 rounded-lg bg-[#0266FF] hover:bg-blue-700 text-white text-xs font-bold disabled:opacity-60"
            >
              {submitting ? 'Submitting Request...' : 'Submit Request'}
            </button>
          </form>
        )}
      </Modal>
    </div>
  );
}
