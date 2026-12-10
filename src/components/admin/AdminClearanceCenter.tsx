import React, { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, Clock, Search, XCircle } from 'lucide-react';
import { apiFetch, type ClearanceRecord } from '../../lib/api';

const CATEGORIES = [
  'ALL',
  'School Fees Clearance',
  'Library Clearance',
  'Academic Clearance',
  'Administration Clearance',
  'Final Clearance',
];

export const AdminClearanceCenter: React.FC = () => {
  const [clearances, setClearances] = useState<ClearanceRecord[]>([]);
  const [categoryFilter, setCategoryFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [search, setSearch] = useState('');
  const [remarksMap, setRemarksMap] = useState<Record<number, string>>({});
  const [toast, setToast] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const notify = (type: 'success' | 'error', text: string) => {
    setToast({ type, text });
    setTimeout(() => setToast(null), 4000);
  };

  const loadClearances = useCallback(async () => {
    try {
      const qs = new URLSearchParams();
      if (categoryFilter !== 'ALL') qs.set('category', categoryFilter);
      if (statusFilter !== 'ALL') qs.set('status', statusFilter);
      if (search) qs.set('search', search);
      const res = await apiFetch<{ clearances: ClearanceRecord[] }>(`/api/admin/clearances?${qs.toString()}`);
      setClearances(res.clearances);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Unable to load clearances.');
    }
  }, [categoryFilter, statusFilter, search]);

  useEffect(() => {
    loadClearances();
  }, [loadClearances]);

  const updateClearance = async (row: ClearanceRecord, status: 'Approved' | 'Pending' | 'Not Approved') => {
    try {
      await apiFetch('/api/admin/clearances', {
        method: 'PUT',
        body: JSON.stringify({
          studentId: row.student_id,
          academicSession: row.academic_session,
          category: row.category,
          status,
          remarks: remarksMap[row.id] ?? row.remarks,
        }),
      });
      notify('success', `${row.reg_number} · ${row.category} set to ${status}.`);
      loadClearances();
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Update failed.');
    }
  };

  return (
    <div className="space-y-5">
      {toast && (
        <div
          className={`rounded-xl border px-4 py-3 text-sm font-medium ${
            toast.type === 'success'
              ? 'border-[#128653]/35 bg-[#128653]/10 text-[#075B37]'
              : 'border-red-300 bg-red-50 text-red-800'
          }`}
        >
          {toast.text}
        </div>
      )}

      <div className="rounded-2xl border border-[#075B37]/15 bg-[#FFFDF5] p-4 flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[200px] max-w-sm">
          <Search className="w-4 h-4 text-[#183528]/45 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search student or Reg No..."
            className="w-full rounded-lg border border-[#075B37]/25 bg-white pl-9 pr-3 py-2 text-xs"
          />
        </div>
        <select
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          className="rounded-lg border border-[#075B37]/25 bg-white px-3 py-2 text-xs font-medium"
        >
          {CATEGORIES.map((c) => (
            <option key={c} value={c}>{c === 'ALL' ? 'All Categories' : c}</option>
          ))}
        </select>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="rounded-lg border border-[#075B37]/25 bg-white px-3 py-2 text-xs font-medium"
        >
          <option value="ALL">All Statuses</option>
          <option value="Approved">Approved</option>
          <option value="Pending">Pending</option>
          <option value="Not Approved">Not Approved</option>
        </select>
      </div>

      <div className="rounded-2xl border border-[#075B37]/15 bg-[#FFFDF5] overflow-hidden">
        {clearances.length === 0 ? (
          <div className="p-8 text-center text-sm text-[#183528]/65">
            No clearance records yet. Register students to manage their clearances.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs sm:text-sm">
              <thead className="bg-[#075B37] text-[#FFFDF5] text-xs">
                <tr>
                  <th className="px-4 py-3 font-semibold">Student</th>
                  <th className="px-4 py-3 font-semibold">Category</th>
                  <th className="px-4 py-3 font-semibold">Status</th>
                  <th className="px-4 py-3 font-semibold">Officer / Date</th>
                  <th className="px-4 py-3 font-semibold">Remarks</th>
                  <th className="px-4 py-3 font-semibold text-right">Decision</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#075B37]/10">
                {clearances.map((row) => (
                  <tr key={row.id}>
                    <td className="px-4 py-3">
                      <span className="font-semibold block">{row.full_name}</span>
                      <span className="font-mono text-xs text-[#128653]">{row.reg_number}</span>
                    </td>
                    <td className="px-4 py-3 font-medium">{row.category}</td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-xs font-semibold ${
                          row.status === 'Approved'
                            ? 'bg-[#128653]/12 text-[#075B37]'
                            : row.status === 'Pending'
                              ? 'bg-[#C9A646]/20 text-[#7A5B0C]'
                              : 'bg-red-100 text-red-800'
                        }`}
                      >
                        {row.status === 'Approved' ? (
                          <CheckCircle2 className="w-3 h-3" />
                        ) : row.status === 'Pending' ? (
                          <Clock className="w-3 h-3" />
                        ) : (
                          <XCircle className="w-3 h-3" />
                        )}
                        {row.status}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-xs text-[#183528]/70 tabular-nums">
                      {row.approved_by || '—'}
                      {row.approved_at ? <span className="block">{new Date(row.approved_at).toLocaleDateString()}</span> : null}
                    </td>
                    <td className="px-4 py-3">
                      <input
                        type="text"
                        value={remarksMap[row.id] ?? row.remarks ?? ''}
                        onChange={(e) => setRemarksMap({ ...remarksMap, [row.id]: e.target.value })}
                        placeholder="Optional note..."
                        className="w-40 rounded border border-[#075B37]/20 bg-white px-2 py-1 text-xs"
                      />
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => updateClearance(row, 'Approved')}
                          className="rounded-md bg-[#075B37] px-2.5 py-1 text-xs font-semibold text-white hover:bg-[#128653] cursor-pointer"
                        >
                          Approve
                        </button>
                        <button
                          type="button"
                          onClick={() => updateClearance(row, 'Not Approved')}
                          className="rounded-md border border-red-200 px-2.5 py-1 text-xs font-semibold text-red-700 hover:bg-red-50 cursor-pointer"
                        >
                          Decline
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
