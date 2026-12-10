import crypto from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import { db } from './db.ts';

export type AdminRole =
  | 'SUPER_ADMIN'
  | 'ADMISSION_OFFICER'
  | 'ACADEMIC_OFFICER'
  | 'FINANCE_OFFICER'
  | 'CLEARANCE_OFFICER';

export interface TokenPayload {
  sub: number;
  type: 'ADMIN' | 'STUDENT';
  role?: AdminRole;
  setupOnly?: boolean;
  exp: number;
  iat: number;
}

export interface AuthenticatedRequest extends Request {
  auth?: {
    id: number;
    type: 'ADMIN' | 'STUDENT';
    role?: AdminRole;
    setupOnly?: boolean;
    username: string;
    fullName: string;
  };
}

const SESSION_SECRET = process.env.SESSION_SECRET?.trim() || crypto.randomBytes(32).toString('hex');

export function signSessionToken(payload: Omit<TokenPayload, 'iat' | 'exp'>, ttlSeconds = 60 * 60 * 12): string {
  const now = Math.floor(Date.now() / 1000);
  const fullPayload: TokenPayload = {
    ...payload,
    iat: now,
    exp: now + ttlSeconds,
  };
  const encoded = Buffer.from(JSON.stringify(fullPayload)).toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(encoded).digest('base64url');
  return `${encoded}.${sig}`;
}

export function verifySessionToken(token: string): TokenPayload | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  if (!encoded || !sig) return null;
  try {
    const expectedSig = crypto.createHmac('sha256', SESSION_SECRET).update(encoded).digest('base64url');
    const sigBuf = Buffer.from(sig);
    const expectedBuf = Buffer.from(expectedSig);
    if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
      return null;
    }
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as TokenPayload;
    if (!parsed.exp || parsed.exp < Math.floor(Date.now() / 1000)) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

function extractBearerToken(req: Request): string | null {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) return null;
  const token = header.slice('Bearer '.length).trim();
  return token || null;
}

export function requireAuth(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
  const token = extractBearerToken(req);
  if (!token) {
    res.status(401).json({ error: 'Authentication required' });
    return;
  }
  const payload = verifySessionToken(token);
  if (!payload) {
    res.status(401).json({ error: 'Invalid or expired session' });
    return;
  }

  if (payload.type === 'ADMIN') {
    const admin = db
      .prepare('SELECT id, username, full_name, role, must_change_password, is_active FROM administrators WHERE id = ?')
      .get(payload.sub) as
      | {
          id: number;
          username: string;
          full_name: string;
          role: AdminRole;
          must_change_password: number;
          is_active: number;
        }
      | undefined;
    if (!admin || admin.is_active !== 1) {
      res.status(401).json({ error: 'Administrator account is inactive or not found' });
      return;
    }
    req.auth = {
      id: admin.id,
      type: 'ADMIN',
      role: admin.role,
      setupOnly: admin.must_change_password === 1 || payload.setupOnly === true,
      username: admin.username,
      fullName: admin.full_name,
    };
    next();
    return;
  }

  if (payload.type === 'STUDENT') {
    const student = db
      .prepare('SELECT id, reg_number, full_name, admission_status FROM students WHERE id = ?')
      .get(payload.sub) as
      | { id: number; reg_number: string; full_name: string; admission_status: string }
      | undefined;
    if (!student) {
      res.status(401).json({ error: 'Student account not found' });
      return;
    }
    if (student.admission_status === 'SUSPENDED') {
      res.status(403).json({ error: 'Your student account is currently suspended. Contact administration.' });
      return;
    }
    req.auth = {
      id: student.id,
      type: 'STUDENT',
      username: student.reg_number,
      fullName: student.full_name,
    };
    next();
    return;
  }

  res.status(401).json({ error: 'Unsupported session type' });
}

export function requireStudentAuth(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
  requireAuth(req, res, () => {
    if (!req.auth || req.auth.type !== 'STUDENT') {
      res.status(403).json({ error: 'Student access required' });
      return;
    }
    next();
  });
}

export function requireAdminAuth(allowedRoles?: AdminRole[], allowSetupOnly = false) {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction): void => {
    requireAuth(req, res, () => {
      if (!req.auth || req.auth.type !== 'ADMIN') {
        res.status(403).json({ error: 'Administrator access required' });
        return;
      }
      if (req.auth.setupOnly && !allowSetupOnly) {
        res.status(403).json({
          error: 'Initial password change required before accessing administration functions',
          code: 'FORCE_PASSWORD_CHANGE',
        });
        return;
      }
      if (allowedRoles && allowedRoles.length > 0) {
        if (!req.auth.role || (req.auth.role !== 'SUPER_ADMIN' && !allowedRoles.includes(req.auth.role))) {
          res.status(403).json({ error: 'You do not have permission for this administrative function' });
          return;
        }
      }
      next();
    });
  };
}
