import React, { useEffect, useState } from 'react';
import { Download, Eye, FileText, User, X } from 'lucide-react';
import { fetchProtectedFileUrl } from '../lib/api';

export const IslamicStarOrnament: React.FC<{ className?: string }> = ({ className = 'w-6 h-6' }) => (
  <svg viewBox="0 0 64 64" fill="none" className={className} aria-hidden="true">
    <rect x="14" y="14" width="36" height="36" stroke="currentColor" strokeWidth="2.2" />
    <rect
      x="14"
      y="14"
      width="36"
      height="36"
      transform="rotate(45 32 32)"
      stroke="currentColor"
      strokeWidth="2.2"
    />
    <circle cx="32" cy="32" r="7" fill="#C9A646" />
  </svg>
);

export const GeometricDivider: React.FC = () => (
  <div className="flex items-center gap-4 my-6" aria-hidden="true">
    <div className="h-px flex-1 bg-[#C9A646]/35" />
    <IslamicStarOrnament className="w-5 h-5 text-[#075B37]" />
    <div className="h-px flex-1 bg-[#C9A646]/35" />
  </div>
);

export const ProtectedPhoto: React.FC<{
  docId?: number | null;
  alt: string;
  className?: string;
  fallbackText?: string;
}> = ({ docId, alt, className = 'w-20 h-20 rounded-xl', fallbackText }) => {
  const [objectUrl, setObjectUrl] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let active = true;
    let localUrl: string | null = null;
    setFailed(false);
    setObjectUrl(null);

    if (!docId) return;

    fetchProtectedFileUrl(docId)
      .then((url) => {
        if (active) {
          localUrl = url;
          setObjectUrl(url);
        } else {
          URL.revokeObjectURL(url);
        }
      })
      .catch(() => {
        if (active) setFailed(true);
      });

    return () => {
      active = false;
      if (localUrl) URL.revokeObjectURL(localUrl);
    };
  }, [docId]);

  if (!docId || failed || !objectUrl) {
    const initials = (fallbackText || alt || 'ST')
      .split(' ')
      .filter(Boolean)
      .slice(0, 2)
      .map((s) => s[0]?.toUpperCase())
      .join('');
    return (
      <div
        className={`${className} flex items-center justify-center bg-[#F5F0E3] border border-[#C9A646]/40 text-[#075B37] font-serif font-bold select-none shrink-0`}
        aria-label={alt}
      >
        {initials ? <span>{initials}</span> : <User className="w-1/2 h-1/2" />}
      </div>
    );
  }

  return (
    <img
      src={objectUrl}
      alt={alt}
      referrerPolicy="no-referrer"
      className={`${className} object-cover border border-[#C9A646]/40 bg-[#F5F0E3] shrink-0`}
    />
  );
};

export const DocumentActions: React.FC<{
  docId: number;
  title: string;
  mimeType: string;
  fileName: string;
}> = ({ docId, title, mimeType, fileName }) => {
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState('');

  const handleDownload = async () => {
    setLoading(true);
    setErr('');
    try {
      const url = await fetchProtectedFileUrl(docId);
      const a = document.createElement('a');
      a.href = url;
      a.download = fileName;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 3000);
    } catch {
      setErr('Unable to download file.');
    } finally {
      setLoading(false);
    }
  };

  const handlePreview = async () => {
    setLoading(true);
    setErr('');
    try {
      const url = await fetchProtectedFileUrl(docId);
      setPreviewUrl(url);
    } catch {
      setErr('Unable to load preview.');
    } finally {
      setLoading(false);
    }
  };

  const closePreview = () => {
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setPreviewUrl(null);
  };

  return (
    <>
      <div className="inline-flex items-center gap-2">
        <button
          type="button"
          onClick={handlePreview}
          disabled={loading}
          className="inline-flex items-center gap-1.5 rounded-lg border border-[#075B37]/25 px-2.5 py-1.5 text-xs font-medium text-[#075B37] hover:bg-[#F5F0E3] transition-colors cursor-pointer whitespace-nowrap"
        >
          <Eye className="w-3.5 h-3.5" />
          Preview
        </button>
        <button
          type="button"
          onClick={handleDownload}
          disabled={loading}
          className="inline-flex items-center gap-1.5 rounded-lg bg-[#075B37] px-2.5 py-1.5 text-xs font-medium text-[#FFFDF5] hover:bg-[#128653] transition-colors cursor-pointer whitespace-nowrap"
        >
          <Download className="w-3.5 h-3.5" />
          Download
        </button>
      </div>
      {err && <span className="text-xs text-red-700 ml-2">{err}</span>}
      {previewUrl && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#183528]/70 p-4 backdrop-blur-xs">
          <div className="w-full max-w-3xl overflow-hidden rounded-xl border border-[#C9A646]/40 bg-[#FFFDF5] shadow-2xl">
            <div className="flex items-center justify-between border-b border-[#075B37]/15 bg-[#F5F0E3] px-5 py-3.5">
              <div className="flex items-center gap-2.5 min-w-0">
                <FileText className="w-4 h-4 text-[#075B37] shrink-0" />
                <h4 className="font-semibold text-sm text-[#183528] truncate">{title}</h4>
              </div>
              <button
                type="button"
                onClick={closePreview}
                className="rounded-lg p-1.5 text-[#183528]/70 hover:bg-[#075B37]/10 cursor-pointer"
                aria-label="Close preview"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="max-h-[75vh] overflow-auto bg-[#FFFDF5] p-4 flex items-center justify-center">
              {mimeType === 'application/pdf' ? (
                <iframe src={previewUrl} title={title} className="w-full h-[65vh] rounded-lg border border-[#075B37]/15" />
              ) : (
                <img src={previewUrl} alt={title} className="max-h-[65vh] rounded-lg object-contain" />
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
};
