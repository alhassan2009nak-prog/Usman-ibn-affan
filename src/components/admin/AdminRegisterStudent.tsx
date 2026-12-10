import React, { useEffect, useState } from 'react';
import { UserPlus } from 'lucide-react';
import { apiFetch } from '../../lib/api';
import { PhotoCaptureInput, type CompressedPhotoPayload } from '../PhotoCaptureInput';

interface MetaData {
  sessions: Array<{ id: number; name: string; is_current: number }>;
  classes: Array<{ id: number; name: string; section: string }>;
}

export const AdminRegisterStudent: React.FC<{ onRegistered: () => void }> = ({ onRegistered }) => {
  const [meta, setMeta] = useState<MetaData>({ sessions: [], classes: [] });
  const [photo, setPhoto] = useState<CompressedPhotoPayload | null>(null);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const [form, setForm] = useState({
    fullName: '',
    regNumber: '',
    dateOfBirth: '',
    gender: 'Male',
    address: '',
    parentName: '',
    parentPhone: '',
    emergencyContact: '',
    className: '',
    academicSection: '',
    yearOfEntrance: String(new Date().getFullYear()),
    admissionDate: new Date().toISOString().slice(0, 10),
    academicSession: '',
    admissionStatus: 'ACTIVE',
    initialPassword: '',
  });

  useEffect(() => {
    apiFetch<MetaData>('/api/admin/meta')
      .then((res) => {
        setMeta(res);
        const currentSess = res.sessions.find((s) => s.is_current === 1)?.name || res.sessions[0]?.name || '2026/2027';
        const firstClass = res.classes[0];
        setForm((prev) => ({
          ...prev,
          academicSession: prev.academicSession || currentSess,
          className: prev.className || firstClass?.name || 'Primary 1',
          academicSection: prev.academicSection || firstClass?.section || 'Primary',
        }));
      })
      .catch(() => undefined);
  }, []);

  const handleClassChange = (selectedClass: string) => {
    const match = meta.classes.find((c) => c.name === selectedClass);
    setForm((prev) => ({
      ...prev,
      className: selectedClass,
      academicSection: match?.section || prev.academicSection,
    }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setMessage(null);
    setSaving(true);
    try {
      await apiFetch('/api/admin/students', {
        method: 'POST',
        body: JSON.stringify({
          ...form,
          photoFile: photo
            ? {
                fileName: photo.fileName,
                mimeType: photo.mimeType,
                dataBase64: photo.dataBase64,
              }
            : null,
        }),
      });
      setMessage({
        type: 'success',
        text: `Student ${form.fullName} (${form.regNumber.toUpperCase()}) registered successfully.`,
      });
      setForm((prev) => ({
        ...prev,
        fullName: '',
        regNumber: '',
        dateOfBirth: '',
        address: '',
        parentName: '',
        parentPhone: '',
        emergencyContact: '',
        initialPassword: '',
      }));
      setPhoto(null);
      onRegistered();
    } catch (err) {
      setMessage({ type: 'error', text: err instanceof Error ? err.message : 'Registration failed.' });
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      {message && (
        <div
          className={`rounded-xl border px-4 py-3 text-sm font-medium ${
            message.type === 'success'
              ? 'border-[#128653]/35 bg-[#128653]/10 text-[#075B37]'
              : 'border-red-300 bg-red-50 text-red-800'
          }`}
        >
          {message.text}
        </div>
      )}

      {/* Photo Upload / Camera Capture */}
      <div className="rounded-2xl border border-[#075B37]/15 bg-[#FFFDF5] p-6">
        <h3 className="font-serif text-xl font-bold text-[#075B37] mb-1">Student Profile Photograph</h3>
        <p className="text-xs text-[#183528]/70 mb-4">
          Upload an existing image from your device or capture a live photograph using your camera.
        </p>
        <PhotoCaptureInput value={photo} onChange={setPhoto} />
      </div>

      {/* Personal Information */}
      <div className="rounded-2xl border border-[#075B37]/15 bg-[#FFFDF5] p-6">
        <h3 className="font-serif text-xl font-bold text-[#075B37] mb-4">Personal Information</h3>
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-semibold mb-1">Full Name *</label>
            <input
              type="text"
              required
              value={form.fullName}
              onChange={(e) => setForm({ ...form, fullName: e.target.value })}
              placeholder="e.g. Aisha Muhammad Bello"
              className="w-full rounded-lg border border-[#075B37]/25 bg-white px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Registration Number *</label>
            <input
              type="text"
              required
              value={form.regNumber}
              onChange={(e) => setForm({ ...form, regNumber: e.target.value.toUpperCase() })}
              placeholder="e.g. UIA/2026/001"
              className="w-full rounded-lg border border-[#075B37]/25 bg-white px-3 py-2 text-sm font-mono uppercase"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Date of Birth</label>
            <input
              type="date"
              value={form.dateOfBirth}
              onChange={(e) => setForm({ ...form, dateOfBirth: e.target.value })}
              className="w-full rounded-lg border border-[#075B37]/25 bg-white px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Gender</label>
            <select
              value={form.gender}
              onChange={(e) => setForm({ ...form, gender: e.target.value })}
              className="w-full rounded-lg border border-[#075B37]/25 bg-white px-3 py-2 text-sm"
            >
              <option value="Male">Male</option>
              <option value="Female">Female</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Parent / Guardian Name</label>
            <input
              type="text"
              value={form.parentName}
              onChange={(e) => setForm({ ...form, parentName: e.target.value })}
              className="w-full rounded-lg border border-[#075B37]/25 bg-white px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Parent / Guardian Phone</label>
            <input
              type="tel"
              value={form.parentPhone}
              onChange={(e) => setForm({ ...form, parentPhone: e.target.value })}
              className="w-full rounded-lg border border-[#075B37]/25 bg-white px-3 py-2 text-sm font-mono"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Emergency Contact</label>
            <input
              type="text"
              value={form.emergencyContact}
              onChange={(e) => setForm({ ...form, emergencyContact: e.target.value })}
              className="w-full rounded-lg border border-[#075B37]/25 bg-white px-3 py-2 text-sm"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold mb-1">Residential Address</label>
            <input
              type="text"
              value={form.address}
              onChange={(e) => setForm({ ...form, address: e.target.value })}
              className="w-full rounded-lg border border-[#075B37]/25 bg-white px-3 py-2 text-sm"
            />
          </div>
        </div>
      </div>

      {/* Academic & Account Information */}
      <div className="rounded-2xl border border-[#075B37]/15 bg-[#FFFDF5] p-6">
        <h3 className="font-serif text-xl font-bold text-[#075B37] mb-4">Academic &amp; Account Information</h3>
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-semibold mb-1">Class *</label>
            <select
              required
              value={form.className}
              onChange={(e) => handleClassChange(e.target.value)}
              className="w-full rounded-lg border border-[#075B37]/25 bg-white px-3 py-2 text-sm"
            >
              {meta.classes.map((c) => (
                <option key={c.id} value={c.name}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Academic Section *</label>
            <input
              type="text"
              required
              value={form.academicSection}
              onChange={(e) => setForm({ ...form, academicSection: e.target.value })}
              className="w-full rounded-lg border border-[#075B37]/25 bg-white px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Academic Session *</label>
            <select
              required
              value={form.academicSession}
              onChange={(e) => setForm({ ...form, academicSession: e.target.value })}
              className="w-full rounded-lg border border-[#075B37]/25 bg-white px-3 py-2 text-sm"
            >
              {meta.sessions.map((s) => (
                <option key={s.id} value={s.name}>
                  {s.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Year of Entrance</label>
            <input
              type="text"
              required
              value={form.yearOfEntrance}
              onChange={(e) => setForm({ ...form, yearOfEntrance: e.target.value })}
              className="w-full rounded-lg border border-[#075B37]/25 bg-white px-3 py-2 text-sm font-mono"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Admission Date</label>
            <input
              type="date"
              required
              value={form.admissionDate}
              onChange={(e) => setForm({ ...form, admissionDate: e.target.value })}
              className="w-full rounded-lg border border-[#075B37]/25 bg-white px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Admission Status</label>
            <select
              value={form.admissionStatus}
              onChange={(e) => setForm({ ...form, admissionStatus: e.target.value })}
              className="w-full rounded-lg border border-[#075B37]/25 bg-white px-3 py-2 text-sm"
            >
              <option value="ACTIVE">ACTIVE</option>
              <option value="APPROVED">APPROVED</option>
              <option value="PENDING">PENDING</option>
            </select>
          </div>
          <div className="sm:col-span-2 lg:col-span-3 pt-2 border-t border-[#075B37]/10 grid sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold mb-1">Student Login Username</label>
              <input
                type="text"
                readOnly
                value={form.regNumber || 'Assigned from Registration Number'}
                className="w-full rounded-lg border border-[#075B37]/15 bg-[#F5F0E3] px-3 py-2 text-sm font-mono text-[#183528]/70"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Initial Student Password * (min. 6 chars)</label>
              <input
                type="password"
                required
                minLength={6}
                value={form.initialPassword}
                onChange={(e) => setForm({ ...form, initialPassword: e.target.value })}
                placeholder="Set temporary login password"
                className="w-full rounded-lg border border-[#075B37]/25 bg-white px-3 py-2 text-sm"
              />
            </div>
          </div>
        </div>
      </div>

      <div className="flex justify-end">
        <button
          type="submit"
          disabled={saving}
          className="inline-flex items-center gap-2 rounded-lg bg-[#075B37] px-6 py-3 text-sm font-semibold text-[#FFFDF5] hover:bg-[#128653] disabled:opacity-50 cursor-pointer"
        >
          <UserPlus className="w-4 h-4 text-[#C9A646]" />
          {saving ? 'Registering Student...' : 'Register New Student'}
        </button>
      </div>
    </form>
  );
};
