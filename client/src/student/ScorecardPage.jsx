import { useEffect, useState } from 'react';
import { AlertCircle, Award, CheckCircle2 } from 'lucide-react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import api from '../services/api';
import DataTable from '../components/ui/DataTable';
import { EmptyState, LoadingSpinner, StatusBadge } from '../components/ui/StatusBadge';

export default function ScorecardPage() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api
      .get('/students/scorecards')
      .then((res) => setData(res.data))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <LoadingSpinner label="Loading your academic scorecard..." />;

  const scorecards = data?.scorecards || [];
  const summary = data?.summary || {};

  const componentColumns = [
    {
      key: 'name',
      label: 'Component',
      render: (r) => (
        <div>
          <span className="font-semibold text-slate-900 block">{r.name}</span>
          {r.topic && <span className="text-[11px] text-slate-500">Topic: {r.topic}</span>}
        </div>
      ),
    },
    { key: 'marksObtained', label: 'Marks Obtained', render: (r) => <span className="font-bold text-slate-900">{r.marksObtained ?? '-'}</span> },
    { key: 'totalMarks', label: 'Total Marks', render: (r) => <span className="text-slate-500">{r.totalMarks}</span> },
    { key: 'percentage', label: 'Percentage (%)', render: (r) => <span className="font-semibold text-slate-800">{r.percentage !== null ? `${r.percentage.toFixed(2)} %` : '-'}</span> },
    { key: 'currentWeightage', label: 'Current Weightage', render: (r) => <span className="text-slate-600">{r.currentWeightage}</span> },
    { key: 'finalWeightage', label: 'Final Weightage', render: (r) => <span className="text-slate-500">{r.finalWeightage ?? '-'}</span> },
  ];

  return (
    <div className="space-y-6">
      {/* Dark Banner matching Newton School Scorecard screenshot */}
      <div className="rounded-2xl bg-[#0D0F14] text-white p-6 sm:p-8 shadow-lg">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="font-display text-3xl font-extrabold">Scorecard</h1>
            <p className="text-sm text-slate-300 mt-1">{summary.subjectsCount || 0} Subjects</p>
            <p className="text-xs text-slate-400 mt-1">
              Marks Obtained, Total Marks, Weightages and Percentages are subject to change throughout the academic term.
            </p>
          </div>
          <div className="flex items-center gap-3">
            <div className="px-4 py-2.5 rounded-xl bg-white/10 border border-white/15">
              <p className="text-[10px] uppercase tracking-wider text-slate-400 font-bold">Overall %</p>
              <p className="text-lg font-extrabold text-white">
                {summary.overallPercentage !== null && summary.overallPercentage !== undefined
                  ? `${summary.overallPercentage}%`
                  : 'NA'}
              </p>
            </div>
            <div className="px-4 py-2.5 rounded-xl bg-white/10 border border-white/15">
              <p className="text-[10px] uppercase tracking-wider text-slate-400 font-bold">Overall GPA</p>
              <p className="text-lg font-extrabold text-amber-300">{summary.overallGPA ?? '-'}</p>
            </div>
          </div>
        </div>
      </div>

      {/* Provisional Notice */}
      {summary.hasProvisional && (
        <div className="rounded-xl bg-amber-50 border border-amber-200 px-4 py-3 flex items-center gap-2.5 text-xs font-semibold text-amber-800">
          <AlertCircle className="w-4 h-4 text-amber-600 shrink-0" />
          <span>Some marks displayed below are provisional and may be subject to revision until formally published.</span>
        </div>
      )}

      {scorecards.length === 0 ? (
        <EmptyState
          icon={Award}
          title="No Scorecards Published Yet"
          description="Your subject scorecards will appear here once assessment marks are entered or published by Vashisth Academy."
        />
      ) : (
        <>
          <div className="space-y-6">
            <h2 className="font-display text-xl font-bold text-slate-900">Subject Details</h2>

            {scorecards.map((sc) => {
              const attRows = [
                {
                  _id: 'att',
                  component: 'Attendance',
                  attended: sc.attendanceAttended,
                  total: sc.attendanceTotal,
                  pct: sc.attendancePercentage,
                  cutoff: sc.attendanceCutoff || sc.subjectId?.attendanceCutoff || 75,
                },
              ];
              return (
                <section key={sc._id} className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 shadow-xs space-y-5">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2.5 flex-wrap">
                        <h3 className="font-display text-lg font-bold text-slate-900">
                          {sc.subjectId?.name} ({sc.subjectId?.code})
                        </h3>
                        <StatusBadge status={sc.statusLabel} />
                      </div>
                      <p className="text-xs text-slate-500 mt-1">
                        {sc.subjectId?.credits || 4} Credit • Last Updated - {new Date(sc.updatedAt).toLocaleString()}
                      </p>
                    </div>

                    <div className="flex items-center gap-2">
                      <span className="px-3 py-1.5 rounded-lg border border-slate-200 bg-slate-50 text-xs font-bold text-slate-800">
                        Percentage : {sc.weightedPercentage !== null ? `${sc.weightedPercentage}%` : 'NA'}
                      </span>
                      <span className="px-3 py-1.5 rounded-lg border border-slate-200 bg-slate-50 text-xs font-bold text-[#3F22D3]">
                        Grade : {sc.grade || '-'}
                      </span>
                      <span className="px-3 py-1.5 rounded-lg border border-slate-200 bg-slate-50 text-xs font-bold text-slate-800">
                        GPA : {sc.gpa ?? '-'}
                      </span>
                    </div>
                  </div>

                  <DataTable
                    caption={`${sc.subjectId?.name} scorecard components`}
                    columns={componentColumns}
                    data={sc.components}
                  />

                  <DataTable
                    caption={`${sc.subjectId?.name} attendance summary`}
                    columns={[
                      { key: 'component', label: 'Component', render: (r) => <span className="font-semibold">{r.component}</span> },
                      { key: 'attended', label: 'Classes Attended' },
                      { key: 'total', label: 'Total Classes' },
                      {
                        key: 'pct',
                        label: 'Attendance (%)',
                        render: (r) => (
                          <span className={`font-bold ${r.pct >= r.cutoff ? 'text-emerald-600' : 'text-rose-600'}`}>
                            {r.pct}%
                          </span>
                        ),
                      },
                      { key: 'cutoff', label: 'Cutoff (%)', render: (r) => `${r.cutoff}%` },
                    ]}
                    data={attRows}
                  />
                </section>
              );
            })}
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 p-6">
            <h2 className="font-display text-base font-bold text-slate-900 mb-4 flex items-center gap-2">
              <CheckCircle2 className="w-5 h-5 text-[#3F22D3]" /> Subject-wise Weighted Score Comparison
            </h2>
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={scorecards.map((s) => ({
                    subject: s.subjectId?.code || s.subjectId?.name,
                    percentage: s.weightedPercentage || 0,
                  }))}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                  <XAxis dataKey="subject" tick={{ fontSize: 12 }} />
                  <YAxis domain={[0, 100]} tick={{ fontSize: 12 }} />
                  <Tooltip />
                  <Bar dataKey="percentage" name="Weighted %" fill="#3F22D3" radius={[8, 8, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
