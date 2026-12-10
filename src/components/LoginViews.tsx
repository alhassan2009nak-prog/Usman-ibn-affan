import React, { useState } from 'react';
import { ArrowLeft, Eye, EyeOff, GraduationCap, KeyRound, Lock, ShieldCheck } from 'lucide-react';
import { apiFetch, setSessionToken, type AdminUser, type StudentProfile } from '../lib/api';

interface StudentLoginProps {
  onBack: () => void;
  onSuccess: (student: StudentProfile, mustChangePassword: boolean) => void;
}

export const StudentLoginView: React.FC<StudentLoginProps> = ({ onBack, onSuccess }) => {
  const [regNumber, setRegNumber] = useState('');
  const [password, setPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const [showForgot, setShowForgot] = useState(false);
  const [forgotReg, setForgotReg] = useState('');
  const [forgotMessage, setForgotMessage] = useState('');
  const [forgotLoading, setForgotLoading] = useState(false);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await apiFetch<{
        token: string;
        mustChangePassword: boolean;
        student: StudentProfile;
      }>('/api/student/login', {
        method: 'POST',
        body: JSON.stringify({ regNumber, password }),
      });
      setSessionToken(res.token);
      onSuccess(res.student, res.mustChangePassword);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sign in failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleForgotSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setForgotLoading(true);
    setForgotMessage('');
    try {
      const res = await apiFetch<{ message: string }>('/api/student/forgot-password', {
        method: 'POST',
        body: JSON.stringify({ regNumber: forgotReg }),
      });
      setForgotMessage(res.message);
    } catch (err) {
      setForgotMessage(err instanceof Error ? err.message : 'Unable to submit request.');
    } finally {
      setForgotLoading(false);
    }
  };

  return (
    <div className="min-h-screen islamic-lattice-light flex flex-col justify-center px-4 py-10">
      <div className="mx-auto w-full max-w-md">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-2 text-xs font-semibold text-[#075B37] hover:text-[#128653] mb-6 cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to Portal Home
        </button>

        <div className="rounded-2xl border border-[#075B37]/20 bg-[#FFFDF5] p-7 sm:p-8 shadow-sm">
          <div className="flex items-center gap-3 mb-6">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#075B37] text-[#C9A646]">
              <GraduationCap className="w-6 h-6" />
            </div>
            <div>
              <h1 className="font-serif text-2xl font-bold text-[#075B37]">Student Portal Login</h1>
              <p className="text-xs text-[#183528]/70">Usman Ibn Affan – Alwasiyya</p>
            </div>
          </div>

          {!showForgot ? (
            <form onSubmit={handleLogin} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-[#183528] mb-1.5">
                  Registration Number
                </label>
                <input
                  type="text"
                  required
                  value={regNumber}
                  onChange={(e) => setRegNumber(e.target.value)}
                  placeholder="e.g. UIA/2026/001"
                  className="w-full rounded-lg border border-[#075B37]/25 bg-white px-3.5 py-2.5 text-sm font-mono text-[#183528] focus:border-[#075B37] focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#183528] mb-1.5">Password</label>
                <div className="relative">
                  <input
                    type={showPass ? 'text' : 'password'}
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter your student password"
                    className="w-full rounded-lg border border-[#075B37]/25 bg-white px-3.5 py-2.5 pr-10 text-sm text-[#183528] focus:border-[#075B37] focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPass(!showPass)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-[#183528]/50 hover:text-[#075B37] cursor-pointer"
                    aria-label="Toggle password visibility"
                  >
                    {showPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              {error && (
                <div className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-800">
                  {error}
                </div>
              )}

              <button
                type="submit"
                disabled={loading}
                className="w-full rounded-lg bg-[#075B37] py-2.5 text-sm font-semibold text-[#FFFDF5] hover:bg-[#128653] transition-colors disabled:opacity-60 cursor-pointer"
              >
                {loading ? 'Authenticating...' : 'Login to Student Portal'}
              </button>

              <div className="pt-2 text-center">
                <button
                  type="button"
                  onClick={() => {
                    setShowForgot(true);
                    setError('');
                  }}
                  className="text-xs font-semibold text-[#128653] hover:underline cursor-pointer"
                >
                  Forgot Password?
                </button>
              </div>
            </form>
          ) : (
            <form onSubmit={handleForgotSubmit} className="space-y-4">
              <p className="text-xs leading-relaxed text-[#183528]/75">
                Enter your student registration number to request a password reset from the school
                administration office.
              </p>
              <div>
                <label className="block text-xs font-semibold text-[#183528] mb-1.5">
                  Registration Number
                </label>
                <input
                  type="text"
                  required
                  value={forgotReg}
                  onChange={(e) => setForgotReg(e.target.value)}
                  placeholder="e.g. UIA/2026/001"
                  className="w-full rounded-lg border border-[#075B37]/25 bg-white px-3.5 py-2.5 text-sm font-mono text-[#183528] focus:border-[#075B37] focus:outline-none"
                />
              </div>

              {forgotMessage && (
                <div className="rounded-lg border border-[#128653]/30 bg-[#F5F0E3] px-3.5 py-2.5 text-xs text-[#075B37]">
                  {forgotMessage}
                </div>
              )}

              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setShowForgot(false)}
                  className="flex-1 rounded-lg border border-[#075B37]/25 py-2.5 text-xs font-semibold text-[#075B37] hover:bg-[#F5F0E3] cursor-pointer"
                >
                  Back to Login
                </button>
                <button
                  type="submit"
                  disabled={forgotLoading}
                  className="flex-1 rounded-lg bg-[#075B37] py-2.5 text-xs font-semibold text-[#FFFDF5] hover:bg-[#128653] disabled:opacity-60 cursor-pointer"
                >
                  {forgotLoading ? 'Submitting...' : 'Request Reset'}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};

interface AdminLoginProps {
  onBack: () => void;
  onSuccess: (admin: AdminUser) => void;
}

export const AdminLoginView: React.FC<AdminLoginProps> = ({ onBack, onSuccess }) => {
  const [password, setPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  // Mandatory first-login credentials setup gate
  const [mustChange, setMustChange] = useState(false);
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await apiFetch<{
        token: string;
        mustChangePassword: boolean;
        admin: AdminUser;
      }>('/api/admin/login', {
        method: 'POST',
        body: JSON.stringify({ password }),
      });
      setSessionToken(res.token);
      if (res.mustChangePassword) {
        setMustChange(true);
      } else {
        onSuccess(res.admin);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Login failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleForceChange = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (newPassword.length < 8) {
      setError('New administrator password must be at least 8 characters long.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('New password and confirmation do not match.');
      return;
    }
    setLoading(true);
    try {
      const res = await apiFetch<{
        token: string;
        mustChangePassword: boolean;
        admin: AdminUser;
      }>('/api/admin/force-change-password', {
        method: 'POST',
        body: JSON.stringify({
          currentPassword: password,
          newPassword,
        }),
      });
      setSessionToken(res.token);
      onSuccess(res.admin);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update administrator password.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen islamic-lattice-green flex flex-col justify-center px-4 py-10">
      <div className="mx-auto w-full max-w-md">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-2 text-xs font-semibold text-[#C9A646] hover:text-[#FFFDF5] mb-6 cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to Portal Home
        </button>

        <div className="rounded-2xl border border-[#C9A646]/40 bg-[#FFFDF5] p-7 sm:p-8 shadow-xl">
          <div className="flex items-center gap-3 mb-6">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#075B37] text-[#C9A646]">
              {mustChange ? <KeyRound className="w-6 h-6" /> : <ShieldCheck className="w-6 h-6" />}
            </div>
            <div>
              <h1 className="font-serif text-2xl font-bold text-[#075B37]">
                {mustChange ? 'Create New Administrator Password' : 'Administration Login'}
              </h1>
              <p className="text-xs text-[#183528]/70">Authorized Staff Access Only</p>
            </div>
          </div>

          {!mustChange ? (
            <form onSubmit={handleLogin} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-[#183528] mb-1.5">
                  Administrator Password
                </label>
                <div className="relative">
                  <input
                    type={showPass ? 'text' : 'password'}
                    required
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter administrator password"
                    className="w-full rounded-lg border border-[#075B37]/25 bg-white px-3.5 py-2.5 pr-10 text-sm text-[#183528] focus:border-[#075B37] focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPass(!showPass)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-[#183528]/50 hover:text-[#075B37] cursor-pointer"
                    aria-label="Toggle password visibility"
                  >
                    {showPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              {error && (
                <div className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-800">
                  {error}
                </div>
              )}

              <button
                type="submit"
                disabled={loading}
                className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-[#075B37] py-2.5 text-sm font-semibold text-[#FFFDF5] hover:bg-[#128653] transition-colors disabled:opacity-60 cursor-pointer"
              >
                <Lock className="w-4 h-4 text-[#C9A646]" />
                {loading ? 'Verifying Password...' : 'Sign In to Administration'}
              </button>
            </form>
          ) : (
            <form onSubmit={handleForceChange} className="space-y-4">
              <div className="rounded-lg border border-[#C9A646]/45 bg-[#F5F0E3] p-3.5 text-xs leading-relaxed text-[#183528]">
                First-time setup detected. Replace the initial setup password with a strong personal
                administrator password before accessing administration tools.
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#183528] mb-1.5">
                  New Administrator Password (min. 8 characters)
                </label>
                <input
                  type="password"
                  required
                  minLength={8}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Enter strong new password"
                  className="w-full rounded-lg border border-[#075B37]/25 bg-white px-3.5 py-2.5 text-sm text-[#183528] focus:border-[#075B37] focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#183528] mb-1.5">
                  Confirm New Password
                </label>
                <input
                  type="password"
                  required
                  minLength={8}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Re-enter new password"
                  className="w-full rounded-lg border border-[#075B37]/25 bg-white px-3.5 py-2.5 text-sm text-[#183528] focus:border-[#075B37] focus:outline-none"
                />
              </div>

              {error && (
                <div className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-800">
                  {error}
                </div>
              )}

              <button
                type="submit"
                disabled={loading}
                className="w-full rounded-lg bg-[#075B37] py-2.5 text-sm font-semibold text-[#FFFDF5] hover:bg-[#128653] transition-colors disabled:opacity-60 cursor-pointer"
              >
                {loading ? 'Updating Password...' : 'Save Password & Enter Dashboard'}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
