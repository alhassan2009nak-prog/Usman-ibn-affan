import React, { useCallback, useEffect, useState } from 'react';
import { FileUp, Megaphone, RefreshCw, Trash2 } from 'lucide-react';
import { apiFetch, type AnnouncementRecord, type DocumentRecord, type StudentProfile } from '../../lib/api';
import { DocumentActions } from '../IslamicDecor';

export const AdminAnnouncementsDocs: React.FC<{ initialTab?: 'announcements' | 'documents' }> = ({
  initialTab = 'announcements',
}) => {
  const [tab, setTab] = useState<'announcements' | 'documents'>(initialTab);
  const [announcements, setAnnouncements] = useState<AnnouncementRecord[]>([]);
  const [documents, setDocuments] = useState<DocumentRecord[]>([]);
  const [students, setStudents] = useState<StudentProfile[]>([]);
  const [toast, setToast] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Announcement form
  const [annTitle, setAnnTitle] = useState('');
  const [annCategory, setAnnCategory] = useState('Examination Timetable');
  const [annAudience, setAnnAudience] = useState('ALL');
  const [annContent, setAnnContent] = useState('');

  // Document form
  const [docTitle, setDocTitle] = useState('');
  const [docType, setDocType] = useState('School Document');
  const [docStudentId, setDocStudentId] = useState('');
  const [docFilterType, setDocFilterType] = useState('ALL');
  const [docFile, setDocFile] = useState<{ fileName: string; mimeType: string; dataBase64: string } | null>(null);

  const notify = (type: 'success' | 'error', text: string) => {
    setToast({ type, text });
    setTimeout(() => setToast(null), 4000);
  };

  const loadAll = useCallback(async () => {
    try {
      const [annRes, docRes, stRes] = await Promise.all([
        apiFetch<{ announcements: AnnouncementRecord[] }>('/api/admin/announcements'),
        apiFetch<{ documents: DocumentRecord[] }>(
          `/api/admin/documents${docFilterType !== 'ALL' ? `?docType=${encodeURIComponent(docFilterType)}` : ''}`
        ),
        apiFetch<{ students: StudentProfile[] }>('/api/admin/students'),
      ]);
      setAnnouncements(annRes.announcements);
      setDocuments(docRes.documents);
      setStudents(stRes.students);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Unable to load records.');
    }
  }, [docFilterType]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);

  const handlePublishAnnouncement = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/admin/announcements', {
        method: 'POST',
        body: JSON.stringify({
          title: annTitle,
          category: annCategory,
          targetAudience: annAudience,
          content: annContent,
          isPublished: true,
        }),
      });
      notify('success', 'Announcement published.');
      setAnnTitle('');
      setAnnContent('');
      loadAll();
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Failed to publish.');
    }
  };

  const handleUploadDoc = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!docFile) {
      notify('error', 'Choose a PDF, JPG, JPEG, or PNG file.');
      return;
    }
    try {
      await apiFetch('/api/admin/documents', {
        method: 'POST',
        body: JSON.stringify({
          title: docTitle,
          docType,
          studentId: docStudentId ? Number(docStudentId) : null,
          file: docFile,
        }),
      });
      notify('success', 'Document uploaded successfully.');
      setDocTitle('');
      setDocStudentId('');
      setDocFile(null);
      loadAll();
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Upload failed.');
    }
  };

  const handleReplaceDoc = async (docId: number, file: File) => {
    const reader = new FileReader();
    reader.onload = async () => {
      try {
        await apiFetch(`/api/admin/documents/${docId}`, {
          method: 'PUT',
          body: JSON.stringify({
            file: {
              fileName: file.name,
              mimeType: file.type,
              dataBase64: String(reader.result || ''),
            },
          }),
        });
        notify('success', 'Document replaced.');
        loadAll();
      } catch (err) {
        notify('error', err instanceof Error ? err.message : 'Replacement failed.');
      }
    };
    reader.readAsDataURL(file);
  };

  return (
    <div className="space-y-6">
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

      <div className="flex gap-1.5 rounded-xl border border-[#075B37]/15 bg-[#F5F0E3]/80 p-1.5 w-fit">
        <button
          type="button"
          onClick={() => setTab('announcements')}
          className={`rounded-lg px-4 py-2 text-xs font-semibold cursor-pointer ${
            tab === 'announcements' ? 'bg-[#075B37] text-[#FFFDF5]' : 'text-[#183528]/75 hover:bg-[#FFFDF5]'
          }`}
        >
          Announcements &amp; Notices
        </button>
        <button
          type="button"
          onClick={() => setTab('documents')}
          className={`rounded-lg px-4 py-2 text-xs font-semibold cursor-pointer ${
            tab === 'documents' ? 'bg-[#075B37] text-[#FFFDF5]' : 'text-[#183528]/75 hover:bg-[#FFFDF5]'
          }`}
        >
          Document Management
        </button>
      </div>

      {tab === 'announcements' && (
        <div className="grid lg:grid-cols-12 gap-6">
          <form onSubmit={handlePublishAnnouncement} className="lg:col-span-5 rounded-2xl border border-[#075B37]/15 bg-[#FFFDF5] p-6 space-y-4 h-fit">
            <h3 className="font-serif text-xl font-bold text-[#075B37]">Publish Announcement</h3>
            <div className="space-y-3 text-xs">
              <div>
                <label className="block font-semibold mb-1">Title *</label>
                <input
                  type="text"
                  required
                  value={annTitle}
                  onChange={(e) => setAnnTitle(e.target.value)}
                  placeholder="e.g. First Term Examination Timetable"
                  className="w-full rounded-lg border border-[#075B37]/25 bg-white px-3 py-2 text-sm"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Category</label>
                  <select value={annCategory} onChange={(e) => setAnnCategory(e.target.value)} className="w-full rounded-lg border border-[#075B37]/25 bg-white px-3 py-2 text-sm">
                    <option value="Examination Timetable">Examination Timetable</option>
                    <option value="School Resumption">School Resumption</option>
                    <option value="Result Publication">Result Publication</option>
                    <option value="School-Fee Deadlines">School-Fee Deadlines</option>
                    <option value="Admissions">Admissions</option>
                    <option value="General">General</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold mb-1">Audience</label>
                  <select value={annAudience} onChange={(e) => setAnnAudience(e.target.value)} className="w-full rounded-lg border border-[#075B37]/25 bg-white px-3 py-2 text-sm">
                    <option value="ALL">Public &amp; Students</option>
                    <option value="STUDENTS">Students Only</option>
                    <option value="ADMINS">Staff Only</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block font-semibold mb-1">Message Content *</label>
                <textarea
                  rows={5}
                  required
                  value={annContent}
                  onChange={(e) => setAnnContent(e.target.value)}
                  className="w-full rounded-lg border border-[#075B37]/25 bg-white p-3 text-sm"
                />
              </div>
            </div>
            <button type="submit" className="inline-flex items-center gap-2 rounded-lg bg-[#075B37] px-5 py-2.5 text-xs font-semibold text-[#FFFDF5] cursor-pointer">
              <Megaphone className="w-4 h-4 text-[#C9A646]" />
              Publish Notice
            </button>
          </form>

          <div className="lg:col-span-7 space-y-3">
            {announcements.length === 0 ? (
              <div className="rounded-2xl border border-[#075B37]/15 bg-[#FFFDF5] p-8 text-center text-sm text-[#183528]/65">
                No announcements published yet.
              </div>
            ) : (
              announcements.map((a) => (
                <div key={a.id} className="rounded-2xl border border-[#075B37]/15 bg-[#FFFDF5] p-5 flex items-start justify-between gap-4">
                  <div>
                    <p className="text-xs font-medium text-[#128653]">
                      {a.category} · {a.target_audience} · {new Date(a.created_at).toLocaleDateString()}
                    </p>
                    <h4 className="font-serif text-lg font-bold text-[#075B37] mt-1">{a.title}</h4>
                    <p className="mt-1 text-sm text-[#183528]/80 whitespace-pre-line">{a.content}</p>
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      await apiFetch(`/api/admin/announcements/${a.id}`, { method: 'DELETE' });
                      loadAll();
                    }}
                    className="p-2 rounded-lg border border-red-200 text-red-700 hover:bg-red-50 shrink-0 cursor-pointer"
                    title="Delete announcement"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {tab === 'documents' && (
        <div className="space-y-6">
          <form onSubmit={handleUploadDoc} className="rounded-2xl border border-[#075B37]/15 bg-[#FFFDF5] p-6 space-y-4">
            <h3 className="font-serif text-xl font-bold text-[#075B37]">Upload Institutional or Student Document</h3>
            <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
              <div>
                <label className="block font-semibold mb-1">Document Title *</label>
                <input
                  type="text"
                  required
                  value={docTitle}
                  onChange={(e) => setDocTitle(e.target.value)}
                  placeholder="e.g. Admission Letter / Calendar"
                  className="w-full rounded-lg border border-[#075B37]/25 bg-white px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">Document Category</label>
                <select value={docType} onChange={(e) => setDocType(e.target.value)} className="w-full rounded-lg border border-[#075B37]/25 bg-white px-3 py-2 text-sm">
                  <option value="School Document">School Document</option>
                  <option value="Admission Document">Admission Document</option>
                  <option value="Academic Result">Academic Result</option>
                  <option value="Payment Receipt">Payment Receipt</option>
                  <option value="Certificate">Certificate</option>
                </select>
              </div>
              <div>
                <label className="block font-semibold mb-1">Assign to Student (Optional)</label>
                <select value={docStudentId} onChange={(e) => setDocStudentId(e.target.value)} className="w-full rounded-lg border border-[#075B37]/25 bg-white px-3 py-2 text-sm">
                  <option value="">General School Document</option>
                  {students.map((s) => (
                    <option key={s.id} value={s.id}>{s.reg_number} — {s.full_name}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-semibold mb-1">File (PDF, JPG, JPEG, PNG)</label>
                <input
                  type="file"
                  accept=".pdf,.jpg,.jpeg,.png"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (!f) return;
                    const r = new FileReader();
                    r.onload = () => setDocFile({ fileName: f.name, mimeType: f.type, dataBase64: String(r.result || '') });
                    r.readAsDataURL(f);
                  }}
                  className="w-full rounded-lg border border-[#075B37]/25 bg-white px-3 py-1.5 text-xs"
                />
              </div>
            </div>
            <button type="submit" className="inline-flex items-center gap-2 rounded-lg bg-[#075B37] px-5 py-2.5 text-xs font-semibold text-[#FFFDF5] cursor-pointer">
              <FileUp className="w-4 h-4 text-[#C9A646]" />
              Upload Document
            </button>
          </form>

          <div className="rounded-2xl border border-[#075B37]/15 bg-[#FFFDF5] overflow-hidden">
            <div className="px-6 py-4 border-b border-[#075B37]/12 flex items-center justify-between gap-3">
              <h3 className="font-serif text-xl font-bold text-[#075B37]">Document Repository</h3>
              <select
                value={docFilterType}
                onChange={(e) => setDocFilterType(e.target.value)}
                className="rounded-lg border border-[#075B37]/25 bg-white px-3 py-1.5 text-xs"
              >
                <option value="ALL">All Categories</option>
                <option value="Student Photograph">Student Photograph</option>
                <option value="Academic Result">Academic Result</option>
                <option value="Admission Document">Admission Document</option>
                <option value="Payment Receipt">Payment Receipt</option>
                <option value="Certificate">Certificate</option>
                <option value="School Document">School Document</option>
              </select>
            </div>
            {documents.length === 0 ? (
              <div className="p-8 text-center text-sm text-[#183528]/65">No documents stored yet.</div>
            ) : (
              <div className="divide-y divide-[#075B37]/10">
                {documents.map((doc) => (
                  <div key={doc.id} className="px-6 py-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
                    <div>
                      <p className="font-semibold text-sm text-[#183528]">{doc.title}</p>
                      <p className="text-xs text-[#183528]/65 tabular-nums">
                        {doc.doc_type} · {doc.student_name ? `${doc.student_name} (${doc.reg_number})` : 'General'} ·{' '}
                        {Math.max(1, Math.round(doc.file_size / 1024))} KB
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <DocumentActions docId={doc.id} title={doc.title} mimeType={doc.mime_type} fileName={doc.file_name} />
                      <label className="inline-flex items-center gap-1 rounded-lg border border-[#075B37]/25 px-2.5 py-1.5 text-xs font-medium text-[#075B37] hover:bg-[#F5F0E3] cursor-pointer">
                        <RefreshCw className="w-3.5 h-3.5" />
                        Replace
                        <input
                          type="file"
                          accept=".pdf,.jpg,.jpeg,.png"
                          onChange={(e) => {
                            const f = e.target.files?.[0];
                            if (f) handleReplaceDoc(doc.id, f);
                          }}
                          className="hidden"
                        />
                      </label>
                      <button
                        type="button"
                        onClick={async () => {
                          await apiFetch(`/api/admin/documents/${doc.id}`, { method: 'DELETE' });
                          loadAll();
                        }}
                        className="p-1.5 rounded-lg border border-red-200 text-red-700 hover:bg-red-50 cursor-pointer"
                        title="Delete document"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
