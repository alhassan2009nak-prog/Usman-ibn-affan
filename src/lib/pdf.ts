import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import type { StudentProfile, StudentResult, PaymentRecord } from './api';

export function downloadStudentReportCardPDF(params: {
  student: StudentProfile;
  results: StudentResult[];
  academicSession: string;
  term: string;
}) {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const { student, results, academicSession, term } = params;

  // Institutional Header
  doc.setFillColor(7, 91, 55);
  doc.rect(0, 0, 210, 34, 'F');
  doc.setDrawColor(201, 166, 70);
  doc.setLineWidth(0.8);
  doc.line(0, 34, 210, 34);

  doc.setTextColor(255, 253, 245);
  doc.setFont('times', 'bold');
  doc.setFontSize(17);
  doc.text('USMAN IBN AFFAN – ALWASIYYA', 105, 14, { align: 'center' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(201, 166, 70);
  doc.text('KNOWLEDGE • CHARACTER • EXCELLENCE', 105, 20, { align: 'center' });

  doc.setTextColor(255, 253, 245);
  doc.setFontSize(11);
  doc.text('OFFICIAL ACADEMIC REPORT CARD', 105, 28, { align: 'center' });

  // Student Metadata Block
  doc.setTextColor(24, 53, 40);
  doc.setFontSize(10);
  doc.setFont('helvetica', 'bold');
  doc.text('Student Name:', 14, 44);
  doc.setFont('helvetica', 'normal');
  doc.text(student.full_name, 46, 44);

  doc.setFont('helvetica', 'bold');
  doc.text('Reg. Number:', 14, 50);
  doc.setFont('helvetica', 'normal');
  doc.text(student.reg_number, 46, 50);

  doc.setFont('helvetica', 'bold');
  doc.text('Class / Section:', 14, 56);
  doc.setFont('helvetica', 'normal');
  doc.text(`${student.class_name} (${student.academic_section})`, 46, 56);

  doc.setFont('helvetica', 'bold');
  doc.text('Academic Session:', 120, 44);
  doc.setFont('helvetica', 'normal');
  doc.text(academicSession || student.academic_session, 158, 44);

  doc.setFont('helvetica', 'bold');
  doc.text('Term:', 120, 50);
  doc.setFont('helvetica', 'normal');
  doc.text(term || 'All Terms', 158, 50);

  doc.setFont('helvetica', 'bold');
  doc.text('Admission Status:', 120, 56);
  doc.setFont('helvetica', 'normal');
  doc.text(student.admission_status, 158, 56);

  const tableRows = results.map((r, idx) => [
    String(idx + 1),
    r.subject_name,
    String(r.first_ca),
    String(r.second_ca),
    String(r.exam_score),
    String(r.total_score),
    r.grade,
    r.teacher_remark,
  ]);

  autoTable(doc, {
    startY: 64,
    head: [['#', 'Subject', '1st CA', '2nd CA', 'Exam', 'Total', 'Grade', 'Teacher Remark']],
    body: tableRows,
    headStyles: {
      fillColor: [7, 91, 55],
      textColor: [255, 253, 245],
      fontSize: 9,
      fontStyle: 'bold',
    },
    bodyStyles: {
      textColor: [24, 53, 40],
      fontSize: 9,
    },
    alternateRowStyles: {
      fillColor: [245, 240, 227],
    },
    columnStyles: {
      0: { cellWidth: 10, halign: 'center' },
      2: { halign: 'right', cellWidth: 16 },
      3: { halign: 'right', cellWidth: 16 },
      4: { halign: 'right', cellWidth: 16 },
      5: { halign: 'right', cellWidth: 16, fontStyle: 'bold' },
      6: { halign: 'center', cellWidth: 16, fontStyle: 'bold' },
    },
  });

  const avg =
    results.length > 0
      ? (results.reduce((acc, r) => acc + Number(r.total_score || 0), 0) / results.length).toFixed(2)
      : '0.00';
  const finalY = ((doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY || 140) + 12;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.text(`Cumulative Average: ${avg}%  |  Subjects Evaluated: ${results.length}`, 14, finalY);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(90, 110, 100);
  doc.text(
    `Generated officially via Usman Ibn Affan – Alwasiyya Student Portal on ${new Date().toLocaleDateString()}`,
    14,
    finalY + 8
  );

  doc.save(`${student.reg_number.replace(/\//g, '_')}_Report_Card.pdf`);
}

export function downloadPaymentReceiptPDF(params: {
  studentName: string;
  regNumber: string;
  className: string;
  payment: PaymentRecord;
}) {
  const { studentName, regNumber, className, payment } = params;
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a5' });

  doc.setFillColor(7, 91, 55);
  doc.rect(0, 0, 148, 28, 'F');
  doc.setTextColor(255, 253, 245);
  doc.setFont('times', 'bold');
  doc.setFontSize(14);
  doc.text('USMAN IBN AFFAN – ALWASIYYA', 74, 12, { align: 'center' });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(201, 166, 70);
  doc.text('OFFICIAL SCHOOL FEES PAYMENT RECEIPT', 74, 20, { align: 'center' });

  autoTable(doc, {
    startY: 36,
    body: [
      ['Receipt Number', payment.receipt_number],
      ['Student Name', studentName],
      ['Registration Number', regNumber],
      ['Class', className],
      ['Academic Session / Term', `${payment.academic_session} · ${payment.term}`],
      ['Amount Paid', `NGN ${Number(payment.amount).toLocaleString()}`],
      ['Payment Date', payment.payment_date],
      ['Payment Method', payment.payment_method],
      ['Verification Status', payment.status.replace(/_/g, ' ')],
      ['Verified By', payment.verified_by || 'Pending Finance Verification'],
      ['Remarks', payment.remarks || '—'],
    ],
    theme: 'grid',
    styles: { fontSize: 9, textColor: [24, 53, 40] },
    columnStyles: { 0: { fontStyle: 'bold', fillColor: [245, 240, 227], cellWidth: 52 } },
  });

  doc.save(`Receipt_${payment.receipt_number.replace(/[^a-zA-Z0-9_-]/g, '_')}.pdf`);
}

export function downloadStudentRosterPDF(students: StudentProfile[]) {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  doc.setFillColor(7, 91, 55);
  doc.rect(0, 0, 297, 24, 'F');
  doc.setTextColor(255, 253, 245);
  doc.setFont('times', 'bold');
  doc.setFontSize(15);
  doc.text('USMAN IBN AFFAN – ALWASIYYA · STUDENT DIRECTORY', 14, 15);

  autoTable(doc, {
    startY: 30,
    head: [['Reg Number', 'Full Name', 'Gender', 'Class', 'Section', 'Session', 'Status', 'Parent Contact']],
    body: students.map((s) => [
      s.reg_number,
      s.full_name,
      s.gender,
      s.class_name,
      s.academic_section,
      s.academic_session,
      s.admission_status,
      s.parent_phone || '—',
    ]),
    headStyles: { fillColor: [7, 91, 55], textColor: [255, 253, 245], fontSize: 8.5 },
    bodyStyles: { fontSize: 8.5, textColor: [24, 53, 40] },
    alternateRowStyles: { fillColor: [245, 240, 227] },
  });

  doc.save('Alwasiyya_Student_Directory.pdf');
}

export function exportCsvFile(filename: string, headers: string[], rows: Array<Array<string | number>>) {
  const escape = (val: string | number) => `"${String(val ?? '').replace(/"/g, '""')}"`;
  const csv = [headers.map(escape).join(','), ...rows.map((r) => r.map(escape).join(','))].join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}
