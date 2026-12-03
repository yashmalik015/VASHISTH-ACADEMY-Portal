import { useEffect, useState } from 'react';
import { Edit2, Eye, KeyRound, Plus, Target, Trash2, UserCheck, UserX } from 'lucide-react';
import api from '../services/api';
import { useToast } from '../context/ToastContext';
import DataTable from '../components/ui/DataTable';
import Modal from '../components/ui/Modal';
import SearchFilterBar from '../components/ui/SearchFilterBar';
import { LoadingSpinner, StatusBadge } from '../components/ui/StatusBadge';

// 1. STUDENT MANAGEMENT
export function AdminStudentsPage() {
  const toast = useToast();
  const [students, setStudents] = useState([]);
  const [classes, setClasses] = useState([]);
  const [subjects, setSubjects] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [classFilter, setClassFilter] = useState('all');

  const [createOpen, setCreateOpen] = useState(false);
  const [createForm, setCreateForm] = useState({ fullName: '', email: '', password: '', phone: '', guardianName: '', guardianPhone: '', classId: '' });

  const [editStudent, setEditStudent] = useState(null);
  const [perfModal, setPerfModal] = useState(null);
  const [resetTarget, setResetTarget] = useState(null);
  const [newPwd, setNewPwd] = useState('');
  const [mentorModalStudent, setMentorModalStudent] = useState(null);
  const [mentorForm, setMentorForm] = useState({
    kind: 'target',
    title: '',
    mentorAdvice: '',
    subjectId: '',
    weekLabel: 'This Week',
    metricType: 'lectures',
    targetValue: 5,
  });

  const loadAll = async () => {
    setLoading(true);
    try {
      const [stRes, clsRes, subRes] = await Promise.all([
        api.get(`/admin/students?search=${encodeURIComponent(search)}&classId=${classFilter}`),
        api.get('/admin/classes'),
        api.get('/admin/subjects'),
      ]);
      setStudents(stRes.data.students || []);
      setClasses(clsRes.data.classes || []);
      setSubjects(subRes.data.subjects || []);
      if (!createForm.classId && clsRes.data.classes?.length) {
        setCreateForm((p) => ({ ...p, classId: clsRes.data.classes[clsRes.data.classes.length - 1]._id }));
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, [classFilter]);

  const handleCreate = async (e) => {
    e.preventDefault();
    try {
      await api.post('/admin/students', createForm);
      toast.success('Student account created!');
      setCreateOpen(false);
      setCreateForm({ fullName: '', email: '', password: '', phone: '', guardianName: '', guardianPhone: '', classId: classes[0]?._id || '' });
      loadAll();
    } catch (err) {
      toast.error(err.friendlyMessage);
    }
  };

  const handleUpdate = async (e) => {
    e.preventDefault();
    try {
      await api.put(`/admin/students/${editStudent._id}`, {
        fullName: editStudent.fullName,
        phone: editStudent.phone,
        guardianName: editStudent.guardianName,
        guardianPhone: editStudent.guardianPhone,
        classId: editStudent.classId?._id || editStudent.classId,
        enrolledSubjects: (editStudent.enrolledSubjects || []).map((s) => s._id || s),
        isActive: editStudent.isActive,
      });
      toast.success('Student updated.');
      setEditStudent(null);
      loadAll();
    } catch (err) {
      toast.error(err.friendlyMessage);
    }
  };

  const toggleActive = async (student) => {
    await api.put(`/admin/students/${student._id}`, { isActive: !student.isActive });
    toast.success(`Account ${!student.isActive ? 'activated' : 'deactivated'}.`);
    loadAll();
  };

  const handleResetPwd = async (e) => {
    e.preventDefault();
    try {
      await api.post(`/admin/students/${resetTarget._id}/reset-password`, { newPassword: newPwd });
      toast.success('Password reset successfully.');
      setResetTarget(null);
      setNewPwd('');
    } catch (err) {
      toast.error(err.friendlyMessage);
    }
  };

  const viewPerformance = async (id) => {
    const res = await api.get(`/admin/students/${id}/performance`);
    setPerfModal(res.data);
  };

  const handleAssignMentorItem = async (e) => {
    e.preventDefault();
    if (!mentorModalStudent) return;
    try {
      await api.post(`/admin/students/${mentorModalStudent._id}/targets`, mentorForm);
      toast.success(
        mentorForm.kind === 'advice'
          ? `Mentor advice sent to ${mentorModalStudent.fullName}!`
          : `Target assigned to ${mentorModalStudent.fullName}!`
      );
      setMentorModalStudent(null);
      setMentorForm({
        kind: 'target',
        title: '',
        mentorAdvice: '',
        subjectId: '',
        weekLabel: 'This Week',
        metricType: 'lectures',
        targetValue: 5,
      });
    } catch (err) {
      toast.error(err.friendlyMessage);
    }
  };

  const toggleSubjectEnroll = (subjId) => {
    setEditStudent((prev) => {
      const current = (prev.enrolledSubjects || []).map((s) => s._id || s);
      const exists = current.includes(subjId);
      return {
        ...prev,
        enrolledSubjects: exists ? current.filter((x) => x !== subjId) : [...current, subjId],
      };
    });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-extrabold text-slate-900">Student Management</h1>
          <p className="text-sm text-slate-500">Manage student profiles, class assignments, subject enrollment, and performance.</p>
        </div>
        <button
          type="button"
          onClick={() => setCreateOpen(true)}
          className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#3F22D3] text-white text-xs font-bold"
        >
          <Plus className="w-4 h-4" /> Add Student
        </button>
      </div>

      <SearchFilterBar
        searchValue={search}
        onSearchChange={setSearch}
        searchPlaceholder="Search by name, email, or Student ID..."
        filters={[
          {
            key: 'class',
            label: 'Class',
            value: classFilter,
            onChange: setClassFilter,
            options: classes.map((c) => ({ value: c._id, label: c.name })),
          },
        ]}
        rightActions={
          <button type="button" onClick={loadAll} className="px-4 py-2 rounded-xl bg-slate-900 text-white text-xs font-bold">
            Apply Search
          </button>
        }
      />

      {loading ? (
        <LoadingSpinner label="Loading students..." />
      ) : (
        <DataTable
          caption="Academy students"
          columns={[
            { key: 'studentId', label: 'Student ID', render: (r) => <span className="font-mono font-bold text-xs">{r.studentId}</span> },
            {
              key: 'fullName',
              label: 'Student',
              render: (r) => (
                <div>
                  <p className="font-bold text-slate-900">{r.fullName}</p>
                  <p className="text-xs text-slate-500">{r.email}</p>
                </div>
              ),
            },
            {
              key: 'guardianPhone',
              label: 'Guardian Phone',
              render: (r) => (
                <div className="text-xs">
                  {r.guardianPhone ? (
                    <a href={`tel:${r.guardianPhone}`} className="font-bold text-[#3F22D3] hover:underline block">
                      {r.guardianPhone}
                    </a>
                  ) : (
                    <span className="text-slate-400">Not added</span>
                  )}
                  {(r.guardianName || r.phone) && (
                    <p className="text-[11px] text-slate-500">
                      {r.guardianName ? `${r.guardianName}` : ''}{r.guardianName && r.phone ? ' • ' : ''}{r.phone ? `Stu: ${r.phone}` : ''}
                    </p>
                  )}
                </div>
              ),
            },
            { key: 'classId', label: 'Class', render: (r) => r.classId?.name || '-' },
            { key: 'totalXP', label: 'Total XP', render: (r) => <span className="font-bold text-amber-700">⚡ {r.totalXP}</span> },
            {
              key: 'isActive',
              label: 'Status',
              render: (r) => <StatusBadge status={r.isActive ? 'Enrolled' : 'Rejected'} />,
            },
            {
              key: 'actions',
              label: 'Actions',
              render: (r) => (
                <div className="flex items-center gap-1.5">
                  <button type="button" onClick={() => viewPerformance(r._id)} title="View Performance" className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-50">
                    <Eye className="w-3.5 h-3.5" />
                  </button>
                  <button type="button" onClick={() => setEditStudent(r)} title="Edit Student" className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-50">
                    <Edit2 className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMentorModalStudent(r);
                      setMentorForm({
                        kind: 'target',
                        title: '',
                        mentorAdvice: '',
                        subjectId: '',
                        weekLabel: 'This Week',
                        metricType: 'lectures',
                        targetValue: 5,
                      });
                    }}
                    title="Assign Target / Mentor Advice"
                    className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-[#3F22D3]"
                  >
                    <Target className="w-3.5 h-3.5" />
                  </button>
                  <button type="button" onClick={() => setResetTarget(r)} title="Reset Password" className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-50">
                    <KeyRound className="w-3.5 h-3.5" />
                  </button>
                  <button type="button" onClick={() => toggleActive(r)} title="Toggle Active" className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-50">
                    {r.isActive ? <UserX className="w-3.5 h-3.5 text-rose-600" /> : <UserCheck className="w-3.5 h-3.5 text-emerald-600" />}
                  </button>
                </div>
              ),
            },
          ]}
          data={students}
        />
      )}

      {/* Create Student Modal */}
      <Modal isOpen={createOpen} onClose={() => setCreateOpen(false)} title="Add New Student">
        <form onSubmit={handleCreate} className="space-y-3.5">
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Full Name</label>
            <input required placeholder="Full Name" value={createForm.fullName} onChange={(e) => setCreateForm({ ...createForm, fullName: e.target.value })} className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm" />
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Email Address</label>
            <input required type="email" placeholder="Email Address" value={createForm.email} onChange={(e) => setCreateForm({ ...createForm, email: e.target.value })} className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm" />
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Initial Password</label>
            <input required type="password" minLength={8} placeholder="Initial Password (min 8 chars)" value={createForm.password} onChange={(e) => setCreateForm({ ...createForm, password: e.target.value })} className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Student Phone</label>
              <input placeholder="Student Phone" value={createForm.phone} onChange={(e) => setCreateForm({ ...createForm, phone: e.target.value })} className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm" />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Class (1–12)</label>
              <select value={createForm.classId} onChange={(e) => setCreateForm({ ...createForm, classId: e.target.value })} className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm bg-white">
                {classes.map((c) => (
                  <option key={c._id} value={c._id}>{c.name}</option>
                ))}
              </select>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Guardian Name</label>
              <input placeholder="Parent / Guardian Name" value={createForm.guardianName} onChange={(e) => setCreateForm({ ...createForm, guardianName: e.target.value })} className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm" />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Guardian Phone</label>
              <input placeholder="Guardian Phone Number" value={createForm.guardianPhone} onChange={(e) => setCreateForm({ ...createForm, guardianPhone: e.target.value })} className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm" />
            </div>
          </div>
          <button type="submit" className="w-full py-2.5 rounded-xl bg-[#3F22D3] text-white font-bold text-sm">Create Student</button>
        </form>
      </Modal>

      {/* Edit Student Modal */}
      <Modal isOpen={Boolean(editStudent)} onClose={() => setEditStudent(null)} title={`Edit ${editStudent?.fullName || 'Student'}`}>
        {editStudent && (
          <form onSubmit={handleUpdate} className="space-y-3.5">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Full Name</label>
              <input required value={editStudent.fullName} onChange={(e) => setEditStudent({ ...editStudent, fullName: e.target.value })} className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm" />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Student Phone</label>
                <input value={editStudent.phone || ''} onChange={(e) => setEditStudent({ ...editStudent, phone: e.target.value })} placeholder="Student Phone" className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm" />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Assign Class</label>
                <select
                  value={editStudent.classId?._id || editStudent.classId || ''}
                  onChange={(e) => setEditStudent({ ...editStudent, classId: e.target.value })}
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm bg-white"
                >
                  {classes.map((c) => <option key={c._id} value={c._id}>{c.name}</option>)}
                </select>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Guardian Name</label>
                <input value={editStudent.guardianName || ''} onChange={(e) => setEditStudent({ ...editStudent, guardianName: e.target.value })} placeholder="Guardian Name" className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm" />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Guardian Phone</label>
                <input value={editStudent.guardianPhone || ''} onChange={(e) => setEditStudent({ ...editStudent, guardianPhone: e.target.value })} placeholder="Guardian Phone" className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm" />
              </div>
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Enrolled Subjects</label>
              <div className="max-h-40 overflow-y-auto border border-slate-200 rounded-xl p-2 space-y-1">
                {subjects.map((s) => {
                  const checked = (editStudent.enrolledSubjects || []).some((es) => (es._id || es) === s._id);
                  return (
                    <label key={s._id} className="flex items-center gap-2 text-xs p-1 hover:bg-slate-50 rounded cursor-pointer">
                      <input type="checkbox" checked={checked} onChange={() => toggleSubjectEnroll(s._id)} />
                      <span>{s.name} ({s.code})</span>
                    </label>
                  );
                })}
              </div>
            </div>
            <button type="submit" className="w-full py-2.5 rounded-xl bg-[#3F22D3] text-white font-bold text-sm">Save Changes</button>
          </form>
        )}
      </Modal>

      {/* Reset Password Modal */}
      <Modal isOpen={Boolean(resetTarget)} onClose={() => setResetTarget(null)} title={`Reset Password: ${resetTarget?.fullName}`} maxWidth="max-w-md">
        <form onSubmit={handleResetPwd} className="space-y-4">
          <input type="password" required minLength={8} placeholder="Enter new password (min 8 chars)" value={newPwd} onChange={(e) => setNewPwd(e.target.value)} className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm" />
          <button type="submit" className="w-full py-2.5 rounded-xl bg-slate-900 text-white font-bold text-sm">Reset Password</button>
        </form>
      </Modal>

      {/* Student Performance Modal */}
      <Modal isOpen={Boolean(perfModal)} onClose={() => setPerfModal(null)} title={`Performance: ${perfModal?.student?.fullName}`}>
        {perfModal && (
          <div className="space-y-4 text-sm">
            <div className="p-3 rounded-xl bg-indigo-50/70 border border-indigo-100 text-xs flex flex-wrap gap-4">
              <span><strong>Student Phone:</strong> {perfModal.student?.phone || '-'}</span>
              <span><strong>Guardian Name:</strong> {perfModal.profile?.guardianName || '-'}</span>
              <span><strong>Guardian Phone:</strong> {perfModal.profile?.guardianPhone || '-'}</span>
            </div>
            <div className="grid grid-cols-3 gap-3">
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                <p className="text-xs text-slate-500">Total XP</p>
                <p className="text-lg font-extrabold">{perfModal.profile?.totalXP || 0}</p>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                <p className="text-xs text-slate-500">Lectures Done</p>
                <p className="text-lg font-extrabold">{perfModal.lecturesCompleted}</p>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                <p className="text-xs text-slate-500">Submissions</p>
                <p className="text-lg font-extrabold">{perfModal.submissions?.length || 0}</p>
              </div>
            </div>
            <div>
              <h3 className="font-bold text-slate-900 mb-2">Scorecards</h3>
              {(perfModal.scorecards || []).map((sc) => (
                <div key={sc._id} className="flex justify-between p-2.5 rounded-xl border border-slate-200 mb-2 text-xs">
                  <span className="font-bold">{sc.subjectId?.name}</span>
                  <span>{sc.weightedPercentage ?? 'NA'}% | Grade: {sc.grade} ({sc.isPublished ? 'Published' : 'Provisional'})</span>
                </div>
              ))}
            </div>
          </div>
        )}
      </Modal>

      {/* Assign Target / Mentor Advice Modal */}
      <Modal
        isOpen={Boolean(mentorModalStudent)}
        onClose={() => setMentorModalStudent(null)}
        title={`Targets & Advice: ${mentorModalStudent?.fullName || ''}`}
      >
        {mentorModalStudent && (
          <form onSubmit={handleAssignMentorItem} className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Type</label>
                <select
                  value={mentorForm.kind}
                  onChange={(e) => setMentorForm({ ...mentorForm, kind: e.target.value })}
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm bg-white font-semibold"
                >
                  <option value="target">Assign Target</option>
                  <option value="advice">Mentor&apos;s Advice</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Week</label>
                <input
                  value={mentorForm.weekLabel}
                  onChange={(e) => setMentorForm({ ...mentorForm, weekLabel: e.target.value })}
                  placeholder="e.g., This Week"
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Subject (Optional)</label>
              <select
                value={mentorForm.subjectId}
                onChange={(e) => setMentorForm({ ...mentorForm, subjectId: e.target.value })}
                className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm bg-white"
              >
                <option value="">All Subjects</option>
                {subjects
                  .filter((s) => String(s.classId?._id || s.classId) === String(mentorModalStudent.classId?._id || mentorModalStudent.classId))
                  .map((s) => (
                    <option key={s._id} value={s._id}>{s.name} ({s.code})</option>
                  ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                {mentorForm.kind === 'advice' ? 'Advice Heading' : 'Target Title'}
              </label>
              <input
                required
                value={mentorForm.title}
                onChange={(e) => setMentorForm({ ...mentorForm, title: e.target.value })}
                placeholder={mentorForm.kind === 'advice' ? 'e.g., Focus on Numerical Practice' : 'e.g., Complete Electrostatics Practice'}
                className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm"
              />
            </div>

            {mentorForm.kind === 'advice' ? (
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Mentor&apos;s Advice Details</label>
                <textarea
                  rows={3}
                  required
                  value={mentorForm.mentorAdvice}
                  onChange={(e) => setMentorForm({ ...mentorForm, mentorAdvice: e.target.value })}
                  placeholder="Write detailed guidance or feedback for the student..."
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm"
                />
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Metric</label>
                  <select
                    value={mentorForm.metricType}
                    onChange={(e) => setMentorForm({ ...mentorForm, metricType: e.target.value })}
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
                  <label className="block text-xs font-bold text-slate-700 mb-1">Goal Value</label>
                  <input
                    type="number"
                    min={1}
                    required
                    value={mentorForm.targetValue}
                    onChange={(e) => setMentorForm({ ...mentorForm, targetValue: e.target.value })}
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm"
                  />
                </div>
              </div>
            )}

            <button type="submit" className="w-full py-2.5 rounded-xl bg-[#3F22D3] text-white font-bold text-sm">
              {mentorForm.kind === 'advice' ? 'Send Mentor Advice' : 'Assign Target'}
            </button>
          </form>
        )}
      </Modal>
    </div>
  );
}

// 2. CLASS MANAGEMENT
export function AdminClassesPage() {
  const toast = useToast();
  const [classes, setClasses] = useState([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState({ number: 1, name: '', description: '', levelBadge: 'Academic Track', accentColor: '#3F22D3' });

  const load = () => {
    api.get('/admin/classes').then((res) => setClasses(res.data.classes || [])).finally(() => setLoading(false));
  };
  useEffect(() => { load(); }, []);

  const save = async (e) => {
    e.preventDefault();
    try {
      if (editing) {
        await api.put(`/admin/classes/${editing._id}`, form);
        toast.success('Class updated.');
      } else {
        await api.post('/admin/classes', form);
        toast.success('Class created.');
      }
      setModalOpen(false);
      setEditing(null);
      load();
    } catch (err) {
      toast.error(err.friendlyMessage);
    }
  };

  const handleDelete = async (cls) => {
    if (!window.confirm(`Delete ${cls.name}? This cannot be undone.`)) return;
    await api.delete(`/admin/classes/${cls._id}`);
    toast.success('Class deleted.');
    load();
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="font-display text-2xl font-extrabold text-slate-900">Class Management (1–12)</h1>
          <p className="text-sm text-slate-500">Manage classes, track badges, and enrolled counts.</p>
        </div>
        <button
          type="button"
          onClick={() => { setEditing(null); setForm({ number: 1, name: '', description: '', levelBadge: 'Academic Track', accentColor: '#3F22D3' }); setModalOpen(true); }}
          className="px-4 py-2.5 rounded-xl bg-[#3F22D3] text-white text-xs font-bold inline-flex items-center gap-1.5"
        >
          <Plus className="w-4 h-4" /> Add Class
        </button>
      </div>

      {loading ? <LoadingSpinner /> : (
        <DataTable
          caption="Academy classes"
          columns={[
            { key: 'number', label: 'Class #', render: (r) => <span className="font-bold">Class {r.number}</span> },
            { key: 'name', label: 'Name' },
            { key: 'levelBadge', label: 'Track' },
            { key: 'subjectsCount', label: 'Subjects' },
            { key: 'studentsCount', label: 'Students' },
            {
              key: 'actions',
              label: 'Actions',
              render: (r) => (
                <div className="flex gap-2">
                  <button type="button" onClick={() => { setEditing(r); setForm(r); setModalOpen(true); }} className="p-1.5 rounded-lg border border-slate-200"><Edit2 className="w-3.5 h-3.5" /></button>
                  <button type="button" onClick={() => handleDelete(r)} className="p-1.5 rounded-lg border border-slate-200 text-rose-600"><Trash2 className="w-3.5 h-3.5" /></button>
                </div>
              ),
            },
          ]}
          data={classes}
        />
      )}

      <Modal isOpen={modalOpen} onClose={() => setModalOpen(false)} title={editing ? `Edit ${editing.name}` : 'Create Class'}>
        <form onSubmit={save} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <input type="number" min={1} max={12} required value={form.number} onChange={(e) => setForm({ ...form, number: e.target.value })} placeholder="Number (1-12)" className="px-3 py-2.5 rounded-xl border border-slate-300 text-sm" />
            <input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Class Name" className="px-3 py-2.5 rounded-xl border border-slate-300 text-sm" />
          </div>
          <input value={form.levelBadge} onChange={(e) => setForm({ ...form, levelBadge: e.target.value })} placeholder="Track Badge" className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm" />
          <textarea required rows={3} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} placeholder="Description" className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm" />
          <button type="submit" className="w-full py-2.5 rounded-xl bg-[#3F22D3] text-white font-bold text-sm">Save Class</button>
        </form>
      </Modal>
    </div>
  );
}

// 3. SUBJECT MANAGEMENT
export function AdminSubjectsPage() {
  const toast = useToast();
  const [subjects, setSubjects] = useState([]);
  const [classes, setClasses] = useState([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState({ name: '', code: '', classId: '', teacherName: '', description: '', credits: 4, attendanceCutoff: 75, color: '#3F22D3' });

  const load = async () => {
    setLoading(true);
    const [sRes, cRes] = await Promise.all([api.get('/admin/subjects'), api.get('/admin/classes')]);
    setSubjects(sRes.data.subjects || []);
    setClasses(cRes.data.classes || []);
    if (!form.classId && cRes.data.classes?.length) setForm((p) => ({ ...p, classId: cRes.data.classes[cRes.data.classes.length - 1]._id }));
    setLoading(false);
  };
  useEffect(() => { load(); }, []);

  const save = async (e) => {
    e.preventDefault();
    try {
      if (editing) {
        await api.put(`/admin/subjects/${editing._id}`, form);
        toast.success('Subject updated.');
      } else {
        await api.post('/admin/subjects', form);
        toast.success('Subject created and assigned to class.');
      }
      setModalOpen(false);
      setEditing(null);
      load();
    } catch (err) {
      toast.error(err.friendlyMessage);
    }
  };

  const remove = async (id) => {
    if (!window.confirm('Delete this subject?')) return;
    await api.delete(`/admin/subjects/${id}`);
    load();
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="font-display text-2xl font-extrabold text-slate-900">Subject Management</h1>
          <p className="text-sm text-slate-500">Assign subjects to classes 1–12, configure teachers, credits, and attendance cutoffs.</p>
        </div>
        <button type="button" onClick={() => { setEditing(null); setModalOpen(true); }} className="px-4 py-2.5 rounded-xl bg-[#3F22D3] text-white text-xs font-bold inline-flex items-center gap-1.5">
          <Plus className="w-4 h-4" /> Create Subject
        </button>
      </div>

      {loading ? <LoadingSpinner /> : (
        <DataTable
          caption="Subjects list"
          columns={[
            { key: 'code', label: 'Code', render: (r) => <span className="font-mono font-bold text-xs">{r.code}</span> },
            { key: 'name', label: 'Subject', render: (r) => <span className="font-bold text-slate-900">{r.name}</span> },
            { key: 'classId', label: 'Class', render: (r) => r.classId?.name || '-' },
            { key: 'teacherName', label: 'Teacher' },
            { key: 'credits', label: 'Credits' },
            {
              key: 'actions',
              label: 'Actions',
              render: (r) => (
                <div className="flex gap-2">
                  <button type="button" onClick={() => { setEditing(r); setForm({ ...r, classId: r.classId?._id }); setModalOpen(true); }} className="p-1.5 rounded-lg border border-slate-200"><Edit2 className="w-3.5 h-3.5" /></button>
                  <button type="button" onClick={() => remove(r._id)} className="p-1.5 rounded-lg border border-slate-200 text-rose-600"><Trash2 className="w-3.5 h-3.5" /></button>
                </div>
              ),
            },
          ]}
          data={subjects}
        />
      )}

      <Modal isOpen={modalOpen} onClose={() => setModalOpen(false)} title={editing ? 'Edit Subject' : 'Create Subject'}>
        <form onSubmit={save} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Subject Name" className="px-3 py-2.5 rounded-xl border border-slate-300 text-sm" />
            <input required value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value })} placeholder="Code (e.g. PHY-12)" className="px-3 py-2.5 rounded-xl border border-slate-300 text-sm" />
          </div>
          <select required value={form.classId} onChange={(e) => setForm({ ...form, classId: e.target.value })} className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm bg-white">
            {classes.map((c) => <option key={c._id} value={c._id}>{c.name}</option>)}
          </select>
          <input value={form.teacherName} onChange={(e) => setForm({ ...form, teacherName: e.target.value })} placeholder="Teacher Name" className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm" />
          <textarea rows={2} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} placeholder="Subject Description" className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm" />
          <button type="submit" className="w-full py-2.5 rounded-xl bg-[#3F22D3] text-white font-bold text-sm">Save Subject</button>
        </form>
      </Modal>
    </div>
  );
}

// 4. COURSE & MODULE MANAGEMENT
export function AdminCoursesPage() {
  const toast = useToast();
  const [courses, setCourses] = useState([]);
  const [subjects, setSubjects] = useState([]);
  const [classes, setClasses] = useState([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [modModalCourse, setModModalCourse] = useState(null);
  const [modTitle, setModTitle] = useState('');
  const [form, setForm] = useState({ title: '', subjectId: '', classId: '', instructorName: '', description: '' });

  const load = async () => {
    setLoading(true);
    const [coRes, sRes, cRes] = await Promise.all([api.get('/admin/courses'), api.get('/admin/subjects'), api.get('/admin/classes')]);
    setCourses(coRes.data.courses || []);
    setSubjects(sRes.data.subjects || []);
    setClasses(cRes.data.classes || []);
    setLoading(false);
  };
  useEffect(() => { load(); }, []);

  const createCourse = async (e) => {
    e.preventDefault();
    try {
      await api.post('/admin/courses', form);
      toast.success('Course created!');
      setModalOpen(false);
      load();
    } catch (err) {
      toast.error(err.friendlyMessage);
    }
  };

  const togglePublish = async (course) => {
    await api.put(`/admin/courses/${course._id}`, { isPublished: !course.isPublished });
    load();
  };

  const addModule = async (e) => {
    e.preventDefault();
    await api.post('/admin/modules', {
      title: modTitle,
      courseId: modModalCourse._id,
      subjectId: modModalCourse.subjectId?._id,
    });
    toast.success('Module added.');
    setModModalCourse(null);
    setModTitle('');
    load();
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="font-display text-2xl font-extrabold text-slate-900">Course & Module Management</h1>
          <p className="text-sm text-slate-500">Organize subjects into published courses and modules.</p>
        </div>
        <button type="button" onClick={() => setModalOpen(true)} className="px-4 py-2.5 rounded-xl bg-[#3F22D3] text-white text-xs font-bold inline-flex items-center gap-1.5">
          <Plus className="w-4 h-4" /> Create Course
        </button>
      </div>

      {loading ? <LoadingSpinner /> : (
        <DataTable
          caption="Courses"
          columns={[
            { key: 'title', label: 'Course', render: (r) => <span className="font-bold text-slate-900">{r.title}</span> },
            { key: 'subjectId', label: 'Subject', render: (r) => r.subjectId?.name || '-' },
            { key: 'classId', label: 'Class', render: (r) => r.classId?.name || '-' },
            { key: 'modules', label: 'Modules', render: (r) => `${r.modules?.length || 0} modules` },
            { key: 'isPublished', label: 'Status', render: (r) => <StatusBadge status={r.isPublished ? 'Published' : 'Not Started'} /> },
            {
              key: 'actions',
              label: 'Actions',
              render: (r) => (
                <div className="flex gap-2">
                  <button type="button" onClick={() => setModModalCourse(r)} className="px-2.5 py-1 rounded-lg border border-slate-200 text-xs font-semibold">+ Module</button>
                  <button type="button" onClick={() => togglePublish(r)} className="px-2.5 py-1 rounded-lg bg-slate-900 text-white text-xs font-semibold">
                    {r.isPublished ? 'Unpublish' : 'Publish'}
                  </button>
                </div>
              ),
            },
          ]}
          data={courses}
        />
      )}

      <Modal isOpen={modalOpen} onClose={() => setModalOpen(false)} title="Create Course">
        <form onSubmit={createCourse} className="space-y-4">
          <input required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="Course Title" className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm" />
          <select required value={form.classId} onChange={(e) => setForm({ ...form, classId: e.target.value })} className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm bg-white">
            <option value="">Select Class</option>
            {classes.map((c) => <option key={c._id} value={c._id}>{c.name}</option>)}
          </select>
          <select required value={form.subjectId} onChange={(e) => setForm({ ...form, subjectId: e.target.value })} className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm bg-white">
            <option value="">Select Subject</option>
            {subjects.filter((s) => !form.classId || s.classId?._id === form.classId).map((s) => <option key={s._id} value={s._id}>{s.name} ({s.code})</option>)}
          </select>
          <input value={form.instructorName} onChange={(e) => setForm({ ...form, instructorName: e.target.value })} placeholder="Instructor Name" className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm" />
          <textarea rows={2} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} placeholder="Description" className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm" />
          <button type="submit" className="w-full py-2.5 rounded-xl bg-[#3F22D3] text-white font-bold text-sm">Create Course</button>
        </form>
      </Modal>

      <Modal isOpen={Boolean(modModalCourse)} onClose={() => setModModalCourse(null)} title={`Add Module to ${modModalCourse?.title}`} maxWidth="max-w-md">
        <form onSubmit={addModule} className="space-y-4">
          <input required value={modTitle} onChange={(e) => setModTitle(e.target.value)} placeholder="Module Title" className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm" />
          <button type="submit" className="w-full py-2.5 rounded-xl bg-[#3F22D3] text-white font-bold text-sm">Add Module</button>
        </form>
      </Modal>
    </div>
  );
}
