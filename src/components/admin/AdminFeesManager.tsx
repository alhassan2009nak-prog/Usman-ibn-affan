import React, { useCallback, useEffect, useState } from 'react';
import { Check, Download, Plus, Printer, X } from 'lucide-react';
import { apiFetch, type PaymentRecord, type StudentProfile } from '../../lib/api';
import { downloadPaymentReceiptPDF, exportCsvFile } from '../../lib/pdf';
import { DocumentActions } from '../IslamicDecor';

interface FeeLedgerItem {
  studentId: number;
  regNumber: string;
  fullName: string;
  className: string;
  academicSection: string;
  academicSession: string;
  totalFees: number;
  amountPaid: number;
  outstandingBalance: number;
  paymentStatus: string;
  feeClearanceStatus: string;
}

interface FeeStructure {
  id: number;
  class_name: string;
  academic_session: string;
  term: string;
  total_amount: number;
  description: string;
}

export const AdminFeesManager: React.FC = () => {
  const [tab, setTab] = useState<'payments' | 'ledger' | 'structures'>('payments');
  const [ledger, setLedger] = useState<FeeLedgerItem[]>([]);
  const [structures, setStructures] = useState<FeeStructure[]>([]);
  const [payments, setPayments] = useState<PaymentRecord[]>([]);
  const [students, setStudents] = useState<StudentProfile[]>([]);
  const [sessions, setSessions] = useState<Array<{ id: number; name: string; is_current: number }>>([]);
  const [classes, setClasses] = useState<Array<{ id: number; name: string }>>([]);
  const [toast, setToast] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Set Fee Structure form
  const [feeClass, setFeeClass] = useState('');
  const [feeSession, setFeeSession] = useState('');
  const [feeTerm, setFeeTerm] = useState('First Term');
  const [feeAmount, setFeeAmount] = useState('');
  const [feeDesc, setFeeDesc] = useState('Tuition & Academic Fees');

  // Record Direct Payment form
  const [payStudentId, setPayStudentId] = useState('');
  const [paySession, setPaySession] = useState('');
  const [payTerm, setPayTerm] = useState('First Term');
  const [payAmount, setPayAmount] = useState('');
  const [payDate, setPayDate] = useState(new Date().toISOString().slice(0, 10));
  const [payReceipt, setPayReceipt] = useState('');
  const [payMethod, setPayMethod] = useState('Bank Deposit');
  const [payRemarks, setPayRemarks] = useState('');
  const [payFile, setPayFile] = useState<{ fileName: string; mimeType: string; dataBase64: string } | null>(null);

  const notify = (type: 'success' | 'error', text: string) => {
    setToast({ type, text });
    setTimeout(() => setToast(null), 4500);
  };

  const loadAll = useCallback(async () => {
    try {
      const [feeRes, payRes, stRes, metaRes] = await Promise.all([
        apiFetch<{ feeStructures: FeeStructure[]; ledger: FeeLedgerItem[] }>('/api/admin/fees'),
        apiFetch<{ payments: PaymentRecord[] }>('/api/admin/payments'),
        apiFetch<{ students: StudentProfile[] }>('/api/admin/students'),
        apiFetch<{ sessions: Array<{ id: number; name: string; is_current: number }>; classes: Array<{ id: number; name: string }> }>('/api/admin/meta'),
      ]);
      setStructures(feeRes.feeStructures);
      setLedger(feeRes.ledger);
      setPayments(payRes.payments);
      setStudents(stRes.students);
      setSessions(metaRes.sessions);
      setClasses(metaRes.classes);

      const curSess = metaRes.sessions.find((s) => s.is_current === 1)?.name || metaRes.sessions[0]?.name || '2026/2027';
      if (!feeSession) setFeeSession(curSess);
      if (!paySession) setPaySession(curSess);
      if (!feeClass && metaRes.classes[0]) setFeeClass(metaRes.classes[0].name);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Unable to load fees.');
    }
  }, [feeSession, paySession, feeClass]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const handleSetStructure = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/admin/fees', {
        method: 'POST',
        body: JSON.stringify({
          className: feeClass,
          academicSession: feeSession,
          term: feeTerm,
          totalAmount: Number(feeAmount),
          description: feeDesc,
        }),
      });
      notify('success', `Fee structure saved for ${feeClass} (${feeSession} · ${feeTerm}).`);
      setFeeAmount('');
      loadAll();
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Failed to save fee structure.');
    }
  };

  const handleRecordPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/admin/payments', {
        method: 'POST',
        body: JSON.stringify({
          studentId: Number(payStudentId),
          academicSession: paySession,
          term: payTerm,
          amount: Number(payAmount),
          paymentDate: payDate,
          receiptNumber: payReceipt,
          paymentMethod: payMethod,
          remarks: payRemarks,
          evidenceFile: payFile,
        }),
      });
      notify('success', `Payment ${payReceipt} recorded and approved.`);
      setPayAmount('');
      setPayReceipt('');
      setPayRemarks('');
      setPayFile(null);
      loadAll();
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Failed to record payment.');
    }
  };

  const handleVerify = async (paymentId: number, status: 'APPROVED' | 'REJECTED') => {
    try {
      await apiFetch(`/api/admin/payments/${paymentId}/verify`, {
        method: 'PATCH',
        body: JSON.stringify({
          status,
          remarks: status === 'APPROVED' ? 'Verified by Finance Office' : 'Rejected: payment could not be verified',
        }),
      });
      notify('success', `Payment marked as ${status}.`);
      loadAll();
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Verification failed.');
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

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5 rounded-xl border border-[#075B37]/15 bg-[#F5F0E3]/80 p-1.5">
          {[
            { id: 'payments', label: 'Record & Verify Payments' },
            { id: 'ledger', label: 'Student Fee Ledger' },
            { id: 'structures', label: 'Fee Structure Setup' },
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

        <button
          type="button"
          disabled={ledger.length === 0}
          onClick={() =>
            exportCsvFile(
              'alwasiyya_fee_ledger.csv',
              ['Reg Number', 'Full Name', 'Class', 'Session', 'Total Fees', 'Amount Paid', 'Balance', 'Status'],
              ledger.map((l) => [
                l.regNumber,
                l.fullName,
                l.className,
                l.academicSession,
                l.totalFees,
                l.amountPaid,
                l.outstandingBalance,
                l.paymentStatus,
              ])
            )
          }
          className="inline-flex items-center gap-1.5 rounded-lg border border-[#075B37]/25 bg-[#FFFDF5] px-3.5 py-2 text-xs font-semibold text-[#075B37] hover:bg-[#F5F0E3] disabled:opacity-45 cursor-pointer"
        >
          <Download className="w-3.5 h-3.5" />
          Export Fee Records CSV
        </button>
      </div>

      {tab === 'payments' && (
        <div className="space-y-6">
          <form onSubmit={handleRecordPayment} className="rounded-2xl border border-[#075B37]/15 bg-[#FFFDF5] p-6 space-y-4">
            <h3 className="font-serif text-xl font-bold text-[#075B37]">Record Official Payment</h3>
            <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
              <div className="sm:col-span-2">
                <label className="block font-semibold mb-1">Student *</label>
                <select
                  required
                  value={payStudentId}
                  onChange={(e) => setPayStudentId(e.target.value)}
                  className="w-full rounded-lg border border-[#075B37]/25 bg-white px-3 py-2 text-sm"
                >
                  <option value="">Select student...</option>
                  {students.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.reg_number} — {s.full_name} ({s.class_name})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-semibold mb-1">Session</label>
                <select
                  value={paySession}
                  onChange={(e) => setPaySession(e.target.value)}
                  className="w-full rounded-lg border border-[#075B37]/25 bg-white px-3 py-2 text-sm"
                >
                  {sessions.map((s) => (
                    <option key={s.id} value={s.name}>{s.name}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-semibold mb-1">Term</label>
                <select
                  value={payTerm}
                  onChange={(e) => setPayTerm(e.target.value)}
                  className="w-full rounded-lg border border-[#075B37]/25 bg-white px-3 py-2 text-sm"
                >
                  <option value="First Term">First Term</option>
                  <option value="Second Term">Second Term</option>
                  <option value="Third Term">Third Term</option>
                  <option value="Full Session">Full Session</option>
                </select>
              </div>
              <div>
                <label className="block font-semibold mb-1">Amount (₦) *</label>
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
                <label className="block font-semibold mb-1">Receipt Number *</label>
                <input
                  type="text"
                  required
                  value={payReceipt}
                  onChange={(e) => setPayReceipt(e.target.value)}
                  placeholder="e.g. RCPT-2026-001"
                  className="w-full rounded-lg border border-[#075B37]/25 bg-white px-3 py-2 text-sm font-mono"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">Payment Date</label>
                <input
                  type="date"
                  required
                  value={payDate}
                  onChange={(e) => setPayDate(e.target.value)}
                  className="w-full rounded-lg border border-[#075B37]/25 bg-white px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">Method</label>
                <select
                  value={payMethod}
                  onChange={(e) => setPayMethod(e.target.value)}
                  className="w-full rounded-lg border border-[#075B37]/25 bg-white px-3 py-2 text-sm"
                >
                  <option value="Bank Deposit">Bank Deposit</option>
                  <option value="Bank Transfer">Bank Transfer</option>
                  <option value="Cash">Cash</option>
                  <option value="POS">POS</option>
                </select>
              </div>
              <div className="sm:col-span-2">
                <label className="block font-semibold mb-1">Upload Payment Evidence (Optional)</label>
                <input
                  type="file"
                  accept=".pdf,.jpg,.jpeg,.png"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (!f) return;
                    const r = new FileReader();
                    r.onload = () => setPayFile({ fileName: f.name, mimeType: f.type, dataBase64: String(r.result || '') });
                    r.readAsDataURL(f);
                  }}
                  className="w-full rounded-lg border border-[#075B37]/25 bg-white px-3 py-1.5 text-xs"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block font-semibold mb-1">Remarks</label>
                <input
                  type="text"
                  value={payRemarks}
                  onChange={(e) => setPayRemarks(e.target.value)}
                  className="w-full rounded-lg border border-[#075B37]/25 bg-white px-3 py-2 text-sm"
                />
              </div>
            </div>
            <button type="submit" className="inline-flex items-center gap-2 rounded-lg bg-[#075B37] px-5 py-2.5 text-xs font-semibold text-[#FFFDF5] hover:bg-[#128653] cursor-pointer">
              <Plus className="w-4 h-4 text-[#C9A646]" />
              Record &amp; Approve Payment
            </button>
          </form>

          {/* Payment Submissions & History */}
          <div className="rounded-2xl border border-[#075B37]/15 bg-[#FFFDF5] overflow-hidden">
            <div className="px-6 py-4 border-b border-[#075B37]/12">
              <h3 className="font-serif text-xl font-bold text-[#075B37]">Payment History &amp; Verification Queue</h3>
            </div>
            {payments.length === 0 ? (
              <div className="p-8 text-center text-sm text-[#183528]/65">No payments recorded yet.</div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs sm:text-sm">
                  <thead className="bg-[#075B37] text-[#FFFDF5] text-xs">
                    <tr>
                      <th className="px-4 py-3 font-semibold">Student</th>
                      <th className="px-4 py-3 font-semibold">Receipt #</th>
                      <th className="px-4 py-3 font-semibold">Date / Term</th>
                      <th className="px-4 py-3 font-semibold text-right">Amount</th>
                      <th className="px-4 py-3 font-semibold">Evidence</th>
                      <th className="px-4 py-3 font-semibold">Status</th>
                      <th className="px-4 py-3 font-semibold text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#075B37]/10">
                    {payments.map((p) => (
                      <tr key={p.id}>
                        <td className="px-4 py-3">
                          <span className="font-semibold block">{p.full_name}</span>
                          <span className="font-mono text-xs text-[#128653]">{p.reg_number}</span>
                        </td>
                        <td className="px-4 py-3 font-mono font-semibold">{p.receipt_number}</td>
                        <td className="px-4 py-3 text-xs tabular-nums">
                          {p.payment_date} · {p.term}
                        </td>
                        <td className="px-4 py-3 text-right font-mono font-bold tabular-nums">
                          ₦{Number(p.amount).toLocaleString()}
                        </td>
                        <td className="px-4 py-3">
                          {p.evidence_doc_id ? (
                            <DocumentActions
                              docId={p.evidence_doc_id}
                              title={`Payment Evidence ${p.receipt_number}`}
                              mimeType="application/pdf"
                              fileName={`evidence_${p.receipt_number}`}
                            />
                          ) : (
                            <span className="text-xs text-[#183528]/50">—</span>
                          )}
                        </td>
                        <td className="px-4 py-3">
                          <span
                            className={`inline-block rounded-md px-2 py-0.5 text-xs font-semibold ${
                              p.status === 'APPROVED'
                                ? 'bg-[#128653]/12 text-[#075B37]'
                                : p.status === 'REJECTED'
                                  ? 'bg-red-100 text-red-800'
                                  : 'bg-[#C9A646]/20 text-[#7A5B0C]'
                            }`}
                          >
                            {p.status.replace(/_/g, ' ')}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            {p.status === 'PENDING_VERIFICATION' && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => handleVerify(p.id, 'APPROVED')}
                                  className="p-1.5 rounded-lg border border-[#128653]/30 text-[#128653] hover:bg-[#128653]/10 cursor-pointer"
                                  title="Approve Payment"
                                >
                                  <Check className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleVerify(p.id, 'REJECTED')}
                                  className="p-1.5 rounded-lg border border-red-200 text-red-700 hover:bg-red-50 cursor-pointer"
                                  title="Reject Payment"
                                >
                                  <X className="w-3.5 h-3.5" />
                                </button>
                              </>
                            )}
                            <button
                              type="button"
                              onClick={() =>
                                downloadPaymentReceiptPDF({
                                  studentName: p.full_name || 'Student',
                                  regNumber: p.reg_number || '',
                                  className: p.class_name || '',
                                  payment: p,
                                })
                              }
                              className="p-1.5 rounded-lg border border-[#075B37]/20 text-[#075B37] hover:bg-[#F5F0E3] cursor-pointer"
                              title="Print PDF Receipt"
                            >
                              <Printer className="w-3.5 h-3.5" />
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
      )}

      {tab === 'ledger' && (
        <div className="rounded-2xl border border-[#075B37]/15 bg-[#FFFDF5] overflow-hidden">
          {ledger.length === 0 ? (
            <div className="p-8 text-center text-sm text-[#183528]/65">No students registered yet.</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs sm:text-sm">
                <thead className="bg-[#075B37] text-[#FFFDF5] text-xs">
                  <tr>
                    <th className="px-4 py-3 font-semibold">Student</th>
                    <th className="px-4 py-3 font-semibold">Class / Session</th>
                    <th className="px-4 py-3 font-semibold text-right">Total Fees</th>
                    <th className="px-4 py-3 font-semibold text-right">Paid</th>
                    <th className="px-4 py-3 font-semibold text-right">Outstanding</th>
                    <th className="px-4 py-3 font-semibold">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#075B37]/10">
                  {ledger.map((l) => (
                    <tr key={l.studentId}>
                      <td className="px-4 py-3">
                        <span className="font-semibold block">{l.fullName}</span>
                        <span className="font-mono text-xs text-[#128653]">{l.regNumber}</span>
                      </td>
                      <td className="px-4 py-3 text-xs">{l.className} · {l.academicSession}</td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums">₦{l.totalFees.toLocaleString()}</td>
                      <td className="px-4 py-3 text-right font-mono font-semibold text-[#128653] tabular-nums">
                        ₦{l.amountPaid.toLocaleString()}
                      </td>
                      <td className="px-4 py-3 text-right font-mono font-bold tabular-nums">
                        ₦{l.outstandingBalance.toLocaleString()}
                      </td>
                      <td className="px-4 py-3">
                        <span className="inline-block rounded-md bg-[#F5F0E3] px-2.5 py-0.5 text-xs font-semibold text-[#075B37]">
                          {l.paymentStatus}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {tab === 'structures' && (
        <div className="grid lg:grid-cols-2 gap-6">
          <form onSubmit={handleSetStructure} className="rounded-2xl border border-[#075B37]/15 bg-[#FFFDF5] p-6 space-y-4">
            <h3 className="font-serif text-xl font-bold text-[#075B37]">Set Class School Fees</h3>
            <div className="grid sm:grid-cols-2 gap-3 text-xs">
              <div>
                <label className="block font-semibold mb-1">Class</label>
                <select value={feeClass} onChange={(e) => setFeeClass(e.target.value)} className="w-full rounded-lg border border-[#075B37]/25 bg-white px-3 py-2 text-sm">
                  {classes.map((c) => (
                    <option key={c.id} value={c.name}>{c.name}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-semibold mb-1">Session</label>
                <select value={feeSession} onChange={(e) => setFeeSession(e.target.value)} className="w-full rounded-lg border border-[#075B37]/25 bg-white px-3 py-2 text-sm">
                  {sessions.map((s) => (
                    <option key={s.id} value={s.name}>{s.name}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-semibold mb-1">Term</label>
                <select value={feeTerm} onChange={(e) => setFeeTerm(e.target.value)} className="w-full rounded-lg border border-[#075B37]/25 bg-white px-3 py-2 text-sm">
                  <option value="First Term">First Term</option>
                  <option value="Second Term">Second Term</option>
                  <option value="Third Term">Third Term</option>
                  <option value="Full Session">Full Session</option>
                </select>
              </div>
              <div>
                <label className="block font-semibold mb-1">Amount (₦)</label>
                <input
                  type="number"
                  min="0"
                  required
                  value={feeAmount}
                  onChange={(e) => setFeeAmount(e.target.value)}
                  className="w-full rounded-lg border border-[#075B37]/25 bg-white px-3 py-2 text-sm font-mono"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block font-semibold mb-1">Description</label>
                <input
                  type="text"
                  value={feeDesc}
                  onChange={(e) => setFeeDesc(e.target.value)}
                  className="w-full rounded-lg border border-[#075B37]/25 bg-white px-3 py-2 text-sm"
                />
              </div>
            </div>
            <button type="submit" className="rounded-lg bg-[#075B37] px-5 py-2.5 text-xs font-semibold text-[#FFFDF5] cursor-pointer">
              Save Fee Structure
            </button>
          </form>

          <div className="rounded-2xl border border-[#075B37]/15 bg-[#FFFDF5] p-6">
            <h3 className="font-serif text-xl font-bold text-[#075B37] mb-3">Configured Fee Schedule</h3>
            {structures.length === 0 ? (
              <p className="text-sm text-[#183528]/65">No fee schedules configured yet.</p>
            ) : (
              <div className="divide-y divide-[#075B37]/10 text-sm">
                {structures.map((st) => (
                  <div key={st.id} className="py-3 flex items-center justify-between">
                    <div>
                      <p className="font-semibold text-[#183528]">{st.class_name}</p>
                      <p className="text-xs text-[#183528]/65">{st.academic_session} · {st.term} · {st.description}</p>
                    </div>
                    <span className="font-mono font-bold text-[#075B37] tabular-nums">
                      ₦{Number(st.total_amount).toLocaleString()}
                    </span>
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
