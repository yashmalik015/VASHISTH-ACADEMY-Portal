import { useId } from 'react';

export default function DataTable({ caption, columns = [], data = [], keyField = '_id', emptyMessage = 'No records found.' }) {
  const captionId = useId();

  if (!data || data.length === 0) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
        {emptyMessage}
      </div>
    );
  }

  return (
    <div
      tabIndex={0}
      role="region"
      aria-labelledby={caption ? captionId : undefined}
      aria-label={!caption ? 'Data table' : undefined}
      className="table-wrapper rounded-xl border border-slate-200 bg-white"
    >
      <table className="va-table va-responsive-table text-left text-sm">
        {caption && (
          <caption id={captionId} className="sr-only">
            {caption}
          </caption>
        )}
        <thead>
          <tr className="bg-slate-50/90 border-b border-slate-200">
            {columns.map((col) => (
              <th
                key={col.key}
                scope="col"
                className={`px-4 py-3 text-[11px] font-semibold uppercase tracking-wider text-slate-500 border-b border-slate-200 ${col.headerClassName || ''}`}
              >
                {col.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {data.map((row, idx) => (
            <tr key={row[keyField] || idx} className="hover:bg-slate-50/80 transition-colors">
              {columns.map((col) => (
                <td
                  key={col.key}
                  data-label={col.label}
                  className={`px-4 py-3.5 text-slate-700 align-middle ${col.cellClassName || ''}`}
                >
                  {col.render ? col.render(row, idx) : row[col.key] ?? '-'}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
