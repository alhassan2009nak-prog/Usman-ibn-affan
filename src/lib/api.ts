// In-memory session token management (never persisted to localStorage or sessionStorage)
let activeToken: string | null = null;

export function setSessionToken(token: string | null): void {
  activeToken = token;
}

export function getSessionToken(): string | null {
  return activeToken;
}

export class ApiError extends Error {
  status: number;
  code?: string;
  constructor(message: string, status: number, code?: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export async function apiFetch<T>(url: string, options: RequestInit = {}): Promise<T> {
  const headers = new Headers(options.headers);
  if (activeToken) {
    headers.set('Authorization', `Bearer ${activeToken}`);
  }
  if (typeof options.body === 'string' && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const res = await fetch(url, { ...options, headers });
  const text = await res.text();
  let data: Record<string, unknown> = {};
  try {
    data = text ? JSON.parse(text) : {};
  } catch {
    data = { error: text || 'Unexpected server response' };
  }

  if (!res.ok) {
    throw new ApiError(
      String(data.error || `Request failed (${res.status})`),
      res.status,
      typeof data.code === 'string' ? data.code : undefined
    );
  }
  return data as T;
}

export async function fetchProtectedFileUrl(docId: number): Promise<string> {
  const headers = new Headers();
  if (activeToken) {
    headers.set('Authorization', `Bearer ${activeToken}`);
  }
  const res = await fetch(`/api/files/${docId}`, { headers });
  if (!res.ok) {
    throw new Error('Unable to load document');
  }
  const blob = await res.blob();
  return URL.createObjectURL(blob);
}

export type AdminRole =
  | 'SUPER_ADMIN'
  | 'ADMISSION_OFFICER'
  | 'ACADEMIC_OFFICER'
  | 'FINANCE_OFFICER'
  | 'CLEARANCE_OFFICER';

export interface AdminUser {
  id: number;
  username: string;
  fullName: string;
  email: string;
  role: AdminRole;
}

export interface StudentProfile {
  id: number;
  reg_number: string;
  full_name: string;
  date_of_birth: string;
  gender: string;
  photo_doc_id: number | null;
  address: string;
  parent_name: string;
  parent_phone: string;
  emergency_contact: string;
  class_name: string;
  academic_section: string;
  year_of_entrance: string;
  admission_date: string;
  academic_session: string;
  admission_status: 'PENDING' | 'APPROVED' | 'ACTIVE' | 'SUSPENDED' | 'GRADUATED';
  must_change_password?: number;
  reset_requested?: number;
  reset_requested_at?: string | null;
  created_at?: string;
}

export interface StudentResult {
  id: number;
  student_id?: number;
  reg_number?: string;
  full_name?: string;
  class_name?: string;
  academic_session: string;
  term: string;
  subject_name: string;
  first_ca: number;
  second_ca: number;
  exam_score: number;
  total_score: number;
  grade: string;
  teacher_remark: string;
  published?: number;
  published_at?: string | null;
}

export interface PaymentRecord {
  id: number;
  student_id?: number;
  reg_number?: string;
  full_name?: string;
  class_name?: string;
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
}

export interface ClearanceRecord {
  id: number;
  student_id: number;
  reg_number?: string;
  full_name?: string;
  class_name?: string;
  academic_section?: string;
  academic_session: string;
  category: string;
  status: 'Approved' | 'Pending' | 'Not Approved';
  approved_by: string;
  approved_at: string | null;
  remarks: string;
  updated_at: string;
}

export interface AnnouncementRecord {
  id: number;
  title: string;
  category: string;
  content: string;
  target_audience: string;
  is_published: number;
  author_name: string;
  created_at: string;
}

export interface DocumentRecord {
  id: number;
  student_id: number | null;
  student_name?: string | null;
  reg_number?: string | null;
  title: string;
  doc_type: string;
  file_name: string;
  mime_type: string;
  file_size: number;
  academic_session: string;
  term: string;
  created_at: string;
}

export const ROLE_LABELS: Record<AdminRole, string> = {
  SUPER_ADMIN: 'Super Administrator',
  ADMISSION_OFFICER: 'Admission Officer',
  ACADEMIC_OFFICER: 'Academic Officer',
  FINANCE_OFFICER: 'Finance Officer',
  CLEARANCE_OFFICER: 'Clearance Officer',
};
