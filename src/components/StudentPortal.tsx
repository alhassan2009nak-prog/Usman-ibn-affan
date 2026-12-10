import React, { useCallback, useEffect, useState } from 'react';
import {
  Award,
  BookOpen,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  CreditCard,
  Download,
  FileText,
  History,
  KeyRound,
  LogOut,
  Megaphone,
  Menu,
  Upload,
  User,
  X,
  XCircle,
} from 'lucide-react';
import {
  apiFetch,
  setSessionToken,
  type AnnouncementRecord,
  type ClearanceRecord,
  type DocumentRecord,
  type PaymentRecord,
  type StudentProfile,
  type StudentResult,
} from '../lib/api';
import { downloadPaymentReceiptPDF, downloadStudentReportCardPDF } from '../lib/pdf';
import { PWAInstallButton } from '../lib/pwa';
import { DocumentActions, ProtectedPhoto } from './IslamicDecor';

type StudentSection =
  | 'profile'
  | 'records'
  | 'results'
  | 'fees'
  | 'clearance'
  | 'history'
  | 'announcements'
  | 'documents'
  | 'password';

interface FeeSummary {
  academicSession: string;
  totalFees: number;
  amountPaid: number;
  outstandingBalance: number;
  paymentStatus: 'PAID' | 'PARTIALLY PAID' | 'UNPAID' | 'PENDING VERIFICATION';
  feeClearanceStatus: string;
  feeStructures: Array<{ id: number; term: string; total_amount: number; description: string }>;
  payments: PaymentRecord[];
}

interface HistoryData {
  student: StudentProfile;
  resultTerms: Array<{ academic_session: string; term: string; subject_count: number; average_score: number }>;
  paymentSessions: Array<{ academic_session: string; paid_amount: number; payment_count: number }>;
}

const NAV_ITEMS: Array<{ id: StudentSection; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'profile', label: 'My Profile', icon: User },
  { id: 'records', label: 'My Academic Records', icon: BookOpen },
  { id: 'results', label: 'My Results', icon: Award },
  { id: 'fees', label: 'My School Fees', icon: CreditCard },
  { id: 'clearance', label: 'My Clearance Status', icon: ClipboardCheck },
  { id: 'history', label: 'Academic History', icon: History },
  { id: 'announcements', label: 'Announcements', icon: Megaphone },
  { id: 'documents', label: 'Downloadable Documents', icon: FileText },
  { id: 'password', label: 'Change Password', icon: KeyRound },
];

export const StudentPortal: React.FC<{
  initialStudent: StudentProfile;
  mustChangeInitialPassword?: boolean;
  onLogout: () => void;
}> = ({ initialStudent, mustChangeInitialPassword = false, onLogout }) => {
  const [section, setSection] = useState<StudentSection>(mustChangeInitialPassword ? 'password' : 'profile');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [student, setStudent] = useState<StudentProfile>(initialStudent);
  const [sessions, setSessions] = useState<Array<{ id: number; name: string; is_current: number }>>([]);
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Module data
  const [results, setResults] = useState<StudentResult[]>([]);
  const [resultSessionFilter, setResultSessionFilter] = useState('');
  const [resultTermFilter, setResultTermFilter] = useState('');

  const [feeSummary, setFeeSummary] = useState<FeeSummary | null>(null);
  const [clearances, setClearances] = useState<ClearanceRecord[]>([]);
  const [history, setHistory] = useState<HistoryData | null>(null);
  const [announcements, setAnnouncements] = useState<AnnouncementRecord[]>([]);
  const [documents, setDocuments] = useState<DocumentRecord[]>([]);

  // Payment evidence submission state
  const [payAmount, setPayAmount] = useState('');
  const [payDate, setPayDate] = useState(new Date().toISOString().slice(0, 10));
  const [payReceipt, setPayReceipt] = useState('');
  const [payTerm, setPayTerm] = useState('First Term');
  const [payMethod, setPayMethod] = useState('Bank Transfer');
  const [payRemarks, setPayRemarks] = useState('');
  const [payFile, setPayFile] = useState<{ fileName: string; mimeType: string; dataBase64: string } | null>(null);
  const [submittingPay, setSubmittingPay] = useState(false);

  // Change password state
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [changingPass, setChangingPass] = useState(false);

  const notify = (type: 'success' | 'error', text: string) => {
    setToast({ type, text });
    setTimeout(() => setToast(null), 5000);
  };

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [meRes, resData, feeData, clrData, histData, annData, docData] = await Promise.all([
        apiFetch<{ student: StudentProfile; sessions: Array<{ id: number; name: string; is_current: number }> }>('/api/student/me'),
        apiFetch<{ results: StudentResult[] }>('/api/student/results'),
        apiFetch<FeeSummary>('/api/student/fees'),
        apiFetch<{ clearances: ClearanceRecord[] }>('/api/student/clearance'),
        apiFetch<HistoryData>('/api/student/history'),
        apiFetch<{ announcements: AnnouncementRecord[] }>('/api/student/announcements'),
        apiFetch<{ documents: DocumentRecord[] }>('/api/student/documents'),
      ]);
      setStudent(meRes.student);
      setSessions(meRes.sessions);
      setResults(resData.results);
      setFeeSummary(feeData);
      setClearances(clrData.clearances);
      setHistory(histData);
      setAnnouncements(annData.announcements);
      setDocuments(docData.documents);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Unable to load portal data.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const handleLogout = () => {
    setSessionToken(null);
    onLogout();
  };

  const handleEvidenceFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!['application/pdf', 'image/jpeg', 'image/jpg', 'image/png'].includes(file.type.toLowerCase())) {
      notify('error', 'Allowed file types: PDF, JPG, JPEG, PNG.');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      notify('error', 'File must be 5 MB or smaller.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      setPayFile({
        fileName: file.name,
        mimeType: file.type,
        dataBase64: String(reader.result || ''),
      });
    };
    reader.readAsDataURL(file);
  };

  const handleSubmitPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmittingPay(true);
    try {
      const res = await apiFetch<{ message: string }>('/api/student/payments/submit', {
        method: 'POST',
        body: JSON.stringify({
          amount: Number(payAmount),
          paymentDate: payDate,
          receiptNumber: payReceipt,
          term: payTerm,
          paymentMethod: payMethod,
          remarks: payRemarks,
          academicSession: student.academic_session,
          evidenceFile: payFile,
        }),
      });
      notify('success', res.message);
      setPayAmount('');
      setPayReceipt('');
      setPayRemarks('');
      setPayFile(null);
      await loadAll();
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Submission failed.');
    } finally {
      setSubmittingPay(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPassword !== confirmPassword) {
      notify('error', 'New password and confirmation do not match.');
      return;
    }
    setChangingPass(true);
    try {
      const res = await apiFetch<{ message: string }>('/api/student/change-password', {
        method: 'POST',
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      notify('success', res.message);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Password change failed.');
    } finally {
      setChangingPass(false);
    }
  };

  const filteredResults = results.filter((r) => {
    if (resultSessionFilter && r.academic_session !== resultSessionFilter) return false;
    if (resultTermFilter && r.term !== resultTermFilter) return false;
    return true;
  });

  const renderStatusPill = (status: string) => {
    if (status === 'PAID' || status === 'Approved' || status === 'APPROVED' || status === 'ACTIVE') {
      return (
        <span className="inline-flex items-center gap-1.5 rounded-md border border-[#128653]/30 bg-[#128653]/10 px-2.5 py-1 text-xs font-semibold text-[#075B37]">
          <CheckCircle2 className="w-3.5 h-3.5" />
          {status}
        </span>
      );
    }
    if (status === 'PENDING VERIFICATION' || status === 'PENDING_VERIFICATION' || status === 'Pending' || status === 'PARTIALLY PAID') {
      return (
        <span className="inline-flex items-center gap-1.5 rounded-md border border-[#C9A646]/50 bg-[#C9A646]/15 px-2.5 py-1 text-xs font-semibold text-[#7A5B0C]">
          <Clock className="w-3.5 h-3.5" />
          {status.replace(/_/g, ' ')}
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1.5 rounded-md border border-red-300 bg-red-50 px-2.5 py-1 text-xs font-semibold text-red-800">
        <XCircle className="w-3.5 h-3.5" />
        {status.replace(/_/g, ' ')}
      </span>
    );
  };

  return (
    <div className="min-h-screen flex flex-col lg:flex-row islamic-lattice-light text-[#183528]">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-72 lg:flex-col border-r border-[#075B37]/15 bg-[#075B37] text-[#FFFDF5] shrink-0">
        <div className="p-6 border-b border-[#FFFDF5]/12 flex items-center gap-3">
          <img
            src="/src/assets/images/school_crest_emblem_1796827290376.jpg"
            alt="Alwasiyya Crest"
            className="w-10 h-10 rounded-lg object-cover border border-[#C9A646]/60"
          />
          <div className="min-w-0">
            <p className="font-serif text-base font-bold truncate">Alwasiyya Portal</p>
            <p className="text-xs text-[#C9A646] truncate">Student Dashboard</p>
          </div>
        </div>

        <nav className="flex-1 p-4 space-y-1 overflow-y-auto">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = section === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setSection(item.id)}
                className={`w-full flex items-center gap-3 rounded-lg px-3.5 py-2.5 text-sm font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  active
                    ? 'bg-[#C9A646] text-[#183528] font-semibold'
                    : 'text-[#FFFDF5]/85 hover:bg-white/10'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-[#FFFDF5]/12">
          <button
            type="button"
            onClick={handleLogout}
            className="w-full flex items-center gap-3 rounded-lg px-3.5 py-2.5 text-sm font-medium text-[#FFFDF5]/90 hover:bg-white/10 transition-colors cursor-pointer"
          >
            <LogOut className="w-4 h-4 text-[#C9A646]" />
            Logout
          </button>
        </div>
      </aside>

      {/* Main Column */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Bar */}
        <header className="sticky top-0 z-20 border-b border-[#075B37]/12 bg-[#FFFDF5]/95 backdrop-blur-xs px-4 sm:px-6 lg:px-8 py-3.5 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden rounded-lg border border-[#075B37]/20 p-2 text-[#075B37] hover:bg-[#F5F0E3] cursor-pointer"
              aria-label="Open menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <h1 className="font-serif text-xl sm:text-2xl font-bold text-[#075B37] truncate">
                {NAV_ITEMS.find((i) => i.id === section)?.label}
              </h1>
              <p className="text-xs text-[#183528]/65 font-mono tabular-nums truncate">
                {student.reg_number} · {student.class_name} · {student.academic_session}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <PWAInstallButton />
            <ProtectedPhoto
              docId={student.photo_doc_id}
              alt={student.full_name}
              className="w-9 h-9 rounded-lg"
              fallbackText={student.full_name}
            />
          </div>
        </header>

        {/* Mobile Drawer */}
        {mobileMenuOpen && (
          <div className="fixed inset-0 z-50 lg:hidden flex">
            <div className="w-72 bg-[#075B37] text-[#FFFDF5] flex flex-col h-full shadow-2xl">
              <div className="p-5 border-b border-white/15 flex items-center justify-between">
                <span className="font-serif text-lg font-bold">Student Portal</span>
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(false)}
                  className="p-1.5 rounded-lg hover:bg-white/10 cursor-pointer"
                  aria-label="Close menu"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <nav className="flex-1 p-4 space-y-1 overflow-y-auto">
                {NAV_ITEMS.map((item) => {
                  const Icon = item.icon;
                  const active = section === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        setSection(item.id);
                        setMobileMenuOpen(false);
                      }}
                      className={`w-full flex items-center gap-3 rounded-lg px-3.5 py-2.5 text-sm font-medium cursor-pointer ${
                        active ? 'bg-[#C9A646] text-[#183528] font-semibold' : 'text-[#FFFDF5]/90 hover:bg-white/10'
                      }`}
                    >
                      <Icon className="w-4 h-4" />
                      {item.label}
                    </button>
                  );
                })}
              </nav>
              <div className="p-4 border-t border-white/15">
                <button
                  type="button"
                  onClick={handleLogout}
                  className="w-full flex items-center gap-3 rounded-lg px-3.5 py-2.5 text-sm font-medium text-[#FFFDF5] hover:bg-white/10 cursor-pointer"
                >
                  <LogOut className="w-4 h-4 text-[#C9A646]" />
                  Logout
                </button>
              </div>
            </div>
            <div className="flex-1 bg-black/50" onClick={() => setMobileMenuOpen(false)} />
          </div>
        )}

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-6xl w-full mx-auto space-y-6">
          {toast && (
            <div
              className={`rounded-xl border px-4 py-3 text-sm font-medium ${
                toast.type === 'success'
                  ? 'border-[#128653]/30 bg-[#128653]/10 text-[#075B37]'
                  : 'border-red-300 bg-red-50 text-red-800'
              }`}
            >
              {toast.text}
            </div>
          )}

          {loading ? (
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {[1, 2, 3].map((n) => (
                <div key={n} className="h-32 rounded-xl border border-[#075B37]/10 bg-[#F5F0E3]/60 animate-pulse" />
              ))}
            </div>
          ) : (
            <>
              {/* 1. MY PROFILE */}
              {section === 'profile' && (
                <div className="space-y-6">
                  <div className="rounded-2xl border border-[#075B37]/15 bg-[#FFFDF5] p-6 sm:p-8">
                    <div className="flex flex-col sm:flex-row sm:items-center gap-6">
                      <ProtectedPhoto
                        docId={student.photo_doc_id}
                        alt={student.full_name}
                        className="w-28 h-28 rounded-2xl text-2xl"
                        fallbackText={student.full_name}
                      />
                      <div className="space-y-2 min-w-0">
                        <div className="flex flex-wrap items-center gap-3">
                          <h2 className="font-serif text-3xl font-bold text-[#075B37]">
                            {student.full_name}
                          </h2>
                          {renderStatusPill(student.admission_status)}
                        </div>
                        <p className="font-mono text-sm font-semibold text-[#128653] tabular-nums">
                          {student.reg_number}
                        </p>
                        <p className="text-sm text-[#183528]/75">
                          {student.class_name} · {student.academic_section} Section · Session{' '}
                          {student.academic_session}
                        </p>
                      </div>
                    </div>

                    <div className="mt-8 pt-6 border-t border-[#075B37]/12 grid sm:grid-cols-2 lg:grid-cols-3 gap-6">
                      <div>
                        <p className="text-xs text-[#183528]/60">Academic Class</p>
                        <p className="mt-1 text-sm font-semibold text-[#183528]">{student.class_name}</p>
                      </div>
                      <div>
                        <p className="text-xs text-[#183528]/60">Academic Section</p>
                        <p className="mt-1 text-sm font-semibold text-[#183528]">{student.academic_section}</p>
                      </div>
                      <div>
                        <p className="text-xs text-[#183528]/60">Academic Session</p>
                        <p className="mt-1 text-sm font-semibold text-[#183528] tabular-nums">{student.academic_session}</p>
                      </div>
                      <div>
                        <p className="text-xs text-[#183528]/60">Year of Entrance</p>
                        <p className="mt-1 text-sm font-semibold text-[#183528] tabular-nums">{student.year_of_entrance}</p>
                      </div>
                      <div>
                        <p className="text-xs text-[#183528]/60">Admission Date</p>
                        <p className="mt-1 text-sm font-semibold text-[#183528] tabular-nums">{student.admission_date}</p>
                      </div>
                      <div>
                        <p className="text-xs text-[#183528]/60">Gender &amp; Date of Birth</p>
                        <p className="mt-1 text-sm font-semibold text-[#183528] tabular-nums">
                          {student.gender} {student.date_of_birth ? `· ${student.date_of_birth}` : ''}
                        </p>
                      </div>
                      <div>
                        <p className="text-xs text-[#183528]/60">Parent / Guardian</p>
                        <p className="mt-1 text-sm font-semibold text-[#183528]">{student.parent_name || '—'}</p>
                      </div>
                      <div>
                        <p className="text-xs text-[#183528]/60">Parent Phone</p>
                        <p className="mt-1 text-sm font-semibold text-[#183528] font-mono tabular-nums">
                          {student.parent_phone || '—'}
                        </p>
                      </div>
                      <div>
                        <p className="text-xs text-[#183528]/60">Residential Address</p>
                        <p className="mt-1 text-sm font-semibold text-[#183528]">{student.address || '—'}</p>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* 2. MY ACADEMIC RECORDS */}
              {section === 'records' && (
                <div className="space-y-6">
                  <div className="grid sm:grid-cols-3 gap-4">
                    <div className="rounded-xl border border-[#075B37]/15 bg-[#FFFDF5] p-5">
                      <p className="text-xs text-[#183528]/65">Current Enrollment</p>
                      <p className="font-serif text-2xl font-bold text-[#075B37] mt-1">{student.class_name}</p>
                      <p className="text-xs text-[#128653] mt-1">{student.academic_section} Section</p>
                    </div>
                    <div className="rounded-xl border border-[#075B37]/15 bg-[#FFFDF5] p-5">
                      <p className="text-xs text-[#183528]/65">Published Result Entries</p>
                      <p className="font-mono text-2xl font-bold text-[#075B37] mt-1 tabular-nums">{results.length}</p>
                      <p className="text-xs text-[#183528]/65 mt-1">Verified academic subjects</p>
                    </div>
                    <div className="rounded-xl border border-[#075B37]/15 bg-[#FFFDF5] p-5">
                      <p className="text-xs text-[#183528]/65">Clearances Approved</p>
                      <p className="font-mono text-2xl font-bold text-[#075B37] mt-1 tabular-nums">
                        {clearances.filter((c) => c.status === 'Approved').length} / 5
                      </p>
                      <p className="text-xs text-[#183528]/65 mt-1">Session {student.academic_session}</p>
                    </div>
                  </div>

                  <div className="rounded-2xl border border-[#075B37]/15 bg-[#FFFDF5] p-6">
                    <h3 className="font-serif text-xl font-bold text-[#075B37] mb-4">
                      Academic Progression Summary
                    </h3>
                    <div className="grid sm:grid-cols-2 gap-4 text-sm">
                      <div className="flex justify-between py-2.5 border-b border-[#075B37]/10">
                        <span className="text-[#183528]/70">Registration Number</span>
                        <span className="font-mono font-semibold tabular-nums">{student.reg_number}</span>
                      </div>
                      <div className="flex justify-between py-2.5 border-b border-[#075B37]/10">
                        <span className="text-[#183528]/70">Admission Status</span>
                        <span className="font-semibold">{student.admission_status}</span>
                      </div>
                      <div className="flex justify-between py-2.5 border-b border-[#075B37]/10">
                        <span className="text-[#183528]/70">Year of Entrance</span>
                        <span className="font-mono font-semibold tabular-nums">{student.year_of_entrance}</span>
                      </div>
                      <div className="flex justify-between py-2.5 border-b border-[#075B37]/10">
                        <span className="text-[#183528]/70">Current Session</span>
                        <span className="font-mono font-semibold tabular-nums">{student.academic_session}</span>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* 3. MY RESULTS */}
              {section === 'results' && (
                <div className="space-y-5">
                  <div className="rounded-2xl border border-[#075B37]/15 bg-[#FFFDF5] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div className="flex flex-wrap items-center gap-3">
                      <select
                        value={resultSessionFilter}
                        onChange={(e) => setResultSessionFilter(e.target.value)}
                        className="rounded-lg border border-[#075B37]/25 bg-white px-3 py-2 text-xs font-medium text-[#183528]"
                      >
                        <option value="">All Sessions</option>
                        {sessions.map((s) => (
                          <option key={s.id} value={s.name}>
                            {s.name}
                          </option>
                        ))}
                      </select>
                      <select
                        value={resultTermFilter}
                        onChange={(e) => setResultTermFilter(e.target.value)}
                        className="rounded-lg border border-[#075B37]/25 bg-white px-3 py-2 text-xs font-medium text-[#183528]"
                      >
                        <option value="">All Terms</option>
                        <option value="First Term">First Term</option>
                        <option value="Second Term">Second Term</option>
                        <option value="Third Term">Third Term</option>
                      </select>
                    </div>

                    <button
                      type="button"
                      disabled={filteredResults.length === 0}
                      onClick={() =>
                        downloadStudentReportCardPDF({
                          student,
                          results: filteredResults,
                          academicSession: resultSessionFilter || student.academic_session,
                          term: resultTermFilter || 'All Terms',
                        })
                      }
                      className="inline-flex items-center gap-2 rounded-lg bg-[#075B37] px-4 py-2 text-xs font-semibold text-[#FFFDF5] hover:bg-[#128653] disabled:opacity-45 transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <Download className="w-4 h-4 text-[#C9A646]" />
                      Download PDF Report Card
                    </button>
                  </div>

                  {filteredResults.length === 0 ? (
                    <div className="rounded-2xl border border-[#075B37]/15 bg-[#FFFDF5] p-10 text-center">
                      <Award className="w-8 h-8 text-[#075B37]/45 mx-auto" />
                      <h3 className="font-serif text-xl font-bold text-[#075B37] mt-3">
                        No Published Results Available
                      </h3>
                      <p className="mt-1 text-sm text-[#183528]/70 max-w-md mx-auto">
                        Academic results appear here once entered and officially published by the
                        Academic Office.
                      </p>
                    </div>
                  ) : (
                    <div className="rounded-2xl border border-[#075B37]/15 bg-[#FFFDF5] overflow-hidden">
                      <div className="overflow-x-auto">
                        <table className="w-full text-left text-sm">
                          <thead className="bg-[#075B37] text-[#FFFDF5] text-xs">
                            <tr>
                              <th className="px-4 py-3 font-semibold">Subject</th>
                              <th className="px-4 py-3 font-semibold">Session / Term</th>
                              <th className="px-4 py-3 font-semibold text-right">1st CA</th>
                              <th className="px-4 py-3 font-semibold text-right">2nd CA</th>
                              <th className="px-4 py-3 font-semibold text-right">Exam</th>
                              <th className="px-4 py-3 font-semibold text-right">Total</th>
                              <th className="px-4 py-3 font-semibold text-center">Grade</th>
                              <th className="px-4 py-3 font-semibold">Teacher Remark</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-[#075B37]/10">
                            {filteredResults.map((r) => (
                              <tr key={r.id} className="hover:bg-[#F5F0E3]/60">
                                <td className="px-4 py-3 font-semibold text-[#183528]">{r.subject_name}</td>
                                <td className="px-4 py-3 text-xs text-[#183528]/75 tabular-nums">
                                  {r.academic_session} · {r.term}
                                </td>
                                <td className="px-4 py-3 text-right font-mono tabular-nums">{r.first_ca}</td>
                                <td className="px-4 py-3 text-right font-mono tabular-nums">{r.second_ca}</td>
                                <td className="px-4 py-3 text-right font-mono tabular-nums">{r.exam_score}</td>
                                <td className="px-4 py-3 text-right font-mono font-bold text-[#075B37] tabular-nums">
                                  {r.total_score}
                                </td>
                                <td className="px-4 py-3 text-center font-mono font-bold text-[#128653]">{r.grade}</td>
                                <td className="px-4 py-3 text-xs text-[#183528]/80">{r.teacher_remark}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* 4. MY SCHOOL FEES */}
              {section === 'fees' && feeSummary && (
                <div className="space-y-6">
                  <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
                    <div className="rounded-xl border border-[#075B37]/15 bg-[#FFFDF5] p-5">
                      <p className="text-xs text-[#183528]/65">Total School Fees ({feeSummary.academicSession})</p>
                      <p className="font-mono text-2xl font-bold text-[#075B37] mt-1 tabular-nums">
                        ₦{feeSummary.totalFees.toLocaleString()}
                      </p>
                    </div>
                    <div className="rounded-xl border border-[#075B37]/15 bg-[#FFFDF5] p-5">
                      <p className="text-xs text-[#183528]/65">Confirmed Amount Paid</p>
                      <p className="font-mono text-2xl font-bold text-[#128653] mt-1 tabular-nums">
                        ₦{feeSummary.amountPaid.toLocaleString()}
                      </p>
                    </div>
                    <div className="rounded-xl border border-[#075B37]/15 bg-[#FFFDF5] p-5">
                      <p className="text-xs text-[#183528]/65">Outstanding Balance</p>
                      <p className="font-mono text-2xl font-bold text-[#183528] mt-1 tabular-nums">
                        ₦{feeSummary.outstandingBalance.toLocaleString()}
                      </p>
                    </div>
                    <div className="rounded-xl border border-[#075B37]/15 bg-[#FFFDF5] p-5">
                      <p className="text-xs text-[#183528]/65 mb-2">Payment Status</p>
                      {renderStatusPill(feeSummary.paymentStatus)}
                      <p className="text-[11px] text-[#183528]/65 mt-2">
                        Fee Clearance: <strong>{feeSummary.feeClearanceStatus}</strong>
                      </p>
                    </div>
                  </div>

                  {/* Submit Payment Evidence Form */}
                  <div className="rounded-2xl border border-[#075B37]/15 bg-[#FFFDF5] p-6">
                    <h3 className="font-serif text-xl font-bold text-[#075B37]">
                      Submit Payment Evidence for Verification
                    </h3>
                    <p className="text-xs text-[#183528]/70 mt-1">
                      Submitted receipts are marked as <strong>PENDING VERIFICATION</strong> until reviewed and confirmed by the Finance Office.
                    </p>

                    <form onSubmit={handleSubmitPayment} className="mt-5 grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
                      <div>
                        <label className="block text-xs font-semibold mb-1">Amount Paid (₦)</label>
                        <input
                          type="number"
                          min="1"
                          required
                          value={payAmount}
                          onChange={(e) => setPayAmount(e.target.value)}
                          className="w-full rounded-lg border border-[#075B37]/25 bg-white px-3 py-2 text-sm font-mono"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold mb-1">Receipt / Teller Number</label>
                        <input
                          type="text"
                          required
                          value={payReceipt}
                          onChange={(e) => setPayReceipt(e.target.value)}
                          placeholder="e.g. TRF-99812"
                          className="w-full rounded-lg border border-[#075B37]/25 bg-white px-3 py-2 text-sm font-mono"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold mb-1">Payment Date</label>
                        <input
                          type="date"
                          required
                          value={payDate}
                          onChange={(e) => setPayDate(e.target.value)}
                          className="w-full rounded-lg border border-[#075B37]/25 bg-white px-3 py-2 text-sm"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold mb-1">Term</label>
                        <select
                          value={payTerm}
                          onChange={(e) => setPayTerm(e.target.value)}
                          className="w-full rounded-lg border border-[#075B37]/25 bg-white px-3 py-2 text-sm"
                        >
                          <option value="First Term">First Term</option>
                          <option value="Second Term">Second Term</option>
                          <option value="Third Term">Third Term</option>
                        </select>
                      </div>
                      <div>
                        <label className="block text-xs font-semibold mb-1">Method</label>
                        <select
                          value={payMethod}
                          onChange={(e) => setPayMethod(e.target.value)}
                          className="w-full rounded-lg border border-[#075B37]/25 bg-white px-3 py-2 text-sm"
                        >
                          <option value="Bank Transfer">Bank Transfer</option>
                          <option value="Bank Deposit">Bank Deposit</option>
                          <option value="POS / Card">POS / Card</option>
                        </select>
                      </div>
                      <div>
                        <label className="block text-xs font-semibold mb-1">Upload Receipt (PDF/JPG/PNG)</label>
                        <label className="flex items-center gap-2 rounded-lg border border-dashed border-[#075B37]/35 bg-[#F5F0E3]/60 px-3 py-2 text-xs font-medium text-[#075B37] cursor-pointer hover:bg-[#F5F0E3]">
                          <Upload className="w-3.5 h-3.5 shrink-0" />
                          <span className="truncate">{payFile ? payFile.fileName : 'Choose file'}</span>
                          <input type="file" accept=".pdf,.jpg,.jpeg,.png" onChange={handleEvidenceFile} className="hidden" />
                        </label>
                      </div>
                      <div className="sm:col-span-2 lg:col-span-3 flex flex-col sm:flex-row gap-3 items-start sm:items-end justify-between">
                        <div className="w-full sm:flex-1">
                          <label className="block text-xs font-semibold mb-1">Remarks (Optional)</label>
                          <input
                            type="text"
                            value={payRemarks}
                            onChange={(e) => setPayRemarks(e.target.value)}
                            placeholder="Bank name or depositor name"
                            className="w-full rounded-lg border border-[#075B37]/25 bg-white px-3 py-2 text-sm"
                          />
                        </div>
                        <button
                          type="submit"
                          disabled={submittingPay}
                          className="rounded-lg bg-[#075B37] px-5 py-2.5 text-xs font-semibold text-[#FFFDF5] hover:bg-[#128653] disabled:opacity-50 cursor-pointer whitespace-nowrap"
                        >
                          {submittingPay ? 'Submitting...' : 'Submit Payment Evidence'}
                        </button>
                      </div>
                    </form>
                  </div>

                  {/* Payment History Table */}
                  <div className="rounded-2xl border border-[#075B37]/15 bg-[#FFFDF5] overflow-hidden">
                    <div className="px-6 py-4 border-b border-[#075B37]/12">
                      <h3 className="font-serif text-xl font-bold text-[#075B37]">Payment History</h3>
                    </div>
                    {feeSummary.payments.length === 0 ? (
                      <div className="p-8 text-center text-sm text-[#183528]/70">
                        No payment records recorded yet for this session.
                      </div>
                    ) : (
                      <div className="overflow-x-auto">
                        <table className="w-full text-left text-sm">
                          <thead className="bg-[#F5F0E3] text-xs text-[#075B37]">
                            <tr>
                              <th className="px-4 py-3 font-semibold">Receipt #</th>
                              <th className="px-4 py-3 font-semibold">Date</th>
                              <th className="px-4 py-3 font-semibold">Term / Method</th>
                              <th className="px-4 py-3 font-semibold text-right">Amount</th>
                              <th className="px-4 py-3 font-semibold">Status</th>
                              <th className="px-4 py-3 font-semibold text-right">Receipt</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-[#075B37]/10">
                            {feeSummary.payments.map((p) => (
                              <tr key={p.id}>
                                <td className="px-4 py-3 font-mono font-semibold text-[#183528]">{p.receipt_number}</td>
                                <td className="px-4 py-3 text-xs tabular-nums">{p.payment_date}</td>
                                <td className="px-4 py-3 text-xs text-[#183528]/75">
                                  {p.term} · {p.payment_method}
                                </td>
                                <td className="px-4 py-3 text-right font-mono font-bold tabular-nums">
                                  ₦{Number(p.amount).toLocaleString()}
                                </td>
                                <td className="px-4 py-3">{renderStatusPill(p.status)}</td>
                                <td className="px-4 py-3 text-right">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      downloadPaymentReceiptPDF({
                                        studentName: student.full_name,
                                        regNumber: student.reg_number,
                                        className: student.class_name,
                                        payment: p,
                                      })
                                    }
                                    className="inline-flex items-center gap-1 rounded-lg border border-[#075B37]/25 px-2.5 py-1 text-xs font-medium text-[#075B37] hover:bg-[#F5F0E3] cursor-pointer"
                                  >
                                    <Download className="w-3.5 h-3.5" />
                                    PDF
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
              )}

              {/* 5. MY CLEARANCE STATUS */}
              {section === 'clearance' && (
                <div className="space-y-4">
                  <div className="rounded-2xl border border-[#075B37]/15 bg-[#FFFDF5] p-6">
                    <h3 className="font-serif text-xl font-bold text-[#075B37]">
                      Clearance Checklist · Session {student.academic_session}
                    </h3>
                    <p className="text-xs text-[#183528]/70 mt-1">
                      Only authorized school clearance officers can approve or update clearance statuses.
                    </p>

                    <div className="mt-5 divide-y divide-[#075B37]/12">
                      {clearances.map((c) => (
                        <div key={c.id} className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                          <div>
                            <p className="font-semibold text-sm text-[#183528]">{c.category}</p>
                            <p className="text-xs text-[#183528]/65 mt-0.5">
                              {c.approved_by ? `Reviewed by ${c.approved_by}` : 'Awaiting officer review'}
                              {c.approved_at ? ` · ${new Date(c.approved_at).toLocaleDateString()}` : ''}
                              {c.remarks ? ` · Note: ${c.remarks}` : ''}
                            </p>
                          </div>
                          <div>{renderStatusPill(c.status)}</div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {/* 6. ACADEMIC HISTORY */}
              {section === 'history' && history && (
                <div className="grid md:grid-cols-2 gap-6">
                  <div className="rounded-2xl border border-[#075B37]/15 bg-[#FFFDF5] p-6">
                    <h3 className="font-serif text-xl font-bold text-[#075B37] mb-4">Termly Result History</h3>
                    {history.resultTerms.length === 0 ? (
                      <p className="text-sm text-[#183528]/65">No published termly records yet.</p>
                    ) : (
                      <div className="divide-y divide-[#075B37]/10">
                        {history.resultTerms.map((rt, idx) => (
                          <div key={idx} className="py-3 flex items-center justify-between text-sm">
                            <div>
                              <p className="font-semibold text-[#183528]">
                                {rt.academic_session} · {rt.term}
                              </p>
                              <p className="text-xs text-[#183528]/65">{rt.subject_count} subjects graded</p>
                            </div>
                            <span className="font-mono font-bold text-[#075B37] tabular-nums">
                              Avg {rt.average_score}%
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="rounded-2xl border border-[#075B37]/15 bg-[#FFFDF5] p-6">
                    <h3 className="font-serif text-xl font-bold text-[#075B37] mb-4">Session Payment History</h3>
                    {history.paymentSessions.length === 0 ? (
                      <p className="text-sm text-[#183528]/65">No historical payment transactions yet.</p>
                    ) : (
                      <div className="divide-y divide-[#075B37]/10">
                        {history.paymentSessions.map((ps, idx) => (
                          <div key={idx} className="py-3 flex items-center justify-between text-sm">
                            <div>
                              <p className="font-semibold text-[#183528]">Session {ps.academic_session}</p>
                              <p className="text-xs text-[#183528]/65">{ps.payment_count} transaction(s)</p>
                            </div>
                            <span className="font-mono font-bold text-[#128653] tabular-nums">
                              ₦{Number(ps.paid_amount).toLocaleString()}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* 7. ANNOUNCEMENTS */}
              {section === 'announcements' && (
                <div className="space-y-4">
                  {announcements.length === 0 ? (
                    <div className="rounded-2xl border border-[#075B37]/15 bg-[#FFFDF5] p-10 text-center">
                      <Megaphone className="w-8 h-8 text-[#075B37]/45 mx-auto" />
                      <p className="font-serif text-xl font-bold text-[#075B37] mt-3">No Announcements</p>
                      <p className="text-sm text-[#183528]/70 mt-1">
                        Published notices from school leadership will appear here.
                      </p>
                    </div>
                  ) : (
                    announcements.map((a) => (
                      <article key={a.id} className="rounded-2xl border border-[#075B37]/15 bg-[#FFFDF5] p-6">
                        <div className="flex items-center gap-2 text-xs text-[#128653] font-medium">
                          <span>{a.category}</span>
                          <span aria-hidden="true">·</span>
                          <span className="text-[#183528]/60 tabular-nums">
                            {new Date(a.created_at).toLocaleDateString()}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="text-[#183528]/60">By {a.author_name}</span>
                        </div>
                        <h3 className="font-serif text-xl font-bold text-[#075B37] mt-2">{a.title}</h3>
                        <p className="mt-2 text-sm leading-relaxed text-[#183528]/85 whitespace-pre-line">
                          {a.content}
                        </p>
                      </article>
                    ))
                  )}
                </div>
              )}

              {/* 8. DOWNLOADABLE DOCUMENTS */}
              {section === 'documents' && (
                <div className="rounded-2xl border border-[#075B37]/15 bg-[#FFFDF5] overflow-hidden">
                  <div className="px-6 py-4 border-b border-[#075B37]/12">
                    <h3 className="font-serif text-xl font-bold text-[#075B37]">
                      Downloadable Documents &amp; Result Files
                    </h3>
                  </div>
                  {documents.length === 0 ? (
                    <div className="p-10 text-center text-sm text-[#183528]/70">
                      No downloadable documents have been uploaded for your account yet.
                    </div>
                  ) : (
                    <div className="divide-y divide-[#075B37]/10">
                      {documents.map((doc) => (
                        <div key={doc.id} className="px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                          <div>
                            <p className="font-semibold text-sm text-[#183528]">{doc.title}</p>
                            <p className="text-xs text-[#183528]/65 mt-0.5 tabular-nums">
                              {doc.doc_type} · {doc.file_name} · {Math.max(1, Math.round(doc.file_size / 1024))} KB
                            </p>
                          </div>
                          <DocumentActions
                            docId={doc.id}
                            title={doc.title}
                            mimeType={doc.mime_type}
                            fileName={doc.file_name}
                          />
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* 9. CHANGE PASSWORD */}
              {section === 'password' && (
                <div className="max-w-lg rounded-2xl border border-[#075B37]/15 bg-[#FFFDF5] p-6 sm:p-8">
                  <h3 className="font-serif text-2xl font-bold text-[#075B37]">Change Student Password</h3>
                  <p className="text-xs text-[#183528]/70 mt-1">
                    Keep your portal account secure by updating your initial password.
                  </p>
                  <form onSubmit={handleChangePassword} className="mt-5 space-y-4">
                    <div>
                      <label className="block text-xs font-semibold mb-1.5">Current Password</label>
                      <input
                        type="password"
                        required
                        value={currentPassword}
                        onChange={(e) => setCurrentPassword(e.target.value)}
                        className="w-full rounded-lg border border-[#075B37]/25 bg-white px-3.5 py-2.5 text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold mb-1.5">New Password (min. 6 characters)</label>
                      <input
                        type="password"
                        required
                        minLength={6}
                        value={newPassword}
                        onChange={(e) => setNewPassword(e.target.value)}
                        className="w-full rounded-lg border border-[#075B37]/25 bg-white px-3.5 py-2.5 text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold mb-1.5">Confirm New Password</label>
                      <input
                        type="password"
                        required
                        minLength={6}
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        className="w-full rounded-lg border border-[#075B37]/25 bg-white px-3.5 py-2.5 text-sm"
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={changingPass}
                      className="rounded-lg bg-[#075B37] px-5 py-2.5 text-sm font-semibold text-[#FFFDF5] hover:bg-[#128653] disabled:opacity-50 cursor-pointer"
                    >
                      {changingPass ? 'Updating...' : 'Update Password'}
                    </button>
                  </form>
                </div>
              )}
            </>
          )}
        </main>
      </div>
    </div>
  );
};
