import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, BookOpen } from 'lucide-react';
import api from '../services/api';
import { LoadingSpinner } from '../components/ui/StatusBadge';

export default function MyCoursesPage() {
  const [subjects, setSubjects] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api
      .get('/students/dashboard')
      .then((res) => setSubjects(res.data.subjects || []))
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <LoadingSpinner label="Loading your courses..." />;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-extrabold text-slate-900">My Enrolled Courses & Subjects</h1>
        <p className="text-sm text-slate-500 mt-1">Select any subject to access lectures, assignments, quizzes, and contests.</p>
      </div>

      <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
        {subjects.map((subj) => (
          <div key={subj._id} className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-xs hover:shadow-md transition-all flex flex-col justify-between">
            <div>
              <div className="h-24 bg-gradient-to-br from-indigo-50 to-slate-100 flex items-center justify-center relative">
                <div className="w-12 h-12 rounded-2xl text-white flex items-center justify-center" style={{ backgroundColor: subj.color || '#3F22D3' }}>
                  <BookOpen className="w-6 h-6" />
                </div>
                <span className="absolute top-3 left-3 px-2 py-0.5 rounded bg-white text-[10px] font-bold border border-slate-200">
                  {subj.code}
                </span>
              </div>
              <div className="p-5 space-y-2">
                <h2 className="font-display text-lg font-bold text-slate-900">{subj.name}</h2>
                <p className="text-xs text-slate-500">Faculty: {subj.teacherName}</p>
                <p className="text-xs text-slate-600 line-clamp-2">{subj.description}</p>
                <div className="pt-2">
                  <div className="flex justify-between text-xs font-semibold mb-1">
                    <span>Progress</span>
                    <span>{subj.progress}%</span>
                  </div>
                  <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                    <div className="h-full bg-[#3F22D3]" style={{ width: `${subj.progress}%` }} />
                  </div>
                </div>
              </div>
            </div>
            <div className="px-5 pb-5">
              <Link
                to={`/student/subjects/${subj._id}`}
                className="w-full py-2.5 rounded-xl bg-slate-900 hover:bg-[#3F22D3] text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors"
              >
                Continue Learning <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
