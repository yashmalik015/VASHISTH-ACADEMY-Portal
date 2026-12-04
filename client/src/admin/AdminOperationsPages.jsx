import { useEffect, useState } from 'react';
import { CheckCircle2, Download, Plus, ShieldCheck, Trash2, Upload } from 'lucide-react';
import api from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import DataTable from '../components/ui/DataTable';
import Modal from '../components/ui/Modal';
import { LoadingSpinner, StatusBadge } from '../components/ui/StatusBadge';

// 1. SCORECARD & ASSESSMENT COMPONENTS MANAGEMENT
export function AdminScorecardsPage() {
  const toast = useToast();
  const [classes, setClasses] = useState([]);
  const [subjects, setSubjects] = useState([]);
  const [students, setStudents] = useState([]);
  const [components, setComponents] = useState([]);
  const [scorecards, setScorecards] = useState([]);

  const [selectedClass, setSelectedClass] = useState('');
  const [selectedSubject, setSelectedSubject] = useState('');
  const [selectedStudent, setSelectedStudent] = useState('');
  const [loading, setLoading] = useState(true);

  const [compForm, setCompForm] = useState({ name: '', topic: '', maxMarks: 100, currentWeightage: 10, finalWeightage: '' });
  const [contests, setContests] = useState([]);
  const [quizzes, setQuizzes] = useState([]);
  const [marksRows, setMarksRows] = useState([]);
  const [allowProvisional, setAllowProvisional] = useState(true);
  const [csvOpen, setCsvOpen] = useState(false);
  const [csvText, setCsvText] = useState('studentId,componentName,marksObtained,totalMarks,currentWeightage\nVA-2026-0001,Mid Semester Exam,88,100,20');

  useEffect(() => {
    Promise.all([
      api.get('/admin/classes'),
      api.get('/admin/subjects'),
      api.get('/admin/students'),
      api.get('/admin/contests'),
      api.get('/admin/quizzes'),
    ]).then(([cRes, sRes, stRes, conRes, qzRes]) => {
      const clsList = cRes.data.classes || [];
      const subList = sRes.data.subjects || [];
      const stuList = stRes.data.students || [];
      setClasses(clsList);
      setSubjects(subList);
      setStudents(stuList);
      setContests(conRes.data.contests || []);
      setQuizzes(qzRes.data.quizzes || []);

      const defaultCls = clsList.find((c) => c.number === 12) || clsList[0];
      if (defaultCls) {
        setSelectedClass(defaultCls._id);
        const firstSub = subList.find((s) => s.classId?._id === defaultCls._id);
        if (firstSub) setSelectedSubject(firstSub._id);
        const firstStu = stuList.find((st) => st.classId?._id === defaultCls._id) || stuList[0];
        if (firstStu) setSelectedStudent(firstStu._id);
      }
      setLoading(false);
    });
  }, []);

  const loadSubjectScorecards = async () => {
    if (!selectedSubject) return;
    const [compRes, scRes] = await Promise.all([
      api.get(`/admin/assessment-components?subjectId=${selectedSubject}`),
      api.get(`/admin/scorecards?subjectId=${selectedSubject}`),
    ]);
    const comps = compRes.data.components || [];
    const scs = scRes.data.scorecards || [];
    setComponents(comps);
    setScorecards(scs);

    const existing = scs.find((s) => s.studentId?._id === selectedStudent);
    const existingComps = existing?.components || [];
    const existingByName = new Map(existingComps.map((c) => [c.name.toLowerCase(), c]));

    // Merge subject template components with student's saved scorecard components so new components (e.g. Contest 1) appear immediately
    const merged = comps.map((c) => {
      const saved = existingByName.get(c.name.toLowerCase());
      return saved ? { ...saved, topic: saved.topic || c.topic || '' } : {
        componentId: c._id,
        name: c.name,
        topic: c.topic || '',
        marksObtained: '',
        totalMarks: c.maxMarks,
        currentWeightage: c.currentWeightage,
        finalWeightage: c.finalWeightage ?? '',
      };
    });
    for (const ec of existingComps) {
      if (!comps.some((c) => c.name.toLowerCase() === ec.name.toLowerCase())) {
        merged.push(ec);
      }
    }
    setMarksRows(merged);
    if (existing) setAllowProvisional(existing.allowProvisionalView ?? true);
  };

  const addStandardComponents = async () => {
    if (!selectedClass || !selectedSubject) return;
    const defaults = [
      { name: 'Contest 1', maxMarks: 100, currentWeightage: 10, order: 1 },
      { name: 'Contest 2', maxMarks: 100, currentWeightage: 10, order: 2 },
      { name: 'Assignments', maxMarks: 100, currentWeightage: 15, order: 3 },
      { name: 'Quizzes', maxMarks: 100, currentWeightage: 15, order: 4 },
      { name: 'Mid Semester Exam', maxMarks: 100, currentWeightage: 20, order: 5 },
      { name: 'Semester Exam', maxMarks: 100, currentWeightage: 30, order: 6 },
    ];
    for (const d of defaults) {
      await api.post('/admin/assessment-components', {
        classId: selectedClass,
        subjectId: selectedSubject,
        ...d,
      });
    }
    toast.success('Added Contest 1, Contest 2, Assignments, Quizzes, Mid-Sem & Semester Exam components!');
    loadSubjectScorecards();
  };

  useEffect(() => {
    loadSubjectScorecards();
  }, [selectedSubject, selectedStudent]);

  const addComponent = async (e) => {
    e.preventDefault();
    try {
      await api.post('/admin/assessment-components', {
        classId: selectedClass,
        subjectId: selectedSubject,
        ...compForm,
      });
      toast.success('Assessment component configured.');
      setCompForm({ name: '', topic: '', maxMarks: 100, currentWeightage: 10, finalWeightage: '' });
      loadSubjectScorecards();
    } catch (err) {
      toast.error(err.friendlyMessage);
    }
  };

  const saveStudentMarks = async (publishNow = false) => {
    try {
      const cleanComponents = marksRows.map((r) => ({
        componentId: r.componentId || null,
        name: r.name,
        topic: r.topic || '',
        marksObtained: r.marksObtained === '' || r.marksObtained === null ? null : Number(r.marksObtained),
        totalMarks: Number(r.totalMarks) || 100,
        currentWeightage: Number(r.currentWeightage) || 10,
        finalWeightage: r.finalWeightage === '' || r.finalWeightage === null ? null : Number(r.finalWeightage),
      }));

      await api.post('/admin/scorecards', {
        studentId: selectedStudent,
        classId: selectedClass,
        subjectId: selectedSubject,
        components: cleanComponents,
        allowProvisionalView: allowProvisional,
        isPublished: publishNow,
      });
      toast.success(publishNow ? 'Scorecard saved & published to student!' : 'Provisional marks saved.');
      loadSubjectScorecards();
    } catch (err) {
      toast.error(err.friendlyMessage);
    }
  };

  const importCSV = async (e) => {
    e.preventDefault();
    try {
      const res = await api.post('/admin/scorecards/import-csv', {
        classId: selectedClass,
        subjectId: selectedSubject,
        csvText,
      });
      toast.success(res.data.message);
      setCsvOpen(false);
      loadSubjectScorecards();
    } catch (err) {
      toast.error(err.friendlyMessage);
    }
  };

  if (loading) return <LoadingSpinner />;

  const classSubjects = subjects.filter((s) => !selectedClass || s.classId?._id === selectedClass);
  const classStudents = students.filter((st) => !selectedClass || st.classId?._id === selectedClass);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-extrabold text-slate-900">Scorecard & Marks Management</h1>
          <p className="text-sm text-slate-500">Configure per-subject assessment components, weightages, enter marks, import/export CSV, and publish results.</p>
        </div>
        <div className="flex gap-2">
          <button type="button" onClick={() => setCsvOpen(true)} className="px-3.5 py-2 rounded-xl border border-slate-200 bg-white text-xs font-bold inline-flex items-center gap-1.5">
            <Upload className="w-3.5 h-3.5" /> Import CSV
          </button>
          <button
            type="button"
            onClick={async () => {
              try {
                const res = await api.get('/admin/scorecards/export-csv', {
                  params: selectedSubject ? { subjectId: selectedSubject } : {},
                  responseType: 'blob',
                });
                const blobUrl = URL.createObjectURL(res.data);
                const link = document.createElement('a');
                link.href = blobUrl;
                link.download = 'vashisth-scorecards.csv';
                document.body.appendChild(link);
                link.click();
                link.remove();
                URL.revokeObjectURL(blobUrl);
              } catch (err) {
                toast.error(err.friendlyMessage || 'Failed to export CSV');
              }
            }}
            className="px-3.5 py-2 rounded-xl bg-slate-900 text-white text-xs font-bold inline-flex items-center gap-1.5"
          >
            <Download className="w-3.5 h-3.5" /> Export CSV
          </button>
        </div>
      </div>

      {/* Selectors */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 grid sm:grid-cols-3 gap-4">
        <div>
          <label className="block text-xs font-bold text-slate-700 mb-1">Select Class</label>
          <select
            value={selectedClass}
            onChange={(e) => {
              const cid = e.target.value;
              setSelectedClass(cid);
              const firstSub = subjects.find((s) => s.classId?._id === cid);
              setSelectedSubject(firstSub?._id || '');
              const firstStu = students.find((st) => st.classId?._id === cid);
              setSelectedStudent(firstStu?._id || '');
            }}
            className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm bg-white"
          >
            {classes.map((c) => <option key={c._id} value={c._id}>{c.name}</option>)}
          </select>
        </div>
        <div>
          <label className="block text-xs font-bold text-slate-700 mb-1">Select Subject</label>
          <select value={selectedSubject} onChange={(e) => setSelectedSubject(e.target.value)} className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm bg-white">
            {classSubjects.map((s) => <option key={s._id} value={s._id}>{s.name} ({s.code})</option>)}
          </select>
        </div>
        <div>
          <label className="block text-xs font-bold text-slate-700 mb-1">Select Student</label>
          <select value={selectedStudent} onChange={(e) => setSelectedStudent(e.target.value)} className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm bg-white">
            {classStudents.map((st) => <option key={st._id} value={st._id}>{st.fullName} ({st.studentId})</option>)}
          </select>
        </div>
      </div>

      {/* Configurable Assessment Components */}
      <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-display text-base font-bold text-slate-900">Subject Assessment Components & Weightages</h2>
          <button
            type="button"
            onClick={addStandardComponents}
            className="px-3.5 py-1.5 rounded-xl bg-indigo-50 text-[#3F22D3] hover:bg-indigo-100 text-xs font-bold"
          >
            + Add Contest & Standard Components
          </button>
        </div>

        {(contests.some((c) => (!selectedClass || c.classId?._id === selectedClass) && (!selectedSubject || c.subjectId?._id === selectedSubject)) ||
          quizzes.some((q) => (!selectedClass || q.classId?._id === selectedClass) && (!selectedSubject || q.subjectId?._id === selectedSubject))) && (
          <div className="flex flex-wrap items-center gap-2 p-3 rounded-xl bg-slate-50 border border-slate-200">
            <label htmlFor="quick-assess-select" className="text-xs font-bold text-slate-700 shrink-0">
              Fill from Contest / Quiz:
            </label>
            <select
              id="quick-assess-select"
              defaultValue=""
              onChange={(e) => {
                const val = e.target.value;
                if (!val) return;
                const [kind, id] = val.split(':');
                const item = kind === 'contest' ? contests.find((c) => c._id === id) : quizzes.find((q) => q._id === id);
                if (item) {
                  setCompForm((prev) => ({
                    ...prev,
                    name: item.title,
                    topic: item.topic || '',
                    maxMarks: item.totalMarks || 100,
                  }));
                }
              }}
              className="flex-1 min-w-[220px] px-3 py-2 rounded-xl border border-slate-300 text-xs bg-white"
            >
              <option value="">Select a created contest or quiz to prefill...</option>
              {contests
                .filter((c) => (!selectedClass || c.classId?._id === selectedClass) && (!selectedSubject || c.subjectId?._id === selectedSubject))
                .map((c) => (
                  <option key={c._id} value={`contest:${c._id}`}>
                    Contest: {c.title}{c.topic ? ` (${c.topic})` : ''} — {c.totalMarks}m
                  </option>
                ))}
              {quizzes
                .filter((q) => (!selectedClass || q.classId?._id === selectedClass) && (!selectedSubject || q.subjectId?._id === selectedSubject))
                .map((q) => (
                  <option key={q._id} value={`quiz:${q._id}`}>
                    Quiz: {q.title}{q.topic ? ` (${q.topic})` : ''} — {q.totalMarks}m
                  </option>
                ))}
            </select>
          </div>
        )}

        <form onSubmit={addComponent} className="grid sm:grid-cols-6 gap-3 items-end">
          <input required value={compForm.name} onChange={(e) => setCompForm({ ...compForm, name: e.target.value })} placeholder="Component / Contest / Quiz" className="sm:col-span-2 px-3 py-2 rounded-xl border border-slate-300 text-sm" />
          <input value={compForm.topic} onChange={(e) => setCompForm({ ...compForm, topic: e.target.value })} placeholder="Topic (optional)" className="px-3 py-2 rounded-xl border border-slate-300 text-sm" />
          <input type="number" required value={compForm.maxMarks} onChange={(e) => setCompForm({ ...compForm, maxMarks: e.target.value })} placeholder="Max Marks" className="px-3 py-2 rounded-xl border border-slate-300 text-sm" />
          <input type="number" required value={compForm.currentWeightage} onChange={(e) => setCompForm({ ...compForm, currentWeightage: e.target.value })} placeholder="Weightage %" className="px-3 py-2 rounded-xl border border-slate-300 text-sm" />
          <button type="submit" className="px-4 py-2 rounded-xl bg-[#3F22D3] text-white text-xs font-bold h-[38px]">+ Add Component</button>
        </form>

        <div className="flex flex-wrap gap-2">
          {components.map((c) => (
            <div key={c._id} className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-slate-100 text-xs font-semibold text-slate-800">
              <span>{c.name}{c.topic ? ` • ${c.topic}` : ''} ({c.maxMarks}m • {c.currentWeightage}%)</span>
              <button type="button" onClick={async () => { await api.delete(`/admin/assessment-components/${c._id}`); loadSubjectScorecards(); }} className="text-rose-600">
                <Trash2 className="w-3 h-3" />
              </button>
            </div>
          ))}
        </div>
      </div>

      {/* Enter Student Marks */}
      {selectedStudent && selectedSubject && (
        <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-display text-base font-bold text-slate-900">Enter / Update Student Marks</h2>
            <label className="flex items-center gap-2 text-xs font-semibold">
              <input type="checkbox" checked={allowProvisional} onChange={(e) => setAllowProvisional(e.target.checked)} />
              Allow student to see provisional marks before publishing
            </label>
          </div>

          <div className="space-y-2.5">
            {marksRows.map((row, idx) => (
              <div key={idx} className="grid grid-cols-2 sm:grid-cols-5 gap-3 items-center p-3 rounded-xl bg-slate-50 border border-slate-200">
                <div>
                  <span className="text-xs font-bold text-slate-900 block">{row.name}</span>
                  {row.topic && <span className="text-[11px] text-slate-500">Topic: {row.topic}</span>}
                </div>
                <input
                  type="text"
                  placeholder="Topic (optional)"
                  value={row.topic ?? ''}
                  onChange={(e) => {
                    const copy = [...marksRows];
                    copy[idx] = { ...copy[idx], topic: e.target.value };
                    setMarksRows(copy);
                  }}
                  className="px-3 py-1.5 rounded-lg border border-slate-300 text-xs bg-white"
                />
                <input
                  type="number"
                  min={0}
                  max={row.totalMarks}
                  placeholder="Marks Obtained"
                  value={row.marksObtained ?? ''}
                  onChange={(e) => {
                    const copy = [...marksRows];
                    copy[idx] = { ...copy[idx], marksObtained: e.target.value };
                    setMarksRows(copy);
                  }}
                  className="px-3 py-1.5 rounded-lg border border-slate-300 text-xs bg-white"
                />
                <span className="text-xs text-slate-600">Out of {row.totalMarks}</span>
                <span className="text-xs text-slate-600">Weight: {row.currentWeightage}%</span>
              </div>
            ))}
          </div>

          <div className="flex flex-wrap gap-3 pt-2">
            <button type="button" onClick={() => saveStudentMarks(false)} className="px-5 py-2.5 rounded-xl bg-slate-900 text-white text-xs font-bold">
              Save Provisional Marks
            </button>
            <button type="button" onClick={() => saveStudentMarks(true)} className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4" /> Save & Publish Result
            </button>
          </div>
        </div>
      )}

      {/* Existing Scorecards Table */}
      <DataTable
        caption="Subject scorecards"
        columns={[
          { key: 'student', label: 'Student', render: (r) => <span className="font-bold">{r.studentId?.fullName} ({r.studentId?.studentId})</span> },
          { key: 'weightedPercentage', label: 'Weighted %', render: (r) => r.weightedPercentage !== null ? `${r.weightedPercentage}%` : 'NA' },
          { key: 'grade', label: 'Grade', render: (r) => <span className="font-bold text-[#3F22D3]">{r.grade}</span> },
          { key: 'gpa', label: 'GPA', render: (r) => r.gpa ?? '-' },
          { key: 'isPublished', label: 'Status', render: (r) => <StatusBadge status={r.isPublished ? 'Published' : 'Provisional'} /> },
          {
            key: 'actions',
            label: 'Action',
            render: (r) => (
              <button
                type="button"
                onClick={async () => {
                  await api.post(`/admin/scorecards/${r._id}/publish`, { isPublished: !r.isPublished });
                  loadSubjectScorecards();
                }}
                className="px-3 py-1 rounded-lg border border-slate-200 text-xs font-bold"
              >
                {r.isPublished ? 'Unpublish' : 'Publish'}
              </button>
            ),
          },
        ]}
        data={scorecards}
      />

      <Modal isOpen={csvOpen} onClose={() => setCsvOpen(false)} title="Import Marks via CSV">
        <form onSubmit={importCSV} className="space-y-4">
          <p className="text-xs text-slate-500">Format: <code>studentId,componentName,marksObtained,totalMarks,currentWeightage</code></p>
          <textarea rows={6} value={csvText} onChange={(e) => setCsvText(e.target.value)} className="w-full p-3 rounded-xl border border-slate-300 font-mono text-xs" />
          <button type="submit" className="w-full py-2.5 rounded-xl bg-[#3F22D3] text-white font-bold text-sm">Import CSV Marks</button>
        </form>
      </Modal>
    </div>
  );
}

// 2. ATTENDANCE MANAGEMENT (Session / Lecture List -> Click to Mark Attendance)
export function AdminAttendancePage() {
  const toast = useToast();
  const [classes, setClasses] = useState([]);
  const [subjects, setSubjects] = useState([]);
  const [lectures, setLectures] = useState([]);
  const [calendarEvents, setCalendarEvents] = useState([]);
  const [students, setStudents] = useState([]);
  const [records, setRecords] = useState([]);
  const [loading, setLoading] = useState(true);

  const [filterClassId, setFilterClassId] = useState('all');
  const [filterSubjectId, setFilterSubjectId] = useState('all');
  const [filterStatus, setFilterStatus] = useState('all'); // 'all' | 'pending' | 'marked'

  // Active session modal state
  const [activeSession, setActiveSession] = useState(null);
  const [statuses, setStatuses] = useState({});
  const [saving, setSaving] = useState(false);

  // Ad-hoc custom session modal
  const [customOpen, setCustomOpen] = useState(false);
  const [customForm, setCustomForm] = useState({
    classId: '',
    subjectId: '',
    topic: '',
    date: new Date().toISOString().slice(0, 10),
  });

  const loadAll = async () => {
    setLoading(true);
    try {
      const [cRes, sRes, lRes, calRes, stRes, aRes] = await Promise.all([
        api.get('/admin/classes'),
        api.get('/admin/subjects'),
        api.get('/admin/lectures'),
        api.get('/admin/calendar'),
        api.get('/admin/students'),
        api.get('/admin/attendance'),
      ]);
      const clsList = cRes.data.classes || [];
      const subList = sRes.data.subjects || [];
      setClasses(clsList);
      setSubjects(subList);
      setLectures(lRes.data.lectures || []);
      setCalendarEvents(calRes.data.events || []);
      setStudents(stRes.data.students || []);
      setRecords(aRes.data.records || []);

      if (!customForm.classId && clsList.length) {
        const cls12 = clsList.find((c) => c.number === 12) || clsList[0];
        const firstSub = subList.find((s) => s.classId?._id === cls12._id);
        setCustomForm((p) => ({ ...p, classId: cls12._id, subjectId: firstSub?._id || '' }));
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  // Build unified list of scheduled/occurred classes & lectures
  const sessionList = (() => {
    const items = [];
    const seenLectureIds = new Set();

    for (const ev of calendarEvents) {
      if (!ev.classId || !ev.subjectId) continue;
      const lid = ev.lectureId?._id || ev.lectureId || null;
      if (lid) seenLectureIds.add(String(lid));
      items.push({
        key: `cal-${ev._id}`,
        calendarEventId: ev._id,
        lectureId: lid,
        classId: ev.classId?._id || ev.classId,
        className: ev.classId?.name || 'Class',
        subjectId: ev.subjectId?._id || ev.subjectId,
        subjectName: ev.subjectId?.name || 'Subject',
        title: ev.title,
        topic: ev.topic || ev.lectureId?.topic || ev.title,
        roomNo: ev.roomNo || '',
        startTime: ev.startTime,
        endTime: ev.endTime,
        dateStr: new Date(ev.startTime).toISOString().slice(0, 10),
      });
    }

    for (const lec of lectures) {
      if (seenLectureIds.has(String(lec._id))) continue;
      items.push({
        key: `lec-${lec._id}`,
        calendarEventId: null,
        lectureId: lec._id,
        classId: lec.classId?._id || lec.classId,
        className: lec.classId?.name || 'Class',
        subjectId: lec.subjectId?._id || lec.subjectId,
        subjectName: lec.subjectId?.name || 'Subject',
        title: lec.title,
        topic: lec.topic || lec.title,
        roomNo: '',
        startTime: lec.releaseDate || lec.createdAt,
        endTime: null,
        dateStr: new Date(lec.releaseDate || lec.createdAt).toISOString().slice(0, 10),
      });
    }

    return items
      .map((item) => {
        const matchedRecords = records.filter((r) => {
          if (item.calendarEventId && r.calendarEventId && String(r.calendarEventId) === String(item.calendarEventId)) {
            return true;
          }
          if (item.lectureId && (r.lectureId?._id || r.lectureId) && String(r.lectureId?._id || r.lectureId) === String(item.lectureId)) {
            return true;
          }
          const recSubId = r.subjectId?._id || r.subjectId;
          const recClassId = r.classId?._id || r.classId;
          const recDateStr = new Date(r.date).toISOString().slice(0, 10);
          return String(recClassId) === String(item.classId) && String(recSubId) === String(item.subjectId) && recDateStr === item.dateStr && !r.lectureId && !item.lectureId;
        });

        const presentCount = matchedRecords.filter((r) => r.status === 'present' || r.status === 'late').length;
        const absentCount = matchedRecords.filter((r) => r.status === 'absent').length;
        const classStudentsCount = students.filter((st) => String(st.classId?._id || st.classId) === String(item.classId)).length;
        const hasOccurred = new Date(item.startTime) <= new Date();

        return {
          ...item,
          matchedRecords,
          presentCount,
          absentCount,
          markedCount: matchedRecords.length,
          classStudentsCount,
          hasOccurred,
        };
      })
      .sort((a, b) => new Date(b.startTime) - new Date(a.startTime));
  })();

  const filteredSessions = sessionList.filter((s) => {
    if (filterClassId !== 'all' && String(s.classId) !== filterClassId) return false;
    if (filterSubjectId !== 'all' && String(s.subjectId) !== filterSubjectId) return false;
    if (filterStatus === 'pending' && s.markedCount > 0) return false;
    if (filterStatus === 'marked' && s.markedCount === 0) return false;
    return true;
  });

  const filterSubjects = subjects.filter((s) => filterClassId === 'all' || String(s.classId?._id || s.classId) === filterClassId);

  const openSessionModal = (session) => {
    const classStus = students.filter((st) => String(st.classId?._id || st.classId) === String(session.classId));
    const existingByStu = new Map(
      (session.matchedRecords || []).map((r) => [String(r.studentId?._id || r.studentId), r.status])
    );
    const nextStatuses = {};
    classStus.forEach((st) => {
      nextStatuses[st._id] = existingByStu.get(String(st._id)) || 'present';
    });
    setStatuses(nextStatuses);
    setActiveSession(session);
  };

  const saveSessionAttendance = async (e) => {
    e.preventDefault();
    if (!activeSession) return;
    setSaving(true);
    try {
      const classStus = students.filter((st) => String(st.classId?._id || st.classId) === String(activeSession.classId));
      const entries = classStus.map((st) => ({
        studentId: st._id,
        status: statuses[st._id] || 'present',
      }));
      await api.post('/admin/attendance', {
        classId: activeSession.classId,
        subjectId: activeSession.subjectId,
        lectureId: activeSession.lectureId || null,
        calendarEventId: activeSession.calendarEventId || null,
        topic: activeSession.topic || activeSession.title || '',
        date: activeSession.dateStr,
        entries,
      });
      toast.success(`Attendance saved for ${activeSession.title}!`);
      setActiveSession(null);
      const aRes = await api.get('/admin/attendance');
      setRecords(aRes.data.records || []);
    } catch (err) {
      toast.error(err.friendlyMessage);
    } finally {
      setSaving(false);
    }
  };

  const openCustomSession = (e) => {
    e.preventDefault();
    const cls = classes.find((c) => c._id === customForm.classId);
    const sub = subjects.find((s) => s._id === customForm.subjectId);
    setCustomOpen(false);
    openSessionModal({
      key: `custom-${Date.now()}`,
      calendarEventId: null,
      lectureId: null,
      classId: customForm.classId,
      className: cls?.name || 'Class',
      subjectId: customForm.subjectId,
      subjectName: sub?.name || 'Subject',
      title: customForm.topic || `${sub?.name || 'Class'} Session`,
      topic: customForm.topic || '',
      startTime: customForm.date,
      dateStr: customForm.date,
      matchedRecords: [],
    });
  };

  const activeStudents = activeSession
    ? students.filter((st) => String(st.classId?._id || st.classId) === String(activeSession.classId))
    : [];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-extrabold text-slate-900">Attendance Management</h1>
          <p className="text-sm text-slate-500">
            All scheduled classes and lectures appear below. Click any class to mark students Present, Absent, or Late.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setCustomOpen(true)}
          className="px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-[#3F22D3] text-white text-xs font-bold inline-flex items-center gap-1.5"
        >
          <Plus className="w-4 h-4" /> Ad-Hoc Class Session
        </button>
      </div>

      {/* Filters */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 grid sm:grid-cols-3 gap-3">
        <div>
          <label className="block text-[11px] font-bold text-slate-600 mb-1">Filter by Class</label>
          <select
            value={filterClassId}
            onChange={(e) => {
              setFilterClassId(e.target.value);
              setFilterSubjectId('all');
            }}
            className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white"
          >
            <option value="all">All Classes (1–12)</option>
            {classes.map((c) => <option key={c._id} value={c._id}>{c.name}</option>)}
          </select>
        </div>

        <div>
          <label className="block text-[11px] font-bold text-slate-600 mb-1">Filter by Subject</label>
          <select
            value={filterSubjectId}
            onChange={(e) => setFilterSubjectId(e.target.value)}
            className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white"
          >
            <option value="all">All Subjects</option>
            {filterSubjects.map((s) => <option key={s._id} value={s._id}>{s.name} ({s.code})</option>)}
          </select>
        </div>

        <div>
          <label className="block text-[11px] font-bold text-slate-600 mb-1">Attendance Status</label>
          <select
            value={filterStatus}
            onChange={(e) => setFilterStatus(e.target.value)}
            className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white"
          >
            <option value="all">All Classes &amp; Lectures</option>
            <option value="pending">Not Marked Yet</option>
            <option value="marked">Attendance Marked</option>
          </select>
        </div>
      </div>

      {/* Occurred & Scheduled Classes / Lectures List */}
      {loading ? (
        <LoadingSpinner label="Loading scheduled classes..." />
      ) : filteredSessions.length === 0 ? (
        <div className="bg-white rounded-2xl border border-dashed border-slate-300 p-10 text-center space-y-2">
          <p className="text-sm font-bold text-slate-800">No classes or lectures found for this filter</p>
          <p className="text-xs text-slate-500">
            Schedule a lecture under <strong>Calendar</strong> or click <strong>Ad-Hoc Class Session</strong> above to mark attendance.
          </p>
        </div>
      ) : (
        <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
          <div className="px-5 py-3 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
            <h2 className="text-xs font-bold uppercase tracking-wider text-slate-600">
              Scheduled &amp; Occurred Classes ({filteredSessions.length})
            </h2>
            <span className="text-[11px] text-slate-500">Click any row to mark attendance</span>
          </div>

          <div className="divide-y divide-slate-100">
            {filteredSessions.map((s) => (
              <div
                key={s.key}
                onClick={() => openSessionModal(s)}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    openSessionModal(s);
                  }
                }}
                className="px-5 py-4 flex flex-wrap items-center justify-between gap-4 hover:bg-indigo-50/40 cursor-pointer transition-colors"
              >
                <div className="space-y-1 min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-800 text-[11px] font-bold">
                      {s.className}
                    </span>
                    <span className="px-2 py-0.5 rounded-md bg-[#EFF6FF] text-[#2563EB] text-[11px] font-semibold">
                      {s.subjectName}
                    </span>
                    {s.roomNo && (
                      <span className="text-[11px] text-slate-500 font-medium">Room {s.roomNo}</span>
                    )}
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                        s.hasOccurred ? 'bg-slate-800 text-white' : 'bg-indigo-100 text-[#3F22D3]'
                      }`}
                    >
                      {s.hasOccurred ? 'Occurred' : 'Scheduled'}
                    </span>
                  </div>
                  <p className="text-sm font-bold text-slate-900 truncate">
                    {s.title}
                    {s.topic && s.topic !== s.title ? ` — ${s.topic}` : ''}
                  </p>
                  <p className="text-xs text-slate-500">
                    {new Date(s.startTime).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })}
                    {' • '}
                    {new Date(s.startTime).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                    {s.endTime ? ` - ${new Date(s.endTime).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}` : ''}
                  </p>
                </div>

                <div className="flex items-center gap-3 shrink-0">
                  {s.markedCount > 0 ? (
                    <div className="text-right">
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 text-[11px] font-bold">
                        {s.presentCount} Present{s.absentCount > 0 ? ` • ${s.absentCount} Absent` : ''}
                      </span>
                      <p className="text-[10px] text-slate-400 mt-0.5">
                        {s.markedCount}/{s.classStudentsCount || s.markedCount} students marked
                      </p>
                    </div>
                  ) : (
                    <span className="px-2.5 py-1 rounded-full bg-amber-50 border border-amber-200 text-amber-700 text-[11px] font-bold">
                      Not Marked Yet
                    </span>
                  )}

                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      openSessionModal(s);
                    }}
                    className="px-4 py-2 rounded-xl bg-[#3F22D3] hover:bg-[#331BB3] text-white text-xs font-bold"
                  >
                    {s.markedCount > 0 ? 'Edit Attendance' : 'Mark Attendance'}
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Attendance Marking Modal for Selected Class / Lecture */}
      <Modal
        isOpen={Boolean(activeSession)}
        onClose={() => setActiveSession(null)}
        title={activeSession ? `Mark Attendance: ${activeSession.title}` : 'Mark Attendance'}
        maxWidth="max-w-2xl"
      >
        {activeSession && (
          <form onSubmit={saveSessionAttendance} className="space-y-4">
            <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs flex flex-wrap gap-3 justify-between">
              <span><strong>Class:</strong> {activeSession.className}</span>
              <span><strong>Subject:</strong> {activeSession.subjectName}</span>
              <span><strong>Topic:</strong> {activeSession.topic || '-'}</span>
              <span><strong>Date:</strong> {new Date(activeSession.startTime).toLocaleDateString()}</span>
            </div>

            <div className="flex items-center justify-between text-xs">
              <span className="font-bold text-slate-700">{activeStudents.length} Student(s) in {activeSession.className}</span>
              <div className="flex gap-3">
                <button
                  type="button"
                  onClick={() => {
                    const next = {};
                    activeStudents.forEach((st) => { next[st._id] = 'present'; });
                    setStatuses(next);
                  }}
                  className="font-bold text-emerald-700 hover:underline"
                >
                  All Present
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const next = {};
                    activeStudents.forEach((st) => { next[st._id] = 'absent'; });
                    setStatuses(next);
                  }}
                  className="font-bold text-rose-600 hover:underline"
                >
                  All Absent
                </button>
              </div>
            </div>

            {activeStudents.length === 0 ? (
              <p className="text-xs text-slate-500 p-4 rounded-xl bg-slate-50">
                No students enrolled in {activeSession.className}.
              </p>
            ) : (
              <div className="space-y-2 max-h-80 overflow-y-auto">
                {activeStudents.map((st) => {
                  const curr = statuses[st._id] || 'present';
                  return (
                    <div key={st._id} className="flex items-center justify-between gap-2 p-2.5 rounded-xl border border-slate-200 bg-white">
                      <div>
                        <p className="text-sm font-bold text-slate-900">{st.fullName}</p>
                        <p className="text-[11px] text-slate-500">{st.studentId}</p>
                      </div>
                      <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5">
                        {[
                          { val: 'present', label: 'Present', active: 'bg-emerald-600 text-white' },
                          { val: 'absent', label: 'Absent', active: 'bg-rose-600 text-white' },
                          { val: 'late', label: 'Late', active: 'bg-amber-500 text-white' },
                        ].map((opt) => (
                          <button
                            key={opt.val}
                            type="button"
                            onClick={() => setStatuses({ ...statuses, [st._id]: opt.val })}
                            className={`px-3 py-1 rounded-md text-xs font-bold transition-colors ${
                              curr === opt.val ? opt.active : 'text-slate-600 hover:bg-white'
                            }`}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            <button
              type="submit"
              disabled={saving || activeStudents.length === 0}
              className="w-full py-2.5 rounded-xl bg-[#3F22D3] hover:bg-[#331BB3] text-white font-bold text-sm disabled:opacity-50"
            >
              {saving ? 'Saving Attendance...' : 'Save Class Attendance'}
            </button>
          </form>
        )}
      </Modal>

      {/* Optional Ad-Hoc Class Session Modal */}
      <Modal isOpen={customOpen} onClose={() => setCustomOpen(false)} title="Mark Ad-Hoc Class Attendance">
        <form onSubmit={openCustomSession} className="space-y-4">
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Class (1–12)</label>
            <select
              required
              value={customForm.classId}
              onChange={(e) => {
                const cid = e.target.value;
                const firstSub = subjects.find((s) => String(s.classId?._id || s.classId) === cid);
                setCustomForm({ ...customForm, classId: cid, subjectId: firstSub?._id || '' });
              }}
              className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm bg-white"
            >
              {classes.map((c) => <option key={c._id} value={c._id}>{c.name}</option>)}
            </select>
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Subject</label>
            <select
              required
              value={customForm.subjectId}
              onChange={(e) => setCustomForm({ ...customForm, subjectId: e.target.value })}
              className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm bg-white"
            >
              {subjects
                .filter((s) => String(s.classId?._id || s.classId) === customForm.classId)
                .map((s) => <option key={s._id} value={s._id}>{s.name} ({s.code})</option>)}
            </select>
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Topic / Session Name</label>
            <input
              required
              value={customForm.topic}
              onChange={(e) => setCustomForm({ ...customForm, topic: e.target.value })}
              placeholder="e.g. Extra Revision Class"
              className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Session Date</label>
            <input
              type="date"
              required
              value={customForm.date}
              onChange={(e) => setCustomForm({ ...customForm, date: e.target.value })}
              className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm"
            />
          </div>
          <button type="submit" className="w-full py-2.5 rounded-xl bg-[#3F22D3] text-white font-bold text-sm">
            Continue to Student List →
          </button>
        </form>
      </Modal>

      {/* Attendance Log */}
      <DataTable
        caption="Recent attendance records"
        columns={[
          { key: 'date', label: 'Date', render: (r) => new Date(r.date).toLocaleDateString() },
          { key: 'student', label: 'Student', render: (r) => r.studentId?.fullName },
          { key: 'classId', label: 'Class', render: (r) => r.classId?.name || '-' },
          { key: 'subject', label: 'Subject', render: (r) => r.subjectId?.name || '-' },
          { key: 'lecture', label: 'Lecture / Topic', render: (r) => r.lectureId?.title || r.topic || 'General Session' },
          {
            key: 'status',
            label: 'Status',
            render: (r) => (
              <StatusBadge
                status={r.status === 'present' ? 'Present' : r.status === 'late' ? 'Late' : 'Absent'}
              />
            ),
          },
        ]}
        data={records}
      />
    </div>
  );
}

// 3. LECTURE SCHEDULE & CALENDAR MANAGEMENT
export function AdminCalendarPage() {
  const toast = useToast();
  const [events, setEvents] = useState([]);
  const [classes, setClasses] = useState([]);
  const [subjects, setSubjects] = useState([]);
  const [students, setStudents] = useState([]);

  const [form, setForm] = useState({
    classId: '',
    subjectId: '',
    topic: '',
    title: '',
    roomNo: '',
    type: 'lecture',
    startTime: new Date().toISOString().slice(0, 16),
    endTime: new Date(Date.now() + 3600000).toISOString().slice(0, 16),
  });

  // Mark Attendance Modal directly from scheduled lecture row
  const [attTarget, setAttTarget] = useState(null);
  const [attStatuses, setAttStatuses] = useState({});
  const [attSaving, setAttSaving] = useState(false);

  const load = async () => {
    const [eRes, cRes, sRes, stRes] = await Promise.all([
      api.get('/admin/calendar'),
      api.get('/admin/classes'),
      api.get('/admin/subjects'),
      api.get('/admin/students'),
    ]);
    setEvents(eRes.data.events || []);
    setClasses(cRes.data.classes || []);
    setSubjects(sRes.data.subjects || []);
    setStudents(stRes.data.students || []);

    if (!form.classId && cRes.data.classes?.length) {
      const cls12 = cRes.data.classes.find((c) => c.number === 12) || cRes.data.classes[0];
      const firstSub = (sRes.data.subjects || []).find((s) => s.classId?._id === cls12._id);
      setForm((p) => ({ ...p, classId: cls12._id, subjectId: firstSub?._id || '' }));
    }
  };
  useEffect(() => { load(); }, []);

  const classSubjects = subjects.filter((s) => !form.classId || s.classId?._id === form.classId);

  const create = async (e) => {
    e.preventDefault();
    try {
      await api.post('/admin/calendar', form);
      toast.success(
        form.type === 'lecture'
          ? 'Lecture scheduled on calendar & published to students!'
          : 'Schedule item added to calendar!'
      );
      setForm((p) => ({ ...p, topic: '', title: '', roomNo: '' }));
      load();
    } catch (err) {
      toast.error(err.friendlyMessage);
    }
  };

  const openAttendanceForSchedule = (ev) => {
    const cid = ev.classId?._id || ev.classId;
    const classStus = students.filter((st) => (st.classId?._id || st.classId) === cid);
    const initial = {};
    classStus.forEach((st) => { initial[st._id] = 'present'; });
    setAttStatuses(initial);
    setAttTarget(ev);
  };

  const saveScheduleAttendance = async (e) => {
    e.preventDefault();
    if (!attTarget) return;
    setAttSaving(true);
    try {
      const cid = attTarget.classId?._id || attTarget.classId;
      const sid = attTarget.subjectId?._id || attTarget.subjectId;
      const lid = attTarget.lectureId?._id || attTarget.lectureId || null;
      const classStus = students.filter((st) => (st.classId?._id || st.classId) === cid);

      const entries = classStus.map((st) => ({
        studentId: st._id,
        status: attStatuses[st._id] || 'present',
      }));

      await api.post('/admin/attendance', {
        classId: cid,
        subjectId: sid,
        lectureId: lid,
        calendarEventId: attTarget._id,
        topic: attTarget.topic || attTarget.title,
        date: new Date(attTarget.startTime).toISOString().slice(0, 10),
        entries,
      });

      toast.success(`Attendance saved for ${attTarget.title}!`);
      setAttTarget(null);
    } catch (err) {
      toast.error(err.friendlyMessage);
    } finally {
      setAttSaving(false);
    }
  };

  const attStudents = attTarget
    ? students.filter((st) => (st.classId?._id || st.classId) === (attTarget.classId?._id || attTarget.classId))
    : [];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-extrabold text-slate-900">Lecture Schedule & Calendar Management</h1>
        <p className="text-sm text-slate-500">
          Schedule lectures by Class, Subject, and Topic on the calendar, and mark student attendance directly per scheduled lecture.
        </p>
      </div>

      <form onSubmit={create} className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
        <div className="grid sm:grid-cols-4 gap-3">
          <div>
            <label className="block text-[11px] font-bold text-slate-600 mb-1">Class (1–12)</label>
            <select
              required
              value={form.classId}
              onChange={(e) => {
                const cid = e.target.value;
                const firstSub = subjects.find((s) => s.classId?._id === cid);
                setForm({ ...form, classId: cid, subjectId: firstSub?._id || '' });
              }}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white"
            >
              <option value="">Select Class</option>
              {classes.map((c) => <option key={c._id} value={c._id}>{c.name}</option>)}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-bold text-slate-600 mb-1">Subject</label>
            <select
              required
              value={form.subjectId}
              onChange={(e) => setForm({ ...form, subjectId: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white"
            >
              <option value="">Select Subject</option>
              {classSubjects.map((s) => <option key={s._id} value={s._id}>{s.name} ({s.code})</option>)}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-bold text-slate-600 mb-1">Topic</label>
            <input
              required
              value={form.topic}
              onChange={(e) => setForm({ ...form, topic: e.target.value })}
              placeholder="e.g. Topological Sorting"
              className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
            />
          </div>

          <div>
            <label className="block text-[11px] font-bold text-slate-600 mb-1">Schedule Type</label>
            <select value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white">
              <option value="lecture">Lecture</option>
              <option value="exam">Exam</option>
              <option value="contest">Contest</option>
              <option value="event">Academic Event</option>
            </select>
          </div>
        </div>

        <div className="grid sm:grid-cols-5 gap-3 items-end">
          <div className="sm:col-span-2">
            <label className="block text-[11px] font-bold text-slate-600 mb-1">Lecture Title</label>
            <input
              required
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
              placeholder="e.g. Lecture 1: Vectors & Dot Product"
              className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
            />
          </div>

          <div>
            <label className="block text-[11px] font-bold text-slate-600 mb-1">Room No (Optional)</label>
            <input
              value={form.roomNo}
              onChange={(e) => setForm({ ...form, roomNo: e.target.value })}
              placeholder="e.g. A-103"
              className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
            />
          </div>

          <div>
            <label className="block text-[11px] font-bold text-slate-600 mb-1">Start Date & Time</label>
            <input type="datetime-local" required value={form.startTime} onChange={(e) => setForm({ ...form, startTime: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs" />
          </div>

          <div>
            <label className="block text-[11px] font-bold text-slate-600 mb-1">End Date & Time</label>
            <input type="datetime-local" required value={form.endTime} onChange={(e) => setForm({ ...form, endTime: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs" />
          </div>
        </div>

        <button type="submit" className="px-5 py-2.5 rounded-xl bg-[#3F22D3] hover:bg-[#331BB3] text-white text-xs font-bold">
          Schedule Lecture on Calendar
        </button>
      </form>

      <DataTable
        caption="Scheduled lectures and calendar"
        columns={[
          { key: 'classId', label: 'Class', render: (r) => <span className="font-semibold">{r.classId?.name || 'All'}</span> },
          { key: 'subjectId', label: 'Subject', render: (r) => r.subjectId?.name || '-' },
          { key: 'topic', label: 'Topic', render: (r) => <span className="text-xs font-semibold text-[#3F22D3]">{r.topic || r.lectureId?.topic || '-'}</span> },
          { key: 'title', label: 'Lecture Title', render: (r) => <span className="font-bold text-slate-900">{r.title}</span> },
          {
            key: 'startTime',
            label: 'Schedule Time',
            render: (r) => (
              <span className="text-xs text-slate-600">
                {new Date(r.startTime).toLocaleDateString()} • {new Date(r.startTime).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} - {new Date(r.endTime).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
              </span>
            ),
          },
          {
            key: 'actions',
            label: 'Actions',
            render: (r) => (
              <div className="flex items-center gap-2">
                {r.classId && r.subjectId && (
                  <button
                    type="button"
                    onClick={() => openAttendanceForSchedule(r)}
                    className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-[#3F22D3] text-white text-xs font-bold"
                  >
                    Mark Attendance
                  </button>
                )}
                <button
                  type="button"
                  onClick={async () => { await api.delete(`/admin/calendar/${r._id}`); load(); }}
                  className="p-1.5 rounded-lg border border-slate-200 text-rose-600"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ),
          },
        ]}
        data={events}
      />

      {/* Per-Lecture Attendance Modal */}
      <Modal
        isOpen={Boolean(attTarget)}
        onClose={() => setAttTarget(null)}
        title={`Mark Attendance: ${attTarget?.title || ''}`}
      >
        {attTarget && (
          <form onSubmit={saveScheduleAttendance} className="space-y-4">
            <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs flex flex-wrap gap-3 justify-between">
              <span><strong>Class:</strong> {attTarget.classId?.name}</span>
              <span><strong>Subject:</strong> {attTarget.subjectId?.name}</span>
              <span><strong>Topic:</strong> {attTarget.topic || attTarget.title}</span>
              <span><strong>Date:</strong> {new Date(attTarget.startTime).toLocaleDateString()}</span>
            </div>

            <div className="flex items-center justify-between text-xs">
              <span className="font-bold text-slate-700">{attStudents.length} Student(s)</span>
              <div className="flex gap-3">
                <button
                  type="button"
                  onClick={() => {
                    const next = {};
                    attStudents.forEach((st) => { next[st._id] = 'present'; });
                    setAttStatuses(next);
                  }}
                  className="font-bold text-emerald-700 hover:underline"
                >
                  All Present
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const next = {};
                    attStudents.forEach((st) => { next[st._id] = 'absent'; });
                    setAttStatuses(next);
                  }}
                  className="font-bold text-rose-600 hover:underline"
                >
                  All Absent
                </button>
              </div>
            </div>

            <div className="space-y-2 max-h-72 overflow-y-auto">
              {attStudents.length === 0 ? (
                <p className="text-xs text-slate-500 p-4 rounded-xl bg-slate-50">
                  No students enrolled in {attTarget.classId?.name}.
                </p>
              ) : (
                attStudents.map((st) => {
                  const curr = attStatuses[st._id] || 'present';
                  return (
                    <div key={st._id} className="flex items-center justify-between gap-2 p-2.5 rounded-xl border border-slate-200 bg-white">
                      <div>
                        <p className="text-sm font-bold text-slate-900">{st.fullName}</p>
                        <p className="text-[11px] text-slate-500">{st.studentId}</p>
                      </div>
                      <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5">
                        {[
                          { val: 'present', label: 'Present', active: 'bg-emerald-600 text-white' },
                          { val: 'absent', label: 'Absent', active: 'bg-rose-600 text-white' },
                          { val: 'late', label: 'Late', active: 'bg-amber-500 text-white' },
                        ].map((opt) => (
                          <button
                            key={opt.val}
                            type="button"
                            onClick={() => setAttStatuses({ ...attStatuses, [st._id]: opt.val })}
                            className={`px-3 py-1 rounded-md text-xs font-bold transition-colors ${
                              curr === opt.val ? opt.active : 'text-slate-600 hover:bg-slate-200/70'
                            }`}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            <button
              type="submit"
              disabled={attSaving || attStudents.length === 0}
              className="w-full py-2.5 rounded-xl bg-[#3F22D3] text-white font-bold text-sm disabled:opacity-50"
            >
              {attSaving ? 'Saving Attendance...' : 'Save Lecture Attendance'}
            </button>
          </form>
        )}
      </Modal>
    </div>
  );
}

export function AdminAnnouncementsPage() {
  const toast = useToast();
  const [announcements, setAnnouncements] = useState([]);
  const [classes, setClasses] = useState([]);
  const [form, setForm] = useState({ title: '', message: '', scope: 'all', classId: '', priority: 'normal' });

  const load = async () => {
    const [aRes, cRes] = await Promise.all([api.get('/admin/announcements'), api.get('/admin/classes')]);
    setAnnouncements(aRes.data.announcements || []);
    setClasses(cRes.data.classes || []);
  };
  useEffect(() => { load(); }, []);

  const publish = async (e) => {
    e.preventDefault();
    await api.post('/admin/announcements', form);
    toast.success('Announcement published & notifications dispatched!');
    setForm({ title: '', message: '', scope: 'all', classId: '', priority: 'normal' });
    load();
  };

  return (
    <div className="space-y-6">
      <h1 className="font-display text-2xl font-extrabold text-slate-900">Announcements & Notifications</h1>
      <form onSubmit={publish} className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
        <div className="grid sm:grid-cols-3 gap-3">
          <input required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="Announcement Title" className="sm:col-span-2 px-3 py-2.5 rounded-xl border border-slate-300 text-sm" />
          <select value={form.scope} onChange={(e) => setForm({ ...form, scope: e.target.value })} className="px-3 py-2.5 rounded-xl border border-slate-300 text-sm bg-white">
            <option value="all">All Students</option>
            <option value="class">Specific Class</option>
          </select>
        </div>
        {form.scope === 'class' && (
          <select required value={form.classId} onChange={(e) => setForm({ ...form, classId: e.target.value })} className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm bg-white">
            <option value="">Choose Class</option>
            {classes.map((c) => <option key={c._id} value={c._id}>{c.name}</option>)}
          </select>
        )}
        <textarea required rows={3} value={form.message} onChange={(e) => setForm({ ...form, message: e.target.value })} placeholder="Announcement details..." className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm" />
        <button type="submit" className="px-5 py-2.5 rounded-xl bg-[#3F22D3] text-white text-xs font-bold">Publish & Notify Students</button>
      </form>

      <DataTable
        caption="Announcements"
        columns={[
          { key: 'title', label: 'Title', render: (r) => <span className="font-bold">{r.title}</span> },
          { key: 'scope', label: 'Audience', render: (r) => r.classId?.name || 'All Students' },
          { key: 'createdAt', label: 'Published', render: (r) => new Date(r.createdAt).toLocaleString() },
          { key: 'del', label: 'Delete', render: (r) => <button type="button" onClick={async () => { await api.delete(`/admin/announcements/${r._id}`); load(); }} className="text-rose-600"><Trash2 className="w-4 h-4" /></button> },
        ]}
        data={announcements}
      />
    </div>
  );
}

export function AdminRequestsPage() {
  const toast = useToast();
  const [requests, setRequests] = useState([]);
  const [activeReq, setActiveReq] = useState(null);
  const [respForm, setRespForm] = useState({ status: 'Resolved', adminResponse: '' });

  const load = () => api.get('/admin/requests').then((res) => setRequests(res.data.requests || []));
  useEffect(() => { load(); }, []);

  const respond = async (e) => {
    e.preventDefault();
    await api.post(`/admin/requests/${activeReq._id}/respond`, respForm);
    toast.success('Response sent to student!');
    setActiveReq(null);
    load();
  };

  return (
    <div className="space-y-6">
      <h1 className="font-display text-2xl font-extrabold text-slate-900">Student Requests Management</h1>
      <DataTable
        caption="Student requests"
        columns={[
          { key: 'student', label: 'Student', render: (r) => `${r.studentId?.fullName} (${r.studentId?.studentId})` },
          { key: 'category', label: 'Category' },
          { key: 'title', label: 'Subject / Title', render: (r) => <span className="font-bold">{r.title}</span> },
          { key: 'status', label: 'Status', render: (r) => <StatusBadge status={r.status} /> },
          {
            key: 'action',
            label: 'Respond',
            render: (r) => (
              <button type="button" onClick={() => { setActiveReq(r); setRespForm({ status: r.status, adminResponse: r.adminResponse || '' }); }} className="px-3 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-bold">
                Respond
              </button>
            ),
          },
        ]}
        data={requests}
      />
      <Modal isOpen={Boolean(activeReq)} onClose={() => setActiveReq(null)} title={`Respond to ${activeReq?.studentId?.fullName}`}>
        <form onSubmit={respond} className="space-y-4">
          <p className="text-xs text-slate-600 bg-slate-50 p-3 rounded-xl">{activeReq?.description}</p>
          <select value={respForm.status} onChange={(e) => setRespForm({ ...respForm, status: e.target.value })} className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm bg-white">
            <option value="Open">Open</option>
            <option value="In Progress">In Progress</option>
            <option value="Resolved">Resolved</option>
            <option value="Closed">Closed</option>
          </select>
          <textarea required rows={3} value={respForm.adminResponse} onChange={(e) => setRespForm({ ...respForm, adminResponse: e.target.value })} placeholder="Official academy response..." className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm" />
          <button type="submit" className="w-full py-2.5 rounded-xl bg-[#3F22D3] text-white font-bold text-sm">Send Response</button>
        </form>
      </Modal>
    </div>
  );
}

export function AdminSettingsPage() {
  const toast = useToast();
  const [settings, setSettings] = useState(null);

  useEffect(() => {
    api.get('/admin/settings').then((res) => setSettings(res.data.settings));
  }, []);

  const save = async (e) => {
    e.preventDefault();
    await api.put('/admin/settings', settings);
    toast.success('Academy settings saved to MongoDB!');
  };

  if (!settings) return <LoadingSpinner />;

  return (
    <div className="max-w-3xl space-y-6">
      <div>
        <h1 className="font-display text-2xl font-extrabold text-slate-900">Academy Settings</h1>
        <p className="text-sm text-slate-500">Configure Vashisth Academy branding, XP rewards, and grading behavior.</p>
      </div>

      <form onSubmit={save} className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
        <div className="grid sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Academy Name</label>
            <input value={settings.academyName} onChange={(e) => setSettings({ ...settings, academyName: e.target.value })} className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm" />
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Tagline</label>
            <input value={settings.tagline} onChange={(e) => setSettings({ ...settings, tagline: e.target.value })} className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm" />
          </div>
        </div>
        <label className="flex items-center gap-2 text-xs font-semibold">
          <input type="checkbox" checked={settings.defaultProvisionalVisible} onChange={(e) => setSettings({ ...settings, defaultProvisionalVisible: e.target.checked })} />
          Show provisional marks to students by default
        </label>
        <button type="submit" className="px-5 py-2.5 rounded-xl bg-[#3F22D3] text-white text-xs font-bold">Save Settings</button>
      </form>
    </div>
  );
}

// 7. ADMIN ACCESS CONTROL (EMAIL ALLOWLIST, MFA & SECURITY LOGS)
export function AdminAccessPage() {
  const { user, refreshMe } = useAuth();
  const toast = useToast();
  const [admins, setAdmins] = useState([]);
  const [primaryEmail, setPrimaryEmail] = useState('');
  const [auditLogs, setAuditLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [form, setForm] = useState({ email: '', fullName: '', password: '' });
  const [mfaSetup, setMfaSetup] = useState(null);
  const [mfaCode, setMfaCode] = useState('');
  const [recoveryCodes, setRecoveryCodes] = useState([]);
  const [disablePwd, setDisablePwd] = useState('');

  const loadAdmins = async () => {
    setLoading(true);
    try {
      const [accessRes, logsRes] = await Promise.all([
        api.get('/admin/access'),
        api.get('/admin/audit-logs?limit=25').catch(() => ({ data: { logs: [] } })),
      ]);
      setAdmins(accessRes.data.admins || []);
      setPrimaryEmail(accessRes.data.primaryAdminEmail || '');
      setAuditLogs(logsRes.data.logs || []);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to load admin access list');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAdmins();
  }, []);

  const handleStartMfa = async () => {
    try {
      const { data } = await api.post('/auth/mfa/setup');
      setMfaSetup(data);
      setRecoveryCodes([]);
    } catch (err) {
      toast.error(err.friendlyMessage || 'Could not initiate MFA setup');
    }
  };

  const handleVerifyMfa = async (e) => {
    e.preventDefault();
    try {
      const { data } = await api.post('/auth/mfa/verify', { code: mfaCode.trim() });
      setRecoveryCodes(data.recoveryCodes || []);
      setMfaSetup(null);
      setMfaCode('');
      await refreshMe();
      toast.success('Two-factor authentication enabled for your admin account.');
      loadAdmins();
    } catch (err) {
      toast.error(err.friendlyMessage || 'Invalid authenticator code');
    }
  };

  const handleDisableMfa = async (e) => {
    e.preventDefault();
    try {
      await api.post('/auth/mfa/disable', { currentPassword: disablePwd });
      setDisablePwd('');
      setRecoveryCodes([]);
      await refreshMe();
      toast.success('Two-factor authentication disabled.');
      loadAdmins();
    } catch (err) {
      toast.error(err.friendlyMessage || 'Could not disable MFA');
    }
  };

  const handleGrant = async (e) => {
    e.preventDefault();
    const email = form.email.trim().toLowerCase();
    if (!email) return;
    if (form.password && form.password.length < 8) {
      toast.error('Initial password must be at least 8 characters');
      return;
    }

    setSubmitting(true);
    try {
      const payload = { email };
      if (form.fullName.trim()) payload.fullName = form.fullName.trim();
      if (form.password) payload.password = form.password;
      const { data } = await api.post('/admin/access', payload);
      toast.success(data.message || `Admin access granted to ${email}`);
      setForm({ email: '', fullName: '', password: '' });
      loadAdmins();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to grant admin access');
    } finally {
      setSubmitting(false);
    }
  };

  const handleRevoke = async (email) => {
    if (!window.confirm(`Revoke administrator access for ${email}?`)) return;
    try {
      const { data } = await api.delete('/admin/access', { data: { email } });
      toast.success(data.message || `Revoked admin access for ${email}`);
      loadAdmins();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to revoke admin access');
    }
  };

  const currentUserEmail = user?.email?.toLowerCase().trim() || '';

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900">Admin Access</h1>
          <p className="text-sm text-slate-500">
            Authorize specific email addresses to access the Administrator Console.
          </p>
        </div>
        <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-indigo-50 text-[#3F22D3] text-xs font-bold">
          <ShieldCheck className="w-4 h-4" />
          Primary Owner: {primaryEmail || currentUserEmail}
        </div>
      </div>

      <form onSubmit={handleGrant} className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
        <div>
          <h2 className="text-sm font-bold text-slate-900">Grant Admin Access</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Promotes an existing portal user or authorizes a new email. Set an initial password if they will sign in with email & password, or leave password blank for Google Sign-In.
          </p>
        </div>

        <div className="grid md:grid-cols-3 gap-3">
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Admin Email *</label>
            <input
              type="email"
              required
              placeholder="colleague@vashisth.edu"
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
              className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Full Name (Optional)</label>
            <input
              type="text"
              placeholder="Academic Coordinator"
              value={form.fullName}
              onChange={(e) => setForm({ ...form, fullName: e.target.value })}
              className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Initial Password (Optional, 8+ chars)</label>
            <input
              type="password"
              placeholder="Leave blank for Google / existing user"
              value={form.password}
              onChange={(e) => setForm({ ...form, password: e.target.value })}
              className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm"
            />
          </div>
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={submitting}
            className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-[#3F22D3] text-white text-xs font-bold hover:bg-[#3118b3] disabled:opacity-60"
          >
            <Plus className="w-4 h-4" />
            {submitting ? 'Granting...' : 'Grant Admin Access'}
          </button>
        </div>
      </form>

      {loading ? (
        <LoadingSpinner />
      ) : (
        <DataTable
          searchPlaceholder="Search authorized admin emails..."
          searchKeys={['email', 'fullName']}
          rows={admins}
          columns={[
            {
              key: 'email',
              label: 'Email Address',
              render: (r) => (
                <div className="flex items-center gap-2">
                  <span className="font-bold text-slate-900">{r.email}</span>
                  {r.isPrimary && (
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-indigo-100 text-[#3F22D3]">
                      Primary Owner
                    </span>
                  )}
                  {r.email === currentUserEmail && (
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-700">
                      You
                    </span>
                  )}
                </div>
              ),
            },
            {
              key: 'fullName',
              label: 'Name',
              render: (r) => <span className="text-slate-700">{r.fullName || '—'}</span>,
            },
            {
              key: 'hasAccount',
              label: 'Account Status',
              render: (r) =>
                r.hasAccount ? (
                  <StatusBadge status={r.isActive ? 'active' : 'inactive'} />
                ) : (
                  <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-amber-50 text-amber-700">
                    Authorized (Pending First Login)
                  </span>
                ),
            },
            {
              key: 'lastLoginAt',
              label: 'Last Sign-In',
              render: (r) => (
                <span className="text-xs text-slate-500">
                  {r.lastLoginAt ? new Date(r.lastLoginAt).toLocaleString() : 'Never'}
                </span>
              ),
            },
            {
              key: 'actions',
              label: 'Actions',
              render: (r) => {
                const blocked = r.isPrimary || r.email === currentUserEmail;
                return (
                  <button
                    type="button"
                    disabled={blocked}
                    onClick={() => handleRevoke(r.email)}
                    title={
                      r.isPrimary
                        ? 'Primary administrator cannot be removed'
                        : r.email === currentUserEmail
                          ? 'Cannot revoke your own active session'
                          : 'Revoke admin access'
                    }
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold text-rose-600 hover:bg-rose-50 disabled:opacity-30 disabled:cursor-not-allowed"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Revoke
                  </button>
                );
              },
            },
          ]}
        />
      )}

      {/* Admin Two-Factor Authentication (TOTP) */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-bold text-slate-900">Your Two-Factor Authentication (TOTP MFA)</h2>
            <p className="text-xs text-slate-500">
              Protect your privileged administrator session with an authenticator app (RFC 6238).
            </p>
          </div>
          <span
            className={`px-2.5 py-1 rounded-full text-xs font-bold ${
              user?.mfaEnabled ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-50 text-amber-700'
            }`}
          >
            {user?.mfaEnabled ? 'MFA Enabled' : 'MFA Not Enabled'}
          </span>
        </div>

        {!user?.mfaEnabled && !mfaSetup && (
          <button
            type="button"
            onClick={handleStartMfa}
            className="px-4 py-2 rounded-xl bg-slate-900 text-white text-xs font-bold"
          >
            Enable Authenticator MFA
          </button>
        )}

        {mfaSetup && (
          <form onSubmit={handleVerifyMfa} className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-4">
            <p className="text-xs text-slate-700">
              Add this setup key to Google Authenticator / 1Password / Authy:
            </p>
            <code className="block px-3 py-2 rounded-lg bg-white border border-slate-200 text-xs font-mono font-bold text-slate-900 break-all">
              {mfaSetup.secret}
            </code>
            <div className="flex flex-wrap gap-2 items-center">
              <input
                type="text"
                inputMode="numeric"
                required
                placeholder="Enter 6-digit code"
                value={mfaCode}
                onChange={(e) => setMfaCode(e.target.value)}
                className="px-3 py-2 rounded-xl border border-slate-300 text-sm font-mono w-48"
              />
              <button type="submit" className="px-4 py-2 rounded-xl bg-[#3F22D3] text-white text-xs font-bold">
                Verify & Activate MFA
              </button>
            </div>
          </form>
        )}

        {recoveryCodes.length > 0 && (
          <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 space-y-2">
            <p className="text-xs font-bold text-emerald-900">
              Single-use recovery codes (save these securely now — they will not be shown again):
            </p>
            <div className="grid grid-cols-3 gap-2">
              {recoveryCodes.map((rc) => (
                <code key={rc} className="px-2 py-1 rounded bg-white text-xs font-mono font-bold text-slate-800 text-center">
                  {rc}
                </code>
              ))}
            </div>
          </div>
        )}

        {user?.mfaEnabled && (
          <form onSubmit={handleDisableMfa} className="flex flex-wrap items-center gap-2 pt-1">
            <input
              type="password"
              required
              placeholder="Current password to disable MFA"
              value={disablePwd}
              onChange={(e) => setDisablePwd(e.target.value)}
              className="px-3 py-2 rounded-xl border border-slate-300 text-xs w-60"
            />
            <button type="submit" className="px-3.5 py-2 rounded-xl border border-rose-200 text-rose-600 text-xs font-bold hover:bg-rose-50">
              Disable MFA
            </button>
          </form>
        )}
      </div>

      {/* Recent Security Audit Logs */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
        <div>
          <h2 className="text-sm font-bold text-slate-900">Recent Security & Audit Events</h2>
          <p className="text-xs text-slate-500">Sensitive auth, RBAC, and administrative operations (credentials redacted).</p>
        </div>
        {auditLogs.length === 0 ? (
          <p className="text-xs text-slate-500">No audit events recorded yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500">
                  <th className="py-2 pr-3 font-semibold">Time</th>
                  <th className="py-2 pr-3 font-semibold">Event</th>
                  <th className="py-2 pr-3 font-semibold">Severity</th>
                  <th className="py-2 pr-3 font-semibold">Outcome</th>
                  <th className="py-2 pr-3 font-semibold">Role</th>
                  <th className="py-2 font-semibold">Path</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {auditLogs.map((log) => (
                  <tr key={log._id}>
                    <td className="py-2 pr-3 text-slate-500 whitespace-nowrap">
                      {log.createdAt ? new Date(log.createdAt).toLocaleString() : '—'}
                    </td>
                    <td className="py-2 pr-3 font-mono font-semibold text-slate-800">{log.event}</td>
                    <td className="py-2 pr-3">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                          log.severity === 'critical' || log.severity === 'high'
                            ? 'bg-rose-100 text-rose-700'
                            : log.severity === 'medium'
                              ? 'bg-amber-100 text-amber-800'
                              : 'bg-slate-100 text-slate-700'
                        }`}
                      >
                        {log.severity}
                      </span>
                    </td>
                    <td className="py-2 pr-3 text-slate-700">{log.outcome}</td>
                    <td className="py-2 pr-3 text-slate-600">{log.actorRole}</td>
                    <td className="py-2 font-mono text-slate-500">{log.path || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
