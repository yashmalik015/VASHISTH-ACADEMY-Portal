import { useEffect, useState } from 'react';
import { Eye, Plus, Trash2, Trophy } from 'lucide-react';
import api, { resolveAssetUrl } from '../services/api';
import { useToast } from '../context/ToastContext';
import DataTable from '../components/ui/DataTable';
import Modal from '../components/ui/Modal';
import { LoadingSpinner, StatusBadge } from '../components/ui/StatusBadge';

// 1. LECTURE MANAGEMENT (Schedule Time + Notes/Thumbnail + Cancel Lecture Sync)
const formatLocalDateTimeInput = (dt) => {
  const d = new Date(dt || Date.now());
  const offset = d.getTimezoneOffset() * 60000;
  return new Date(d.getTime() - offset).toISOString().slice(0, 16);
};

export function AdminLecturesPage() {
  const toast = useToast();
  const [lectures, setLectures] = useState([]);
  const [classes, setClasses] = useState([]);
  const [subjects, setSubjects] = useState([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState(null);

  const defaultForm = () => ({
    title: '',
    description: '',
    classId: '',
    subjectId: '',
    topic: 'Core Concepts',
    startTime: formatLocalDateTimeInput(Date.now()),
    endTime: formatLocalDateTimeInput(Date.now() + 45 * 60000),
    roomNo: '',
    durationLabel: '00:45:00',
    xpReward: 30,
    isPublished: true,
  });

  const [form, setForm] = useState(defaultForm);
  const [thumbFile, setThumbFile] = useState(null);
  const [notesFile, setNotesFile] = useState(null);
  const [existingThumbUrl, setExistingThumbUrl] = useState('');
  const [existingNotesUrl, setExistingNotesUrl] = useState('');
  const [existingNotesName, setExistingNotesName] = useState('');
  const [removeThumbnail, setRemoveThumbnail] = useState(false);
  const [removeNotes, setRemoveNotes] = useState(false);

  const load = async () => {
    setLoading(true);
    const [lRes, cRes, sRes] = await Promise.all([
      api.get('/admin/lectures'),
      api.get('/admin/classes'),
      api.get('/admin/subjects'),
    ]);
    setLectures(lRes.data.lectures || []);
    setClasses(cRes.data.classes || []);
    setSubjects(sRes.data.subjects || []);
    setLoading(false);
  };
  useEffect(() => { load(); }, []);

  const openNewModal = () => {
    setEditingId(null);
    setForm(defaultForm());
    setThumbFile(null);
    setNotesFile(null);
    setExistingThumbUrl('');
    setExistingNotesUrl('');
    setExistingNotesName('');
    setRemoveThumbnail(false);
    setRemoveNotes(false);
    setModalOpen(true);
  };

  const openEditModal = (r) => {
    setEditingId(r._id);
    setForm({
      title: r.title || '',
      description: r.description || '',
      classId: r.classId?._id || r.classId || '',
      subjectId: r.subjectId?._id || r.subjectId || '',
      topic: r.topic || 'Core Concepts',
      startTime: formatLocalDateTimeInput(r.scheduledStart || r.releaseDate || Date.now()),
      endTime: formatLocalDateTimeInput(
        r.scheduledEnd || new Date(r.scheduledStart || r.releaseDate || Date.now()).getTime() + (r.durationSeconds || 2700) * 1000
      ),
      roomNo: r.roomNo || '',
      durationLabel: r.durationLabel || '00:45:00',
      xpReward: r.xpReward ?? 30,
      isPublished: r.isPublished ?? true,
    });
    setThumbFile(null);
    setNotesFile(null);
    setExistingThumbUrl(r.thumbnailUrl || '');
    setExistingNotesUrl(r.notesUrl || '');
    setExistingNotesName(r.notesName || '');
    setRemoveThumbnail(false);
    setRemoveNotes(false);
    setModalOpen(true);
  };

  const removeCurrentNotesNow = async () => {
    if (!editingId) return;
    try {
      await api.put(`/admin/lectures/${editingId}`, { removeNotes: true });
      setExistingNotesUrl('');
      setExistingNotesName('');
      setRemoveNotes(false);
      setNotesFile(null);
      toast.success('Current PDF notes removed.');
      load();
    } catch (err) {
      toast.error(err.friendlyMessage);
    }
  };

  const removeCurrentThumbNow = async () => {
    if (!editingId) return;
    try {
      await api.put(`/admin/lectures/${editingId}`, { removeThumbnail: true });
      setExistingThumbUrl('');
      setRemoveThumbnail(false);
      setThumbFile(null);
      toast.success('Current thumbnail removed.');
      load();
    } catch (err) {
      toast.error(err.friendlyMessage);
    }
  };

  const saveLecture = async (e) => {
    e.preventDefault();
    try {
      const fd = new FormData();
      Object.entries(form).forEach(([k, v]) => fd.append(k, v));
      if (removeThumbnail && !thumbFile) fd.append('removeThumbnail', 'true');
      if (removeNotes && !notesFile) fd.append('removeNotes', 'true');
      if (thumbFile) fd.append('thumbnail', thumbFile);
      if (notesFile) fd.append('notes', notesFile);

      if (editingId) {
        await api.put(`/admin/lectures/${editingId}`, fd);
        toast.success('Lecture details, notes & schedule updated!');
      } else {
        await api.post('/admin/lectures', fd);
        toast.success('Lecture published, added to calendar & students notified!');
      }
      setModalOpen(false);
      setEditingId(null);
      setThumbFile(null);
      setNotesFile(null);
      load();
    } catch (err) {
      toast.error(err.friendlyMessage);
    }
  };

  const remove = async (lec) => {
    if (!window.confirm(`Cancel & delete "${lec.title}"? This removes it from Lectures, Calendar, and Attendance.`)) return;
    await api.delete(`/admin/lectures/${lec._id}`);
    toast.success('Lecture cancelled and removed from schedule.');
    load();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-extrabold text-slate-900">Lecture Management</h1>
          <p className="text-sm text-slate-500">
            Schedule lectures with date/time, upload PDF notes &amp; thumbnails, or cancel/delete scheduled lectures.
          </p>
        </div>
        <button type="button" onClick={openNewModal} className="px-4 py-2.5 rounded-xl bg-[#3F22D3] text-white text-xs font-bold inline-flex items-center gap-1.5">
          <Plus className="w-4 h-4" /> Schedule / Add Lecture
        </button>
      </div>

      {loading ? <LoadingSpinner /> : (
        <DataTable
          caption="Lectures list"
          columns={[
            {
              key: 'title',
              label: 'Lecture',
              render: (r) => (
                <div>
                  <span className="font-bold text-slate-900 block">{r.title}</span>
                  <div className="flex flex-wrap gap-1.5 mt-0.5 text-[10px]">
                    {r.roomNo && <span className="text-slate-500">Room {r.roomNo}</span>}
                    {r.notesUrl && (
                      <a
                        href={resolveAssetUrl(r.notesUrl)}
                        target="_blank"
                        rel="noreferrer"
                        className="px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 font-semibold hover:underline"
                      >
                        PDF Notes Attached
                      </a>
                    )}
                  </div>
                </div>
              ),
            },
            { key: 'classId', label: 'Class', render: (r) => r.classId?.name || '-' },
            { key: 'subjectId', label: 'Subject', render: (r) => r.subjectId?.name || '-' },
            { key: 'topic', label: 'Topic' },
            {
              key: 'scheduledStart',
              label: 'Scheduled Date & Time',
              render: (r) => {
                const start = new Date(r.scheduledStart || r.releaseDate);
                const end = r.scheduledEnd ? new Date(r.scheduledEnd) : null;
                return (
                  <div className="text-xs text-slate-700">
                    <span className="font-semibold block">{start.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })}</span>
                    <span className="text-[11px] text-slate-500">
                      {start.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                      {end ? ` – ${end.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}` : ''}
                    </span>
                  </div>
                );
              },
            },
            { key: 'xpReward', label: 'XP', render: (r) => `⚡ ${r.xpReward}` },
            {
              key: 'actions',
              label: 'Actions',
              render: (r) => (
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => openEditModal(r)}
                    className="px-2.5 py-1 rounded-lg border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-slate-700"
                  >
                    Notes / Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => remove(r)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-bold"
                  >
                    <Trash2 className="w-3.5 h-3.5" /> Cancel
                  </button>
                </div>
              ),
            },
          ]}
          data={lectures}
        />
      )}

      <Modal isOpen={modalOpen} onClose={() => setModalOpen(false)} title={editingId ? 'Edit Lecture, Schedule & Notes' : 'Schedule & Publish New Lecture'} maxWidth="max-w-2xl">
        <form onSubmit={saveLecture} className="space-y-4">
          <div className="grid sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="lec-title" className="block text-xs font-bold text-slate-700 mb-1">Lecture Title</label>
              <input id="lec-title" required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="e.g. Calculus Part 1" className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm" />
            </div>
            <div>
              <label htmlFor="lec-topic" className="block text-xs font-bold text-slate-700 mb-1">Topic</label>
              <input id="lec-topic" value={form.topic} onChange={(e) => setForm({ ...form, topic: e.target.value })} placeholder="e.g. Integration & Limits" className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm" />
            </div>
          </div>

          <div className="grid sm:grid-cols-3 gap-3">
            <div>
              <label htmlFor="lec-class" className="block text-xs font-bold text-slate-700 mb-1">Class (1–12)</label>
              <select id="lec-class" required value={form.classId} onChange={(e) => setForm({ ...form, classId: e.target.value, subjectId: '' })} className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm bg-white">
                <option value="">Select Class</option>
                {classes.map((c) => <option key={c._id} value={c._id}>{c.name}</option>)}
              </select>
            </div>
            <div>
              <label htmlFor="lec-subject" className="block text-xs font-bold text-slate-700 mb-1">Subject</label>
              <select id="lec-subject" required value={form.subjectId} onChange={(e) => setForm({ ...form, subjectId: e.target.value })} className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm bg-white">
                <option value="">Select Subject</option>
                {subjects.filter((s) => !form.classId || s.classId?._id === form.classId).map((s) => <option key={s._id} value={s._id}>{s.name}</option>)}
              </select>
            </div>
            <div>
              <label htmlFor="lec-room" className="block text-xs font-bold text-slate-700 mb-1">Room No (Optional)</label>
              <input id="lec-room" value={form.roomNo} onChange={(e) => setForm({ ...form, roomNo: e.target.value })} placeholder="e.g. A-103" className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm" />
            </div>
          </div>

          <div className="grid sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="lec-start" className="block text-xs font-bold text-slate-700 mb-1">Scheduled Start Date &amp; Time</label>
              <input
                id="lec-start"
                type="datetime-local"
                required
                value={form.startTime}
                onChange={(e) => {
                  const val = e.target.value;
                  const s = new Date(val);
                  const en = new Date(form.endTime);
                  const diffSecs = Math.max(900, Math.round((en - s) / 1000));
                  const hrs = Math.floor(diffSecs / 3600);
                  const mins = Math.floor((diffSecs % 3600) / 60);
                  setForm({
                    ...form,
                    startTime: val,
                    ...(Number.isFinite(diffSecs) ? { durationLabel: `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:00` } : {}),
                  });
                }}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs"
              />
            </div>
            <div>
              <label htmlFor="lec-end" className="block text-xs font-bold text-slate-700 mb-1">Scheduled End Date &amp; Time</label>
              <input
                id="lec-end"
                type="datetime-local"
                required
                value={form.endTime}
                onChange={(e) => {
                  const val = e.target.value;
                  const s = new Date(form.startTime);
                  const en = new Date(val);
                  const diffSecs = Math.max(900, Math.round((en - s) / 1000));
                  const hrs = Math.floor(diffSecs / 3600);
                  const mins = Math.floor((diffSecs % 3600) / 60);
                  setForm({
                    ...form,
                    endTime: val,
                    ...(Number.isFinite(diffSecs) ? { durationLabel: `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:00` } : {}),
                  });
                }}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="lec-duration" className="block text-xs font-bold text-slate-700 mb-1">Duration (HH:MM:SS)</label>
              <input id="lec-duration" value={form.durationLabel} onChange={(e) => setForm({ ...form, durationLabel: e.target.value })} placeholder="00:45:00" className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm" />
            </div>
            <div>
              <label htmlFor="lec-xp" className="block text-xs font-bold text-slate-700 mb-1">XP Reward</label>
              <input id="lec-xp" type="number" value={form.xpReward} onChange={(e) => setForm({ ...form, xpReward: e.target.value })} className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm" />
            </div>
          </div>

          <div>
            <label htmlFor="lec-desc" className="block text-xs font-bold text-slate-700 mb-1">Lecture Summary / Class Notes Text</label>
            <textarea id="lec-desc" rows={3} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} placeholder="Write class summary, key formulas, or instructions..." className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm" />
          </div>

          <div className="grid sm:grid-cols-2 gap-3 text-xs">
            <div className="p-3 rounded-xl border border-slate-200 bg-slate-50/70 space-y-2">
              <label className="block font-bold text-slate-700">Thumbnail (Optional)</label>
              {existingThumbUrl && !removeThumbnail && !thumbFile && (
                <div className="flex items-center justify-between gap-2 p-2 rounded-lg bg-white border border-slate-200">
                  <a href={resolveAssetUrl(existingThumbUrl)} target="_blank" rel="noreferrer" className="text-[#2563EB] font-semibold hover:underline truncate">
                    View Current Thumbnail
                  </a>
                  <button
                    type="button"
                    onClick={removeCurrentThumbNow}
                    className="inline-flex items-center gap-1 px-2 py-1 rounded bg-rose-50 text-rose-700 font-bold hover:bg-rose-100 shrink-0"
                  >
                    <Trash2 className="w-3 h-3" /> Remove
                  </button>
                </div>
              )}
              <input
                key={`thumb-${editingId || 'new'}-${existingThumbUrl}`}
                type="file"
                accept="image/*"
                onChange={(e) => {
                  setThumbFile(e.target.files?.[0] || null);
                  setRemoveThumbnail(false);
                }}
                className="block w-full text-xs text-slate-600"
              />
            </div>

            <div className="p-3 rounded-xl border border-slate-200 bg-slate-50/70 space-y-2">
              <label className="block font-bold text-slate-700">PDF Notes (Optional)</label>
              {existingNotesUrl && !removeNotes && !notesFile && (
                <div className="flex items-center justify-between gap-2 p-2 rounded-lg bg-white border border-slate-200">
                  <a
                    href={resolveAssetUrl(existingNotesUrl)}
                    target="_blank"
                    rel="noreferrer"
                    className="text-[#2563EB] font-semibold hover:underline truncate"
                    title={existingNotesName || 'Current PDF Notes'}
                  >
                    {existingNotesName || 'View Current PDF Notes'}
                  </a>
                  <button
                    type="button"
                    onClick={removeCurrentNotesNow}
                    className="inline-flex items-center gap-1 px-2 py-1 rounded bg-rose-50 text-rose-700 font-bold hover:bg-rose-100 shrink-0"
                  >
                    <Trash2 className="w-3 h-3" /> Remove
                  </button>
                </div>
              )}
              <input
                key={`notes-${editingId || 'new'}-${existingNotesUrl}`}
                type="file"
                accept=".pdf"
                onChange={(e) => {
                  setNotesFile(e.target.files?.[0] || null);
                  setRemoveNotes(false);
                }}
                className="block w-full text-xs text-slate-600"
              />
              {notesFile && (
                <p className="text-[11px] font-semibold text-emerald-700 truncate">
                  Ready to upload: {notesFile.name} (replaces previous notes on save)
                </p>
              )}
            </div>
          </div>

          <button type="submit" className="w-full py-2.5 rounded-xl bg-[#3F22D3] text-white font-bold text-sm">
            {editingId ? 'Save Changes & Sync Calendar' : 'Publish Lecture & Add to Calendar'}
          </button>
        </form>
      </Modal>
    </div>
  );
}

// 2. ASSIGNMENT MANAGEMENT & EVALUATION (Multi-question + File Attachments)
export function AdminAssignmentsPage() {
  const toast = useToast();
  const [assignments, setAssignments] = useState([]);
  const [submissions, setSubmissions] = useState([]);
  const [classes, setClasses] = useState([]);
  const [subjects, setSubjects] = useState([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState('assignments');
  const [modalOpen, setModalOpen] = useState(false);
  const [evalTarget, setEvalTarget] = useState(null);
  const [evalForm, setEvalForm] = useState({ marksObtained: '', teacherFeedback: '', status: 'Completed' });

  const [form, setForm] = useState({
    title: '',
    description: '',
    instructions: '',
    classId: '',
    subjectId: '',
    type: 'In Class',
    difficulty: 'medium',
    totalMarks: 100,
    xpReward: 80,
    deadline: new Date(Date.now() + 5 * 86400000).toISOString().slice(0, 16),
    allowCodeSubmission: false,
    topics: '',
  });
  const [questions, setQuestions] = useState([
    { title: '', prompt: '', difficulty: 'medium', marks: 50 },
  ]);
  const [attachments, setAttachments] = useState([]);

  const load = async () => {
    setLoading(true);
    const [aRes, subRes, cRes, sRes] = await Promise.all([
      api.get('/admin/assignments'),
      api.get('/admin/assignments/all/submissions'),
      api.get('/admin/classes'),
      api.get('/admin/subjects'),
    ]);
    setAssignments(aRes.data.assignments || []);
    setSubmissions(subRes.data.submissions || []);
    setClasses(cRes.data.classes || []);
    setSubjects(sRes.data.subjects || []);
    setLoading(false);
  };
  useEffect(() => { load(); }, []);

  const createAssignment = async (e) => {
    e.preventDefault();
    try {
      const validQuestions = questions.filter((q) => q.title.trim());
      const fd = new FormData();
      Object.entries(form).forEach(([k, v]) => fd.append(k, v));
      fd.append('questions', JSON.stringify(validQuestions));
      for (const f of attachments) {
        fd.append('attachments', f);
      }

      await api.post('/admin/assignments', fd, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      toast.success('Assignment published!');
      setModalOpen(false);
      setQuestions([{ title: '', prompt: '', difficulty: 'medium', marks: 50 }]);
      setAttachments([]);
      load();
    } catch (err) {
      toast.error(err.friendlyMessage);
    }
  };

  const handleEvaluate = async (e) => {
    e.preventDefault();
    try {
      await api.post(`/admin/submissions/${evalTarget._id}/evaluate`, evalForm);
      toast.success('Submission evaluated and student notified!');
      setEvalTarget(null);
      load();
    } catch (err) {
      toast.error(err.friendlyMessage);
    }
  };

  const deleteAssignment = async (id) => {
    if (!window.confirm('Delete this assignment?')) return;
    await api.delete(`/admin/assignments/${id}`);
    toast.success('Assignment deleted.');
    load();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-extrabold text-slate-900">Assignment Management & Grading</h1>
          <p className="text-sm text-slate-500">Create multi-question assignments with attachments and evaluate student submissions.</p>
        </div>
        <button type="button" onClick={() => setModalOpen(true)} className="px-4 py-2.5 rounded-xl bg-[#3F22D3] text-white text-xs font-bold inline-flex items-center gap-1.5">
          <Plus className="w-4 h-4" /> Create Assignment
        </button>
      </div>

      <div className="flex gap-2 border-b border-slate-200 pb-2">
        <button type="button" onClick={() => setTab('assignments')} className={`px-4 py-1.5 rounded-xl text-xs font-bold ${tab === 'assignments' ? 'bg-[#3F22D3] text-white' : 'bg-white border border-slate-200'}`}>
          Assignments ({assignments.length})
        </button>
        <button type="button" onClick={() => setTab('submissions')} className={`px-4 py-1.5 rounded-xl text-xs font-bold ${tab === 'submissions' ? 'bg-[#3F22D3] text-white' : 'bg-white border border-slate-200'}`}>
          Student Submissions ({submissions.length})
        </button>
      </div>

      {loading ? <LoadingSpinner /> : tab === 'assignments' ? (
        <DataTable
          caption="Assignments"
          columns={[
            { key: 'title', label: 'Assignment', render: (r) => <span className="font-bold text-slate-900">{r.title}</span> },
            { key: 'subjectId', label: 'Subject', render: (r) => r.subjectId?.name || '-' },
            { key: 'difficulty', label: 'Difficulty', render: (r) => <StatusBadge status={r.difficulty} /> },
            { key: 'totalMarks', label: 'Marks' },
            { key: 'submissionsCount', label: 'Submissions' },
            { key: 'deadline', label: 'Deadline', render: (r) => new Date(r.deadline).toLocaleDateString() },
            {
              key: 'actions',
              label: 'Action',
              render: (r) => (
                <button type="button" onClick={() => deleteAssignment(r._id)} className="p-1.5 rounded-lg border border-slate-200 text-rose-600">
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              ),
            },
          ]}
          data={assignments}
        />
      ) : (
        <DataTable
          caption="Assignment submissions"
          columns={[
            { key: 'student', label: 'Student', render: (r) => <div><p className="font-bold">{r.studentId?.fullName}</p><p className="text-xs text-slate-500">{r.studentId?.studentId}</p></div> },
            { key: 'assignment', label: 'Assignment', render: (r) => r.assignmentId?.title },
            { key: 'status', label: 'Status', render: (r) => <StatusBadge status={r.status} /> },
            { key: 'marksObtained', label: 'Marks', render: (r) => `${r.marksObtained ?? '-'} / ${r.assignmentId?.totalMarks || 100}` },
            {
              key: 'actions',
              label: 'Evaluate',
              render: (r) => (
                <button
                  type="button"
                  onClick={() => {
                    setEvalTarget(r);
                    setEvalForm({ marksObtained: r.marksObtained ?? '', teacherFeedback: r.teacherFeedback || '', status: 'Completed' });
                  }}
                  className="px-3 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-bold"
                >
                  Evaluate
                </button>
              ),
            },
          ]}
          data={submissions}
        />
      )}

      <Modal isOpen={modalOpen} onClose={() => setModalOpen(false)} title="Create Assignment" maxWidth="max-w-3xl">
        <form onSubmit={createAssignment} className="space-y-4">
          <input required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="Assignment Title" className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm" />
          <div className="grid grid-cols-2 gap-3">
            <select required value={form.classId} onChange={(e) => setForm({ ...form, classId: e.target.value, subjectId: '' })} className="px-3 py-2.5 rounded-xl border border-slate-300 text-sm bg-white">
              <option value="">Select Class</option>
              {classes.map((c) => <option key={c._id} value={c._id}>{c.name}</option>)}
            </select>
            <select required value={form.subjectId} onChange={(e) => setForm({ ...form, subjectId: e.target.value })} className="px-3 py-2.5 rounded-xl border border-slate-300 text-sm bg-white">
              <option value="">Select Subject</option>
              {subjects.filter((s) => !form.classId || s.classId?._id === form.classId).map((s) => <option key={s._id} value={s._id}>{s.name}</option>)}
            </select>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <select value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value })} className="px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white">
              <option value="In Class">In Class</option>
              <option value="Post Class">Post Class</option>
              <option value="Homework">Homework</option>
            </select>
            <select value={form.difficulty} onChange={(e) => setForm({ ...form, difficulty: e.target.value })} className="px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white">
              <option value="easy">Easy</option>
              <option value="medium">Medium</option>
              <option value="hard">Hard</option>
            </select>
            <input type="number" value={form.totalMarks} onChange={(e) => setForm({ ...form, totalMarks: e.target.value })} placeholder="Total Marks" className="px-3 py-2 rounded-xl border border-slate-300 text-sm" />
            <input type="number" value={form.xpReward} onChange={(e) => setForm({ ...form, xpReward: e.target.value })} placeholder="XP Reward" className="px-3 py-2 rounded-xl border border-slate-300 text-sm" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <input type="datetime-local" value={form.deadline} onChange={(e) => setForm({ ...form, deadline: e.target.value })} className="px-3 py-2 rounded-xl border border-slate-300 text-sm" />
            <input value={form.topics} onChange={(e) => setForm({ ...form, topics: e.target.value })} placeholder="Topics (comma separated)" className="px-3 py-2 rounded-xl border border-slate-300 text-sm" />
          </div>
          <textarea rows={2} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} placeholder="Assignment Description" className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm" />
          <textarea rows={2} value={form.instructions} onChange={(e) => setForm({ ...form, instructions: e.target.value })} placeholder="Submission Instructions" className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm" />

          {/* Multi-question builder */}
          <div className="space-y-2 border-t border-slate-200 pt-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase text-slate-600">Questions ({questions.length})</span>
              <button
                type="button"
                onClick={() => setQuestions([...questions, { title: '', prompt: '', difficulty: form.difficulty, marks: 50 }])}
                className="text-xs font-bold text-[#3F22D3] hover:underline"
              >
                + Add Question
              </button>
            </div>
            {questions.map((q, idx) => (
              <div key={idx} className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold">Question {idx + 1}</span>
                  {questions.length > 1 && (
                    <button type="button" onClick={() => setQuestions(questions.filter((_, i) => i !== idx))} className="text-xs text-rose-600">Remove</button>
                  )}
                </div>
                <input
                  value={q.title}
                  onChange={(e) => {
                    const copy = [...questions];
                    copy[idx].title = e.target.value;
                    setQuestions(copy);
                  }}
                  placeholder="Question Title"
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs bg-white"
                />
                <textarea
                  rows={2}
                  value={q.prompt}
                  onChange={(e) => {
                    const copy = [...questions];
                    copy[idx].prompt = e.target.value;
                    setQuestions(copy);
                  }}
                  placeholder="Question Prompt / Problem Statement"
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs bg-white"
                />
              </div>
            ))}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
            <label className="flex items-center gap-2 font-semibold">
              <input type="checkbox" checked={form.allowCodeSubmission} onChange={(e) => setForm({ ...form, allowCodeSubmission: e.target.checked })} />
              Enable Code Submission Editor
            </label>
            <input type="file" multiple accept=".pdf,image/*" onChange={(e) => setAttachments(Array.from(e.target.files || []))} />
          </div>

          <button type="submit" className="w-full py-2.5 rounded-xl bg-[#3F22D3] text-white font-bold text-sm">Publish Assignment</button>
        </form>
      </Modal>

      <Modal isOpen={Boolean(evalTarget)} onClose={() => setEvalTarget(null)} title={`Evaluate: ${evalTarget?.studentId?.fullName}`}>
        {evalTarget && (
          <form onSubmit={handleEvaluate} className="space-y-4">
            <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs space-y-1">
              <p className="font-bold text-slate-900">Student Response:</p>
              <p className="text-slate-700 whitespace-pre-wrap">{evalTarget.textResponse || 'No text response'}</p>
              {evalTarget.codeResponse && <pre className="p-2 rounded bg-slate-900 text-emerald-300 text-[11px]">{evalTarget.codeResponse}</pre>}
            </div>
            <div className="grid grid-cols-2 gap-3">
              <input type="number" required max={evalTarget.assignmentId?.totalMarks || 100} min={0} value={evalForm.marksObtained} onChange={(e) => setEvalForm({ ...evalForm, marksObtained: e.target.value })} placeholder="Marks Obtained" className="px-3 py-2.5 rounded-xl border border-slate-300 text-sm" />
              <select value={evalForm.status} onChange={(e) => setEvalForm({ ...evalForm, status: e.target.value })} className="px-3 py-2.5 rounded-xl border border-slate-300 text-sm bg-white">
                <option value="Completed">Completed</option>
                <option value="Under Review">Under Review</option>
                <option value="Rejected">Rejected</option>
              </select>
            </div>
            <textarea rows={3} value={evalForm.teacherFeedback} onChange={(e) => setEvalForm({ ...evalForm, teacherFeedback: e.target.value })} placeholder="Teacher Feedback" className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm" />
            <button type="submit" className="w-full py-2.5 rounded-xl bg-[#3F22D3] text-white font-bold text-sm">Save Evaluation</button>
          </form>
        )}
      </Modal>
    </div>
  );
}

function ScorecardMarksModal({ target, onClose, onSaved }) {
  const toast = useToast();
  const [students, setStudents] = useState([]);
  const [marksMap, setMarksMap] = useState({});
  const [weightage, setWeightage] = useState(10);
  const [isPublished, setIsPublished] = useState(true);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!target) return;
    const cid = target.classId?._id || target.classId;
    const sid = target.subjectId?._id || target.subjectId;
    setLoading(true);
    Promise.all([
      api.get(`/admin/students?classId=${cid}`),
      api.get(`/admin/scorecards?classId=${cid}&subjectId=${sid}`),
    ])
      .then(([stRes, scRes]) => {
        const list = stRes.data.students || [];
        const scs = scRes.data.scorecards || [];
        setStudents(list);
        const initial = {};
        for (const st of list) {
          const sc = scs.find((s) => (s.studentId?._id || s.studentId) === st._id);
          const comp = sc?.components?.find(
            (c) => c.name.toLowerCase() === target.title.toLowerCase()
          );
          if (comp && comp.marksObtained !== null && comp.marksObtained !== undefined) {
            initial[st._id] = String(comp.marksObtained);
          }
        }
        setMarksMap(initial);
      })
      .finally(() => setLoading(false));
  }, [target]);

  if (!target) return null;

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const cid = target.classId?._id || target.classId;
      const sid = target.subjectId?._id || target.subjectId;
      const entries = students.map((st) => ({
        studentId: st._id,
        marksObtained: marksMap[st._id] ?? '',
      }));
      const res = await api.post('/admin/scorecards/bulk-component', {
        classId: cid,
        subjectId: sid,
        componentName: target.title,
        topic: target.topic || '',
        totalMarks: target.totalMarks || 100,
        currentWeightage: Number(weightage) || 10,
        isPublished,
        entries,
      });
      toast.success(res.data.message);
      onSaved?.();
      onClose();
    } catch (err) {
      toast.error(err.friendlyMessage);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal isOpen={Boolean(target)} onClose={onClose} title={`Enter Scorecard Marks: ${target.title}`}>
      <form onSubmit={handleSave} className="space-y-4">
        <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs flex flex-wrap gap-3 justify-between">
          <span><strong>Class:</strong> {target.classId?.name}</span>
          <span><strong>Subject:</strong> {target.subjectId?.name}</span>
          <span><strong>Topic:</strong> {target.topic || '-'}</span>
          <span><strong>Max Marks:</strong> {target.totalMarks}</span>
        </div>

        <div className="grid grid-cols-2 gap-3 items-center">
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Scorecard Weightage (%)</label>
            <input
              type="number"
              min={1}
              max={100}
              value={weightage}
              onChange={(e) => setWeightage(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
            />
          </div>
          <label className="flex items-center gap-2 text-xs font-semibold pt-5">
            <input type="checkbox" checked={isPublished} onChange={(e) => setIsPublished(e.target.checked)} />
            Publish immediately to student scorecards
          </label>
        </div>

        {loading ? (
          <LoadingSpinner label="Loading students..." />
        ) : students.length === 0 ? (
          <p className="text-xs text-slate-500 p-4 rounded-xl bg-slate-50">
            No students enrolled in {target.classId?.name}.
          </p>
        ) : (
          <div className="space-y-2 max-h-72 overflow-y-auto">
            {students.map((st) => (
              <div key={st._id} className="flex items-center justify-between gap-3 p-2.5 rounded-xl border border-slate-200 bg-white">
                <div>
                  <p className="text-sm font-bold text-slate-900">{st.fullName}</p>
                  <p className="text-[11px] text-slate-500">{st.studentId}</p>
                </div>
                <div className="flex items-center gap-2">
                  <input
                    type="number"
                    min={0}
                    max={target.totalMarks || 100}
                    placeholder="Marks"
                    value={marksMap[st._id] ?? ''}
                    onChange={(e) => setMarksMap({ ...marksMap, [st._id]: e.target.value })}
                    className="w-24 px-3 py-1.5 rounded-lg border border-slate-300 text-sm text-right"
                  />
                  <span className="text-xs text-slate-500">/ {target.totalMarks}</span>
                </div>
              </div>
            ))}
          </div>
        )}

        <button
          type="submit"
          disabled={saving || students.length === 0}
          className="w-full py-2.5 rounded-xl bg-[#3F22D3] text-white font-bold text-sm disabled:opacity-50"
        >
          {saving ? 'Saving Marks...' : 'Save Scorecard Marks'}
        </button>
      </form>
    </Modal>
  );
}

// 3. QUIZ MANAGEMENT (Online or Pen & Paper + Scorecard Marks)
const EMPTY_QUIZ_Q = () => ({
  type: 'mcq',
  questionText: '',
  optA: '',
  optB: '',
  optC: '',
  optD: '',
  correctLabel: 'A',
  correctTextAnswer: '',
  explanation: '',
  marks: 5,
});

export function AdminQuizzesPage() {
  const toast = useToast();
  const [quizzes, setQuizzes] = useState([]);
  const [classes, setClasses] = useState([]);
  const [subjects, setSubjects] = useState([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [marksTarget, setMarksTarget] = useState(null);

  const [form, setForm] = useState({
    title: '',
    description: '',
    classId: '',
    subjectId: '',
    topic: '',
    mode: 'pen_paper',
    totalMarks: 20,
    durationMinutes: 20,
    negativeMarking: 0,
    xpReward: 50,
    startDate: formatLocalDateTimeInput(Date.now()),
    endDate: formatLocalDateTimeInput(Date.now() + 7 * 86400000),
  });
  const [questions, setQuestions] = useState([EMPTY_QUIZ_Q()]);

  const load = async () => {
    setLoading(true);
    const [qRes, cRes, sRes] = await Promise.all([api.get('/admin/quizzes'), api.get('/admin/classes'), api.get('/admin/subjects')]);
    setQuizzes(qRes.data.quizzes || []);
    setClasses(cRes.data.classes || []);
    setSubjects(sRes.data.subjects || []);
    setLoading(false);
  };
  useEffect(() => { load(); }, []);

  const createQuiz = async (e) => {
    e.preventDefault();
    try {
      const formattedQuestions =
        form.mode === 'pen_paper'
          ? []
          : questions
              .filter((q) => q.questionText.trim())
              .map((q) => {
                if (q.type === 'true_false') {
                  return {
                    type: 'true_false',
                    questionText: q.questionText,
                    options: [
                      { label: 'A', text: 'True', isCorrect: q.correctLabel === 'A' },
                      { label: 'B', text: 'False', isCorrect: q.correctLabel === 'B' },
                    ],
                    explanation: q.explanation,
                    marks: Number(q.marks) || 5,
                  };
                }
                if (q.type === 'short_answer') {
                  return {
                    type: 'short_answer',
                    questionText: q.questionText,
                    options: [],
                    correctTextAnswer: q.correctTextAnswer,
                    explanation: q.explanation,
                    marks: Number(q.marks) || 5,
                  };
                }
                const opts = [
                  { label: 'A', text: q.optA, isCorrect: q.correctLabel.includes('A') },
                  { label: 'B', text: q.optB, isCorrect: q.correctLabel.includes('B') },
                  ...(q.optC ? [{ label: 'C', text: q.optC, isCorrect: q.correctLabel.includes('C') }] : []),
                  ...(q.optD ? [{ label: 'D', text: q.optD, isCorrect: q.correctLabel.includes('D') }] : []),
                ];
                return {
                  type: q.type,
                  questionText: q.questionText,
                  options: opts,
                  explanation: q.explanation,
                  marks: Number(q.marks) || 5,
                };
              });

      await api.post('/admin/quizzes', {
        ...form,
        questions: formattedQuestions,
      });
      toast.success('Quiz published!');
      setModalOpen(false);
      setQuestions([EMPTY_QUIZ_Q()]);
      load();
    } catch (err) {
      toast.error(err.friendlyMessage);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="font-display text-2xl font-extrabold text-slate-900">Quiz Management</h1>
          <p className="text-sm text-slate-500">Create Pen & Paper or Online quizzes and enter student scorecard marks directly.</p>
        </div>
        <button type="button" onClick={() => setModalOpen(true)} className="px-4 py-2.5 rounded-xl bg-[#3F22D3] text-white text-xs font-bold inline-flex items-center gap-1.5">
          <Plus className="w-4 h-4" /> Create Quiz
        </button>
      </div>

      {loading ? <LoadingSpinner /> : (
        <DataTable
          caption="Quizzes"
          columns={[
            { key: 'title', label: 'Quiz', render: (r) => <span className="font-bold text-slate-900">{r.title}</span> },
            { key: 'classId', label: 'Class', render: (r) => r.classId?.name || '-' },
            { key: 'subjectId', label: 'Subject', render: (r) => r.subjectId?.name || '-' },
            { key: 'topic', label: 'Topic', render: (r) => r.topic || '-' },
            { key: 'mode', label: 'Mode', render: (r) => <StatusBadge status={r.mode === 'pen_paper' ? 'Under Review' : 'Published'} /> },
            { key: 'totalMarks', label: 'Marks' },
            {
              key: 'endDate',
              label: 'Deadline',
              render: (r) =>
                r.endDate ? (
                  <span className="text-xs text-slate-600">
                    {new Date(r.endDate).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })}
                    {' • '}
                    {new Date(r.endDate).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                  </span>
                ) : (
                  '-'
                ),
            },
            {
              key: 'actions',
              label: 'Actions',
              render: (r) => (
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() => setMarksTarget(r)}
                    className="px-2.5 py-1 rounded-lg bg-slate-900 hover:bg-[#3F22D3] text-white text-xs font-bold"
                  >
                    Enter Marks
                  </button>
                  <button
                    type="button"
                    onClick={async () => { await api.put(`/admin/quizzes/${r._id}`, { isPublished: !r.isPublished }); load(); }}
                    className="px-2.5 py-1 rounded-lg border border-slate-200 text-xs font-semibold"
                  >
                    {r.isPublished ? 'Unpublish' : 'Publish'}
                  </button>
                  <button type="button" onClick={async () => { await api.delete(`/admin/quizzes/${r._id}`); load(); }} className="p-1.5 rounded-lg border border-slate-200 text-rose-600">
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ),
            },
          ]}
          data={quizzes}
        />
      )}

      <Modal isOpen={modalOpen} onClose={() => setModalOpen(false)} title="Create Quiz" maxWidth="max-w-3xl">
        <form onSubmit={createQuiz} className="space-y-4">
          <div className="grid sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="quiz-title" className="block text-xs font-bold text-slate-700 mb-1">Quiz Title</label>
              <input id="quiz-title" required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="e.g. Quiz 1" className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm" />
            </div>
            <div>
              <label htmlFor="quiz-topic" className="block text-xs font-bold text-slate-700 mb-1">Topic (Optional)</label>
              <input id="quiz-topic" value={form.topic} onChange={(e) => setForm({ ...form, topic: e.target.value })} placeholder="e.g. Calculus" className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm" />
            </div>
          </div>
          <div className="grid sm:grid-cols-3 gap-3">
            <div>
              <label htmlFor="quiz-class" className="block text-xs font-bold text-slate-700 mb-1">Class</label>
              <select id="quiz-class" required value={form.classId} onChange={(e) => setForm({ ...form, classId: e.target.value, subjectId: '' })} className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm bg-white">
                <option value="">Select Class</option>
                {classes.map((c) => <option key={c._id} value={c._id}>{c.name}</option>)}
              </select>
            </div>
            <div>
              <label htmlFor="quiz-subject" className="block text-xs font-bold text-slate-700 mb-1">Subject</label>
              <select id="quiz-subject" required value={form.subjectId} onChange={(e) => setForm({ ...form, subjectId: e.target.value })} className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm bg-white">
                <option value="">Select Subject</option>
                {subjects.filter((s) => !form.classId || s.classId?._id === form.classId).map((s) => <option key={s._id} value={s._id}>{s.name}</option>)}
              </select>
            </div>
            <div>
              <label htmlFor="quiz-mode" className="block text-xs font-bold text-slate-700 mb-1">Quiz Mode</label>
              <select id="quiz-mode" value={form.mode} onChange={(e) => setForm({ ...form, mode: e.target.value })} className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm bg-white font-semibold">
                <option value="pen_paper">Pen &amp; Paper (Offline)</option>
                <option value="online">Online Questions</option>
              </select>
            </div>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div>
              <label htmlFor="quiz-total-marks" className="block text-xs font-bold text-slate-700 mb-1">Total Marks</label>
              <input id="quiz-total-marks" type="number" required value={form.totalMarks} onChange={(e) => setForm({ ...form, totalMarks: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm" />
            </div>
            <div>
              <label htmlFor="quiz-duration" className="block text-xs font-bold text-slate-700 mb-1">Duration (Minutes)</label>
              <input id="quiz-duration" type="number" value={form.durationMinutes} onChange={(e) => setForm({ ...form, durationMinutes: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm" />
            </div>
            <div>
              <label htmlFor="quiz-xp" className="block text-xs font-bold text-slate-700 mb-1">XP Reward</label>
              <input id="quiz-xp" type="number" value={form.xpReward} onChange={(e) => setForm({ ...form, xpReward: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm" />
            </div>
          </div>
          <div className="grid sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="quiz-start" className="block text-xs font-bold text-slate-700 mb-1">Start Date &amp; Time</label>
              <input id="quiz-start" type="datetime-local" required value={form.startDate} onChange={(e) => setForm({ ...form, startDate: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs" />
            </div>
            <div>
              <label htmlFor="quiz-end" className="block text-xs font-bold text-slate-700 mb-1">Deadline (End Date &amp; Time)</label>
              <input id="quiz-end" type="datetime-local" required value={form.endDate} onChange={(e) => setForm({ ...form, endDate: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs" />
            </div>
          </div>

          {form.mode === 'pen_paper' ? (
            <p className="text-xs text-slate-600 bg-indigo-50 border border-indigo-100 rounded-xl p-3">
              <strong>Pen & Paper Mode:</strong> No online questions required. After creating the quiz, click <strong>Enter Marks</strong> on the quiz row to record student scores directly to their Scorecard.
            </p>
          ) : (
            <div className="space-y-3 border-t border-slate-200 pt-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase text-slate-600">Questions ({questions.length})</span>
                <button type="button" onClick={() => setQuestions([...questions, EMPTY_QUIZ_Q()])} className="text-xs font-bold text-[#3F22D3] hover:underline">
                  + Add Question
                </button>
              </div>
              {questions.map((q, idx) => (
                <div key={idx} className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold">Question {idx + 1}</span>
                    <div className="flex items-center gap-2">
                      <select
                        value={q.type}
                        onChange={(e) => {
                          const copy = [...questions];
                          copy[idx].type = e.target.value;
                          setQuestions(copy);
                        }}
                        className="px-2 py-1 rounded-lg border border-slate-300 text-xs bg-white"
                      >
                        <option value="mcq">Multiple Choice</option>
                        <option value="multi_select">Multiple Correct</option>
                        <option value="true_false">True / False</option>
                        <option value="short_answer">Short Answer</option>
                      </select>
                      {questions.length > 1 && (
                        <button type="button" onClick={() => setQuestions(questions.filter((_, i) => i !== idx))} className="text-xs text-rose-600">Remove</button>
                      )}
                    </div>
                  </div>

                  <input
                    value={q.questionText}
                    onChange={(e) => {
                      const copy = [...questions];
                      copy[idx].questionText = e.target.value;
                      setQuestions(copy);
                    }}
                    placeholder="Question Text"
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs bg-white"
                  />

                  {q.type === 'short_answer' ? (
                    <input
                      value={q.correctTextAnswer}
                      onChange={(e) => {
                        const copy = [...questions];
                        copy[idx].correctTextAnswer = e.target.value;
                        setQuestions(copy);
                      }}
                      placeholder="Expected Short Answer"
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs bg-white"
                    />
                  ) : q.type === 'true_false' ? (
                    <select
                      value={q.correctLabel}
                      onChange={(e) => {
                        const copy = [...questions];
                        copy[idx].correctLabel = e.target.value;
                        setQuestions(copy);
                      }}
                      className="px-3 py-2 rounded-lg border border-slate-300 text-xs bg-white"
                    >
                      <option value="A">Correct: True</option>
                      <option value="B">Correct: False</option>
                    </select>
                  ) : (
                    <>
                      <div className="grid grid-cols-2 gap-2">
                        <input value={q.optA} onChange={(e) => { const c = [...questions]; c[idx].optA = e.target.value; setQuestions(c); }} placeholder="Option A" className="px-3 py-2 rounded-lg border border-slate-300 text-xs bg-white" />
                        <input value={q.optB} onChange={(e) => { const c = [...questions]; c[idx].optB = e.target.value; setQuestions(c); }} placeholder="Option B" className="px-3 py-2 rounded-lg border border-slate-300 text-xs bg-white" />
                        <input value={q.optC} onChange={(e) => { const c = [...questions]; c[idx].optC = e.target.value; setQuestions(c); }} placeholder="Option C" className="px-3 py-2 rounded-lg border border-slate-300 text-xs bg-white" />
                        <input value={q.optD} onChange={(e) => { const c = [...questions]; c[idx].optD = e.target.value; setQuestions(c); }} placeholder="Option D" className="px-3 py-2 rounded-lg border border-slate-300 text-xs bg-white" />
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <input
                          value={q.correctLabel}
                          onChange={(e) => { const c = [...questions]; c[idx].correctLabel = e.target.value.toUpperCase(); setQuestions(c); }}
                          placeholder={q.type === 'multi_select' ? 'Correct Labels (e.g. A,C)' : 'Correct Label (A/B/C/D)'}
                          className="px-3 py-2 rounded-lg border border-slate-300 text-xs bg-white"
                        />
                        <input
                          type="number"
                          value={q.marks}
                          onChange={(e) => { const c = [...questions]; c[idx].marks = e.target.value; setQuestions(c); }}
                          placeholder="Marks"
                          className="px-3 py-2 rounded-lg border border-slate-300 text-xs bg-white"
                        />
                      </div>
                    </>
                  )}

                  <input
                    value={q.explanation}
                    onChange={(e) => { const c = [...questions]; c[idx].explanation = e.target.value; setQuestions(c); }}
                    placeholder="Explanation shown after submission"
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs bg-white"
                  />
                </div>
              ))}
            </div>
          )}

          <button type="submit" className="w-full py-2.5 rounded-xl bg-[#3F22D3] text-white font-bold text-sm">Publish Quiz</button>
        </form>
      </Modal>

      <ScorecardMarksModal target={marksTarget} onClose={() => setMarksTarget(null)} onSaved={load} />
    </div>
  );
}

// 4. CONTEST MANAGEMENT (Pen & Paper or Online Problems + Direct Scorecard Marks)
export function AdminContestsPage() {
  const toast = useToast();
  const [contests, setContests] = useState([]);
  const [classes, setClasses] = useState([]);
  const [subjects, setSubjects] = useState([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [marksTarget, setMarksTarget] = useState(null);

  const [form, setForm] = useState({
    title: '',
    description: '',
    classId: '',
    subjectId: '',
    topic: '',
    mode: 'pen_paper',
    totalMarks: 100,
    contestType: 'assignment_contest',
    startTime: new Date().toISOString().slice(0, 16),
    endTime: new Date(Date.now() + 3 * 86400000).toISOString().slice(0, 16),
    durationMinutes: 60,
    xpReward: 200,
    isMashup: false,
  });
  const [problems, setProblems] = useState([]);

  const load = async () => {
    setLoading(true);
    const [coRes, cRes, sRes] = await Promise.all([api.get('/admin/contests'), api.get('/admin/classes'), api.get('/admin/subjects')]);
    setContests(coRes.data.contests || []);
    setClasses(cRes.data.classes || []);
    setSubjects(sRes.data.subjects || []);
    setLoading(false);
  };
  useEffect(() => { load(); }, []);

  const createContest = async (e) => {
    e.preventDefault();
    try {
      const formattedProblems =
        form.mode === 'pen_paper'
          ? []
          : problems
              .filter((p) => p.title.trim())
              .map((p, idx) => {
                const opts = p.optA && p.optB
                  ? [
                      { label: 'A', text: p.optA, isCorrect: p.correctLabel === 'A' },
                      { label: 'B', text: p.optB, isCorrect: p.correctLabel === 'B' },
                      ...(p.optC ? [{ label: 'C', text: p.optC, isCorrect: p.correctLabel === 'C' }] : []),
                    ]
                  : [];
                return {
                  title: p.title || `${form.title} Problem ${idx + 1}`,
                  prompt: p.prompt || p.title,
                  difficulty: p.difficulty,
                  marks: Number(p.marks) || 50,
                  options: opts,
                };
              });

      await api.post('/admin/contests', {
        ...form,
        questions: formattedProblems,
      });
      toast.success('Contest created & announced!');
      setModalOpen(false);
      setProblems([]);
      load();
    } catch (err) {
      toast.error(err.friendlyMessage);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="font-display text-2xl font-extrabold text-slate-900">Contest Management</h1>
          <p className="text-sm text-slate-500">Create Pen & Paper or Online contests (problems optional) and enter marks directly to student scorecards.</p>
        </div>
        <button type="button" onClick={() => setModalOpen(true)} className="px-4 py-2.5 rounded-xl bg-[#3F22D3] text-white text-xs font-bold inline-flex items-center gap-1.5">
          <Plus className="w-4 h-4" /> Create Contest
        </button>
      </div>

      {loading ? <LoadingSpinner /> : (
        <DataTable
          caption="Contests"
          columns={[
            { key: 'title', label: 'Contest', render: (r) => <span className="font-bold text-slate-900">{r.title}</span> },
            { key: 'classId', label: 'Class', render: (r) => r.classId?.name || '-' },
            { key: 'subjectId', label: 'Subject', render: (r) => r.subjectId?.name || '-' },
            { key: 'topic', label: 'Topic', render: (r) => r.topic || '-' },
            { key: 'mode', label: 'Mode', render: (r) => <StatusBadge status={r.mode === 'pen_paper' ? 'Under Review' : 'Published'} /> },
            { key: 'totalMarks', label: 'Marks' },
            {
              key: 'endDate',
              label: 'Deadline',
              render: (r) =>
                r.endDate ? (
                  <span className="text-xs text-slate-600">
                    {new Date(r.endDate).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })}
                    {' • '}
                    {new Date(r.endDate).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                  </span>
                ) : (
                  '-'
                ),
            },
            {
              key: 'actions',
              label: 'Actions',
              render: (r) => (
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setMarksTarget(r)}
                    className="px-2.5 py-1.5 rounded-lg bg-slate-900 hover:bg-[#3F22D3] text-white text-xs font-bold"
                  >
                    Enter Marks
                  </button>
                  <button type="button" onClick={async () => { await api.delete(`/admin/contests/${r._id}`); load(); }} className="p-1.5 rounded-lg border border-slate-200 text-rose-600">
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ),
            },
          ]}
          data={contests}
        />
      )}

      <Modal isOpen={modalOpen} onClose={() => setModalOpen(false)} title="Schedule Contest" maxWidth="max-w-3xl">
        <form onSubmit={createContest} className="space-y-4">
          <div className="grid sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="contest-title" className="block text-xs font-bold text-slate-700 mb-1">Contest Title</label>
              <input id="contest-title" required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="e.g. Contest 1" className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm" />
            </div>
            <div>
              <label htmlFor="contest-topic" className="block text-xs font-bold text-slate-700 mb-1">Topic (Optional)</label>
              <input id="contest-topic" value={form.topic} onChange={(e) => setForm({ ...form, topic: e.target.value })} placeholder="e.g. Electrostatics" className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm" />
            </div>
          </div>
          <div className="grid sm:grid-cols-3 gap-3">
            <div>
              <label htmlFor="contest-class" className="block text-xs font-bold text-slate-700 mb-1">Class</label>
              <select id="contest-class" required value={form.classId} onChange={(e) => setForm({ ...form, classId: e.target.value, subjectId: '' })} className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm bg-white">
                <option value="">Select Class</option>
                {classes.map((c) => <option key={c._id} value={c._id}>{c.name}</option>)}
              </select>
            </div>
            <div>
              <label htmlFor="contest-subject" className="block text-xs font-bold text-slate-700 mb-1">Subject</label>
              <select id="contest-subject" required value={form.subjectId} onChange={(e) => setForm({ ...form, subjectId: e.target.value })} className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm bg-white">
                <option value="">Select Subject</option>
                {subjects.filter((s) => !form.classId || s.classId?._id === form.classId).map((s) => <option key={s._id} value={s._id}>{s.name}</option>)}
              </select>
            </div>
            <div>
              <label htmlFor="contest-mode" className="block text-xs font-bold text-slate-700 mb-1">Contest Mode</label>
              <select id="contest-mode" value={form.mode} onChange={(e) => setForm({ ...form, mode: e.target.value })} className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm bg-white font-semibold">
                <option value="pen_paper">Pen &amp; Paper (Offline)</option>
                <option value="online">Online Problems</option>
              </select>
            </div>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div>
              <label htmlFor="contest-total-marks" className="block text-xs font-bold text-slate-700 mb-1">Total Marks</label>
              <input id="contest-total-marks" type="number" required value={form.totalMarks} onChange={(e) => setForm({ ...form, totalMarks: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm" />
            </div>
            <div>
              <label htmlFor="contest-duration" className="block text-xs font-bold text-slate-700 mb-1">Duration (Minutes)</label>
              <input id="contest-duration" type="number" value={form.durationMinutes} onChange={(e) => setForm({ ...form, durationMinutes: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm" />
            </div>
            <div>
              <label htmlFor="contest-xp" className="block text-xs font-bold text-slate-700 mb-1">XP Reward</label>
              <input id="contest-xp" type="number" value={form.xpReward} onChange={(e) => setForm({ ...form, xpReward: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm" />
            </div>
          </div>
          <div className="grid sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="contest-start" className="block text-xs font-bold text-slate-700 mb-1">Start Date &amp; Time</label>
              <input id="contest-start" type="datetime-local" value={form.startTime} onChange={(e) => setForm({ ...form, startTime: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs" />
            </div>
            <div>
              <label htmlFor="contest-end" className="block text-xs font-bold text-slate-700 mb-1">End Date &amp; Time</label>
              <input id="contest-end" type="datetime-local" value={form.endTime} onChange={(e) => setForm({ ...form, endTime: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs" />
            </div>
          </div>

          {form.mode === 'pen_paper' ? (
            <p className="text-xs text-slate-600 bg-indigo-50 border border-indigo-100 rounded-xl p-3">
              <strong>Pen & Paper Mode:</strong> No online problems required. After publishing, click <strong>Enter Marks</strong> on this contest to add marks per student directly into their Scorecard.
            </p>
          ) : (
            <div className="space-y-3 border-t border-slate-200 pt-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase text-slate-600">Contest Problems ({problems.length}) — Optional</span>
                <button
                  type="button"
                  onClick={() => setProblems([...problems, { title: '', prompt: '', difficulty: 'medium', marks: 50, optA: '', optB: '', optC: '', correctLabel: 'A' }])}
                  className="text-xs font-bold text-[#3F22D3] hover:underline"
                >
                  + Add Problem
                </button>
              </div>
              {problems.map((p, idx) => (
                <div key={idx} className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold">Problem {idx + 1}</span>
                    <button type="button" onClick={() => setProblems(problems.filter((_, i) => i !== idx))} className="text-xs text-rose-600">Remove</button>
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    <input value={p.title} onChange={(e) => { const c = [...problems]; c[idx].title = e.target.value; setProblems(c); }} placeholder="Problem Title" className="col-span-2 px-3 py-2 rounded-lg border border-slate-300 text-xs bg-white" />
                    <input type="number" value={p.marks} onChange={(e) => { const c = [...problems]; c[idx].marks = e.target.value; setProblems(c); }} placeholder="Marks" className="px-3 py-2 rounded-lg border border-slate-300 text-xs bg-white" />
                  </div>
                  <textarea rows={2} value={p.prompt} onChange={(e) => { const c = [...problems]; c[idx].prompt = e.target.value; setProblems(c); }} placeholder="Problem Statement" className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs bg-white" />
                  <div className="grid grid-cols-3 gap-2">
                    <input value={p.optA} onChange={(e) => { const c = [...problems]; c[idx].optA = e.target.value; setProblems(c); }} placeholder="Option A (optional)" className="px-3 py-1.5 rounded-lg border border-slate-300 text-xs bg-white" />
                    <input value={p.optB} onChange={(e) => { const c = [...problems]; c[idx].optB = e.target.value; setProblems(c); }} placeholder="Option B (optional)" className="px-3 py-1.5 rounded-lg border border-slate-300 text-xs bg-white" />
                    <select value={p.correctLabel} onChange={(e) => { const c = [...problems]; c[idx].correctLabel = e.target.value; setProblems(c); }} className="px-2 py-1.5 rounded-lg border border-slate-300 text-xs bg-white">
                      <option value="A">Correct: A</option>
                      <option value="B">Correct: B</option>
                      <option value="C">Correct: C</option>
                    </select>
                  </div>
                </div>
              ))}
            </div>
          )}

          <button type="submit" className="w-full py-2.5 rounded-xl bg-[#3F22D3] text-white font-bold text-sm">Publish Contest</button>
        </form>
      </Modal>

      <ScorecardMarksModal target={marksTarget} onClose={() => setMarksTarget(null)} onSaved={load} />
    </div>
  );
}

// 5. MOCK INTERVIEWS & 6. QUESTIONS / QOTD
export function AdminMockInterviewsPage() {
  const toast = useToast();
  const [interviews, setInterviews] = useState([]);
  const [classes, setClasses] = useState([]);
  const [subjects, setSubjects] = useState([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState({ title: '', category: 'Board Oral Prep', classId: '', subjectId: '', instructions: '', prompt: '' });

  const load = async () => {
    setLoading(true);
    const [mRes, cRes, sRes] = await Promise.all([api.get('/admin/mock-interviews'), api.get('/admin/classes'), api.get('/admin/subjects')]);
    setInterviews(mRes.data.interviews || []);
    setClasses(cRes.data.classes || []);
    setSubjects(sRes.data.subjects || []);
    setLoading(false);
  };
  useEffect(() => { load(); }, []);

  const create = async (e) => {
    e.preventDefault();
    await api.post('/admin/mock-interviews', {
      ...form,
      questions: [{ prompt: form.prompt || 'Explain the core principle.', marks: 100 }],
    });
    toast.success('Mock interview published!');
    setModalOpen(false);
    load();
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="font-display text-2xl font-extrabold text-slate-900">Mock Interviews</h1>
          <p className="text-sm text-slate-500">Create oral viva & coding mock interviews and evaluate attempts.</p>
        </div>
        <button type="button" onClick={() => setModalOpen(true)} className="px-4 py-2.5 rounded-xl bg-[#3F22D3] text-white text-xs font-bold inline-flex items-center gap-1.5">
          <Plus className="w-4 h-4" /> Create Mock Interview
        </button>
      </div>
      {loading ? <LoadingSpinner /> : (
        <DataTable
          caption="Mock interviews"
          columns={[
            { key: 'title', label: 'Title', render: (r) => <span className="font-bold">{r.title}</span> },
            { key: 'category', label: 'Category' },
            { key: 'subjectId', label: 'Subject', render: (r) => r.subjectId?.name || '-' },
            { key: 'attempts', label: 'Attempts', render: (r) => r.attempts?.length || 0 },
          ]}
          data={interviews}
        />
      )}
      <Modal isOpen={modalOpen} onClose={() => setModalOpen(false)} title="New Mock Interview">
        <form onSubmit={create} className="space-y-3">
          <input required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="Interview Title" className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm" />
          <div className="grid grid-cols-2 gap-3">
            <select required value={form.classId} onChange={(e) => setForm({ ...form, classId: e.target.value, subjectId: '' })} className="px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white">
              <option value="">Select Class</option>
              {classes.map((c) => <option key={c._id} value={c._id}>{c.name}</option>)}
            </select>
            <select required value={form.subjectId} onChange={(e) => setForm({ ...form, subjectId: e.target.value })} className="px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white">
              <option value="">Select Subject</option>
              {subjects.filter((s) => !form.classId || s.classId?._id === form.classId).map((s) => <option key={s._id} value={s._id}>{s.name}</option>)}
            </select>
          </div>
          <textarea required rows={2} value={form.prompt} onChange={(e) => setForm({ ...form, prompt: e.target.value })} placeholder="Interview Question Prompt" className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm" />
          <button type="submit" className="w-full py-2.5 rounded-xl bg-[#3F22D3] text-white font-bold text-sm">Publish</button>
        </form>
      </Modal>
    </div>
  );
}

export function AdminQuestionsPage() {
  const toast = useToast();
  const [qotds, setQotds] = useState([]);
  const [loading, setLoading] = useState(true);
  const [form, setForm] = useState({ title: '', prompt: '', subjectTag: 'Mathematics', optA: '', optB: '', optC: '', optD: '', correct: 'A', explanation: '', xpReward: 40 });

  const load = () => {
    api.get('/admin/qotd').then((res) => setQotds(res.data.questions || [])).finally(() => setLoading(false));
  };
  useEffect(() => { load(); }, []);

  const publishQOTD = async (e) => {
    e.preventDefault();
    await api.post('/admin/qotd', {
      title: form.title,
      prompt: form.prompt,
      subjectTag: form.subjectTag,
      explanation: form.explanation,
      xpReward: form.xpReward,
      options: [
        { label: 'A', text: form.optA, isCorrect: form.correct === 'A' },
        { label: 'B', text: form.optB, isCorrect: form.correct === 'B' },
        ...(form.optC ? [{ label: 'C', text: form.optC, isCorrect: form.correct === 'C' }] : []),
        ...(form.optD ? [{ label: 'D', text: form.optD, isCorrect: form.correct === 'D' }] : []),
      ],
    });
    toast.success('Question of the Day published!');
    setForm({ title: '', prompt: '', subjectTag: 'Mathematics', optA: '', optB: '', optC: '', optD: '', correct: 'A', explanation: '', xpReward: 40 });
    load();
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-extrabold text-slate-900">Questions & Question of the Day</h1>
        <p className="text-sm text-slate-500">Publish daily challenges for students across the academy.</p>
      </div>

      <form onSubmit={publishQOTD} className="bg-white rounded-2xl border border-slate-200 p-6 space-y-3">
        <h2 className="font-bold text-base text-slate-900">Publish Question of the Day</h2>
        <div className="grid sm:grid-cols-2 gap-3">
          <input required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="Challenge Title" className="px-3 py-2 rounded-xl border border-slate-300 text-sm" />
          <input value={form.subjectTag} onChange={(e) => setForm({ ...form, subjectTag: e.target.value })} placeholder="Subject Tag" className="px-3 py-2 rounded-xl border border-slate-300 text-sm" />
        </div>
        <textarea required rows={2} value={form.prompt} onChange={(e) => setForm({ ...form, prompt: e.target.value })} placeholder="Question Prompt" className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm" />
        <div className="grid sm:grid-cols-2 gap-2">
          <input required value={form.optA} onChange={(e) => setForm({ ...form, optA: e.target.value })} placeholder="Option A" className="px-3 py-2 rounded-xl border border-slate-300 text-sm" />
          <input required value={form.optB} onChange={(e) => setForm({ ...form, optB: e.target.value })} placeholder="Option B" className="px-3 py-2 rounded-xl border border-slate-300 text-sm" />
          <input value={form.optC} onChange={(e) => setForm({ ...form, optC: e.target.value })} placeholder="Option C" className="px-3 py-2 rounded-xl border border-slate-300 text-sm" />
          <input value={form.optD} onChange={(e) => setForm({ ...form, optD: e.target.value })} placeholder="Option D" className="px-3 py-2 rounded-xl border border-slate-300 text-sm" />
        </div>
        <div className="grid sm:grid-cols-2 gap-3">
          <select value={form.correct} onChange={(e) => setForm({ ...form, correct: e.target.value })} className="px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white">
            <option value="A">Correct Answer: A</option>
            <option value="B">Correct Answer: B</option>
            <option value="C">Correct Answer: C</option>
            <option value="D">Correct Answer: D</option>
          </select>
          <input value={form.explanation} onChange={(e) => setForm({ ...form, explanation: e.target.value })} placeholder="Explanation" className="px-3 py-2 rounded-xl border border-slate-300 text-sm" />
        </div>
        <button type="submit" className="px-5 py-2.5 rounded-xl bg-[#3F22D3] text-white text-xs font-bold">Publish Daily Question</button>
      </form>

      {loading ? <LoadingSpinner /> : (
        <DataTable
          caption="Published QOTDs"
          columns={[
            { key: 'title', label: 'Title', render: (r) => <span className="font-bold">{r.title}</span> },
            { key: 'subjectTag', label: 'Subject' },
            { key: 'xpReward', label: 'XP' },
            { key: 'attempts', label: 'Attempts', render: (r) => r.attempts?.length || 0 },
          ]}
          data={qotds}
        />
      )}
    </div>
  );
}
