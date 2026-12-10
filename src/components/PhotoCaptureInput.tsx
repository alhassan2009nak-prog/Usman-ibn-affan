import React, { useEffect, useRef, useState } from 'react';
import { Camera, RefreshCw, Upload, X } from 'lucide-react';

export interface CompressedPhotoPayload {
  fileName: string;
  mimeType: string;
  dataBase64: string;
  previewUrl: string;
  sizeKB: number;
}

interface Props {
  value: CompressedPhotoPayload | null;
  onChange: (photo: CompressedPhotoPayload | null) => void;
  existingPreviewUrl?: string | null;
}

async function compressImageSource(source: HTMLImageElement | HTMLVideoElement, fileName: string): Promise<CompressedPhotoPayload> {
  const maxDim = 640;
  const rawW = source instanceof HTMLVideoElement ? source.videoWidth : source.naturalWidth;
  const rawH = source instanceof HTMLVideoElement ? source.videoHeight : source.naturalHeight;
  const scale = Math.min(1, maxDim / Math.max(rawW, rawH, 1));
  const width = Math.max(1, Math.round(rawW * scale));
  const height = Math.max(1, Math.round(rawH * scale));

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Unable to process image.');
  ctx.drawImage(source, 0, 0, width, height);

  const dataUrl = canvas.toDataURL('image/jpeg', 0.85);
  const approxBytes = Math.round(((dataUrl.length - 'data:image/jpeg;base64,'.length) * 3) / 4);
  return {
    fileName: fileName.replace(/\.[^.]+$/, '') + '.jpg',
    mimeType: 'image/jpeg',
    dataBase64: dataUrl,
    previewUrl: dataUrl,
    sizeKB: Math.max(1, Math.round(approxBytes / 1024)),
  };
}

export const PhotoCaptureInput: React.FC<Props> = ({ value, onChange, existingPreviewUrl }) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const [cameraOpen, setCameraOpen] = useState(false);
  const [cameraError, setCameraError] = useState('');
  const [processing, setProcessing] = useState(false);

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setCameraOpen(false);
  };

  useEffect(() => {
    return () => {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
      }
    };
  }, []);

  const handleFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setCameraError('');
    if (!['image/jpeg', 'image/jpg', 'image/png'].includes(file.type.toLowerCase())) {
      setCameraError('Please select a JPG, JPEG, or PNG photograph.');
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      setCameraError('Selected image is too large (max 10 MB before compression).');
      return;
    }

    setProcessing(true);
    try {
      const url = URL.createObjectURL(file);
      const img = new Image();
      await new Promise<void>((resolve, reject) => {
        img.onload = () => resolve();
        img.onerror = () => reject(new Error('Failed to load selected photograph.'));
        img.src = url;
      });
      const compressed = await compressImageSource(img, file.name);
      URL.revokeObjectURL(url);
      onChange(compressed);
    } catch (err) {
      setCameraError(err instanceof Error ? err.message : 'Unable to process image.');
    } finally {
      setProcessing(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const openCamera = async () => {
    setCameraError('');
    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraError('Camera access is not supported on this browser. Use Upload Photograph instead.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: { ideal: 720 }, height: { ideal: 720 } },
        audio: false,
      });
      streamRef.current = stream;
      setCameraOpen(true);
      setTimeout(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.play().catch(() => undefined);
        }
      }, 60);
    } catch {
      setCameraError('Camera permission denied or no camera available. Please allow camera access or upload a photo.');
    }
  };

  const capturePhoto = async () => {
    if (!videoRef.current) return;
    setProcessing(true);
    try {
      const compressed = await compressImageSource(videoRef.current, `student_capture_${Date.now()}.jpg`);
      onChange(compressed);
      stopCamera();
    } catch (err) {
      setCameraError(err instanceof Error ? err.message : 'Failed to capture photograph.');
    } finally {
      setProcessing(false);
    }
  };

  const displaySrc = value?.previewUrl || existingPreviewUrl || null;

  return (
    <div className="space-y-3">
      <div className="flex flex-col sm:flex-row sm:items-center gap-4">
        <div className="w-28 h-28 rounded-xl border border-[#C9A646]/45 bg-[#F5F0E3] overflow-hidden flex items-center justify-center shrink-0">
          {displaySrc ? (
            <img src={displaySrc} alt="Student preview" className="w-full h-full object-cover" />
          ) : (
            <div className="text-center px-2">
              <Camera className="w-6 h-6 text-[#075B37]/50 mx-auto" />
              <span className="mt-1 block text-[11px] text-[#183528]/60">No photo</span>
            </div>
          )}
        </div>

        <div className="space-y-2.5">
          <div className="flex flex-wrap gap-2">
            <input
              ref={fileInputRef}
              type="file"
              accept="image/jpeg,image/jpg,image/png"
              onChange={handleFileSelect}
              className="hidden"
            />
            <button
              type="button"
              disabled={processing}
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-2 rounded-lg border border-[#075B37]/30 bg-[#FFFDF5] px-3.5 py-2 text-xs font-semibold text-[#075B37] hover:bg-[#F5F0E3] transition-colors cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5" />
              {value ? 'Change Photograph' : 'Upload Photograph'}
            </button>
            <button
              type="button"
              disabled={processing}
              onClick={openCamera}
              className="inline-flex items-center gap-2 rounded-lg bg-[#075B37] px-3.5 py-2 text-xs font-semibold text-[#FFFDF5] hover:bg-[#128653] transition-colors cursor-pointer"
            >
              <Camera className="w-3.5 h-3.5" />
              Take Photograph
            </button>
            {value && (
              <button
                type="button"
                onClick={() => onChange(null)}
                className="inline-flex items-center gap-1 rounded-lg border border-red-200 px-3 py-2 text-xs font-medium text-red-700 hover:bg-red-50 transition-colors cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
                Remove
              </button>
            )}
          </div>
          <p className="text-xs text-[#183528]/65">
            Supports JPG, JPEG, PNG. Large images are automatically compressed before saving.
            {value ? ` Ready: ${value.fileName} (${value.sizeKB} KB)` : ''}
          </p>
          {cameraError && <p className="text-xs font-medium text-red-700">{cameraError}</p>}
        </div>
      </div>

      {cameraOpen && (
        <div className="rounded-xl border border-[#075B37]/25 bg-[#183528] p-4 text-[#FFFDF5]">
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-semibold tracking-wide text-[#C9A646]">Live Camera Capture</span>
            <button
              type="button"
              onClick={stopCamera}
              className="rounded-md p-1 text-[#FFFDF5]/70 hover:bg-white/10 cursor-pointer"
              aria-label="Close camera"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="overflow-hidden rounded-lg bg-black max-w-md mx-auto">
            <video ref={videoRef} playsInline muted className="w-full h-64 object-cover" />
          </div>
          <div className="mt-3 flex justify-center gap-3">
            <button
              type="button"
              onClick={capturePhoto}
              disabled={processing}
              className="inline-flex items-center gap-2 rounded-lg bg-[#C9A646] px-4 py-2 text-xs font-bold text-[#183528] hover:bg-[#d8b85e] transition-colors cursor-pointer"
            >
              <Camera className="w-4 h-4" />
              Capture Photo
            </button>
            <button
              type="button"
              onClick={stopCamera}
              className="inline-flex items-center gap-2 rounded-lg border border-white/25 px-4 py-2 text-xs font-medium text-[#FFFDF5] hover:bg-white/10 transition-colors cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Cancel
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
