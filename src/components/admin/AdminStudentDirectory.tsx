import React, { useCallback, useEffect, useState } from 'react';
import {
  Check,
  Download,
  Edit3,
  Eye,
  KeyRound,
  Printer,
  Search,
  Trash2,
  UserCheck,
  UserX,
  X,
} from 'lucide-react';
import { apiFetch, type AdminRole, type StudentProfile } from '../../lib/api';
import { downloadStudentRosterPDF, exportCsvFile } from '../../lib/pdf';
import { ProtectedPhoto } from '../IslamicDecor';
import { PhotoCaptureInput, type CompressedPhotoPayload } from '../PhotoCaptureInput';

interface Props {
  role: AdminRole;
}

const STATUS_TABS = [
  { id: 'ALL', label: 'All Students' },
  { id: 'ACTIVE', label: 'Active' },
  { id: 'PENDING', label: 'Pending Admissions' },
  { id: 'APPROVED', label: 'Approved' },
  { id: 'SUSPENDED', label: 'Suspended' },
  { id: 'GRADUATED', label: 'Graduated' },
];

export const AdminStudentDirectory: React.FC<Props> = ({ role }) => {
  const canEdit = role === 'SUPER_ADMIN' || role === 'ADMISSION_OFFICER';
  const canDelete = role === 'SUPER_ADMIN';

  const [students, setStudents] = useState<StudentProfile[]>([]);
  const [classes, setClasses] = useState<Array<{ id: number; name: string; section: string }>>([]);
  const [loading, setLoading] = useState(true);
  const [statusTab, setStatusTab] = useState('ALL');
  const [classFilter, setClassFilter] = useState('ALL');
  const [search, setSearch] = useState('');
  const [sort, setSort] = useState('newest');
  const [page, setPage] = useState(1);
  const pageSize = 10;

  const [toast, setToast] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [viewingStudent, setViewingStudent] = useState<StudentProfile | null>(null);
  const [editingStudent, setEditingStudent] = useState<StudentProfile | null>(null);
  const [editPhoto, setEditPhoto] = useState<CompressedPhotoPayload | null>(null);
  const [resetTarget, setResetTarget] = useState<StudentProfile | null>(null);
  const [resetPass, setResetPass] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<StudentProfile | null>(null);

  const notify = (type: 'success' | 'error', text: string) => {
    setToast({ type, text });
    setTimeout(() => setToast(null), 4500);
  };

  const fetchStudents = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (search) qs.set('search', search);
      if (statusTab !== 'ALL') qs.set('status', statusTab);
      if (classFilter !== 'ALL') qs.set('className', classFilter);
      qs.set('sort', sort);

      const [stRes, metaRes] = await Promise.all([
        apiFetch<{ students: StudentProfile[] }>(`/api/admin/students?${qs.toString()}`),
        apiFetch<{ classes: Array<{ id: number; name: string; section: string }> }>('/api/admin/meta'),
      ]);
      setStudents(stRes.students);
      setClasses(metaRes.classes);
      setPage(1);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Unable to load students.');
    } finally {
      setLoading(false);
    }
  }, [search, statusTab, classFilter, sort]);

  useEffect(() => {
    fetchStudents();
  }, [fetchStudents]);

  const handleStatusChange = async (st: StudentProfile, status: string) => {
    try {
      await apiFetch(`/api/admin/students/${st.id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      notify('success', `${st.full_name} marked as ${status}.`);
      fetchStudents();
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Status update failed.');
    }
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingStudent) return;
    try {
      await apiFetch(`/api/admin/students/${editingStudent.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          fullName: editingStudent.full_name,
          dateOfBirth: editingStudent.date_of_birth,
          gender: editingStudent.gender,
          address: editingStudent.address,
          parentName: editingStudent.parent_name,
          parentPhone: editingStudent.parent_phone,
          emergencyContact: editingStudent.emergency_contact,
          className: editingStudent.class_name,
          academicSection: editingStudent.academic_section,
          academicSession: editingStudent.academic_session,
          admissionStatus: editingStudent.admission_status,
        }),
      });
      if (editPhoto) {
        await apiFetch(`/api/admin/students/${editingStudent.id}/photo`, {
          method: 'POST',
          body: JSON.stringify({
            photoFile: {
              fileName: editPhoto.fileName,
              mimeType: editPhoto.mimeType,
              dataBase64: editPhoto.dataBase64,
            },
          }),
        });
      }
      notify('success', `Updated record for ${editingStudent.full_name}.`);
      setEditingStudent(null);
      setEditPhoto(null);
      fetchStudents();
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Update failed.');
    }
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resetTarget) return;
    try {
      const res = await apiFetch<{ message: string }>(`/api/admin/students/${resetTarget.id}/reset-password`, {
        method: 'POST',
        body: JSON.stringify({ newPassword: resetPass }),
      });
      notify('success', res.message);
      setResetTarget(null);
      setResetPass('');
      fetchStudents();
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Password reset failed.');
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    try {
      await apiFetch(`/api/admin/students/${deleteTarget.id}`, { method: 'DELETE' });
      notify('success', `Deleted student record ${deleteTarget.reg_number}.`);
      setDeleteTarget(null);
      fetchStudents();
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Delete failed.');
    }
  };

  const totalPages = Math.max(1, Math.ceil(students.length / pageSize));
  const paginated = students.slice((page - 1) * pageSize, page * pageSize);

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

      {/* Segmented Status Tabs */}
      <div className="flex flex-wrap items-center gap-1.5 rounded-xl border border-[#075B37]/15 bg-[#F5F0E3]/80 p-1.5">
        {STATUS_TABS.map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setStatusTab(tab.id)}
            className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
              statusTab === tab.id
                ? 'bg-[#075B37] text-[#FFFDF5]'
                : 'text-[#183528]/75 hover:bg-[#FFFDF5]'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Filter & Export Toolbar */}
      <div className="rounded-2xl border border-[#075B37]/15 bg-[#FFFDF5] p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5 flex-1">
          <div className="relative flex-1 min-w-[200px] max-w-sm">
            <Search className="w-4 h-4 text-[#183528]/45 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by name or Reg No..."
              className="w-full rounded-lg border border-[#075B37]/25 bg-white pl-9 pr-3 py-2 text-xs"
            />
          </div>
          <select
            value={classFilter}
            onChange={(e) => setClassFilter(e.target.value)}
            className="rounded-lg border border-[#075B37]/25 bg-white px-3 py-2 text-xs font-medium"
          >
            <option value="ALL">All Classes</option>
            {classes.map((c) => (
              <option key={c.id} value={c.name}>
                {c.name}
              </option>
            ))}
          </select>
          <select
            value={sort}
            onChange={(e) => setSort(e.target.value)}
            className="rounded-lg border border-[#075B37]/25 bg-white px-3 py-2 text-xs font-medium"
          >
            <option value="newest">Newest First</option>
            <option value="name_asc">Name (A–Z)</option>
            <option value="reg_asc">Reg. Number</option>
          </select>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            disabled={students.length === 0}
            onClick={() =>
              exportCsvFile(
                'alwasiyya_students.csv',
                ['Reg Number', 'Full Name', 'Gender', 'Class', 'Section', 'Session', 'Status', 'Parent Phone'],
                students.map((s) => [
                  s.reg_number,
                  s.full_name,
                  s.gender,
                  s.class_name,
                  s.academic_section,
                  s.academic_session,
                  s.admission_status,
                  s.parent_phone,
                ])
              )
            }
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#075B37]/25 px-3 py-2 text-xs font-semibold text-[#075B37] hover:bg-[#F5F0E3] disabled:opacity-45 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            Export CSV
          </button>
          <button
            type="button"
            disabled={students.length === 0}
            onClick={() => downloadStudentRosterPDF(students)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#075B37] px-3 py-2 text-xs font-semibold text-[#FFFDF5] hover:bg-[#128653] disabled:opacity-45 cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5 text-[#C9A646]" />
            Print PDF
          </button>
        </div>
      </div>

      {/* Table */}
      <div className="rounded-2xl border border-[#075B37]/15 bg-[#FFFDF5] overflow-hidden">
        {loading ? (
          <div className="p-8 text-center text-sm text-[#183528]/60">Loading student records...</div>
        ) : paginated.length === 0 ? (
          <div className="p-10 text-center text-sm text-[#183528]/70">
            No student records match your current filter.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-[#075B37] text-[#FFFDF5] text-xs">
                <tr>
                  <th className="px-4 py-3 font-semibold">Student</th>
                  <th className="px-4 py-3 font-semibold">Reg. Number</th>
                  <th className="px-4 py-3 font-semibold">Class / Section</th>
                  <th className="px-4 py-3 font-semibold">Status</th>
                  <th className="px-4 py-3 font-semibold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#075B37]/10">
                {paginated.map((st) => (
                  <tr key={st.id} className="hover:bg-[#F5F0E3]/50">
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-3">
                        <ProtectedPhoto
                          docId={st.photo_doc_id}
                          alt={st.full_name}
                          className="w-10 h-10 rounded-lg text-xs"
                          fallbackText={st.full_name}
                        />
                        <div>
                          <p className="font-semibold text-[#183528]">{st.full_name}</p>
                          <p className="text-xs text-[#183528]/60">
                            {st.gender} {st.reset_requested === 1 ? '· Password Reset Requested' : ''}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3 font-mono text-xs font-semibold text-[#075B37] tabular-nums">
                      {st.reg_number}
                    </td>
                    <td className="px-4 py-3 text-xs">
                      <span className="font-semibold text-[#183528]">{st.class_name}</span>
                      <span className="block text-[#183528]/65">
                        {st.academic_section} · {st.academic_session}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-block rounded-md px-2 py-0.5 text-xs font-semibold ${
                          st.admission_status === 'ACTIVE' || st.admission_status === 'APPROVED'
                            ? 'bg-[#128653]/12 text-[#075B37]'
                            : st.admission_status === 'SUSPENDED'
                              ? 'bg-red-100 text-red-800'
                              : 'bg-[#C9A646]/20 text-[#7A5B0C]'
                        }`}
                      >
                        {st.admission_status}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setViewingStudent(st)}
                          title="View Profile"
                          className="p-1.5 rounded-lg border border-[#075B37]/20 text-[#075B37] hover:bg-[#F5F0E3] cursor-pointer"
                        >
                          <Eye className="w-3.5 h-3.5" />
                        </button>
                        {canEdit && (
                          <>
                            <button
                              type="button"
                              onClick={() => {
                                setEditingStudent({ ...st });
                                setEditPhoto(null);
                              }}
                              title="Edit Record"
                              className="p-1.5 rounded-lg border border-[#075B37]/20 text-[#075B37] hover:bg-[#F5F0E3] cursor-pointer"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                            {st.admission_status === 'PENDING' && (
                              <button
                                type="button"
                                onClick={() => handleStatusChange(st, 'ACTIVE')}
                                title="Approve & Activate"
                                className="p-1.5 rounded-lg border border-[#128653]/30 text-[#128653] hover:bg-[#128653]/10 cursor-pointer"
                              >
                                <Check className="w-3.5 h-3.5" />
                              </button>
                            )}
                            {st.admission_status === 'SUSPENDED' ? (
                              <button
                                type="button"
                                onClick={() => handleStatusChange(st, 'ACTIVE')}
                                title="Reactivate Account"
                                className="p-1.5 rounded-lg border border-[#128653]/30 text-[#128653] hover:bg-[#128653]/10 cursor-pointer"
                              >
                                <UserCheck className="w-3.5 h-3.5" />
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() => handleStatusChange(st, 'SUSPENDED')}
                                title="Suspend Account"
                                className="p-1.5 rounded-lg border border-amber-300 text-amber-800 hover:bg-amber-50 cursor-pointer"
                              >
                                <UserX className="w-3.5 h-3.5" />
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => {
                                setResetTarget(st);
                                setResetPass('');
                              }}
                              title="Reset Password"
                              className="p-1.5 rounded-lg border border-[#075B37]/20 text-[#075B37] hover:bg-[#F5F0E3] cursor-pointer"
                            >
                              <KeyRound className="w-3.5 h-3.5" />
                            </button>
                          </>
                        )}
                        {canDelete && (
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(st)}
                            title="Delete Record"
                            className="p-1.5 rounded-lg border border-red-200 text-red-700 hover:bg-red-50 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* Pagination */}
        <div className="px-4 py-3 border-t border-[#075B37]/12 flex items-center justify-between text-xs text-[#183528]/70">
          <span className="tabular-nums">
            Showing {paginated.length} of {students.length} student(s)
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => setPage((p) => p - 1)}
              className="rounded-md border border-[#075B37]/20 px-2.5 py-1 disabled:opacity-40 cursor-pointer"
            >
              Prev
            </button>
            <span className="font-mono tabular-nums">
              {page} / {totalPages}
            </span>
            <button
              type="button"
              disabled={page >= totalPages}
              onClick={() => setPage((p) => p + 1)}
              className="rounded-md border border-[#075B37]/20 px-2.5 py-1 disabled:opacity-40 cursor-pointer"
            >
              Next
            </button>
          </div>
        </div>
      </div>

      {/* View Modal */}
      {viewingStudent && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4">
          <div className="w-full max-w-xl rounded-2xl border border-[#C9A646]/45 bg-[#FFFDF5] p-6 shadow-2xl max-h-[85vh] overflow-y-auto">
            <div className="flex items-start justify-between gap-4 border-b border-[#075B37]/12 pb-4">
              <div className="flex items-center gap-4">
                <ProtectedPhoto
                  docId={viewingStudent.photo_doc_id}
                  alt={viewingStudent.full_name}
                  className="w-20 h-20 rounded-xl text-xl"
                  fallbackText={viewingStudent.full_name}
                />
                <div>
                  <h3 className="font-serif text-2xl font-bold text-[#075B37]">{viewingStudent.full_name}</h3>
                  <p className="font-mono text-xs font-semibold text-[#128653]">{viewingStudent.reg_number}</p>
                  <p className="text-xs text-[#183528]/70 mt-0.5">
                    {viewingStudent.class_name} · {viewingStudent.academic_section}
                  </p>
                </div>
              </div>
              <button type="button" onClick={() => setViewingStudent(null)} className="p-1 rounded-lg hover:bg-[#F5F0E3] cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="mt-4 grid grid-cols-2 gap-4 text-xs">
              <div><span className="text-[#183528]/60 block">Session</span><strong>{viewingStudent.academic_session}</strong></div>
              <div><span className="text-[#183528]/60 block">Status</span><strong>{viewingStudent.admission_status}</strong></div>
              <div><span className="text-[#183528]/60 block">Date of Birth</span><strong>{viewingStudent.date_of_birth || '—'}</strong></div>
              <div><span className="text-[#183528]/60 block">Gender</span><strong>{viewingStudent.gender}</strong></div>
              <div><span className="text-[#183528]/60 block">Parent / Guardian</span><strong>{viewingStudent.parent_name || '—'}</strong></div>
              <div><span className="text-[#183528]/60 block">Parent Phone</span><strong>{viewingStudent.parent_phone || '—'}</strong></div>
              <div><span className="text-[#183528]/60 block">Emergency Contact</span><strong>{viewingStudent.emergency_contact || '—'}</strong></div>
              <div><span className="text-[#183528]/60 block">Admission Date</span><strong>{viewingStudent.admission_date}</strong></div>
              <div className="col-span-2"><span className="text-[#183528]/60 block">Address</span><strong>{viewingStudent.address || '—'}</strong></div>
            </div>
          </div>
        </div>
      )}

      {/* Edit Modal */}
      {editingStudent && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4">
          <form
            onSubmit={handleSaveEdit}
            className="w-full max-w-2xl rounded-2xl border border-[#C9A646]/45 bg-[#FFFDF5] p-6 shadow-2xl max-h-[90vh] overflow-y-auto space-y-4"
          >
            <div className="flex items-center justify-between border-b border-[#075B37]/12 pb-3">
              <h3 className="font-serif text-xl font-bold text-[#075B37]">
                Edit Student · {editingStudent.reg_number}
              </h3>
              <button type="button" onClick={() => setEditingStudent(null)} className="p-1 rounded-lg hover:bg-[#F5F0E3] cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div>
              <label className="block text-xs font-semibold mb-2">Update Profile Photograph</label>
              <PhotoCaptureInput value={editPhoto} onChange={setEditPhoto} />
            </div>

            <div className="grid sm:grid-cols-2 gap-3 text-xs">
              <div>
                <label className="block font-semibold mb-1">Full Name</label>
                <input
                  type="text"
                  required
                  value={editingStudent.full_name}
                  onChange={(e) => setEditingStudent({ ...editingStudent, full_name: e.target.value })}
                  className="w-full rounded-lg border border-[#075B37]/25 bg-white px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">Class</label>
                <select
                  value={editingStudent.class_name}
                  onChange={(e) => setEditingStudent({ ...editingStudent, class_name: e.target.value })}
                  className="w-full rounded-lg border border-[#075B37]/25 bg-white px-3 py-2 text-sm"
                >
                  {classes.map((c) => (
                    <option key={c.id} value={c.name}>{c.name}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-semibold mb-1">Admission Status</label>
                <select
                  value={editingStudent.admission_status}
                  onChange={(e) =>
                    setEditingStudent({
                      ...editingStudent,
                      admission_status: e.target.value as StudentProfile['admission_status'],
                    })
                  }
                  className="w-full rounded-lg border border-[#075B37]/25 bg-white px-3 py-2 text-sm"
                >
                  <option value="ACTIVE">ACTIVE</option>
                  <option value="APPROVED">APPROVED</option>
                  <option value="PENDING">PENDING</option>
                  <option value="SUSPENDED">SUSPENDED</option>
                  <option value="GRADUATED">GRADUATED</option>
                </select>
              </div>
              <div>
                <label className="block font-semibold mb-1">Parent Phone</label>
                <input
                  type="text"
                  value={editingStudent.parent_phone}
                  onChange={(e) => setEditingStudent({ ...editingStudent, parent_phone: e.target.value })}
                  className="w-full rounded-lg border border-[#075B37]/25 bg-white px-3 py-2 text-sm"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block font-semibold mb-1">Address</label>
                <input
                  type="text"
                  value={editingStudent.address}
                  onChange={(e) => setEditingStudent({ ...editingStudent, address: e.target.value })}
                  className="w-full rounded-lg border border-[#075B37]/25 bg-white px-3 py-2 text-sm"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditingStudent(null)}
                className="rounded-lg border border-[#075B37]/25 px-4 py-2 text-xs font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-lg bg-[#075B37] px-5 py-2 text-xs font-semibold text-[#FFFDF5] hover:bg-[#128653] cursor-pointer"
              >
                Save Changes
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Password Reset Modal */}
      {resetTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4">
          <form onSubmit={handleResetPassword} className="w-full max-w-sm rounded-2xl bg-[#FFFDF5] p-6 space-y-4 shadow-2xl">
            <h3 className="font-serif text-xl font-bold text-[#075B37]">
              Reset Password · {resetTarget.reg_number}
            </h3>
            <input
              type="password"
              required
              minLength={6}
              value={resetPass}
              onChange={(e) => setResetPass(e.target.value)}
              placeholder="Enter new password (min. 6 chars)"
              className="w-full rounded-lg border border-[#075B37]/25 bg-white px-3 py-2 text-sm"
            />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setResetTarget(null)} className="rounded-lg border px-4 py-2 text-xs font-semibold cursor-pointer">
                Cancel
              </button>
              <button type="submit" className="rounded-lg bg-[#075B37] px-4 py-2 text-xs font-semibold text-white cursor-pointer">
                Reset Password
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4">
          <div className="w-full max-w-sm rounded-2xl bg-[#FFFDF5] p-6 space-y-4 shadow-2xl">
            <h3 className="font-serif text-xl font-bold text-red-800">Confirm Record Deletion</h3>
            <p className="text-xs leading-relaxed text-[#183528]/80">
              Are you sure you want to permanently delete <strong>{deleteTarget.full_name}</strong> ({deleteTarget.reg_number}) and all associated results, payments, and files? This action cannot be undone.
            </p>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setDeleteTarget(null)} className="rounded-lg border px-4 py-2 text-xs font-semibold cursor-pointer">
                Cancel
              </button>
              <button type="button" onClick={handleDelete} className="rounded-lg bg-red-700 px-4 py-2 text-xs font-semibold text-white cursor-pointer">
                Delete Permanently
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
