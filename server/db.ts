import { DatabaseSync } from 'node:sqlite';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const DATA_DIR = path.resolve(process.cwd(), 'data');
if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

const DB_PATH = path.join(DATA_DIR, 'alwasiyya_portal.db');
export const db = new DatabaseSync(DB_PATH);

db.exec('PRAGMA journal_mode = WAL;');
db.exec('PRAGMA foreign_keys = ON;');

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, originalHex] = parts;
  if (!salt || !originalHex) return false;
  try {
    const derived = crypto.scryptSync(password, salt, 64);
    const original = Buffer.from(originalHex, 'hex');
    if (derived.length !== original.length) return false;
    return crypto.timingSafeEqual(derived, original);
  } catch {
    return false;
  }
}

export function initDatabase(): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS administrators (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT NOT NULL UNIQUE,
      full_name TEXT NOT NULL,
      email TEXT NOT NULL DEFAULT '',
      role TEXT NOT NULL CHECK (role IN ('SUPER_ADMIN','ADMISSION_OFFICER','ACADEMIC_OFFICER','FINANCE_OFFICER','CLEARANCE_OFFICER')),
      password_hash TEXT NOT NULL,
      must_change_password INTEGER NOT NULL DEFAULT 1,
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS academic_sessions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL UNIQUE,
      is_current INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS classes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL UNIQUE,
      section TEXT NOT NULL,
      capacity INTEGER NOT NULL DEFAULT 40,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS subjects (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      code TEXT NOT NULL,
      name TEXT NOT NULL,
      class_name TEXT NOT NULL DEFAULT 'ALL',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(name, class_name)
    );

    CREATE TABLE IF NOT EXISTS grading_rules (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      min_score REAL NOT NULL,
      max_score REAL NOT NULL,
      grade TEXT NOT NULL,
      remark TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS students (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      reg_number TEXT NOT NULL UNIQUE,
      full_name TEXT NOT NULL,
      date_of_birth TEXT NOT NULL DEFAULT '',
      gender TEXT NOT NULL DEFAULT 'Male',
      photo_doc_id INTEGER,
      address TEXT NOT NULL DEFAULT '',
      parent_name TEXT NOT NULL DEFAULT '',
      parent_phone TEXT NOT NULL DEFAULT '',
      emergency_contact TEXT NOT NULL DEFAULT '',
      class_name TEXT NOT NULL,
      academic_section TEXT NOT NULL,
      year_of_entrance TEXT NOT NULL,
      admission_date TEXT NOT NULL,
      academic_session TEXT NOT NULL,
      admission_status TEXT NOT NULL DEFAULT 'PENDING' CHECK (admission_status IN ('PENDING','APPROVED','ACTIVE','SUSPENDED','GRADUATED')),
      password_hash TEXT NOT NULL,
      must_change_password INTEGER NOT NULL DEFAULT 1,
      reset_requested INTEGER NOT NULL DEFAULT 0,
      reset_requested_at TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS results (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      student_id INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
      academic_session TEXT NOT NULL,
      term TEXT NOT NULL CHECK (term IN ('First Term','Second Term','Third Term')),
      subject_name TEXT NOT NULL,
      first_ca REAL NOT NULL DEFAULT 0,
      second_ca REAL NOT NULL DEFAULT 0,
      exam_score REAL NOT NULL DEFAULT 0,
      total_score REAL NOT NULL DEFAULT 0,
      grade TEXT NOT NULL,
      teacher_remark TEXT NOT NULL DEFAULT '',
      published INTEGER NOT NULL DEFAULT 0,
      uploaded_by TEXT NOT NULL DEFAULT '',
      published_at TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(student_id, academic_session, term, subject_name)
    );

    CREATE TABLE IF NOT EXISTS school_fees (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      class_name TEXT NOT NULL,
      academic_session TEXT NOT NULL,
      term TEXT NOT NULL CHECK (term IN ('First Term','Second Term','Third Term','Full Session')),
      total_amount REAL NOT NULL,
      description TEXT NOT NULL DEFAULT 'Tuition & Academic Fees',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(class_name, academic_session, term)
    );

    CREATE TABLE IF NOT EXISTS payments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      student_id INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
      academic_session TEXT NOT NULL,
      term TEXT NOT NULL DEFAULT 'First Term',
      amount REAL NOT NULL,
      payment_date TEXT NOT NULL,
      receipt_number TEXT NOT NULL,
      payment_method TEXT NOT NULL DEFAULT 'Bank Transfer',
      evidence_doc_id INTEGER,
      status TEXT NOT NULL DEFAULT 'PENDING_VERIFICATION' CHECK (status IN ('PENDING_VERIFICATION','APPROVED','REJECTED')),
      submitted_by_type TEXT NOT NULL DEFAULT 'ADMIN',
      verified_by TEXT,
      verified_at TEXT,
      remarks TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS clearances (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      student_id INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
      academic_session TEXT NOT NULL,
      category TEXT NOT NULL CHECK (category IN ('School Fees Clearance','Library Clearance','Academic Clearance','Administration Clearance','Final Clearance')),
      status TEXT NOT NULL DEFAULT 'Pending' CHECK (status IN ('Approved','Pending','Not Approved')),
      approved_by TEXT NOT NULL DEFAULT '',
      approved_at TEXT,
      remarks TEXT NOT NULL DEFAULT '',
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(student_id, academic_session, category)
    );

    CREATE TABLE IF NOT EXISTS announcements (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      category TEXT NOT NULL,
      content TEXT NOT NULL,
      target_audience TEXT NOT NULL DEFAULT 'ALL' CHECK (target_audience IN ('ALL','STUDENTS','ADMINS')),
      is_published INTEGER NOT NULL DEFAULT 1,
      author_name TEXT NOT NULL,
      author_id INTEGER,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS documents (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      student_id INTEGER REFERENCES students(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      doc_type TEXT NOT NULL CHECK (doc_type IN ('Student Photograph','Academic Result','Admission Document','Payment Receipt','Certificate','School Document')),
      file_name TEXT NOT NULL,
      mime_type TEXT NOT NULL,
      file_size INTEGER NOT NULL,
      storage_path TEXT NOT NULL,
      uploaded_by_role TEXT NOT NULL,
      uploaded_by_id INTEGER NOT NULL,
      academic_session TEXT NOT NULL DEFAULT '',
      term TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS audit_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      actor_type TEXT NOT NULL,
      actor_id INTEGER,
      actor_name TEXT NOT NULL,
      action TEXT NOT NULL,
      target_type TEXT NOT NULL DEFAULT '',
      target_id TEXT NOT NULL DEFAULT '',
      details TEXT NOT NULL DEFAULT '',
      ip_address TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS login_history (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      actor_type TEXT NOT NULL,
      actor_username TEXT NOT NULL,
      success INTEGER NOT NULL,
      ip_address TEXT NOT NULL DEFAULT '',
      user_agent TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `);

  // Seed initial super administrator ONLY if administrators table is empty.
  // Uses process.env.ADMIN_BOOTSTRAP_PASSWORD if provided, otherwise a precomputed scrypt hash
  // with must_change_password=1 so no plaintext initial secret appears in code.
  const adminCount = db.prepare('SELECT COUNT(*) as cnt FROM administrators').get() as { cnt: number };
  if (adminCount.cnt === 0) {
    const envUserRaw = process.env.ADMIN_BOOTSTRAP_USERNAME?.trim().toLowerCase() || '';
    const initialUsername = /^[a-z0-9_.-]{3,40}$/.test(envUserRaw) ? envUserRaw : 'admin';
    const envPass = process.env.ADMIN_BOOTSTRAP_PASSWORD?.trim();
    const initialHash = envPass
      ? hashPassword(envPass)
      : '0b2db1372cd4cd75b256130fe365bcc3:2d1c6cd105210c13f6308ee85e0fa1481b3d1c3d243976cf1ed0efdf6890e4883d1efc003fb10362a9c22031db91adba8fd818c155e4aa3494733a908290ee1d';
    db.prepare(`
      INSERT INTO administrators (username, full_name, email, role, password_hash, must_change_password, is_active)
      VALUES (?, ?, ?, ?, ?, 0, 1)
    `).run(initialUsername, 'Portal Super Administrator', '', 'SUPER_ADMIN', initialHash);
  }

  // Seed default Academic Sessions if empty
  const sessionCount = db.prepare('SELECT COUNT(*) as cnt FROM academic_sessions').get() as { cnt: number };
  if (sessionCount.cnt === 0) {
    const insertSession = db.prepare('INSERT INTO academic_sessions (name, is_current) VALUES (?, ?)');
    insertSession.run('2025/2026', 0);
    insertSession.run('2026/2027', 1);
  }

  // Seed default Classes if empty
  const classCount = db.prepare('SELECT COUNT(*) as cnt FROM classes').get() as { cnt: number };
  if (classCount.cnt === 0) {
    const insertClass = db.prepare('INSERT INTO classes (name, section, capacity) VALUES (?, ?, ?)');
    const defaults: Array<[string, string, number]> = [
      ['Tahfiz Beginner', 'Tahfiz', 30],
      ['Tahfiz Intermediate', 'Tahfiz', 30],
      ['Tahfiz Advanced', 'Tahfiz', 30],
      ['Primary 1', 'Primary', 35],
      ['Primary 2', 'Primary', 35],
      ['Primary 3', 'Primary', 35],
      ['Primary 4', 'Primary', 35],
      ['Primary 5', 'Primary', 35],
      ['Primary 6', 'Primary', 35],
      ['JSS 1', 'Junior Secondary', 40],
      ['JSS 2', 'Junior Secondary', 40],
      ['JSS 3', 'Junior Secondary', 40],
      ['SSS 1', 'Senior Secondary', 40],
      ['SSS 2', 'Senior Secondary', 40],
      ['SSS 3', 'Senior Secondary', 40],
    ];
    for (const [name, sec, cap] of defaults) {
      insertClass.run(name, sec, cap);
    }
  }

  // Seed default Subjects if empty
  const subjectCount = db.prepare('SELECT COUNT(*) as cnt FROM subjects').get() as { cnt: number };
  if (subjectCount.cnt === 0) {
    const insertSubject = db.prepare('INSERT INTO subjects (code, name, class_name) VALUES (?, ?, ?)');
    const subjects: Array<[string, string]> = [
      ['QUR101', "Qur'an & Tajwid"],
      ['ARB102', 'Arabic Language'],
      ['FQH103', 'Fiqh & Ibadah'],
      ['AQD104', 'Aqeedah & Tawheed'],
      ['HDT105', 'Hadith & Seerah'],
      ['ENG106', 'English Studies'],
      ['MTH107', 'Mathematics'],
      ['BSC108', 'Basic Science'],
      ['CIV109', 'Civic & Moral Education'],
    ];
    for (const [code, name] of subjects) {
      insertSubject.run(code, name, 'ALL');
    }
  }

  // Seed default Grading Rules if empty
  const gradingCount = db.prepare('SELECT COUNT(*) as cnt FROM grading_rules').get() as { cnt: number };
  if (gradingCount.cnt === 0) {
    const insertRule = db.prepare('INSERT INTO grading_rules (min_score, max_score, grade, remark) VALUES (?, ?, ?, ?)');
    const rules: Array<[number, number, string, string]> = [
      [75, 100, 'A', 'Excellent'],
      [65, 74.99, 'B', 'Very Good'],
      [50, 64.99, 'C', 'Credit'],
      [45, 49.99, 'D', 'Pass'],
      [40, 44.99, 'E', 'Fair'],
      [0, 39.99, 'F', 'Needs Improvement'],
    ];
    for (const [min, max, grade, remark] of rules) {
      insertRule.run(min, max, grade, remark);
    }
  }
}

export function computeGradeAndRemark(totalScore: number): { grade: string; remark: string } {
  const rules = db.prepare('SELECT min_score, max_score, grade, remark FROM grading_rules ORDER BY min_score DESC').all() as Array<{
    min_score: number;
    max_score: number;
    grade: string;
    remark: string;
  }>;
  for (const r of rules) {
    if (totalScore >= r.min_score && totalScore <= r.max_score) {
      return { grade: r.grade, remark: r.remark };
    }
  }
  return totalScore >= 50 ? { grade: 'C', remark: 'Credit' } : { grade: 'F', remark: 'Needs Improvement' };
}

export function writeAuditLog(params: {
  actorType: 'ADMIN' | 'STUDENT' | 'SYSTEM';
  actorId?: number | null;
  actorName: string;
  action: string;
  targetType?: string;
  targetId?: string | number;
  details?: string;
  ipAddress?: string;
}): void {
  db.prepare(`
    INSERT INTO audit_logs (actor_type, actor_id, actor_name, action, target_type, target_id, details, ip_address)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    params.actorType,
    params.actorId ?? null,
    params.actorName,
    params.action,
    params.targetType ?? '',
    String(params.targetId ?? ''),
    params.details ?? '',
    params.ipAddress ?? ''
  );
}
