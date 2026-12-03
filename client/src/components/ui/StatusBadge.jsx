export function StatusBadge({ status }) {
  const styles = {
    Completed: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    Present: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    Published: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    Enrolled: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    Resolved: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    easy: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    Submitted: 'bg-sky-50 text-sky-700 border-sky-200',
    'In Progress': 'bg-indigo-50 text-indigo-700 border-indigo-200',
    'Under Review': 'bg-amber-50 text-amber-700 border-amber-200',
    Late: 'bg-amber-50 text-amber-700 border-amber-200',
    Pending: 'bg-amber-50 text-amber-700 border-amber-200',
    Provisional: 'bg-amber-50 text-amber-700 border-amber-200',
    medium: 'bg-amber-50 text-amber-700 border-amber-200',
    Open: 'bg-amber-50 text-amber-700 border-amber-200',
    Overdue: 'bg-rose-50 text-rose-700 border-rose-200',
    Rejected: 'bg-rose-50 text-rose-700 border-rose-200',
    Absent: 'bg-rose-50 text-rose-700 border-rose-200',
    hard: 'bg-rose-50 text-rose-700 border-rose-200',
    live: 'bg-rose-600 text-white border-rose-600',
    upcoming: 'bg-indigo-50 text-indigo-700 border-indigo-200',
    past: 'bg-slate-100 text-slate-600 border-slate-200',
    'Not Started': 'bg-slate-100 text-slate-600 border-slate-200',
  };

  return (
    <span
      className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold border capitalize ${
        styles[status] || 'bg-slate-100 text-slate-700 border-slate-200'
      }`}
    >
      {status}
    </span>
  );
}

export function EmptyState({ icon: Icon, title, description, action }) {
  return (
    <div className="bg-white rounded-2xl border border-dashed border-slate-300 p-10 text-center">
      {Icon && (
        <div className="w-12 h-12 rounded-2xl bg-slate-100 text-slate-500 flex items-center justify-center mx-auto mb-3">
          <Icon className="w-6 h-6" />
        </div>
      )}
      <h3 className="text-base font-semibold text-slate-900">{title}</h3>
      {description && <p className="mt-1 text-sm text-slate-500 max-w-md mx-auto">{description}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function LoadingSpinner({ label = 'Loading...' }) {
  return (
    <div className="flex flex-col items-center justify-center py-16 gap-3 text-slate-500">
      <div className="w-8 h-8 rounded-full border-3 border-slate-200 border-t-[#3F22D3] animate-spin" />
      <span className="text-sm font-medium">{label}</span>
    </div>
  );
}
