import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { createServer as createViteServer } from 'vite';
import {
  computeGradeAndRemark,
  db,
  hashPassword,
  initDatabase,
  verifyPassword,
  writeAuditLog,
} from './server/db.ts';
import {
  requireAdminAuth,
  requireAuth,
  requireStudentAuth,
  signSessionToken,
  type AdminRole,
  type AuthenticatedRequest,
} from './server/auth.ts';
import {
  deleteStoredFileIfExists,
  resolveSafeUploadPath,
  saveUploadedBase64File,
} from './server/files.ts';

initDatabase();

const app = express();
app.use(express.json({ limit: '10mb' }));

const CLEARANCE_CATEGORIES = [
  'School Fees Clearance',
  'Library Clearance',
  'Academic Clearance',
  'Administration Clearance',
  'Final Clearance',
] as const;

function ensureClearanceRowsForStudent(studentId: number, academicSession: string): void {
  const stmt = db.prepare(`
    INSERT OR IGNORE INTO clearances (student_id, academic_session, category, status)
    VALUES (?, ?, ?, 'Pending')
  `);
  for (const cat of CLEARANCE_CATEGORIES) {
    stmt.run(studentId, academicSession, cat);
  }
}

function getClientIp(req: Request): string {
  const fwd = req.headers['x-forwarded-for'];
  if (typeof fwd === 'string' && fwd.length > 0) {
    return fwd.split(',')[0].trim();
  }
  return req.socket.remoteAddress || '';
}

function computeStudentFeeSummary(studentId: number, className: string, academicSession: string) {
  const feeRows = db
    .prepare('SELECT id, term, total_amount, description FROM school_fees WHERE class_name = ? AND academic_session = ?')
    .all(className, academicSession) as Array<{
    id: number;
    term: string;
    total_amount: number;
    description: string;
  }>;

  const totalFees = feeRows.reduce((sum, row) => sum + Number(row.total_amount || 0), 0);

  const payments = db
    .prepare(
      `SELECT id, academic_session, term, amount, payment_date, receipt_number, payment_method, evidence_doc_id, status, submitted_by_type, verified_by, verified_at, remarks, created_at
       FROM payments WHERE student_id = ? AND academic_session = ? ORDER BY id DESC`
    )
    .all(studentId, academicSession) as Array<{
    id: number;
    academic_session: string;
    term: string;
    amount: number;
    payment_date: string;
    receipt_number: string;
    payment_method: string;
    evidence_doc_id: number | null;
    status: 'PENDING_VERIFICATION' | 'APPROVED' | 'REJECTED';
    submitted_by_type: string;
    verified_by: string | null;
    verified_at: string | null;
    remarks: string;
    created_at: string;
  }>;

  const amountPaid = payments
    .filter((p) => p.status === 'APPROVED')
    .reduce((sum, p) => sum + Number(p.amount || 0), 0);
  const pendingCount = payments.filter((p) => p.status === 'PENDING_VERIFICATION').length;
  const outstandingBalance = Math.max(0, totalFees - amountPaid);

  let paymentStatus: 'PAID' | 'PARTIALLY PAID' | 'UNPAID' | 'PENDING VERIFICATION' = 'UNPAID';
  if (totalFees > 0 && amountPaid >= totalFees) {
    paymentStatus = 'PAID';
  } else if (pendingCount > 0 && amountPaid === 0) {
    paymentStatus = 'PENDING VERIFICATION';
  } else if (amountPaid > 0 && amountPaid < totalFees) {
    paymentStatus = pendingCount > 0 ? 'PENDING VERIFICATION' : 'PARTIALLY PAID';
  } else if (totalFees === 0 && payments.some((p) => p.status === 'APPROVED')) {
    paymentStatus = 'PAID';
  } else if (pendingCount > 0) {
    paymentStatus = 'PENDING VERIFICATION';
  }

  const feeClearance = db
    .prepare(
      `SELECT status, approved_by, approved_at, remarks FROM clearances
       WHERE student_id = ? AND academic_session = ? AND category = 'School Fees Clearance'`
    )
    .get(studentId, academicSession) as
    | { status: string; approved_by: string; approved_at: string | null; remarks: string }
    | undefined;

  return {
    academicSession,
    totalFees,
    amountPaid,
    outstandingBalance,
    paymentStatus,
    feeClearanceStatus: feeClearance?.status || 'Pending',
    feeStructures: feeRows,
    payments,
  };
}

// ==========================================
// PUBLIC ROUTES
// ==========================================
app.get('/api/health', (_req, res) => {
  res.json({ ok: true, timestamp: new Date().toISOString() });
});

app.get('/api/public/info', (_req, res) => {
  const currentSession = db
    .prepare('SELECT name FROM academic_sessions WHERE is_current = 1 LIMIT 1')
    .get() as { name: string } | undefined;
  const announcements = db
    .prepare(
      `SELECT id, title, category, content, author_name, created_at
       FROM announcements
       WHERE is_published = 1 AND target_audience = 'ALL'
       ORDER BY id DESC LIMIT 6`
    )
    .all();

  res.json({
    schoolName: 'Usman Ibn Affan – Alwasiyya',
    portalTitle: 'Usman Ibn Affan – Alwasiyya Student Portal',
    tagline: 'Knowledge, Character and Excellence',
    currentSession: currentSession?.name || '2026/2027',
    contact: {
      address: 'Alwasiyya Academic Complex, Sabon Gari Crescent, Kano State',
      email: 'admissions@alwasiyyaportal.edu.ng',
      phone: '+234 (0) 803 450 2890',
      officeHours: 'Monday – Friday · 7:30 AM – 3:30 PM',
    },
    announcements,
  });
});

// ==========================================
// AUTHENTICATION ROUTES
// ==========================================
app.post('/api/student/login', (req, res) => {
  const regNumber = String(req.body?.regNumber ?? '').trim().toUpperCase();
  const password = String(req.body?.password ?? '');
  const ip = getClientIp(req);
  const ua = String(req.headers['user-agent'] || '').slice(0, 200);

  if (!regNumber || !password) {
    res.status(400).json({ error: 'Registration number and password are required.' });
    return;
  }

  const student = db
    .prepare('SELECT * FROM students WHERE UPPER(reg_number) = ?')
    .get(regNumber) as Record<string, unknown> | undefined;

  if (!student || !verifyPassword(password, String(student.password_hash))) {
    db.prepare('INSERT INTO login_history (actor_type, actor_username, success, ip_address, user_agent) VALUES (?, ?, 0, ?, ?)').run(
      'STUDENT',
      regNumber,
      ip,
      ua
    );
    res.status(401).json({ error: 'Invalid registration number or password.' });
    return;
  }

  if (student.admission_status === 'SUSPENDED') {
    db.prepare('INSERT INTO login_history (actor_type, actor_username, success, ip_address, user_agent) VALUES (?, ?, 0, ?, ?)').run(
      'STUDENT',
      regNumber,
      ip,
      ua
    );
    res.status(403).json({ error: 'Your student account has been suspended. Please contact school administration.' });
    return;
  }

  db.prepare('INSERT INTO login_history (actor_type, actor_username, success, ip_address, user_agent) VALUES (?, ?, 1, ?, ?)').run(
    'STUDENT',
    regNumber,
    ip,
    ua
  );

  const token = signSessionToken({
    sub: Number(student.id),
    type: 'STUDENT',
  });

  writeAuditLog({
    actorType: 'STUDENT',
    actorId: Number(student.id),
    actorName: String(student.full_name),
    action: 'STUDENT_LOGIN',
    targetType: 'student',
    targetId: Number(student.id),
    ipAddress: ip,
  });

  res.json({
    token,
    mustChangePassword: Number(student.must_change_password) === 1,
    student: {
      id: student.id,
      regNumber: student.reg_number,
      fullName: student.full_name,
      className: student.class_name,
      academicSection: student.academic_section,
      academicSession: student.academic_session,
      yearOfEntrance: student.year_of_entrance,
      admissionStatus: student.admission_status,
      photoDocId: student.photo_doc_id,
    },
  });
});

app.post('/api/student/forgot-password', (req, res) => {
  const regNumber = String(req.body?.regNumber ?? '').trim().toUpperCase();
  const ip = getClientIp(req);
  if (!regNumber) {
    res.status(400).json({ error: 'Please enter your registration number.' });
    return;
  }

  const student = db
    .prepare('SELECT id, full_name, reg_number FROM students WHERE UPPER(reg_number) = ?')
    .get(regNumber) as { id: number; full_name: string; reg_number: string } | undefined;

  if (student) {
    db.prepare(`UPDATE students SET reset_requested = 1, reset_requested_at = datetime('now') WHERE id = ?`).run(student.id);
    writeAuditLog({
      actorType: 'STUDENT',
      actorId: student.id,
      actorName: student.full_name,
      action: 'PASSWORD_RESET_REQUESTED',
      targetType: 'student',
      targetId: student.id,
      details: `Reset requested for ${student.reg_number}`,
      ipAddress: ip,
    });
  }

  res.json({
    message:
      'If your registration number is registered in our system, a password reset request has been forwarded to the school administration office.',
  });
});

function isPasswordInUseByOtherAdmin(candidatePassword: string, excludeAdminId?: number): boolean {
  const rows = (
    excludeAdminId
      ? db.prepare('SELECT id, password_hash FROM administrators WHERE id != ?').all(excludeAdminId)
      : db.prepare('SELECT id, password_hash FROM administrators').all()
  ) as Array<{ id: number; password_hash: string }>;
  return rows.some((row) => verifyPassword(candidatePassword, row.password_hash));
}

app.post('/api/admin/login', (req, res) => {
  const password = String(req.body?.password ?? '');
  const ip = getClientIp(req);
  const ua = String(req.headers['user-agent'] || '').slice(0, 200);

  if (!password) {
    res.status(400).json({ error: 'Administrator password is required.' });
    return;
  }

  type AdminRow = {
    id: number;
    username: string;
    full_name: string;
    email: string;
    role: AdminRole;
    password_hash: string;
    must_change_password: number;
    is_active: number;
  };

  const admins = db.prepare('SELECT * FROM administrators ORDER BY id ASC').all() as AdminRow[];
  const activeMatch = admins.find((row) => row.is_active === 1 && verifyPassword(password, row.password_hash));
  const inactiveMatch = !activeMatch
    ? admins.find((row) => row.is_active !== 1 && verifyPassword(password, row.password_hash))
    : undefined;

  if (!activeMatch && inactiveMatch) {
    db.prepare('INSERT INTO login_history (actor_type, actor_username, success, ip_address, user_agent) VALUES (?, ?, 0, ?, ?)').run(
      'ADMIN',
      inactiveMatch.username,
      ip,
      ua
    );
    res.status(403).json({ error: 'This administrator account has been deactivated.' });
    return;
  }

  if (!activeMatch) {
    db.prepare('INSERT INTO login_history (actor_type, actor_username, success, ip_address, user_agent) VALUES (?, ?, 0, ?, ?)').run(
      'ADMIN',
      'admin-password-only',
      ip,
      ua
    );
    res.status(401).json({ error: 'Invalid administrator password.' });
    return;
  }

  const admin = activeMatch;

  db.prepare('INSERT INTO login_history (actor_type, actor_username, success, ip_address, user_agent) VALUES (?, ?, 1, ?, ?)').run(
    'ADMIN',
    admin.username,
    ip,
    ua
  );

  const setupOnly = admin.must_change_password === 1;
  const token = signSessionToken({
    sub: admin.id,
    type: 'ADMIN',
    role: admin.role,
    setupOnly,
  });

  writeAuditLog({
    actorType: 'ADMIN',
    actorId: admin.id,
    actorName: admin.full_name,
    action: setupOnly ? 'ADMIN_INITIAL_LOGIN' : 'ADMIN_LOGIN',
    targetType: 'administrator',
    targetId: admin.id,
    ipAddress: ip,
  });

  res.json({
    token,
    mustChangePassword: setupOnly,
    admin: {
      id: admin.id,
      username: admin.username,
      fullName: admin.full_name,
      email: admin.email,
      role: admin.role,
    },
  });
});

app.post('/api/admin/force-change-password', requireAdminAuth(undefined, true), (req: AuthenticatedRequest, res) => {
  const newPassword = String(req.body?.newPassword ?? '');
  const currentPassword = String(req.body?.currentPassword ?? '');
  const ip = getClientIp(req);

  if (newPassword.length < 8) {
    res.status(400).json({ error: 'New administrator key/password must be at least 8 characters long.' });
    return;
  }

  const admin = db
    .prepare('SELECT id, username, full_name, email, role, password_hash FROM administrators WHERE id = ?')
    .get(req.auth!.id) as {
    id: number;
    username: string;
    full_name: string;
    email: string;
    role: AdminRole;
    password_hash: string;
  };

  if (currentPassword && !verifyPassword(currentPassword, admin.password_hash)) {
    res.status(400).json({ error: 'Current password is incorrect.' });
    return;
  }

  if (verifyPassword(newPassword, admin.password_hash)) {
    res.status(400).json({ error: 'New key/password must be different from the initial setup password.' });
    return;
  }

  if (isPasswordInUseByOtherAdmin(newPassword, admin.id)) {
    res.status(409).json({ error: 'That administrator password is already assigned to another account. Choose a unique password.' });
    return;
  }

  const nextHash = hashPassword(newPassword);
  db.prepare(
    `UPDATE administrators SET password_hash = ?, must_change_password = 0, updated_at = datetime('now') WHERE id = ?`
  ).run(nextHash, admin.id);

  const freshToken = signSessionToken({
    sub: admin.id,
    type: 'ADMIN',
    role: admin.role,
    setupOnly: false,
  });

  writeAuditLog({
    actorType: 'ADMIN',
    actorId: admin.id,
    actorName: admin.full_name,
    action: 'ADMIN_PASSWORD_CHANGED_INITIAL',
    targetType: 'administrator',
    targetId: admin.id,
    ipAddress: ip,
  });

  res.json({
    token: freshToken,
    mustChangePassword: false,
    admin: {
      id: admin.id,
      username: admin.username,
      fullName: admin.full_name,
      email: admin.email,
      role: admin.role,
    },
  });
});

// ==========================================
// PROTECTED FILE STREAMING
// ==========================================
app.get('/api/files/:docId', requireAuth, (req: AuthenticatedRequest, res) => {
  const docId = Number(req.params.docId);
  if (!Number.isInteger(docId) || docId <= 0) {
    res.status(400).json({ error: 'Invalid document ID' });
    return;
  }

  const doc = db.prepare('SELECT * FROM documents WHERE id = ?').get(docId) as
    | {
        id: number;
        student_id: number | null;
        doc_type: string;
        file_name: string;
        mime_type: string;
        storage_path: string;
      }
    | undefined;

  if (!doc) {
    res.status(404).json({ error: 'Document not found' });
    return;
  }

  if (req.auth!.type === 'ADMIN' && req.auth!.setupOnly) {
    res.status(403).json({ error: 'Complete initial password setup first' });
    return;
  }

  if (req.auth!.type === 'STUDENT') {
    const isOwnDoc = doc.student_id === req.auth!.id;
    const isPublicSchoolDoc = doc.student_id === null && doc.doc_type === 'School Document';
    if (!isOwnDoc && !isPublicSchoolDoc) {
      res.status(403).json({ error: 'You are not authorized to access this file.' });
      return;
    }
  }

  try {
    const resolved = resolveSafeUploadPath(doc.storage_path);
    if (!fs.existsSync(resolved)) {
      res.status(404).json({ error: 'File no longer exists on server storage.' });
      return;
    }
    res.setHeader('Content-Type', doc.mime_type);
    res.setHeader('Content-Disposition', `inline; filename="${doc.file_name.replace(/"/g, '')}"`);
    res.sendFile(resolved);
  } catch {
    res.status(403).json({ error: 'Access denied' });
  }
});

// ==========================================
// STUDENT PORTAL ROUTES (Strictly Isolated to req.auth.id)
// ==========================================
app.get('/api/student/me', requireStudentAuth, (req: AuthenticatedRequest, res) => {
  const student = db
    .prepare(
      `SELECT id, reg_number, full_name, date_of_birth, gender, photo_doc_id, address, parent_name, parent_phone,
              emergency_contact, class_name, academic_section, year_of_entrance, admission_date, academic_session,
              admission_status, must_change_password, created_at
       FROM students WHERE id = ?`
    )
    .get(req.auth!.id) as Record<string, unknown> | undefined;

  if (!student) {
    res.status(404).json({ error: 'Student profile not found' });
    return;
  }

  const sessions = db.prepare('SELECT id, name, is_current FROM academic_sessions ORDER BY name DESC').all();
  res.json({ student, sessions });
});

app.get('/api/student/results', requireStudentAuth, (req: AuthenticatedRequest, res) => {
  const sessionFilter = String(req.query.session || '').trim();
  const termFilter = String(req.query.term || '').trim();

  let sql = `
    SELECT id, academic_session, term, subject_name, first_ca, second_ca, exam_score, total_score, grade, teacher_remark, published_at
    FROM results
    WHERE student_id = ? AND published = 1
  `;
  const params: Array<string | number> = [req.auth!.id];

  if (sessionFilter) {
    sql += ' AND academic_session = ?';
    params.push(sessionFilter);
  }
  if (termFilter) {
    sql += ' AND term = ?';
    params.push(termFilter);
  }
  sql += ' ORDER BY academic_session DESC, term ASC, subject_name ASC';

  const results = db.prepare(sql).all(...params);
  res.json({ results });
});

app.get('/api/student/fees', requireStudentAuth, (req: AuthenticatedRequest, res) => {
  const student = db
    .prepare('SELECT id, class_name, academic_session FROM students WHERE id = ?')
    .get(req.auth!.id) as { id: number; class_name: string; academic_session: string };

  const requestedSession = String(req.query.session || student.academic_session).trim();
  const summary = computeStudentFeeSummary(student.id, student.class_name, requestedSession);
  res.json(summary);
});

app.post('/api/student/payments/submit', requireStudentAuth, (req: AuthenticatedRequest, res) => {
  const student = db
    .prepare('SELECT id, full_name, reg_number, academic_session FROM students WHERE id = ?')
    .get(req.auth!.id) as { id: number; full_name: string; reg_number: string; academic_session: string };

  const amount = Number(req.body?.amount);
  const paymentDate = String(req.body?.paymentDate || new Date().toISOString().slice(0, 10)).trim();
  const receiptNumber = String(req.body?.receiptNumber || '').trim();
  const paymentMethod = String(req.body?.paymentMethod || 'Bank Transfer').trim();
  const academicSession = String(req.body?.academicSession || student.academic_session).trim();
  const term = String(req.body?.term || 'First Term').trim();
  const remarks = String(req.body?.remarks || '').trim().slice(0, 400);

  if (!Number.isFinite(amount) || amount <= 0) {
    res.status(400).json({ error: 'Please enter a valid payment amount greater than zero.' });
    return;
  }
  if (!receiptNumber) {
    res.status(400).json({ error: 'Payment reference or receipt number is required.' });
    return;
  }

  let evidenceDocId: number | null = null;
  if (req.body?.evidenceFile?.dataBase64) {
    try {
      const saved = saveUploadedBase64File({
        dataBase64: String(req.body.evidenceFile.dataBase64),
        mimeType: String(req.body.evidenceFile.mimeType || ''),
        originalName: String(req.body.evidenceFile.fileName || 'payment_evidence'),
      });
      const docRes = db
        .prepare(
          `INSERT INTO documents (student_id, title, doc_type, file_name, mime_type, file_size, storage_path, uploaded_by_role, uploaded_by_id, academic_session, term)
           VALUES (?, ?, 'Payment Receipt', ?, ?, ?, ?, 'STUDENT', ?, ?, ?)`
        )
        .run(
          student.id,
          `Payment Evidence - ${receiptNumber}`,
          saved.sanitizedName,
          saved.normalizedMime,
          saved.fileSize,
          saved.storagePath,
          student.id,
          academicSession,
          term
        );
      evidenceDocId = Number(docRes.lastInsertRowid);
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Invalid payment evidence file' });
      return;
    }
  }

  // NEVER auto-approve student-submitted payments
  const info = db
    .prepare(
      `INSERT INTO payments (student_id, academic_session, term, amount, payment_date, receipt_number, payment_method, evidence_doc_id, status, submitted_by_type, remarks)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'PENDING_VERIFICATION', 'STUDENT', ?)`
    )
    .run(student.id, academicSession, term, amount, paymentDate, receiptNumber, paymentMethod, evidenceDocId, remarks);

  writeAuditLog({
    actorType: 'STUDENT',
    actorId: student.id,
    actorName: student.full_name,
    action: 'PAYMENT_EVIDENCE_SUBMITTED',
    targetType: 'payment',
    targetId: Number(info.lastInsertRowid),
    details: `Submitted payment claim of ${amount} (${receiptNumber}) awaiting admin verification`,
    ipAddress: getClientIp(req),
  });

  res.status(201).json({
    message: 'Payment evidence submitted and marked as PENDING VERIFICATION until confirmed by the Finance Office.',
    paymentId: Number(info.lastInsertRowid),
  });
});

app.get('/api/student/clearance', requireStudentAuth, (req: AuthenticatedRequest, res) => {
  const student = db
    .prepare('SELECT id, academic_session FROM students WHERE id = ?')
    .get(req.auth!.id) as { id: number; academic_session: string };
  const session = String(req.query.session || student.academic_session).trim();
  ensureClearanceRowsForStudent(student.id, session);
  const clearances = db
    .prepare(
      `SELECT id, academic_session, category, status, approved_by, approved_at, remarks, updated_at
       FROM clearances WHERE student_id = ? AND academic_session = ?`
    )
    .all(student.id, session);
  res.json({ academicSession: session, clearances });
});

app.get('/api/student/history', requireStudentAuth, (req: AuthenticatedRequest, res) => {
  const student = db
    .prepare('SELECT id, class_name, academic_session, year_of_entrance, admission_date, academic_section FROM students WHERE id = ?')
    .get(req.auth!.id) as {
    id: number;
    class_name: string;
    academic_session: string;
    year_of_entrance: string;
    admission_date: string;
    academic_section: string;
  };

  const resultTerms = db
    .prepare(
      `SELECT academic_session, term, COUNT(*) as subject_count, ROUND(AVG(total_score), 1) as average_score
       FROM results
       WHERE student_id = ? AND published = 1
       GROUP BY academic_session, term
       ORDER BY academic_session DESC, term ASC`
    )
    .all(student.id);

  const paymentSessions = db
    .prepare(
      `SELECT academic_session, SUM(CASE WHEN status = 'APPROVED' THEN amount ELSE 0 END) as paid_amount, COUNT(*) as payment_count
       FROM payments
       WHERE student_id = ?
       GROUP BY academic_session
       ORDER BY academic_session DESC`
    )
    .all(student.id);

  res.json({ student, resultTerms, paymentSessions });
});

app.get('/api/student/announcements', requireStudentAuth, (_req, res) => {
  const announcements = db
    .prepare(
      `SELECT id, title, category, content, target_audience, author_name, created_at
       FROM announcements
       WHERE is_published = 1 AND target_audience IN ('ALL', 'STUDENTS')
       ORDER BY id DESC LIMIT 50`
    )
    .all();
  res.json({ announcements });
});

app.get('/api/student/documents', requireStudentAuth, (req: AuthenticatedRequest, res) => {
  const docs = db
    .prepare(
      `SELECT id, student_id, title, doc_type, file_name, mime_type, file_size, academic_session, term, created_at
       FROM documents
       WHERE student_id = ? OR (student_id IS NULL AND doc_type = 'School Document')
       ORDER BY id DESC`
    )
    .all(req.auth!.id);
  res.json({ documents: docs });
});

app.post('/api/student/change-password', requireStudentAuth, (req: AuthenticatedRequest, res) => {
  const currentPassword = String(req.body?.currentPassword ?? '');
  const newPassword = String(req.body?.newPassword ?? '');

  if (newPassword.length < 6) {
    res.status(400).json({ error: 'New password must be at least 6 characters.' });
    return;
  }

  const student = db
    .prepare('SELECT id, full_name, password_hash FROM students WHERE id = ?')
    .get(req.auth!.id) as { id: number; full_name: string; password_hash: string };

  if (!verifyPassword(currentPassword, student.password_hash)) {
    res.status(400).json({ error: 'Current password is incorrect.' });
    return;
  }

  db.prepare(`UPDATE students SET password_hash = ?, must_change_password = 0, updated_at = datetime('now') WHERE id = ?`).run(
    hashPassword(newPassword),
    student.id
  );

  writeAuditLog({
    actorType: 'STUDENT',
    actorId: student.id,
    actorName: student.full_name,
    action: 'STUDENT_PASSWORD_CHANGED',
    targetType: 'student',
    targetId: student.id,
    ipAddress: getClientIp(req),
  });

  res.json({ message: 'Password updated successfully.' });
});

// ==========================================
// ADMIN DASHBOARD, META & PROFILE
// ==========================================
app.get('/api/admin/me', requireAdminAuth(), (req: AuthenticatedRequest, res) => {
  const admin = db
    .prepare('SELECT id, username, full_name, email, role, created_at FROM administrators WHERE id = ?')
    .get(req.auth!.id);
  res.json({ admin });
});

app.patch('/api/admin/me', requireAdminAuth(), (req: AuthenticatedRequest, res) => {
  const fullName = String(req.body?.fullName ?? '').trim();
  const email = String(req.body?.email ?? '').trim();
  const requestedUsername = typeof req.body?.username === 'string' ? req.body.username.trim().toLowerCase() : '';
  const currentPassword = String(req.body?.currentPassword ?? '');

  if (!fullName) {
    res.status(400).json({ error: 'Full name is required.' });
    return;
  }

  const existing = db
    .prepare('SELECT id, username, password_hash FROM administrators WHERE id = ?')
    .get(req.auth!.id) as { id: number; username: string; password_hash: string } | undefined;

  if (!existing) {
    res.status(404).json({ error: 'Administrator account not found.' });
    return;
  }

  let nextUsername = existing.username;
  const usernameChanged = Boolean(requestedUsername && requestedUsername !== existing.username.toLowerCase());
  if (usernameChanged) {
    if (!/^[a-z0-9_.-]{3,40}$/.test(requestedUsername)) {
      res.status(400).json({
        error: 'Username must be 3–40 characters and may only contain letters, numbers, dots, underscores, or hyphens.',
      });
      return;
    }
    if (!currentPassword || !verifyPassword(currentPassword, existing.password_hash)) {
      res.status(400).json({ error: 'Current administrator key/password is required to change your username.' });
      return;
    }
    const duplicate = db
      .prepare('SELECT id FROM administrators WHERE LOWER(username) = ? AND id != ?')
      .get(requestedUsername, existing.id) as { id: number } | undefined;
    if (duplicate) {
      res.status(409).json({ error: 'That administrator username is already in use.' });
      return;
    }
    nextUsername = requestedUsername;
  }

  db.prepare(`UPDATE administrators SET username = ?, full_name = ?, email = ?, updated_at = datetime('now') WHERE id = ?`).run(
    nextUsername,
    fullName,
    email,
    req.auth!.id
  );
  writeAuditLog({
    actorType: 'ADMIN',
    actorId: req.auth!.id,
    actorName: fullName,
    action: usernameChanged ? 'ADMIN_USERNAME_AND_PROFILE_UPDATED' : 'ADMIN_PROFILE_UPDATED',
    targetType: 'administrator',
    targetId: req.auth!.id,
    details: usernameChanged ? `Username changed: ${existing.username} -> ${nextUsername}` : '',
    ipAddress: getClientIp(req),
  });
  const updated = db
    .prepare('SELECT id, username, full_name, email, role FROM administrators WHERE id = ?')
    .get(req.auth!.id);
  res.json({ admin: updated });
});

app.post('/api/admin/change-password', requireAdminAuth(), (req: AuthenticatedRequest, res) => {
  const currentPassword = String(req.body?.currentPassword ?? '');
  const newPassword = String(req.body?.newPassword ?? '');
  if (newPassword.length < 8) {
    res.status(400).json({ error: 'New password must be at least 8 characters long.' });
    return;
  }
  const admin = db
    .prepare('SELECT id, full_name, password_hash FROM administrators WHERE id = ?')
    .get(req.auth!.id) as { id: number; full_name: string; password_hash: string };
  if (!verifyPassword(currentPassword, admin.password_hash)) {
    res.status(400).json({ error: 'Current password is incorrect.' });
    return;
  }
  if (isPasswordInUseByOtherAdmin(newPassword, admin.id)) {
    res.status(409).json({ error: 'That administrator password is already assigned to another account. Choose a unique password.' });
    return;
  }
  db.prepare(`UPDATE administrators SET password_hash = ?, updated_at = datetime('now') WHERE id = ?`).run(
    hashPassword(newPassword),
    admin.id
  );
  writeAuditLog({
    actorType: 'ADMIN',
    actorId: admin.id,
    actorName: admin.full_name,
    action: 'ADMIN_PASSWORD_CHANGED',
    targetType: 'administrator',
    targetId: admin.id,
    ipAddress: getClientIp(req),
  });
  res.json({ message: 'Administrator password changed successfully.' });
});

app.get('/api/admin/dashboard', requireAdminAuth(), (_req, res) => {
  const totalStudents = (db.prepare('SELECT COUNT(*) as c FROM students').get() as { c: number }).c;
  const activeStudents = (
    db.prepare(`SELECT COUNT(*) as c FROM students WHERE admission_status = 'ACTIVE'`).get() as { c: number }
  ).c;
  const pendingRegistrations = (
    db.prepare(`SELECT COUNT(*) as c FROM students WHERE admission_status = 'PENDING'`).get() as { c: number }
  ).c;
  const approvedStudents = (
    db.prepare(`SELECT COUNT(*) as c FROM students WHERE admission_status IN ('APPROVED','ACTIVE')`).get() as { c: number }
  ).c;
  const resultsUploaded = (db.prepare('SELECT COUNT(*) as c FROM results').get() as { c: number }).c;
  const pendingClearances = (
    db.prepare(`SELECT COUNT(*) as c FROM clearances WHERE status = 'Pending'`).get() as { c: number }
  ).c;
  const resetRequests = (
    db.prepare(`SELECT COUNT(*) as c FROM students WHERE reset_requested = 1`).get() as { c: number }
  ).c;

  // Calculate paid vs outstanding students dynamically
  const allStudents = db.prepare('SELECT id, class_name, academic_session FROM students').all() as Array<{
    id: number;
    class_name: string;
    academic_session: string;
  }>;
  let paidFeesStudents = 0;
  let outstandingFeesStudents = 0;
  let totalFeesCollected = 0;
  let totalFeesExpected = 0;

  for (const st of allStudents) {
    const summary = computeStudentFeeSummary(st.id, st.class_name, st.academic_session);
    totalFeesCollected += summary.amountPaid;
    totalFeesExpected += summary.totalFees;
    if (summary.paymentStatus === 'PAID') {
      paidFeesStudents += 1;
    } else if (summary.totalFees > 0) {
      outstandingFeesStudents += 1;
    }
  }

  const classDistribution = db
    .prepare(
      `SELECT class_name as name, COUNT(*) as count
       FROM students
       GROUP BY class_name
       ORDER BY count DESC`
    )
    .all();

  const statusDistribution = db
    .prepare(
      `SELECT admission_status as name, COUNT(*) as count
       FROM students
       GROUP BY admission_status`
    )
    .all();

  const recentActivities = db
    .prepare(
      `SELECT id, actor_type, actor_name, action, target_type, target_id, details, created_at
       FROM audit_logs
       ORDER BY id DESC LIMIT 15`
    )
    .all();

  res.json({
    stats: {
      totalStudents,
      activeStudents,
      pendingRegistrations,
      approvedStudents,
      paidFeesStudents,
      outstandingFeesStudents,
      resultsUploaded,
      pendingClearances,
      resetRequests,
      totalFeesCollected,
      totalFeesExpected,
    },
    charts: {
      classDistribution,
      statusDistribution,
    },
    recentActivities,
  });
});

app.get('/api/admin/meta', requireAdminAuth(), (_req, res) => {
  const sessions = db.prepare('SELECT * FROM academic_sessions ORDER BY name DESC').all();
  const classes = db.prepare('SELECT * FROM classes ORDER BY id ASC').all();
  const subjects = db.prepare('SELECT * FROM subjects ORDER BY code ASC, name ASC').all();
  const gradingRules = db.prepare('SELECT * FROM grading_rules ORDER BY min_score DESC').all();
  res.json({ sessions, classes, subjects, gradingRules });
});

app.post('/api/admin/meta/sessions', requireAdminAuth(['ACADEMIC_OFFICER', 'ADMISSION_OFFICER']), (req: AuthenticatedRequest, res) => {
  const name = String(req.body?.name ?? '').trim();
  const isCurrent = req.body?.isCurrent ? 1 : 0;
  if (!name) {
    res.status(400).json({ error: 'Session name is required (e.g. 2026/2027).' });
    return;
  }
  try {
    if (isCurrent === 1) {
      db.prepare('UPDATE academic_sessions SET is_current = 0').run();
    }
    const info = db.prepare('INSERT INTO academic_sessions (name, is_current) VALUES (?, ?)').run(name, isCurrent);
    writeAuditLog({
      actorType: 'ADMIN',
      actorId: req.auth!.id,
      actorName: req.auth!.fullName,
      action: 'SESSION_CREATED',
      targetType: 'academic_session',
      targetId: Number(info.lastInsertRowid),
      details: `Created academic session ${name}`,
      ipAddress: getClientIp(req),
    });
    res.status(201).json({ id: Number(info.lastInsertRowid), name, is_current: isCurrent });
  } catch {
    res.status(409).json({ error: 'Academic session already exists.' });
  }
});

app.patch('/api/admin/meta/sessions/:id/current', requireAdminAuth(['ACADEMIC_OFFICER', 'ADMISSION_OFFICER']), (req: AuthenticatedRequest, res) => {
  const id = Number(req.params.id);
  db.prepare('UPDATE academic_sessions SET is_current = 0').run();
  db.prepare('UPDATE academic_sessions SET is_current = 1 WHERE id = ?').run(id);
  writeAuditLog({
    actorType: 'ADMIN',
    actorId: req.auth!.id,
    actorName: req.auth!.fullName,
    action: 'SESSION_SET_CURRENT',
    targetType: 'academic_session',
    targetId: id,
    ipAddress: getClientIp(req),
  });
  res.json({ ok: true });
});

app.post('/api/admin/meta/classes', requireAdminAuth(['ACADEMIC_OFFICER', 'ADMISSION_OFFICER']), (req: AuthenticatedRequest, res) => {
  const name = String(req.body?.name ?? '').trim();
  const section = String(req.body?.section ?? '').trim();
  const capacity = Number(req.body?.capacity || 35);
  if (!name || !section) {
    res.status(400).json({ error: 'Class name and section are required.' });
    return;
  }
  try {
    const info = db.prepare('INSERT INTO classes (name, section, capacity) VALUES (?, ?, ?)').run(name, section, capacity);
    res.status(201).json({ id: Number(info.lastInsertRowid), name, section, capacity });
  } catch {
    res.status(409).json({ error: 'Class already exists.' });
  }
});

app.post('/api/admin/meta/subjects', requireAdminAuth(['ACADEMIC_OFFICER']), (req: AuthenticatedRequest, res) => {
  const code = String(req.body?.code ?? '').trim().toUpperCase() || 'SUBJ';
  const name = String(req.body?.name ?? '').trim();
  const className = String(req.body?.className ?? 'ALL').trim() || 'ALL';
  if (!name) {
    res.status(400).json({ error: 'Subject name is required.' });
    return;
  }
  try {
    const info = db.prepare('INSERT INTO subjects (code, name, class_name) VALUES (?, ?, ?)').run(code, name, className);
    writeAuditLog({
      actorType: 'ADMIN',
      actorId: req.auth!.id,
      actorName: req.auth!.fullName,
      action: 'SUBJECT_ADDED',
      targetType: 'subject',
      targetId: Number(info.lastInsertRowid),
      details: `${code} - ${name} (${className})`,
      ipAddress: getClientIp(req),
    });
    res.status(201).json({ id: Number(info.lastInsertRowid), code, name, class_name: className });
  } catch {
    res.status(409).json({ error: 'Subject already exists for this class.' });
  }
});

app.put('/api/admin/meta/grading-rules', requireAdminAuth(['ACADEMIC_OFFICER']), (req: AuthenticatedRequest, res) => {
  const rules = req.body?.rules;
  if (!Array.isArray(rules) || rules.length === 0) {
    res.status(400).json({ error: 'Grading rules array is required.' });
    return;
  }
  db.prepare('DELETE FROM grading_rules').run();
  const insert = db.prepare('INSERT INTO grading_rules (min_score, max_score, grade, remark) VALUES (?, ?, ?, ?)');
  for (const r of rules) {
    insert.run(Number(r.min_score), Number(r.max_score), String(r.grade).trim(), String(r.remark).trim());
  }
  writeAuditLog({
    actorType: 'ADMIN',
    actorId: req.auth!.id,
    actorName: req.auth!.fullName,
    action: 'GRADING_RULES_UPDATED',
    targetType: 'grading_rules',
    details: `Updated ${rules.length} grading tiers`,
    ipAddress: getClientIp(req),
  });
  res.json({ rules: db.prepare('SELECT * FROM grading_rules ORDER BY min_score DESC').all() });
});

// ==========================================
// STUDENT REGISTRATION & MANAGEMENT
// ==========================================
app.get('/api/admin/students', requireAdminAuth(), (req, res) => {
  const search = String(req.query.search || '').trim();
  const status = String(req.query.status || '').trim();
  const className = String(req.query.className || '').trim();
  const section = String(req.query.section || '').trim();
  const sort = String(req.query.sort || 'newest').trim();

  let sql = `
    SELECT id, reg_number, full_name, date_of_birth, gender, photo_doc_id, address, parent_name, parent_phone,
           emergency_contact, class_name, academic_section, year_of_entrance, admission_date, academic_session,
           admission_status, reset_requested, reset_requested_at, created_at
    FROM students WHERE 1=1
  `;
  const params: Array<string | number> = [];

  if (search) {
    sql += ' AND (LOWER(full_name) LIKE LOWER(?) OR LOWER(reg_number) LIKE LOWER(?))';
    params.push(`%${search}%`, `%${search}%`);
  }
  if (status && status !== 'ALL') {
    sql += ' AND admission_status = ?';
    params.push(status);
  }
  if (className && className !== 'ALL') {
    sql += ' AND class_name = ?';
    params.push(className);
  }
  if (section && section !== 'ALL') {
    sql += ' AND academic_section = ?';
    params.push(section);
  }

  if (sort === 'name_asc') sql += ' ORDER BY full_name ASC';
  else if (sort === 'reg_asc') sql += ' ORDER BY reg_number ASC';
  else sql += ' ORDER BY id DESC';

  const students = db.prepare(sql).all(...params);
  res.json({ students });
});

app.get('/api/admin/students/:id', requireAdminAuth(), (req, res) => {
  const id = Number(req.params.id);
  const student = db
    .prepare(
      `SELECT id, reg_number, full_name, date_of_birth, gender, photo_doc_id, address, parent_name, parent_phone,
              emergency_contact, class_name, academic_section, year_of_entrance, admission_date, academic_session,
              admission_status, reset_requested, reset_requested_at, created_at, updated_at
       FROM students WHERE id = ?`
    )
    .get(id) as { id: number; class_name: string; academic_session: string } | undefined;

  if (!student) {
    res.status(404).json({ error: 'Student not found.' });
    return;
  }

  ensureClearanceRowsForStudent(student.id, student.academic_session);
  const results = db
    .prepare('SELECT * FROM results WHERE student_id = ? ORDER BY academic_session DESC, term ASC, subject_name ASC')
    .all(id);
  const feeSummary = computeStudentFeeSummary(student.id, student.class_name, student.academic_session);
  const clearances = db
    .prepare('SELECT * FROM clearances WHERE student_id = ? AND academic_session = ?')
    .all(student.id, student.academic_session);
  const documents = db
    .prepare('SELECT id, title, doc_type, file_name, mime_type, file_size, academic_session, term, created_at FROM documents WHERE student_id = ? ORDER BY id DESC')
    .all(id);

  res.json({ student, results, feeSummary, clearances, documents });
});

app.post('/api/admin/students', requireAdminAuth(['ADMISSION_OFFICER']), (req: AuthenticatedRequest, res) => {
  const fullName = String(req.body?.fullName ?? '').trim();
  const regNumber = String(req.body?.regNumber ?? '').trim().toUpperCase();
  const dateOfBirth = String(req.body?.dateOfBirth ?? '').trim();
  const gender = String(req.body?.gender ?? 'Male').trim();
  const address = String(req.body?.address ?? '').trim();
  const parentName = String(req.body?.parentName ?? '').trim();
  const parentPhone = String(req.body?.parentPhone ?? '').trim();
  const emergencyContact = String(req.body?.emergencyContact ?? '').trim();
  const className = String(req.body?.className ?? '').trim();
  const academicSection = String(req.body?.academicSection ?? '').trim();
  const yearOfEntrance = String(req.body?.yearOfEntrance ?? new Date().getFullYear()).trim();
  const admissionDate = String(req.body?.admissionDate ?? new Date().toISOString().slice(0, 10)).trim();
  const academicSession = String(req.body?.academicSession ?? '').trim();
  const admissionStatus = String(req.body?.admissionStatus ?? 'ACTIVE').trim().toUpperCase();
  const initialPassword = String(req.body?.initialPassword ?? '');

  if (!fullName || !regNumber || !className || !academicSection || !academicSession) {
    res.status(400).json({ error: 'Full name, registration number, class, section, and academic session are required.' });
    return;
  }
  if (initialPassword.length < 6) {
    res.status(400).json({ error: 'Initial student password must be at least 6 characters.' });
    return;
  }
  if (!['PENDING', 'APPROVED', 'ACTIVE', 'SUSPENDED', 'GRADUATED'].includes(admissionStatus)) {
    res.status(400).json({ error: 'Invalid admission status.' });
    return;
  }

  const existing = db.prepare('SELECT id FROM students WHERE UPPER(reg_number) = ?').get(regNumber);
  if (existing) {
    res.status(409).json({ error: `A student with registration number ${regNumber} already exists.` });
    return;
  }

  const passwordHash = hashPassword(initialPassword);
  const insertRes = db
    .prepare(
      `INSERT INTO students (
        reg_number, full_name, date_of_birth, gender, address, parent_name, parent_phone, emergency_contact,
        class_name, academic_section, year_of_entrance, admission_date, academic_session, admission_status,
        password_hash, must_change_password
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)`
    )
    .run(
      regNumber,
      fullName,
      dateOfBirth,
      gender,
      address,
      parentName,
      parentPhone,
      emergencyContact,
      className,
      academicSection,
      yearOfEntrance,
      admissionDate,
      academicSession,
      admissionStatus
    );

  const studentId = Number(insertRes.lastInsertRowid);
  let photoDocId: number | null = null;

  if (req.body?.photoFile?.dataBase64) {
    try {
      const saved = saveUploadedBase64File({
        dataBase64: String(req.body.photoFile.dataBase64),
        mimeType: String(req.body.photoFile.mimeType || 'image/jpeg'),
        originalName: String(req.body.photoFile.fileName || `${regNumber}_photo.jpg`),
        imagesOnly: true,
      });
      const docRes = db
        .prepare(
          `INSERT INTO documents (student_id, title, doc_type, file_name, mime_type, file_size, storage_path, uploaded_by_role, uploaded_by_id, academic_session)
           VALUES (?, ?, 'Student Photograph', ?, ?, ?, ?, 'ADMIN', ?, ?)`
        )
        .run(
          studentId,
          `${fullName} Passport Photograph`,
          saved.sanitizedName,
          saved.normalizedMime,
          saved.fileSize,
          saved.storagePath,
          req.auth!.id,
          academicSession
        );
      photoDocId = Number(docRes.lastInsertRowid);
      db.prepare('UPDATE students SET photo_doc_id = ? WHERE id = ?').run(photoDocId, studentId);
    } catch (err) {
      db.prepare('DELETE FROM students WHERE id = ?').run(studentId);
      res.status(400).json({ error: err instanceof Error ? err.message : 'Invalid student photograph.' });
      return;
    }
  }

  ensureClearanceRowsForStudent(studentId, academicSession);

  writeAuditLog({
    actorType: 'ADMIN',
    actorId: req.auth!.id,
    actorName: req.auth!.fullName,
    action: 'STUDENT_REGISTERED',
    targetType: 'student',
    targetId: studentId,
    details: `Registered ${fullName} (${regNumber}) into ${className}`,
    ipAddress: getClientIp(req),
  });

  const created = db
    .prepare(
      `SELECT id, reg_number, full_name, date_of_birth, gender, photo_doc_id, address, parent_name, parent_phone,
              emergency_contact, class_name, academic_section, year_of_entrance, admission_date, academic_session,
              admission_status, created_at
       FROM students WHERE id = ?`
    )
    .get(studentId);

  res.status(201).json({ student: created });
});

app.patch('/api/admin/students/:id', requireAdminAuth(['ADMISSION_OFFICER']), (req: AuthenticatedRequest, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM students WHERE id = ?').get(id) as Record<string, unknown> | undefined;
  if (!existing) {
    res.status(404).json({ error: 'Student not found.' });
    return;
  }

  const fullName = String(req.body?.fullName ?? existing.full_name).trim();
  const dateOfBirth = String(req.body?.dateOfBirth ?? existing.date_of_birth).trim();
  const gender = String(req.body?.gender ?? existing.gender).trim();
  const address = String(req.body?.address ?? existing.address).trim();
  const parentName = String(req.body?.parentName ?? existing.parent_name).trim();
  const parentPhone = String(req.body?.parentPhone ?? existing.parent_phone).trim();
  const emergencyContact = String(req.body?.emergencyContact ?? existing.emergency_contact).trim();
  const className = String(req.body?.className ?? existing.class_name).trim();
  const academicSection = String(req.body?.academicSection ?? existing.academic_section).trim();
  const yearOfEntrance = String(req.body?.yearOfEntrance ?? existing.year_of_entrance).trim();
  const admissionDate = String(req.body?.admissionDate ?? existing.admission_date).trim();
  const academicSession = String(req.body?.academicSession ?? existing.academic_session).trim();
  const admissionStatus = String(req.body?.admissionStatus ?? existing.admission_status).trim().toUpperCase();

  db.prepare(
    `UPDATE students SET
      full_name = ?, date_of_birth = ?, gender = ?, address = ?, parent_name = ?, parent_phone = ?,
      emergency_contact = ?, class_name = ?, academic_section = ?, year_of_entrance = ?,
      admission_date = ?, academic_session = ?, admission_status = ?, updated_at = datetime('now')
     WHERE id = ?`
  ).run(
    fullName,
    dateOfBirth,
    gender,
    address,
    parentName,
    parentPhone,
    emergencyContact,
    className,
    academicSection,
    yearOfEntrance,
    admissionDate,
    academicSession,
    admissionStatus,
    id
  );

  ensureClearanceRowsForStudent(id, academicSession);

  writeAuditLog({
    actorType: 'ADMIN',
    actorId: req.auth!.id,
    actorName: req.auth!.fullName,
    action: 'STUDENT_UPDATED',
    targetType: 'student',
    targetId: id,
    details: `Updated record for ${fullName} (${existing.reg_number})`,
    ipAddress: getClientIp(req),
  });

  res.json({
    student: db
      .prepare(
        `SELECT id, reg_number, full_name, date_of_birth, gender, photo_doc_id, address, parent_name, parent_phone,
                emergency_contact, class_name, academic_section, year_of_entrance, admission_date, academic_session,
                admission_status, created_at, updated_at
         FROM students WHERE id = ?`
      )
      .get(id),
  });
});

app.post('/api/admin/students/:id/photo', requireAdminAuth(['ADMISSION_OFFICER']), (req: AuthenticatedRequest, res) => {
  const id = Number(req.params.id);
  const student = db
    .prepare('SELECT id, full_name, reg_number, photo_doc_id, academic_session FROM students WHERE id = ?')
    .get(id) as
    | { id: number; full_name: string; reg_number: string; photo_doc_id: number | null; academic_session: string }
    | undefined;

  if (!student) {
    res.status(404).json({ error: 'Student not found.' });
    return;
  }

  if (!req.body?.photoFile?.dataBase64) {
    res.status(400).json({ error: 'Photograph data is required.' });
    return;
  }

  try {
    const saved = saveUploadedBase64File({
      dataBase64: String(req.body.photoFile.dataBase64),
      mimeType: String(req.body.photoFile.mimeType || 'image/jpeg'),
      originalName: String(req.body.photoFile.fileName || `${student.reg_number}_photo.jpg`),
      imagesOnly: true,
    });

    if (student.photo_doc_id) {
      const oldDoc = db.prepare('SELECT storage_path FROM documents WHERE id = ?').get(student.photo_doc_id) as
        | { storage_path: string }
        | undefined;
      if (oldDoc) {
        deleteStoredFileIfExists(oldDoc.storage_path);
        db.prepare('DELETE FROM documents WHERE id = ?').run(student.photo_doc_id);
      }
    }

    const docRes = db
      .prepare(
        `INSERT INTO documents (student_id, title, doc_type, file_name, mime_type, file_size, storage_path, uploaded_by_role, uploaded_by_id, academic_session)
         VALUES (?, ?, 'Student Photograph', ?, ?, ?, ?, 'ADMIN', ?, ?)`
      )
      .run(
        student.id,
        `${student.full_name} Passport Photograph`,
        saved.sanitizedName,
        saved.normalizedMime,
        saved.fileSize,
        saved.storagePath,
        req.auth!.id,
        student.academic_session
      );
    const photoDocId = Number(docRes.lastInsertRowid);
    db.prepare(`UPDATE students SET photo_doc_id = ?, updated_at = datetime('now') WHERE id = ?`).run(photoDocId, student.id);

    writeAuditLog({
      actorType: 'ADMIN',
      actorId: req.auth!.id,
      actorName: req.auth!.fullName,
      action: 'STUDENT_PHOTO_UPDATED',
      targetType: 'student',
      targetId: student.id,
      details: `Updated profile photograph for ${student.reg_number}`,
      ipAddress: getClientIp(req),
    });

    res.json({ photoDocId });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to upload photograph.' });
  }
});

app.patch('/api/admin/students/:id/status', requireAdminAuth(['ADMISSION_OFFICER']), (req: AuthenticatedRequest, res) => {
  const id = Number(req.params.id);
  const status = String(req.body?.status ?? '').trim().toUpperCase();
  if (!['PENDING', 'APPROVED', 'ACTIVE', 'SUSPENDED', 'GRADUATED'].includes(status)) {
    res.status(400).json({ error: 'Invalid status.' });
    return;
  }
  const student = db.prepare('SELECT id, full_name, reg_number FROM students WHERE id = ?').get(id) as
    | { id: number; full_name: string; reg_number: string }
    | undefined;
  if (!student) {
    res.status(404).json({ error: 'Student not found.' });
    return;
  }
  db.prepare(`UPDATE students SET admission_status = ?, updated_at = datetime('now') WHERE id = ?`).run(status, id);
  writeAuditLog({
    actorType: 'ADMIN',
    actorId: req.auth!.id,
    actorName: req.auth!.fullName,
    action: `STUDENT_STATUS_${status}`,
    targetType: 'student',
    targetId: id,
    details: `Changed ${student.reg_number} status to ${status}`,
    ipAddress: getClientIp(req),
  });
  res.json({ ok: true, status });
});

app.post('/api/admin/students/:id/reset-password', requireAdminAuth(['ADMISSION_OFFICER']), (req: AuthenticatedRequest, res) => {
  const id = Number(req.params.id);
  const newPassword = String(req.body?.newPassword ?? '');
  if (newPassword.length < 6) {
    res.status(400).json({ error: 'Reset password must be at least 6 characters.' });
    return;
  }
  const student = db.prepare('SELECT id, reg_number FROM students WHERE id = ?').get(id) as
    | { id: number; reg_number: string }
    | undefined;
  if (!student) {
    res.status(404).json({ error: 'Student not found.' });
    return;
  }
  db.prepare(
    `UPDATE students SET password_hash = ?, must_change_password = 1, reset_requested = 0, reset_requested_at = NULL, updated_at = datetime('now') WHERE id = ?`
  ).run(hashPassword(newPassword), id);
  writeAuditLog({
    actorType: 'ADMIN',
    actorId: req.auth!.id,
    actorName: req.auth!.fullName,
    action: 'STUDENT_PASSWORD_RESET',
    targetType: 'student',
    targetId: id,
    details: `Reset password for ${student.reg_number}`,
    ipAddress: getClientIp(req),
  });
  res.json({ message: `Password reset for ${student.reg_number}.` });
});

app.delete('/api/admin/students/:id', requireAdminAuth(['SUPER_ADMIN']), (req: AuthenticatedRequest, res) => {
  const id = Number(req.params.id);
  const student = db.prepare('SELECT id, full_name, reg_number FROM students WHERE id = ?').get(id) as
    | { id: number; full_name: string; reg_number: string }
    | undefined;
  if (!student) {
    res.status(404).json({ error: 'Student not found.' });
    return;
  }
  const docs = db.prepare('SELECT storage_path FROM documents WHERE student_id = ?').all(id) as Array<{
    storage_path: string;
  }>;
  for (const d of docs) {
    deleteStoredFileIfExists(d.storage_path);
  }
  db.prepare('DELETE FROM students WHERE id = ?').run(id);
  writeAuditLog({
    actorType: 'ADMIN',
    actorId: req.auth!.id,
    actorName: req.auth!.fullName,
    action: 'STUDENT_DELETED',
    targetType: 'student',
    targetId: id,
    details: `Deleted student ${student.full_name} (${student.reg_number})`,
    ipAddress: getClientIp(req),
  });
  res.json({ ok: true });
});

// ==========================================
// RESULT MANAGEMENT ROUTES
// ==========================================
app.get('/api/admin/results', requireAdminAuth(['ACADEMIC_OFFICER']), (req, res) => {
  const studentId = Number(req.query.studentId || 0);
  const className = String(req.query.className || '').trim();
  const session = String(req.query.session || '').trim();
  const term = String(req.query.term || '').trim();

  let sql = `
    SELECT r.*, s.reg_number, s.full_name, s.class_name
    FROM results r
    INNER JOIN students s ON r.student_id = s.id
    WHERE 1=1
  `;
  const params: Array<string | number> = [];

  if (studentId > 0) {
    sql += ' AND r.student_id = ?';
    params.push(studentId);
  }
  if (className && className !== 'ALL') {
    sql += ' AND s.class_name = ?';
    params.push(className);
  }
  if (session && session !== 'ALL') {
    sql += ' AND r.academic_session = ?';
    params.push(session);
  }
  if (term && term !== 'ALL') {
    sql += ' AND r.term = ?';
    params.push(term);
  }

  sql += ' ORDER BY r.academic_session DESC, r.term ASC, s.full_name ASC, r.subject_name ASC';
  const results = db.prepare(sql).all(...params);
  res.json({ results });
});

app.post('/api/admin/results', requireAdminAuth(['ACADEMIC_OFFICER']), (req: AuthenticatedRequest, res) => {
  const studentId = Number(req.body?.studentId);
  const academicSession = String(req.body?.academicSession ?? '').trim();
  const term = String(req.body?.term ?? '').trim();
  const subjectName = String(req.body?.subjectName ?? '').trim();
  const firstCa = Number(req.body?.firstCa ?? 0);
  const secondCa = Number(req.body?.secondCa ?? 0);
  const examScore = Number(req.body?.examScore ?? 0);
  const customRemark = String(req.body?.teacherRemark ?? '').trim();
  const correctionReason = String(req.body?.correctionReason ?? '').trim();

  if (!studentId || !academicSession || !term || !subjectName) {
    res.status(400).json({ error: 'Student, academic session, term, and subject are required.' });
    return;
  }
  if (firstCa < 0 || firstCa > 20 || secondCa < 0 || secondCa > 20 || examScore < 0 || examScore > 60) {
    // Allow flexible max if total <= 100
    if (firstCa < 0 || secondCa < 0 || examScore < 0 || firstCa + secondCa + examScore > 100) {
      res.status(400).json({ error: 'Scores must be non-negative and total score cannot exceed 100.' });
      return;
    }
  }

  const student = db.prepare('SELECT id, reg_number, full_name FROM students WHERE id = ?').get(studentId) as
    | { id: number; reg_number: string; full_name: string }
    | undefined;
  if (!student) {
    res.status(404).json({ error: 'Student not found.' });
    return;
  }

  const totalScore = Math.round((firstCa + secondCa + examScore) * 100) / 100;
  const { grade, remark } = computeGradeAndRemark(totalScore);
  const teacherRemark = customRemark || remark;

  const existing = db
    .prepare('SELECT id, published, total_score FROM results WHERE student_id = ? AND academic_session = ? AND term = ? AND subject_name = ?')
    .get(studentId, academicSession, term, subjectName) as { id: number; published: number; total_score: number } | undefined;

  if (existing) {
    db.prepare(
      `UPDATE results SET first_ca = ?, second_ca = ?, exam_score = ?, total_score = ?, grade = ?, teacher_remark = ?, uploaded_by = ?, updated_at = datetime('now')
       WHERE id = ?`
    ).run(firstCa, secondCa, examScore, totalScore, grade, teacherRemark, req.auth!.fullName, existing.id);

    writeAuditLog({
      actorType: 'ADMIN',
      actorId: req.auth!.id,
      actorName: req.auth!.fullName,
      action: existing.published === 1 ? 'PUBLISHED_RESULT_CORRECTED' : 'RESULT_UPDATED',
      targetType: 'result',
      targetId: existing.id,
      details: `${student.reg_number} ${subjectName} (${academicSession} ${term}): ${existing.total_score} -> ${totalScore}${correctionReason ? ` | Reason: ${correctionReason}` : ''}`,
      ipAddress: getClientIp(req),
    });

    res.json({ id: existing.id, totalScore, grade, teacherRemark });
    return;
  }

  const info = db
    .prepare(
      `INSERT INTO results (student_id, academic_session, term, subject_name, first_ca, second_ca, exam_score, total_score, grade, teacher_remark, published, uploaded_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?)`
    )
    .run(studentId, academicSession, term, subjectName, firstCa, secondCa, examScore, totalScore, grade, teacherRemark, req.auth!.fullName);

  writeAuditLog({
    actorType: 'ADMIN',
    actorId: req.auth!.id,
    actorName: req.auth!.fullName,
    action: 'RESULT_ENTERED',
    targetType: 'result',
    targetId: Number(info.lastInsertRowid),
    details: `${student.reg_number} ${subjectName}: ${totalScore} (${grade})`,
    ipAddress: getClientIp(req),
  });

  res.status(201).json({ id: Number(info.lastInsertRowid), totalScore, grade, teacherRemark });
});

app.post('/api/admin/results/bulk', requireAdminAuth(['ACADEMIC_OFFICER']), (req: AuthenticatedRequest, res) => {
  const rows = req.body?.rows;
  if (!Array.isArray(rows) || rows.length === 0) {
    res.status(400).json({ error: 'Provide an array of result rows to import.' });
    return;
  }

  let imported = 0;
  const errors: string[] = [];

  for (let i = 0; i < rows.length; i++) {
    const r = rows[i];
    const regNumber = String(r.regNumber ?? '').trim().toUpperCase();
    const academicSession = String(r.academicSession ?? '').trim();
    const term = String(r.term ?? '').trim();
    const subjectName = String(r.subjectName ?? '').trim();
    const firstCa = Number(r.firstCa ?? 0);
    const secondCa = Number(r.secondCa ?? 0);
    const examScore = Number(r.examScore ?? 0);

    const student = db.prepare('SELECT id FROM students WHERE UPPER(reg_number) = ?').get(regNumber) as
      | { id: number }
      | undefined;
    if (!student) {
      errors.push(`Row ${i + 1}: Student ${regNumber} not found`);
      continue;
    }
    if (!academicSession || !term || !subjectName) {
      errors.push(`Row ${i + 1}: Missing session, term, or subject`);
      continue;
    }
    const totalScore = Math.round((firstCa + secondCa + examScore) * 100) / 100;
    if (totalScore < 0 || totalScore > 100) {
      errors.push(`Row ${i + 1}: Invalid total score (${totalScore})`);
      continue;
    }
    const { grade, remark } = computeGradeAndRemark(totalScore);
    const teacherRemark = String(r.teacherRemark ?? '').trim() || remark;

    db.prepare(
      `INSERT INTO results (student_id, academic_session, term, subject_name, first_ca, second_ca, exam_score, total_score, grade, teacher_remark, published, uploaded_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?)
       ON CONFLICT(student_id, academic_session, term, subject_name) DO UPDATE SET
         first_ca = excluded.first_ca,
         second_ca = excluded.second_ca,
         exam_score = excluded.exam_score,
         total_score = excluded.total_score,
         grade = excluded.grade,
         teacher_remark = excluded.teacher_remark,
         uploaded_by = excluded.uploaded_by,
         updated_at = datetime('now')`
    ).run(student.id, academicSession, term, subjectName, firstCa, secondCa, examScore, totalScore, grade, teacherRemark, req.auth!.fullName);
    imported++;
  }

  writeAuditLog({
    actorType: 'ADMIN',
    actorId: req.auth!.id,
    actorName: req.auth!.fullName,
    action: 'RESULTS_BULK_IMPORTED',
    targetType: 'result',
    details: `Imported ${imported} result entries (${errors.length} skipped)`,
    ipAddress: getClientIp(req),
  });

  res.json({ imported, errors });
});

app.post('/api/admin/results/publish', requireAdminAuth(['ACADEMIC_OFFICER']), (req: AuthenticatedRequest, res) => {
  const resultIds = Array.isArray(req.body?.resultIds) ? req.body.resultIds.map(Number) : null;
  const className = String(req.body?.className || '').trim();
  const session = String(req.body?.academicSession || '').trim();
  const term = String(req.body?.term || '').trim();
  const publishState = req.body?.publish === false ? 0 : 1;

  let count = 0;
  if (resultIds && resultIds.length > 0) {
    const stmt = db.prepare(
      `UPDATE results SET published = ?, published_at = CASE WHEN ? = 1 THEN datetime('now') ELSE NULL END, updated_at = datetime('now') WHERE id = ?`
    );
    for (const rid of resultIds) {
      const r = stmt.run(publishState, publishState, rid);
      count += Number(r.changes);
    }
  } else if (session && term) {
    if (className && className !== 'ALL') {
      const r = db
        .prepare(
          `UPDATE results SET published = ?, published_at = CASE WHEN ? = 1 THEN datetime('now') ELSE NULL END, updated_at = datetime('now')
           WHERE academic_session = ? AND term = ? AND student_id IN (SELECT id FROM students WHERE class_name = ?)`
        )
        .run(publishState, publishState, session, term, className);
      count = Number(r.changes);
    } else {
      const r = db
        .prepare(
          `UPDATE results SET published = ?, published_at = CASE WHEN ? = 1 THEN datetime('now') ELSE NULL END, updated_at = datetime('now')
           WHERE academic_session = ? AND term = ?`
        )
        .run(publishState, publishState, session, term);
      count = Number(r.changes);
    }
  } else {
    res.status(400).json({ error: 'Specify result IDs or academic session and term.' });
    return;
  }

  writeAuditLog({
    actorType: 'ADMIN',
    actorId: req.auth!.id,
    actorName: req.auth!.fullName,
    action: publishState === 1 ? 'RESULTS_PUBLISHED' : 'RESULTS_UNPUBLISHED',
    targetType: 'result',
    details: `${publishState === 1 ? 'Published' : 'Unpublished'} ${count} result entries`,
    ipAddress: getClientIp(req),
  });

  res.json({ updatedCount: count });
});

app.delete('/api/admin/results/:id', requireAdminAuth(['ACADEMIC_OFFICER']), (req: AuthenticatedRequest, res) => {
  const id = Number(req.params.id);
  db.prepare('DELETE FROM results WHERE id = ?').run(id);
  writeAuditLog({
    actorType: 'ADMIN',
    actorId: req.auth!.id,
    actorName: req.auth!.fullName,
    action: 'RESULT_DELETED',
    targetType: 'result',
    targetId: id,
    ipAddress: getClientIp(req),
  });
  res.json({ ok: true });
});

// ==========================================
// SCHOOL FEES & PAYMENTS ROUTES
// ==========================================
app.get('/api/admin/fees', requireAdminAuth(['FINANCE_OFFICER']), (req, res) => {
  const session = String(req.query.session || '').trim();
  const feeStructures = session
    ? db.prepare('SELECT * FROM school_fees WHERE academic_session = ? ORDER BY class_name ASC, term ASC').all(session)
    : db.prepare('SELECT * FROM school_fees ORDER BY academic_session DESC, class_name ASC').all();

  const students = db
    .prepare('SELECT id, reg_number, full_name, class_name, academic_section, academic_session FROM students ORDER BY full_name ASC')
    .all() as Array<{
    id: number;
    reg_number: string;
    full_name: string;
    class_name: string;
    academic_section: string;
    academic_session: string;
  }>;

  const ledger = students.map((st) => {
    const targetSession = session || st.academic_session;
    const summary = computeStudentFeeSummary(st.id, st.class_name, targetSession);
    return {
      studentId: st.id,
      regNumber: st.reg_number,
      fullName: st.full_name,
      className: st.class_name,
      academicSection: st.academic_section,
      academicSession: targetSession,
      totalFees: summary.totalFees,
      amountPaid: summary.amountPaid,
      outstandingBalance: summary.outstandingBalance,
      paymentStatus: summary.paymentStatus,
      feeClearanceStatus: summary.feeClearanceStatus,
    };
  });

  res.json({ feeStructures, ledger });
});

app.post('/api/admin/fees', requireAdminAuth(['FINANCE_OFFICER']), (req: AuthenticatedRequest, res) => {
  const className = String(req.body?.className ?? '').trim();
  const academicSession = String(req.body?.academicSession ?? '').trim();
  const term = String(req.body?.term ?? 'Full Session').trim();
  const totalAmount = Number(req.body?.totalAmount ?? 0);
  const description = String(req.body?.description ?? 'Tuition & Academic Fees').trim();

  if (!className || !academicSession || !Number.isFinite(totalAmount) || totalAmount < 0) {
    res.status(400).json({ error: 'Valid class, session, and fee amount are required.' });
    return;
  }

  db.prepare(
    `INSERT INTO school_fees (class_name, academic_session, term, total_amount, description)
     VALUES (?, ?, ?, ?, ?)
     ON CONFLICT(class_name, academic_session, term) DO UPDATE SET
       total_amount = excluded.total_amount,
       description = excluded.description`
  ).run(className, academicSession, term, totalAmount, description);

  writeAuditLog({
    actorType: 'ADMIN',
    actorId: req.auth!.id,
    actorName: req.auth!.fullName,
    action: 'FEE_STRUCTURE_SET',
    targetType: 'school_fees',
    details: `${className} (${academicSession} - ${term}): ${totalAmount}`,
    ipAddress: getClientIp(req),
  });

  res.status(201).json({ ok: true });
});

app.get('/api/admin/payments', requireAdminAuth(['FINANCE_OFFICER']), (req, res) => {
  const status = String(req.query.status || '').trim();
  let sql = `
    SELECT p.*, s.reg_number, s.full_name, s.class_name
    FROM payments p
    INNER JOIN students s ON p.student_id = s.id
    WHERE 1=1
  `;
  const params: Array<string> = [];
  if (status && status !== 'ALL') {
    sql += ' AND p.status = ?';
    params.push(status);
  }
  sql += ' ORDER BY p.id DESC';
  const payments = db.prepare(sql).all(...params);
  res.json({ payments });
});

app.post('/api/admin/payments', requireAdminAuth(['FINANCE_OFFICER']), (req: AuthenticatedRequest, res) => {
  const studentId = Number(req.body?.studentId);
  const academicSession = String(req.body?.academicSession ?? '').trim();
  const term = String(req.body?.term ?? 'First Term').trim();
  const amount = Number(req.body?.amount ?? 0);
  const paymentDate = String(req.body?.paymentDate ?? new Date().toISOString().slice(0, 10)).trim();
  const receiptNumber = String(req.body?.receiptNumber ?? '').trim();
  const paymentMethod = String(req.body?.paymentMethod ?? 'Cash / Bank Deposit').trim();
  const remarks = String(req.body?.remarks ?? '').trim();

  if (!studentId || !academicSession || !Number.isFinite(amount) || amount <= 0 || !receiptNumber) {
    res.status(400).json({ error: 'Student, session, valid amount, and receipt number are required.' });
    return;
  }

  const student = db.prepare('SELECT id, reg_number, full_name FROM students WHERE id = ?').get(studentId) as
    | { id: number; reg_number: string; full_name: string }
    | undefined;
  if (!student) {
    res.status(404).json({ error: 'Student not found.' });
    return;
  }

  let evidenceDocId: number | null = null;
  if (req.body?.evidenceFile?.dataBase64) {
    try {
      const saved = saveUploadedBase64File({
        dataBase64: String(req.body.evidenceFile.dataBase64),
        mimeType: String(req.body.evidenceFile.mimeType || ''),
        originalName: String(req.body.evidenceFile.fileName || `receipt_${receiptNumber}`),
      });
      const docRes = db
        .prepare(
          `INSERT INTO documents (student_id, title, doc_type, file_name, mime_type, file_size, storage_path, uploaded_by_role, uploaded_by_id, academic_session, term)
           VALUES (?, ?, 'Payment Receipt', ?, ?, ?, ?, 'ADMIN', ?, ?, ?)`
        )
        .run(
          student.id,
          `Payment Receipt - ${receiptNumber}`,
          saved.sanitizedName,
          saved.normalizedMime,
          saved.fileSize,
          saved.storagePath,
          req.auth!.id,
          academicSession,
          term
        );
      evidenceDocId = Number(docRes.lastInsertRowid);
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Invalid receipt file.' });
      return;
    }
  }

  const info = db
    .prepare(
      `INSERT INTO payments (student_id, academic_session, term, amount, payment_date, receipt_number, payment_method, evidence_doc_id, status, submitted_by_type, verified_by, verified_at, remarks)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'APPROVED', 'ADMIN', ?, datetime('now'), ?)`
    )
    .run(studentId, academicSession, term, amount, paymentDate, receiptNumber, paymentMethod, evidenceDocId, req.auth!.fullName, remarks);

  writeAuditLog({
    actorType: 'ADMIN',
    actorId: req.auth!.id,
    actorName: req.auth!.fullName,
    action: 'PAYMENT_RECORDED',
    targetType: 'payment',
    targetId: Number(info.lastInsertRowid),
    details: `Recorded payment of ${amount} for ${student.reg_number} (${receiptNumber})`,
    ipAddress: getClientIp(req),
  });

  res.status(201).json({ id: Number(info.lastInsertRowid) });
});

app.patch('/api/admin/payments/:id/verify', requireAdminAuth(['FINANCE_OFFICER']), (req: AuthenticatedRequest, res) => {
  const id = Number(req.params.id);
  const decision = String(req.body?.status ?? '').trim().toUpperCase();
  const remarks = String(req.body?.remarks ?? '').trim();

  if (!['APPROVED', 'REJECTED'].includes(decision)) {
    res.status(400).json({ error: 'Decision must be APPROVED or REJECTED.' });
    return;
  }

  const payment = db.prepare('SELECT id, student_id, amount, receipt_number FROM payments WHERE id = ?').get(id) as
    | { id: number; student_id: number; amount: number; receipt_number: string }
    | undefined;
  if (!payment) {
    res.status(404).json({ error: 'Payment record not found.' });
    return;
  }

  db.prepare(
    `UPDATE payments SET status = ?, verified_by = ?, verified_at = datetime('now'), remarks = ? WHERE id = ?`
  ).run(decision, req.auth!.fullName, remarks, id);

  writeAuditLog({
    actorType: 'ADMIN',
    actorId: req.auth!.id,
    actorName: req.auth!.fullName,
    action: `PAYMENT_${decision}`,
    targetType: 'payment',
    targetId: id,
    details: `${decision} payment #${payment.receipt_number} (${payment.amount})`,
    ipAddress: getClientIp(req),
  });

  res.json({ ok: true });
});

// ==========================================
// CLEARANCE CENTRE ROUTES
// ==========================================
app.get('/api/admin/clearances', requireAdminAuth(['CLEARANCE_OFFICER']), (req, res) => {
  const session = String(req.query.session || '').trim();
  const category = String(req.query.category || '').trim();
  const status = String(req.query.status || '').trim();
  const search = String(req.query.search || '').trim();

  const students = db
    .prepare('SELECT id, academic_session FROM students')
    .all() as Array<{ id: number; academic_session: string }>;
  for (const s of students) {
    ensureClearanceRowsForStudent(s.id, session || s.academic_session);
  }

  let sql = `
    SELECT c.*, s.reg_number, s.full_name, s.class_name, s.academic_section
    FROM clearances c
    INNER JOIN students s ON c.student_id = s.id
    WHERE 1=1
  `;
  const params: Array<string> = [];

  if (session && session !== 'ALL') {
    sql += ' AND c.academic_session = ?';
    params.push(session);
  }
  if (category && category !== 'ALL') {
    sql += ' AND c.category = ?';
    params.push(category);
  }
  if (status && status !== 'ALL') {
    sql += ' AND c.status = ?';
    params.push(status);
  }
  if (search) {
    sql += ' AND (LOWER(s.full_name) LIKE LOWER(?) OR LOWER(s.reg_number) LIKE LOWER(?))';
    params.push(`%${search}%`, `%${search}%`);
  }

  sql += ' ORDER BY s.full_name ASC, c.id ASC';
  const clearances = db.prepare(sql).all(...params);
  res.json({ clearances });
});

app.put('/api/admin/clearances', requireAdminAuth(['CLEARANCE_OFFICER']), (req: AuthenticatedRequest, res) => {
  const studentId = Number(req.body?.studentId);
  const academicSession = String(req.body?.academicSession ?? '').trim();
  const category = String(req.body?.category ?? '').trim();
  const status = String(req.body?.status ?? '').trim();
  const remarks = String(req.body?.remarks ?? '').trim();

  if (!studentId || !academicSession || !category || !['Approved', 'Pending', 'Not Approved'].includes(status)) {
    res.status(400).json({ error: 'Invalid clearance update payload.' });
    return;
  }

  ensureClearanceRowsForStudent(studentId, academicSession);

  db.prepare(
    `UPDATE clearances
     SET status = ?, approved_by = ?, approved_at = CASE WHEN ? = 'Approved' THEN datetime('now') ELSE NULL END, remarks = ?, updated_at = datetime('now')
     WHERE student_id = ? AND academic_session = ? AND category = ?`
  ).run(status, req.auth!.fullName, status, remarks, studentId, academicSession, category);

  const student = db.prepare('SELECT reg_number FROM students WHERE id = ?').get(studentId) as { reg_number: string } | undefined;

  writeAuditLog({
    actorType: 'ADMIN',
    actorId: req.auth!.id,
    actorName: req.auth!.fullName,
    action: 'CLEARANCE_UPDATED',
    targetType: 'clearance',
    targetId: studentId,
    details: `${student?.reg_number || studentId} · ${category} -> ${status}`,
    ipAddress: getClientIp(req),
  });

  res.json({ ok: true });
});

// ==========================================
// ANNOUNCEMENTS & DOCUMENTS ROUTES
// ==========================================
app.get('/api/admin/announcements', requireAdminAuth(), (_req, res) => {
  const announcements = db.prepare('SELECT * FROM announcements ORDER BY id DESC').all();
  res.json({ announcements });
});

app.post('/api/admin/announcements', requireAdminAuth(), (req: AuthenticatedRequest, res) => {
  const title = String(req.body?.title ?? '').trim();
  const category = String(req.body?.category ?? 'General').trim();
  const content = String(req.body?.content ?? '').trim();
  const targetAudience = String(req.body?.targetAudience ?? 'ALL').trim().toUpperCase();
  const isPublished = req.body?.isPublished === false ? 0 : 1;

  if (!title || !content) {
    res.status(400).json({ error: 'Announcement title and content are required.' });
    return;
  }

  const info = db
    .prepare(
      `INSERT INTO announcements (title, category, content, target_audience, is_published, author_name, author_id)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    )
    .run(title, category, content, targetAudience, isPublished, req.auth!.fullName, req.auth!.id);

  writeAuditLog({
    actorType: 'ADMIN',
    actorId: req.auth!.id,
    actorName: req.auth!.fullName,
    action: 'ANNOUNCEMENT_PUBLISHED',
    targetType: 'announcement',
    targetId: Number(info.lastInsertRowid),
    details: title,
    ipAddress: getClientIp(req),
  });

  res.status(201).json({ id: Number(info.lastInsertRowid) });
});

app.patch('/api/admin/announcements/:id', requireAdminAuth(), (req: AuthenticatedRequest, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM announcements WHERE id = ?').get(id) as Record<string, unknown> | undefined;
  if (!existing) {
    res.status(404).json({ error: 'Announcement not found.' });
    return;
  }
  const title = String(req.body?.title ?? existing.title).trim();
  const category = String(req.body?.category ?? existing.category).trim();
  const content = String(req.body?.content ?? existing.content).trim();
  const targetAudience = String(req.body?.targetAudience ?? existing.target_audience).trim().toUpperCase();
  const isPublished = typeof req.body?.isPublished === 'boolean' ? (req.body.isPublished ? 1 : 0) : Number(existing.is_published);

  db.prepare(
    `UPDATE announcements SET title = ?, category = ?, content = ?, target_audience = ?, is_published = ?, updated_at = datetime('now') WHERE id = ?`
  ).run(title, category, content, targetAudience, isPublished, id);
  res.json({ ok: true });
});

app.delete('/api/admin/announcements/:id', requireAdminAuth(), (req: AuthenticatedRequest, res) => {
  const id = Number(req.params.id);
  db.prepare('DELETE FROM announcements WHERE id = ?').run(id);
  writeAuditLog({
    actorType: 'ADMIN',
    actorId: req.auth!.id,
    actorName: req.auth!.fullName,
    action: 'ANNOUNCEMENT_DELETED',
    targetType: 'announcement',
    targetId: id,
    ipAddress: getClientIp(req),
  });
  res.json({ ok: true });
});

app.get('/api/admin/documents', requireAdminAuth(), (req, res) => {
  const docType = String(req.query.docType || '').trim();
  const studentId = Number(req.query.studentId || 0);
  let sql = `
    SELECT d.id, d.student_id, d.title, d.doc_type, d.file_name, d.mime_type, d.file_size,
           d.uploaded_by_role, d.academic_session, d.term, d.created_at,
           s.reg_number, s.full_name as student_name
    FROM documents d
    LEFT JOIN students s ON d.student_id = s.id
    WHERE 1=1
  `;
  const params: Array<string | number> = [];
  if (docType && docType !== 'ALL') {
    sql += ' AND d.doc_type = ?';
    params.push(docType);
  }
  if (studentId > 0) {
    sql += ' AND d.student_id = ?';
    params.push(studentId);
  }
  sql += ' ORDER BY d.id DESC';
  res.json({ documents: db.prepare(sql).all(...params) });
});

app.post('/api/admin/documents', requireAdminAuth(), (req: AuthenticatedRequest, res) => {
  const studentId = req.body?.studentId ? Number(req.body.studentId) : null;
  const title = String(req.body?.title ?? '').trim();
  const docType = String(req.body?.docType ?? 'School Document').trim();
  const academicSession = String(req.body?.academicSession ?? '').trim();
  const term = String(req.body?.term ?? '').trim();

  if (!title || !req.body?.file?.dataBase64) {
    res.status(400).json({ error: 'Document title and file are required.' });
    return;
  }

  try {
    const saved = saveUploadedBase64File({
      dataBase64: String(req.body.file.dataBase64),
      mimeType: String(req.body.file.mimeType || ''),
      originalName: String(req.body.file.fileName || title),
    });

    const info = db
      .prepare(
        `INSERT INTO documents (student_id, title, doc_type, file_name, mime_type, file_size, storage_path, uploaded_by_role, uploaded_by_id, academic_session, term)
         VALUES (?, ?, ?, ?, ?, ?, ?, 'ADMIN', ?, ?, ?)`
      )
      .run(
        studentId,
        title,
        docType,
        saved.sanitizedName,
        saved.normalizedMime,
        saved.fileSize,
        saved.storagePath,
        req.auth!.id,
        academicSession,
        term
      );

    if (studentId && docType === 'Student Photograph') {
      db.prepare('UPDATE students SET photo_doc_id = ? WHERE id = ?').run(Number(info.lastInsertRowid), studentId);
    }

    writeAuditLog({
      actorType: 'ADMIN',
      actorId: req.auth!.id,
      actorName: req.auth!.fullName,
      action: 'DOCUMENT_UPLOADED',
      targetType: 'document',
      targetId: Number(info.lastInsertRowid),
      details: `${docType}: ${title}`,
      ipAddress: getClientIp(req),
    });

    res.status(201).json({ id: Number(info.lastInsertRowid) });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Document upload failed.' });
  }
});

app.put('/api/admin/documents/:id', requireAdminAuth(), (req: AuthenticatedRequest, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM documents WHERE id = ?').get(id) as
    | { id: number; storage_path: string; title: string }
    | undefined;
  if (!existing) {
    res.status(404).json({ error: 'Document not found.' });
    return;
  }
  if (!req.body?.file?.dataBase64) {
    res.status(400).json({ error: 'Replacement file is required.' });
    return;
  }

  try {
    const saved = saveUploadedBase64File({
      dataBase64: String(req.body.file.dataBase64),
      mimeType: String(req.body.file.mimeType || ''),
      originalName: String(req.body.file.fileName || existing.title),
    });
    deleteStoredFileIfExists(existing.storage_path);
    db.prepare(
      `UPDATE documents SET file_name = ?, mime_type = ?, file_size = ?, storage_path = ?, title = ? WHERE id = ?`
    ).run(
      saved.sanitizedName,
      saved.normalizedMime,
      saved.fileSize,
      saved.storagePath,
      String(req.body?.title ?? existing.title).trim(),
      id
    );
    writeAuditLog({
      actorType: 'ADMIN',
      actorId: req.auth!.id,
      actorName: req.auth!.fullName,
      action: 'DOCUMENT_REPLACED',
      targetType: 'document',
      targetId: id,
      ipAddress: getClientIp(req),
    });
    res.json({ ok: true });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Replacement failed.' });
  }
});

app.delete('/api/admin/documents/:id', requireAdminAuth(), (req: AuthenticatedRequest, res) => {
  const id = Number(req.params.id);
  const doc = db.prepare('SELECT id, storage_path, student_id, doc_type FROM documents WHERE id = ?').get(id) as
    | { id: number; storage_path: string; student_id: number | null; doc_type: string }
    | undefined;
  if (!doc) {
    res.status(404).json({ error: 'Document not found.' });
    return;
  }
  deleteStoredFileIfExists(doc.storage_path);
  if (doc.student_id && doc.doc_type === 'Student Photograph') {
    db.prepare('UPDATE students SET photo_doc_id = NULL WHERE id = ? AND photo_doc_id = ?').run(doc.student_id, doc.id);
  }
  db.prepare('DELETE FROM documents WHERE id = ?').run(id);
  writeAuditLog({
    actorType: 'ADMIN',
    actorId: req.auth!.id,
    actorName: req.auth!.fullName,
    action: 'DOCUMENT_DELETED',
    targetType: 'document',
    targetId: id,
    ipAddress: getClientIp(req),
  });
  res.json({ ok: true });
});

// ==========================================
// STAFF MANAGEMENT & SECURITY LOGS (SUPER_ADMIN ONLY)
// ==========================================
app.get('/api/admin/staff', requireAdminAuth(['SUPER_ADMIN']), (_req, res) => {
  const staff = db
    .prepare('SELECT id, username, full_name, email, role, must_change_password, is_active, created_at, updated_at FROM administrators ORDER BY id ASC')
    .all();
  res.json({ staff });
});

app.post('/api/admin/staff', requireAdminAuth(['SUPER_ADMIN']), (req: AuthenticatedRequest, res) => {
  const fullName = String(req.body?.fullName ?? '').trim();
  const email = String(req.body?.email ?? '').trim();
  const role = String(req.body?.role ?? '').trim() as AdminRole;
  const password = String(req.body?.password ?? '');
  const rawUsername = String(req.body?.username ?? '').trim().toLowerCase();
  const baseSlug = (rawUsername || fullName.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'staff').slice(0, 28);
  const username = rawUsername || `${baseSlug}-${Date.now().toString(36).slice(-4)}`;

  if (!fullName || password.length < 8) {
    res.status(400).json({ error: 'Full name and password (min 8 chars) are required.' });
    return;
  }
  if (!['SUPER_ADMIN', 'ADMISSION_OFFICER', 'ACADEMIC_OFFICER', 'FINANCE_OFFICER', 'CLEARANCE_OFFICER'].includes(role)) {
    res.status(400).json({ error: 'Invalid administrator role.' });
    return;
  }
  if (isPasswordInUseByOtherAdmin(password)) {
    res.status(409).json({ error: 'That password is already assigned to another administrator account. Choose a unique password.' });
    return;
  }

  try {
    const info = db
      .prepare(
        `INSERT INTO administrators (username, full_name, email, role, password_hash, must_change_password, is_active)
         VALUES (?, ?, ?, ?, ?, 1, 1)`
      )
      .run(username, fullName, email, role, hashPassword(password));
    writeAuditLog({
      actorType: 'ADMIN',
      actorId: req.auth!.id,
      actorName: req.auth!.fullName,
      action: 'STAFF_CREATED',
      targetType: 'administrator',
      targetId: Number(info.lastInsertRowid),
      details: `Created ${role} account (${fullName})`,
      ipAddress: getClientIp(req),
    });
    res.status(201).json({ id: Number(info.lastInsertRowid) });
  } catch {
    res.status(409).json({ error: 'An administrator account with those details already exists.' });
  }
});

app.patch('/api/admin/staff/:id', requireAdminAuth(['SUPER_ADMIN']), (req: AuthenticatedRequest, res) => {
  const id = Number(req.params.id);
  const target = db.prepare('SELECT id, username, role, is_active FROM administrators WHERE id = ?').get(id) as
    | { id: number; username: string; role: AdminRole; is_active: number }
    | undefined;
  if (!target) {
    res.status(404).json({ error: 'Administrator not found.' });
    return;
  }
  const role = String(req.body?.role ?? target.role) as AdminRole;
  const isActive = typeof req.body?.isActive === 'boolean' ? (req.body.isActive ? 1 : 0) : target.is_active;
  const resetPassword = req.body?.resetPassword ? String(req.body.resetPassword) : null;

  if (id === req.auth!.id && isActive === 0) {
    res.status(400).json({ error: 'You cannot deactivate your own active session.' });
    return;
  }

  if (resetPassword) {
    if (resetPassword.length < 8) {
      res.status(400).json({ error: 'Reset password must be at least 8 characters.' });
      return;
    }
    if (isPasswordInUseByOtherAdmin(resetPassword, id)) {
      res.status(409).json({ error: 'That password is already assigned to another administrator account. Choose a unique password.' });
      return;
    }
    db.prepare(
      `UPDATE administrators SET role = ?, is_active = ?, password_hash = ?, must_change_password = 1, updated_at = datetime('now') WHERE id = ?`
    ).run(role, isActive, hashPassword(resetPassword), id);
  } else {
    db.prepare(`UPDATE administrators SET role = ?, is_active = ?, updated_at = datetime('now') WHERE id = ?`).run(
      role,
      isActive,
      id
    );
  }

  writeAuditLog({
    actorType: 'ADMIN',
    actorId: req.auth!.id,
    actorName: req.auth!.fullName,
    action: 'STAFF_UPDATED',
    targetType: 'administrator',
    targetId: id,
    details: `Updated ${target.username}: role=${role}, active=${isActive}`,
    ipAddress: getClientIp(req),
  });
  res.json({ ok: true });
});

app.get('/api/admin/audit-logs', requireAdminAuth(['SUPER_ADMIN']), (_req, res) => {
  const logs = db.prepare('SELECT * FROM audit_logs ORDER BY id DESC LIMIT 100').all();
  res.json({ logs });
});

app.get('/api/admin/login-history', requireAdminAuth(['SUPER_ADMIN']), (_req, res) => {
  const history = db.prepare('SELECT * FROM login_history ORDER BY id DESC LIMIT 100').all();
  res.json({ history });
});

// ==========================================
// VITE MIDDLEWARE (DEV) & STATIC DIST (PROD)
// ==========================================
async function startServer() {
  const PORT = 3000;
  const isProd = process.env.NODE_ENV === 'production';
  const httpServer = http.createServer(app);

  if (!isProd) {
    const hmrDisabled = process.env.DISABLE_HMR === 'true';
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        allowedHosts: true,
        ws: { server: httpServer },
        hmr: hmrDisabled ? false : { server: httpServer },
        watch: hmrDisabled ? null : {},
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`Alwasiyya Portal Server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
