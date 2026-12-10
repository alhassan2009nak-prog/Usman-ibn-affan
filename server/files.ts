import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

export const UPLOADS_DIR = path.resolve(process.cwd(), 'uploads');
if (!fs.existsSync(UPLOADS_DIR)) {
  fs.mkdirSync(UPLOADS_DIR, { recursive: true });
}

const MAX_FILE_BYTES = 5 * 1024 * 1024; // 5 MB

const ALLOWED_MIME: Record<string, { ext: string; magic: (buf: Buffer) => boolean }> = {
  'image/jpeg': {
    ext: '.jpg',
    magic: (buf) => buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff,
  },
  'image/jpg': {
    ext: '.jpg',
    magic: (buf) => buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff,
  },
  'image/png': {
    ext: '.png',
    magic: (buf) =>
      buf.length >= 8 &&
      buf[0] === 0x89 &&
      buf[1] === 0x50 &&
      buf[2] === 0x4e &&
      buf[3] === 0x47 &&
      buf[4] === 0x0d &&
      buf[5] === 0x0a &&
      buf[6] === 0x1a &&
      buf[7] === 0x0a,
  },
  'application/pdf': {
    ext: '.pdf',
    magic: (buf) => buf.length >= 4 && buf.subarray(0, 4).toString('ascii') === '%PDF',
  },
};

export function saveUploadedBase64File(params: {
  dataBase64: string;
  mimeType: string;
  originalName: string;
  imagesOnly?: boolean;
}): { storagePath: string; fileSize: number; sanitizedName: string; normalizedMime: string } {
  const normalizedMime = params.mimeType.toLowerCase().trim();
  const rule = ALLOWED_MIME[normalizedMime];
  if (!rule) {
    throw new Error('Unsupported file type. Allowed formats: PDF, JPG, JPEG, PNG.');
  }
  if (params.imagesOnly && normalizedMime === 'application/pdf') {
    throw new Error('Only JPG, JPEG, or PNG photographs are allowed here.');
  }

  const base64Body = params.dataBase64.includes(',')
    ? params.dataBase64.slice(params.dataBase64.indexOf(',') + 1)
    : params.dataBase64;
  const buffer = Buffer.from(base64Body, 'base64');

  if (buffer.length === 0) {
    throw new Error('Uploaded file is empty.');
  }
  if (buffer.length > MAX_FILE_BYTES) {
    throw new Error('File exceeds maximum allowed size of 5 MB.');
  }
  if (!rule.magic(buffer)) {
    throw new Error('File contents do not match the declared file type.');
  }

  const safeBase = path.basename(params.originalName || 'upload').replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 80);
  const fileKey = `${crypto.randomUUID()}${rule.ext}`;
  const resolved = path.resolve(UPLOADS_DIR, fileKey);
  if (!resolved.startsWith(UPLOADS_DIR + path.sep)) {
    throw new Error('Invalid storage path.');
  }

  fs.writeFileSync(resolved, buffer);
  return {
    storagePath: fileKey,
    fileSize: buffer.length,
    sanitizedName: safeBase,
    normalizedMime: normalizedMime === 'image/jpg' ? 'image/jpeg' : normalizedMime,
  };
}

export function resolveSafeUploadPath(storagePath: string): string {
  const cleaned = path.basename(storagePath);
  const resolved = path.resolve(UPLOADS_DIR, cleaned);
  if (!resolved.startsWith(UPLOADS_DIR + path.sep)) {
    throw new Error('Forbidden path');
  }
  return resolved;
}

export function deleteStoredFileIfExists(storagePath: string): void {
  try {
    const resolved = resolveSafeUploadPath(storagePath);
    if (fs.existsSync(resolved)) {
      fs.unlinkSync(resolved);
    }
  } catch {
    // Ignore missing cleanup errors
  }
}
