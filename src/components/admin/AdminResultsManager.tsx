import React, { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, FileUp, Plus, Send, Settings2, Trash2, Upload } from 'lucide-react';
import { apiFetch, type StudentProfile, type StudentResult } from '../../lib/api';

interface MetaData {
  sessions: Array<{ id: number; name: string; is_current: number }>;
  classes: Array<{ id: number; name: string; section: string }>;
  subjects: Array<{ id: number; code: string; name: string; class_name: string }>;
  gradingRules: Array<{ id: number; min_score: number; max_score: number; grade: string; remark: string }>;
}

export const AdminResultsManager: React.FC = () => {
  const [tab, setTab] = useState<'entry' | 'bulk' | 'pdf' | 'rules'>('entry');
  const [students, setStudents] = useState<StudentProfile[]>([]);
  const [results, setResults] = useState<StudentResult[]>([]);
  const [meta, setMeta] = useState<MetaData>({ sessions: [], classes: [], subjects: [], gradingRules: [] });
  const [toast, setToast] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Entry form
  const [studentId, setStudentId] = useState('');
  const [academicSession, setAcademicSession] = useState('');
  const [term, setTerm] = useState('First Term');
  const [subjectName, setSubjectName] = useState('');
  const [firstCa, setFirstCa] = useState('0');
  const [secondCa, setSecondCa] = useState('0');
  const [examScore, setExamScore] = useState('0');
  const [teacherRemark, setTeacherRemark] = useState('');
  const [correctionReason, setCorrectionReason] = useState('');

  // Bulk CSV text
  const [csvText, setCsvText] = useState('REG_NUMBER,SESSION,TERM,SUBJECT,FIRST_CA,SECOND_CA,EXAM,REMARK\n');
  // PDF upload
  const [pdfStudentId, setPdfStudentId] = useState('');
  const [pdfTitle, setPdfTitle] = useState('');
  const [pdfFile, setPdfFile] = useState<{ fileName: string; mimeType: string; dataBase64: string } | null>(null);

  // New subject form
  const [newSubjCode, setNewSubjCode] = useState('');
  const [newSubjName, setNewSubjName] = useState('');

  // Filter
  const [filterClass, setFilterClass] = useState('ALL');
  const [filterSession, setFilterSession] = useState('ALL');
  const [filterTerm, setFilterTerm] = useState('ALL');

  const notify = (type: 'success' | 'error', text: string) => {
    setToast({ type, text });
    setTimeout(() => setToast(null), 4500);
  };

  const loadData = useCallback(async () => {
    try {
      const qs = new URLSearchParams();
      if (filterClass !== 'ALL') qs.set('className', filterClass);
      if (filterSession !== 'ALL') qs.set('session', filterSession);
      if (filterTerm !== 'ALL') qs.set('term', filterTerm);

      const [stRes, metaRes, resData] = await Promise.all([
        apiFetch<{ students: StudentProfile[] }>('/api/admin/students'),
        apiFetch<MetaData>('/api/admin/meta'),
        apiFetch<{ results: StudentResult[] }>(`/api/admin/results?${qs.toString()}`),
      ]);
      setStudents(stRes.students);
      setMeta(metaRes);
      setResults(resData.results);
      if (!academicSession && metaRes.sessions.length > 0) {
        const cur = metaRes.sessions.find((s) => s.is_current === 1)?.name || metaRes.sessions[0].name;
        setAcademicSession(cur);
      }
      if (!subjectName && metaRes.subjects.length > 0) {
        setSubjectName(metaRes.subjects[0].name);
      }
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Unable to load result records.');
    }
  }, [filterClass, filterSession, filterTerm, academicSession, subjectName]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleSaveSingle = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await apiFetch<{ totalScore: number; grade: string }>('/api/admin/results', {
        method: 'POST',
        body: JSON.stringify({
          studentId: Number(studentId),
          academicSession,
          term,
          subjectName,
          firstCa: Number(firstCa),
          secondCa: Number(secondCa),
          examScore: Number(examScore),
          teacherRemark,
          correctionReason,
        }),
      });
      notify('success', `Saved ${subjectName}: Total ${res.totalScore} (${res.grade}).`);
      setCorrectionReason('');
      loadData();
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Failed to save result.');
    }
  };

  const handleBulkImport = async (e: React.FormEvent) => {
    e.preventDefault();
    const lines = csvText
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    const dataLines = lines[0]?.toUpperCase().startsWith('REG_NUMBER') ? lines.slice(1) : lines;
    const rows = dataLines.map((line) => {
      const [regNumber, sess, trm, subj, ca1, ca2, exm, rmk] = line.split(',').map((s) => s.trim());
      return {
        regNumber,
        academicSession: sess || academicSession,
        term: trm || term,
        subjectName: subj,
        firstCa: Number(ca1 || 0),
        secondCa: Number(ca2 || 0),
        examScore: Number(exm || 0),
        teacherRemark: rmk || '',
      };
    });

    try {
      const res = await apiFetch<{ imported: number; errors: string[] }>('/api/admin/results/bulk', {
        method: 'POST',
        body: JSON.stringify({ rows }),
      });
      notify(
        res.errors.length > 0 ? 'error' : 'success',
        `Imported ${res.imported} row(s). ${res.errors.length > 0 ? res.errors.join(' | ') : ''}`
      );
      loadData();
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Bulk import failed.');
    }
  };

  const handleCsvFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => setCsvText(String(reader.result || ''));
    reader.readAsText(file);
  };

  const handlePublishAllVisible = async (publish: boolean) => {
    const ids = results.map((r) => r.id);
    if (ids.length === 0) return;
    try {
      const res = await apiFetch<{ updatedCount: number }>('/api/admin/results/publish', {
        method: 'POST',
        body: JSON.stringify({ resultIds: ids, publish }),
      });
      notify('success', `${publish ? 'Published' : 'Unpublished'} ${res.updatedCount} result(s).`);
      loadData();
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Publish failed.');
    }
  };

  const handleAddSubject = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/admin/meta/subjects', {
        method: 'POST',
        body: JSON.stringify({ code: newSubjCode, name: newSubjName, className: 'ALL' }),
      });
      setNewSubjCode('');
      setNewSubjName('');
      notify('success', 'Subject added.');
      loadData();
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Could not add subject.');
    }
  };

  const handleUploadResultPdf = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pdfFile) {
      notify('error', 'Select a PDF or image result sheet.');
      return;
    }
    try {
      await apiFetch('/api/admin/documents', {
        method: 'POST',
        body: JSON.stringify({
          studentId: pdfStudentId ? Number(pdfStudentId) : null,
          title: pdfTitle || `Result Sheet (${academicSession} ${term})`,
          docType: 'Academic Result',
          academicSession,
          term,
          file: pdfFile,
        }),
      });
      notify('success', 'Result document uploaded securely.');
      setPdfTitle('');
      setPdfFile(null);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Upload failed.');
    }
  };

  const handleSaveRules = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/admin/meta/grading-rules', {
        method: 'PUT',
        body: JSON.stringify({ rules: meta.gradingRules }),
      });
      notify('success', 'School grading rules saved.');
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Failed to save grading rules.');
    }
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

      {/* Mode Tabs */}
      <div className="flex flex-wrap gap-1.5 rounded-xl border border-[#075B37]/15 bg-[#F5F0E3]/80 p-1.5">
        {[
          { id: 'entry', label: 'Enter & Edit Results' },
          { id: 'bulk', label: 'Bulk CSV Import' },
          { id: 'pdf', label: 'Upload PDF Result Sheet' },
          { id: 'rules', label: 'Subjects & Grading Rules' },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id as typeof tab)}
            className={`rounded-lg px-3.5 py-2 text-xs font-semibold cursor-pointer transition-colors ${
              tab === t.id ? 'bg-[#075B37] text-[#FFFDF5]' : 'text-[#183528]/75 hover:bg-[#FFFDF5]'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'entry' && (
        <form onSubmit={handleSaveSingle} className="rounded-2xl border border-[#075B37]/15 bg-[#FFFDF5] p-6 space-y-4">
          <h3 className="font-serif text-xl font-bold text-[#075B37]">Record / Correct Student Score</h3>
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
            <div className="sm:col-span-2">
              <label className="block font-semibold mb-1">Student *</label>
              <select
                required
                value={studentId}
                onChange={(e) => setStudentId(e.target.value)}
                className="w-full rounded-lg border border-[#075B37]/25 bg-white px-3 py-2 text-sm"
              >
                <option value="">Select registered student...</option>
                {students.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.reg_number} — {s.full_name} ({s.class_name})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-semibold mb-1">Academic Session</label>
              <select
                value={academicSession}
                onChange={(e) => setAcademicSession(e.target.value)}
                className="w-full rounded-lg border border-[#075B37]/25 bg-white px-3 py-2 text-sm"
              >
                {meta.sessions.map((s) => (
                  <option key={s.id} value={s.name}>{s.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-semibold mb-1">Term</label>
              <select
                value={term}
                onChange={(e) => setTerm(e.target.value)}
                className="w-full rounded-lg border border-[#075B37]/25 bg-white px-3 py-2 text-sm"
              >
                <option value="First Term">First Term</option>
                <option value="Second Term">Second Term</option>
                <option value="Third Term">Third Term</option>
              </select>
            </div>
            <div>
              <label className="block font-semibold mb-1">Subject</label>
              <select
                value={subjectName}
                onChange={(e) => setSubjectName(e.target.value)}
                className="w-full rounded-lg border border-[#075B37]/25 bg-white px-3 py-2 text-sm"
              >
                {meta.subjects.map((sub) => (
                  <option key={sub.id} value={sub.name}>{sub.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-semibold mb-1">1st Assessment (CA1)</label>
              <input
                type="number"
                min="0"
                max="100"
                step="0.5"
                value={firstCa}
                onChange={(e) => setFirstCa(e.target.value)}
                className="w-full rounded-lg border border-[#075B37]/25 bg-white px-3 py-2 text-sm font-mono"
              />
            </div>
            <div>
              <label className="block font-semibold mb-1">2nd Assessment (CA2)</label>
              <input
                type="number"
                min="0"
                max="100"
                step="0.5"
                value={secondCa}
                onChange={(e) => setSecondCa(e.target.value)}
                className="w-full rounded-lg border border-[#075B37]/25 bg-white px-3 py-2 text-sm font-mono"
              />
            </div>
            <div>
              <label className="block font-semibold mb-1">Examination Score</label>
              <input
                type="number"
                min="0"
                max="100"
                step="0.5"
                value={examScore}
                onChange={(e) => setExamScore(e.target.value)}
                className="w-full rounded-lg border border-[#075B37]/25 bg-white px-3 py-2 text-sm font-mono"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block font-semibold mb-1">Teacher Remark (Optional — auto-assigned if blank)</label>
              <input
                type="text"
                value={teacherRemark}
                onChange={(e) => setTeacherRemark(e.target.value)}
                placeholder="e.g. Commendable performance in Tajwid"
                className="w-full rounded-lg border border-[#075B37]/25 bg-white px-3 py-2 text-sm"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block font-semibold mb-1">Audit Note (if correcting published score)</label>
              <input
                type="text"
                value={correctionReason}
                onChange={(e) => setCorrectionReason(e.target.value)}
                placeholder="Reason for score update"
                className="w-full rounded-lg border border-[#075B37]/25 bg-white px-3 py-2 text-sm"
              />
            </div>
          </div>
          <div className="flex items-center justify-between pt-2">
            <span className="text-xs font-mono text-[#075B37] font-semibold tabular-nums">
              Computed Total: {(Number(firstCa || 0) + Number(secondCa || 0) + Number(examScore || 0)).toFixed(1)} / 100
            </span>
            <button
              type="submit"
              className="inline-flex items-center gap-2 rounded-lg bg-[#075B37] px-5 py-2.5 text-xs font-semibold text-[#FFFDF5] hover:bg-[#128653] cursor-pointer"
            >
              <Plus className="w-4 h-4 text-[#C9A646]" />
              Save Result Entry
            </button>
          </div>
        </form>
      )}

      {tab === 'bulk' && (
        <form onSubmit={handleBulkImport} className="rounded-2xl border border-[#075B37]/15 bg-[#FFFDF5] p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="font-serif text-xl font-bold text-[#075B37]">Bulk Result Entry &amp; CSV Import</h3>
              <p className="text-xs text-[#183528]/70">
                Format: <code>REG_NUMBER,SESSION,TERM,SUBJECT,FIRST_CA,SECOND_CA,EXAM,REMARK</code>
              </p>
            </div>
            <label className="inline-flex items-center gap-2 rounded-lg border border-[#075B37]/30 px-3.5 py-2 text-xs font-semibold text-[#075B37] hover:bg-[#F5F0E3] cursor-pointer">
              <Upload className="w-3.5 h-3.5" />
              Load CSV File
              <input type="file" accept=".csv,.txt" onChange={handleCsvFileUpload} className="hidden" />
            </label>
          </div>
          <textarea
            rows={7}
            value={csvText}
            onChange={(e) => setCsvText(e.target.value)}
            className="w-full rounded-lg border border-[#075B37]/25 bg-white p-3 text-xs font-mono"
          />
          <div className="flex justify-end">
            <button type="submit" className="rounded-lg bg-[#075B37] px-5 py-2.5 text-xs font-semibold text-[#FFFDF5] hover:bg-[#128653] cursor-pointer">
              Import Result Rows
            </button>
          </div>
        </form>
      )}

      {tab === 'pdf' && (
        <form onSubmit={handleUploadResultPdf} className="rounded-2xl border border-[#075B37]/15 bg-[#FFFDF5] p-6 space-y-4">
          <h3 className="font-serif text-xl font-bold text-[#075B37]">Upload Existing PDF Result Document</h3>
          <div className="grid sm:grid-cols-2 gap-4 text-xs">
            <div>
              <label className="block font-semibold mb-1">Student</label>
              <select
                required
                value={pdfStudentId}
                onChange={(e) => setPdfStudentId(e.target.value)}
                className="w-full rounded-lg border border-[#075B37]/25 bg-white px-3 py-2 text-sm"
              >
                <option value="">Select student...</option>
                {students.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.reg_number} — {s.full_name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-semibold mb-1">Document Title</label>
              <input
                type="text"
                value={pdfTitle}
                onChange={(e) => setPdfTitle(e.target.value)}
                placeholder="e.g. First Term Scanned Result Sheet"
                className="w-full rounded-lg border border-[#075B37]/25 bg-white px-3 py-2 text-sm"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="inline-flex items-center gap-2 rounded-lg border border-dashed border-[#075B37]/35 bg-[#F5F0E3]/60 px-4 py-3 text-xs font-semibold text-[#075B37] cursor-pointer">
                <FileUp className="w-4 h-4" />
                <span>{pdfFile ? pdfFile.fileName : 'Select PDF / JPG / PNG Result File'}</span>
                <input
                  type="file"
                  accept=".pdf,.jpg,.jpeg,.png"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (!f) return;
                    const r = new FileReader();
                    r.onload = () => setPdfFile({ fileName: f.name, mimeType: f.type, dataBase64: String(r.result || '') });
                    r.readAsDataURL(f);
                  }}
                  className="hidden"
                />
              </label>
            </div>
          </div>
          <button type="submit" className="rounded-lg bg-[#075B37] px-5 py-2.5 text-xs font-semibold text-[#FFFDF5] cursor-pointer">
            Upload Result File
          </button>
        </form>
      )}

      {tab === 'rules' && (
        <div className="grid lg:grid-cols-2 gap-6">
          <form onSubmit={handleAddSubject} className="rounded-2xl border border-[#075B37]/15 bg-[#FFFDF5] p-6 space-y-4">
            <h3 className="font-serif text-xl font-bold text-[#075B37]">Add Academic Subject</h3>
            <div className="grid grid-cols-3 gap-3">
              <input
                type="text"
                required
                value={newSubjCode}
                onChange={(e) => setNewSubjCode(e.target.value.toUpperCase())}
                placeholder="Code (e.g. HIS201)"
                className="rounded-lg border border-[#075B37]/25 bg-white px-3 py-2 text-xs font-mono"
              />
              <input
                type="text"
                required
                value={newSubjName}
                onChange={(e) => setNewSubjName(e.target.value)}
                placeholder="Subject Name"
                className="col-span-2 rounded-lg border border-[#075B37]/25 bg-white px-3 py-2 text-xs"
              />
            </div>
            <button type="submit" className="rounded-lg bg-[#075B37] px-4 py-2 text-xs font-semibold text-white cursor-pointer">
              Add Subject
            </button>
            <div className="pt-3 border-t border-[#075B37]/10 max-h-48 overflow-y-auto divide-y divide-[#075B37]/10 text-xs">
              {meta.subjects.map((sub) => (
                <div key={sub.id} className="py-2 flex justify-between">
                  <span className="font-semibold">{sub.name}</span>
                  <span className="font-mono text-[#128653]">{sub.code}</span>
                </div>
              ))}
            </div>
          </form>

          <form onSubmit={handleSaveRules} className="rounded-2xl border border-[#075B37]/15 bg-[#FFFDF5] p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-serif text-xl font-bold text-[#075B37]">Configurable Grading Rules</h3>
              <Settings2 className="w-4 h-4 text-[#075B37]" />
            </div>
            <div className="space-y-2">
              {meta.gradingRules.map((r, idx) => (
                <div key={r.id || idx} className="grid grid-cols-4 gap-2 text-xs">
                  <input
                    type="number"
                    value={r.min_score}
                    onChange={(e) => {
                      const next = [...meta.gradingRules];
                      next[idx] = { ...r, min_score: Number(e.target.value) };
                      setMeta({ ...meta, gradingRules: next });
                    }}
                    className="rounded border border-[#075B37]/25 bg-white px-2 py-1.5 font-mono"
                  />
                  <input
                    type="number"
                    value={r.max_score}
                    onChange={(e) => {
                      const next = [...meta.gradingRules];
                      next[idx] = { ...r, max_score: Number(e.target.value) };
                      setMeta({ ...meta, gradingRules: next });
                    }}
                    className="rounded border border-[#075B37]/25 bg-white px-2 py-1.5 font-mono"
                  />
                  <input
                    type="text"
                    value={r.grade}
                    onChange={(e) => {
                      const next = [...meta.gradingRules];
                      next[idx] = { ...r, grade: e.target.value };
                      setMeta({ ...meta, gradingRules: next });
                    }}
                    className="rounded border border-[#075B37]/25 bg-white px-2 py-1.5 font-mono font-bold"
                  />
                  <input
                    type="text"
                    value={r.remark}
                    onChange={(e) => {
                      const next = [...meta.gradingRules];
                      next[idx] = { ...r, remark: e.target.value };
                      setMeta({ ...meta, gradingRules: next });
                    }}
                    className="rounded border border-[#075B37]/25 bg-white px-2 py-1.5"
                  />
                </div>
              ))}
            </div>
            <button type="submit" className="rounded-lg bg-[#075B37] px-4 py-2 text-xs font-semibold text-white cursor-pointer">
              Save Grading Scale
            </button>
          </form>
        </div>
      )}

      {/* Results Ledger & Publication Controls */}
      <div className="rounded-2xl border border-[#075B37]/15 bg-[#FFFDF5] overflow-hidden">
        <div className="p-4 border-b border-[#075B37]/12 flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={filterClass}
              onChange={(e) => setFilterClass(e.target.value)}
              className="rounded-lg border border-[#075B37]/25 bg-white px-3 py-1.5 text-xs"
            >
              <option value="ALL">All Classes</option>
              {meta.classes.map((c) => (
                <option key={c.id} value={c.name}>{c.name}</option>
              ))}
            </select>
            <select
              value={filterSession}
              onChange={(e) => setFilterSession(e.target.value)}
              className="rounded-lg border border-[#075B37]/25 bg-white px-3 py-1.5 text-xs"
            >
              <option value="ALL">All Sessions</option>
              {meta.sessions.map((s) => (
                <option key={s.id} value={s.name}>{s.name}</option>
              ))}
            </select>
            <select
              value={filterTerm}
              onChange={(e) => setFilterTerm(e.target.value)}
              className="rounded-lg border border-[#075B37]/25 bg-white px-3 py-1.5 text-xs"
            >
              <option value="ALL">All Terms</option>
              <option value="First Term">First Term</option>
              <option value="Second Term">Second Term</option>
              <option value="Third Term">Third Term</option>
            </select>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={results.length === 0}
              onClick={() => handlePublishAllVisible(true)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#075B37] px-3.5 py-2 text-xs font-semibold text-[#FFFDF5] hover:bg-[#128653] disabled:opacity-45 cursor-pointer"
            >
              <Send className="w-3.5 h-3.5 text-[#C9A646]" />
              Publish Listed Results
            </button>
            <button
              type="button"
              disabled={results.length === 0}
              onClick={() => handlePublishAllVisible(false)}
              className="rounded-lg border border-[#075B37]/25 px-3 py-2 text-xs font-semibold text-[#075B37] hover:bg-[#F5F0E3] disabled:opacity-45 cursor-pointer"
            >
              Unpublish
            </button>
          </div>
        </div>

        {results.length === 0 ? (
          <div className="p-8 text-center text-sm text-[#183528]/65">
            No academic results entered yet for this filter.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs sm:text-sm">
              <thead className="bg-[#075B37] text-[#FFFDF5] text-xs">
                <tr>
                  <th className="px-4 py-3 font-semibold">Student</th>
                  <th className="px-4 py-3 font-semibold">Subject</th>
                  <th className="px-4 py-3 font-semibold">Session / Term</th>
                  <th className="px-4 py-3 font-semibold text-right">CA1</th>
                  <th className="px-4 py-3 font-semibold text-right">CA2</th>
                  <th className="px-4 py-3 font-semibold text-right">Exam</th>
                  <th className="px-4 py-3 font-semibold text-right">Total</th>
                  <th className="px-4 py-3 font-semibold text-center">Grade</th>
                  <th className="px-4 py-3 font-semibold">Status</th>
                  <th className="px-4 py-3 font-semibold text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#075B37]/10">
                {results.map((r) => (
                  <tr key={r.id}>
                    <td className="px-4 py-3">
                      <span className="font-semibold text-[#183528] block">{r.full_name}</span>
                      <span className="font-mono text-xs text-[#128653]">{r.reg_number}</span>
                    </td>
                    <td className="px-4 py-3 font-medium">{r.subject_name}</td>
                    <td className="px-4 py-3 text-xs tabular-nums">{r.academic_session} · {r.term}</td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums">{r.first_ca}</td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums">{r.second_ca}</td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums">{r.exam_score}</td>
                    <td className="px-4 py-3 text-right font-mono font-bold text-[#075B37] tabular-nums">{r.total_score}</td>
                    <td className="px-4 py-3 text-center font-mono font-bold">{r.grade}</td>
                    <td className="px-4 py-3">
                      {r.published === 1 ? (
                        <span className="inline-flex items-center gap-1 rounded-md bg-[#128653]/12 px-2 py-0.5 text-xs font-semibold text-[#075B37]">
                          <CheckCircle2 className="w-3 h-3" /> Published
                        </span>
                      ) : (
                        <span className="inline-block rounded-md bg-[#C9A646]/20 px-2 py-0.5 text-xs font-semibold text-[#7A5B0C]">
                          Draft
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={async () => {
                          await apiFetch(`/api/admin/results/${r.id}`, { method: 'DELETE' });
                          loadData();
                        }}
                        className="p-1.5 rounded-lg border border-red-200 text-red-700 hover:bg-red-50 cursor-pointer"
                        title="Delete result entry"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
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
