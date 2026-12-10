import React, { useCallback, useEffect, useState } from 'react';
import { Cloud, KeyRound, Shield, UserPlus } from 'lucide-react';
import { apiFetch, ROLE_LABELS, type AdminRole, type AdminUser } from '../../lib/api';
import { auth, listCloudBackupSnapshots, saveCloudBackupSnapshot, signInWithGoogle } from '../../lib/firebase';

interface StaffRow {
  id: number;
  username: string;
  full_name: string;
  email: string;
  role: AdminRole;
  is_active: number;
  created_at: string;
}

interface AuditLogRow {
  id: number;
  actor_type: string;
  actor_name: string;
  action: string;
  details: string;
  ip_address: string;
  created_at: string;
}

interface LoginHistoryRow {
  id: number;
  actor_type: string;
  actor_username: string;
  success: number;
  ip_address: string;
  created_at: string;
}

export const AdminSettingsLogs: React.FC<{
  admin: AdminUser;
  onAdminUpdated: (next: AdminUser) => void;
}> = ({ admin, onAdminUpdated }) => {
  const isSuper = admin.role === 'SUPER_ADMIN';
  const [tab, setTab] = useState<'account' | 'staff' | 'logs' | 'sessions'>('account');
  const [toast, setToast] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Own profile + password
  const [fullName, setFullName] = useState(admin.fullName);
  const [email, setEmail] = useState(admin.email || '');
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');

  // Staff + logs
  const [staff, setStaff] = useState<StaffRow[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogRow[]>([]);
  const [loginHistory, setLoginHistory] = useState<LoginHistoryRow[]>([]);

  // New staff form
  const [newStaffName, setNewStaffName] = useState('');
  const [newStaffEmail, setNewStaffEmail] = useState('');
  const [newStaffRole, setNewStaffRole] = useState<AdminRole>('ACADEMIC_OFFICER');
  const [newStaffPass, setNewStaffPass] = useState('');

  // Academic sessions
  const [sessions, setSessions] = useState<Array<{ id: number; name: string; is_current: number }>>([]);
  const [newSessName, setNewSessName] = useState('');

  // Cloud Firestore snapshot sync
  const [cloudUserEmail, setCloudUserEmail] = useState<string | null>(auth.currentUser?.email || null);
  const [cloudSnaps, setCloudSnaps] = useState<Array<{ id: string; summaryTitle: string; studentCount: number; resultCount: number }>>([]);

  const notify = (type: 'success' | 'error', text: string) => {
    setToast({ type, text });
    setTimeout(() => setToast(null), 4500);
  };

  const loadData = useCallback(async () => {
    try {
      const metaRes = await apiFetch<{ sessions: Array<{ id: number; name: string; is_current: number }> }>('/api/admin/meta');
      setSessions(metaRes.sessions);

      if (isSuper) {
        const [stRes, logRes, histRes] = await Promise.all([
          apiFetch<{ staff: StaffRow[] }>('/api/admin/staff'),
          apiFetch<{ logs: AuditLogRow[] }>('/api/admin/audit-logs'),
          apiFetch<{ history: LoginHistoryRow[] }>('/api/admin/login-history'),
        ]);
        setStaff(stRes.staff);
        setAuditLogs(logRes.logs);
        setLoginHistory(histRes.history);
      }
    } catch {
      // Ignore role-restricted tabs
    }
  }, [isSuper]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleProfileSave = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await apiFetch<{ admin: { id: number; username: string; full_name: string; email: string; role: AdminRole } }>('/api/admin/me', {
        method: 'PATCH',
        body: JSON.stringify({
          fullName,
          email,
        }),
      });
      onAdminUpdated({
        id: res.admin.id,
        username: res.admin.username,
        fullName: res.admin.full_name,
        email: res.admin.email,
        role: res.admin.role,
      });
      notify('success', 'Administrator profile updated.');
      loadData();
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Update failed.');
    }
  };

  const handlePasswordChange = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPassword !== confirmNewPassword) {
      notify('error', 'New password and confirmation do not match.');
      return;
    }
    try {
      const res = await apiFetch<{ message: string }>('/api/admin/change-password', {
        method: 'POST',
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      notify('success', res.message);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmNewPassword('');
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Password change failed.');
    }
  };

  const handleCreateStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/admin/staff', {
        method: 'POST',
        body: JSON.stringify({
          fullName: newStaffName,
          email: newStaffEmail,
          role: newStaffRole,
          password: newStaffPass,
        }),
      });
      notify('success', `Created ${ROLE_LABELS[newStaffRole]} account for ${newStaffName}.`);
      setNewStaffName('');
      setNewStaffEmail('');
      setNewStaffPass('');
      loadData();
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Unable to create administrator.');
    }
  };

  const handleCloudSync = async () => {
    try {
      if (!auth.currentUser) {
        const cred = await signInWithGoogle();
        setCloudUserEmail(cred.user.email);
      }
      const dash = await apiFetch<{ stats: { totalStudents: number; resultsUploaded: number } }>('/api/admin/dashboard');
      await saveCloudBackupSnapshot({
        summaryTitle: `Alwasiyya Portal Backup (${new Date().toLocaleDateString()})`,
        studentCount: dash.stats.totalStudents,
        resultCount: dash.stats.resultsUploaded,
      });
      const list = await listCloudBackupSnapshots();
      setCloudSnaps(list);
      notify('success', 'Cloud backup snapshot synced to Firestore.');
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Cloud sync failed.');
    }
  };

  return (
    <div className="space-y-6">
      {toast && (
        <div
          className={`rounded-xl border px-4 py-3 text-sm font-medium ${
            toast.type === 'success'
              ? 'border-[#128653]/35 bg-[#128653]/10 text-[#075B37]'
              : 'border-red-300 bg-red-50 text-red-800'
          }`}
        >
          {toast.text}
        </div>
      )}

      <div className="flex flex-wrap gap-1.5 rounded-xl border border-[#075B37]/15 bg-[#F5F0E3]/80 p-1.5 w-fit">
        <button
          type="button"
          onClick={() => setTab('account')}
          className={`rounded-lg px-3.5 py-2 text-xs font-semibold cursor-pointer ${
            tab === 'account' ? 'bg-[#075B37] text-[#FFFDF5]' : 'text-[#183528]/75 hover:bg-[#FFFDF5]'
          }`}
        >
          My Account &amp; Password
        </button>
        <button
          type="button"
          onClick={() => setTab('sessions')}
          className={`rounded-lg px-3.5 py-2 text-xs font-semibold cursor-pointer ${
            tab === 'sessions' ? 'bg-[#075B37] text-[#FFFDF5]' : 'text-[#183528]/75 hover:bg-[#FFFDF5]'
          }`}
        >
          Academic Sessions &amp; Cloud Sync
        </button>
        {isSuper && (
          <>
            <button
              type="button"
              onClick={() => setTab('staff')}
              className={`rounded-lg px-3.5 py-2 text-xs font-semibold cursor-pointer ${
                tab === 'staff' ? 'bg-[#075B37] text-[#FFFDF5]' : 'text-[#183528]/75 hover:bg-[#FFFDF5]'
              }`}
            >
              Staff &amp; Role Permissions
            </button>
            <button
              type="button"
              onClick={() => setTab('logs')}
              className={`rounded-lg px-3.5 py-2 text-xs font-semibold cursor-pointer ${
                tab === 'logs' ? 'bg-[#075B37] text-[#FFFDF5]' : 'text-[#183528]/75 hover:bg-[#FFFDF5]'
              }`}
            >
              Activity &amp; Login History
            </button>
          </>
        )}
      </div>

      {tab === 'account' && (
        <div className="grid lg:grid-cols-2 gap-6">
          <form onSubmit={handleProfileSave} className="rounded-2xl border border-[#075B37]/15 bg-[#FFFDF5] p-6 space-y-4">
            <h3 className="font-serif text-xl font-bold text-[#075B37]">Update Administrator Profile</h3>
            <div className="space-y-3 text-xs">
              <div>
                <label className="block font-semibold mb-1">Assigned Role</label>
                <input type="text" readOnly value={ROLE_LABELS[admin.role]} className="w-full rounded-lg border border-[#075B37]/15 bg-[#F5F0E3] px-3 py-2 text-sm" />
              </div>
              <div>
                <label className="block font-semibold mb-1">Full Name</label>
                <input type="text" required value={fullName} onChange={(e) => setFullName(e.target.value)} className="w-full rounded-lg border border-[#075B37]/25 bg-white px-3 py-2 text-sm" />
              </div>
              <div>
                <label className="block font-semibold mb-1">Official Email</label>
                <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} className="w-full rounded-lg border border-[#075B37]/25 bg-white px-3 py-2 text-sm" />
              </div>
            </div>
            <button type="submit" className="rounded-lg bg-[#075B37] px-5 py-2.5 text-xs font-semibold text-[#FFFDF5] cursor-pointer">
              Save Profile
            </button>
          </form>

          <form onSubmit={handlePasswordChange} className="rounded-2xl border border-[#075B37]/15 bg-[#FFFDF5] p-6 space-y-4">
            <div className="flex items-center gap-2">
              <KeyRound className="w-5 h-5 text-[#075B37]" />
              <h3 className="font-serif text-xl font-bold text-[#075B37]">Change Admin Key / Password</h3>
            </div>
            <div className="space-y-3 text-xs">
              <div>
                <label className="block font-semibold mb-1">Current Admin Key / Password</label>
                <input type="password" required value={currentPassword} onChange={(e) => setCurrentPassword(e.target.value)} className="w-full rounded-lg border border-[#075B37]/25 bg-white px-3 py-2 text-sm" />
              </div>
              <div>
                <label className="block font-semibold mb-1">New Admin Key / Password (min. 8 characters)</label>
                <input type="password" required minLength={8} value={newPassword} onChange={(e) => setNewPassword(e.target.value)} className="w-full rounded-lg border border-[#075B37]/25 bg-white px-3 py-2 text-sm" />
              </div>
              <div>
                <label className="block font-semibold mb-1">Confirm New Admin Key / Password</label>
                <input type="password" required minLength={8} value={confirmNewPassword} onChange={(e) => setConfirmNewPassword(e.target.value)} className="w-full rounded-lg border border-[#075B37]/25 bg-white px-3 py-2 text-sm" />
              </div>
            </div>
            <button type="submit" className="rounded-lg bg-[#075B37] px-5 py-2.5 text-xs font-semibold text-[#FFFDF5] cursor-pointer">
              Update Admin Key / Password
            </button>
          </form>
        </div>
      )}

      {tab === 'sessions' && (
        <div className="grid lg:grid-cols-2 gap-6">
          <div className="rounded-2xl border border-[#075B37]/15 bg-[#FFFDF5] p-6 space-y-4">
            <h3 className="font-serif text-xl font-bold text-[#075B37]">Academic Sessions</h3>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                await apiFetch('/api/admin/meta/sessions', {
                  method: 'POST',
                  body: JSON.stringify({ name: newSessName, isCurrent: true }),
                });
                setNewSessName('');
                loadData();
              }}
              className="flex gap-2"
            >
              <input
                type="text"
                required
                value={newSessName}
                onChange={(e) => setNewSessName(e.target.value)}
                placeholder="e.g. 2027/2028"
                className="flex-1 rounded-lg border border-[#075B37]/25 bg-white px-3 py-2 text-sm font-mono"
              />
              <button type="submit" className="rounded-lg bg-[#075B37] px-4 py-2 text-xs font-semibold text-white cursor-pointer">
                Add Session
              </button>
            </form>
            <div className="divide-y divide-[#075B37]/10 text-sm">
              {sessions.map((s) => (
                <div key={s.id} className="py-2.5 flex items-center justify-between">
                  <span className="font-mono font-semibold">{s.name}</span>
                  {s.is_current === 1 ? (
                    <span className="text-xs font-semibold text-[#128653]">Current Active Session</span>
                  ) : (
                    <button
                      type="button"
                      onClick={async () => {
                        await apiFetch(`/api/admin/meta/sessions/${s.id}/current`, { method: 'PATCH' });
                        loadData();
                      }}
                      className="text-xs font-semibold text-[#075B37] underline cursor-pointer"
                    >
                      Set Current
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-2xl border border-[#075B37]/15 bg-[#FFFDF5] p-6 space-y-4">
            <div className="flex items-center gap-2">
              <Cloud className="w-5 h-5 text-[#075B37]" />
              <h3 className="font-serif text-xl font-bold text-[#075B37]">Cloud Firestore Snapshot Sync</h3>
            </div>
            <p className="text-xs text-[#183528]/70">
              {cloudUserEmail
                ? `Connected to Google Cloud Backup as ${cloudUserEmail}.`
                : 'Sign in with your authorized administrator Google account to archive portal statistics snapshots to Firestore.'}
            </p>
            <button
              type="button"
              onClick={handleCloudSync}
              className="rounded-lg bg-[#075B37] px-4 py-2.5 text-xs font-semibold text-[#FFFDF5] hover:bg-[#128653] cursor-pointer"
            >
              {cloudUserEmail ? 'Sync Snapshot to Firestore' : 'Connect & Sync Snapshot'}
            </button>
            {cloudSnaps.length > 0 && (
              <div className="divide-y divide-[#075B37]/10 text-xs pt-2">
                {cloudSnaps.map((snap) => (
                  <div key={snap.id} className="py-2 flex justify-between">
                    <span>{snap.summaryTitle}</span>
                    <span className="font-mono">{snap.studentCount} students · {snap.resultCount} results</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {tab === 'staff' && isSuper && (
        <div className="grid lg:grid-cols-12 gap-6">
          <form onSubmit={handleCreateStaff} className="lg:col-span-5 rounded-2xl border border-[#075B37]/15 bg-[#FFFDF5] p-6 space-y-4 h-fit">
            <div className="flex items-center gap-2">
              <UserPlus className="w-5 h-5 text-[#075B37]" />
              <h3 className="font-serif text-xl font-bold text-[#075B37]">Create Staff Administrator</h3>
            </div>
            <div className="space-y-3 text-xs">
              <div>
                <label className="block font-semibold mb-1">Full Name *</label>
                <input type="text" required value={newStaffName} onChange={(e) => setNewStaffName(e.target.value)} className="w-full rounded-lg border border-[#075B37]/25 bg-white px-3 py-2 text-sm" />
              </div>
              <div>
                <label className="block font-semibold mb-1">Email</label>
                <input type="email" value={newStaffEmail} onChange={(e) => setNewStaffEmail(e.target.value)} className="w-full rounded-lg border border-[#075B37]/25 bg-white px-3 py-2 text-sm" />
              </div>
              <div>
                <label className="block font-semibold mb-1">Role &amp; Permissions *</label>
                <select value={newStaffRole} onChange={(e) => setNewStaffRole(e.target.value as AdminRole)} className="w-full rounded-lg border border-[#075B37]/25 bg-white px-3 py-2 text-sm">
                  <option value="SUPER_ADMIN">Super Administrator</option>
                  <option value="ADMISSION_OFFICER">Admission Officer</option>
                  <option value="ACADEMIC_OFFICER">Academic Officer</option>
                  <option value="FINANCE_OFFICER">Finance Officer</option>
                  <option value="CLEARANCE_OFFICER">Clearance Officer</option>
                </select>
              </div>
              <div>
                <label className="block font-semibold mb-1">Unique Login Password * (min. 8 chars)</label>
                <input type="password" required minLength={8} value={newStaffPass} onChange={(e) => setNewStaffPass(e.target.value)} className="w-full rounded-lg border border-[#075B37]/25 bg-white px-3 py-2 text-sm" />
              </div>
            </div>
            <button type="submit" className="rounded-lg bg-[#075B37] px-5 py-2.5 text-xs font-semibold text-white cursor-pointer">
              Create Staff Account
            </button>
          </form>

          <div className="lg:col-span-7 rounded-2xl border border-[#075B37]/15 bg-[#FFFDF5] overflow-hidden">
            <div className="px-6 py-4 border-b border-[#075B37]/12 flex items-center gap-2">
              <Shield className="w-4 h-4 text-[#075B37]" />
              <h3 className="font-serif text-xl font-bold text-[#075B37]">Administrator Accounts</h3>
            </div>
            <div className="divide-y divide-[#075B37]/10">
              {staff.map((st) => (
                <div key={st.id} className="px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-sm">
                  <div>
                    <p className="font-semibold text-[#183528]">{st.full_name}</p>
                    <p className="text-xs text-[#183528]/65">{ROLE_LABELS[st.role]}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <select
                      value={st.role}
                      disabled={st.id === admin.id}
                      onChange={async (e) => {
                        await apiFetch(`/api/admin/staff/${st.id}`, {
                          method: 'PATCH',
                          body: JSON.stringify({ role: e.target.value }),
                        });
                        loadData();
                      }}
                      className="rounded border border-[#075B37]/25 bg-white px-2 py-1 text-xs"
                    >
                      <option value="SUPER_ADMIN">Super Admin</option>
                      <option value="ADMISSION_OFFICER">Admission Officer</option>
                      <option value="ACADEMIC_OFFICER">Academic Officer</option>
                      <option value="FINANCE_OFFICER">Finance Officer</option>
                      <option value="CLEARANCE_OFFICER">Clearance Officer</option>
                    </select>
                    {st.id !== admin.id && (
                      <button
                        type="button"
                        onClick={async () => {
                          await apiFetch(`/api/admin/staff/${st.id}`, {
                            method: 'PATCH',
                            body: JSON.stringify({ isActive: st.is_active !== 1 }),
                          });
                          loadData();
                        }}
                        className={`rounded px-2.5 py-1 text-xs font-semibold cursor-pointer ${
                          st.is_active === 1 ? 'border border-red-200 text-red-700' : 'bg-[#128653] text-white'
                        }`}
                      >
                        {st.is_active === 1 ? 'Deactivate' : 'Activate'}
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {tab === 'logs' && isSuper && (
        <div className="grid lg:grid-cols-2 gap-6">
          <div className="rounded-2xl border border-[#075B37]/15 bg-[#FFFDF5] overflow-hidden">
            <div className="px-6 py-4 border-b border-[#075B37]/12">
              <h3 className="font-serif text-xl font-bold text-[#075B37]">Activity Audit Logs</h3>
            </div>
            <div className="max-h-96 overflow-y-auto divide-y divide-[#075B37]/10 text-xs">
              {auditLogs.map((l) => (
                <div key={l.id} className="px-5 py-3">
                  <div className="flex justify-between">
                    <span className="font-semibold text-[#075B37]">{l.actor_name} · {l.action}</span>
                    <span className="font-mono text-[#183528]/55 tabular-nums">{new Date(l.created_at).toLocaleString()}</span>
                  </div>
                  {l.details && <p className="text-[#183528]/75 mt-0.5">{l.details}</p>}
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-2xl border border-[#075B37]/15 bg-[#FFFDF5] overflow-hidden">
            <div className="px-6 py-4 border-b border-[#075B37]/12">
              <h3 className="font-serif text-xl font-bold text-[#075B37]">Authentication Login History</h3>
            </div>
            <div className="max-h-96 overflow-y-auto divide-y divide-[#075B37]/10 text-xs">
              {loginHistory.map((h) => (
                <div key={h.id} className="px-5 py-3 flex items-center justify-between">
                  <div>
                    <span className="font-mono font-semibold">{h.actor_username}</span> ({h.actor_type})
                    <span className="block text-[#183528]/60">{h.ip_address || 'Local'}</span>
                  </div>
                  <div className="text-right">
                    <span className={`font-semibold ${h.success === 1 ? 'text-[#128653]' : 'text-red-700'}`}>
                      {h.success === 1 ? 'SUCCESS' : 'FAILED'}
                    </span>
                    <span className="block font-mono text-[#183528]/55 tabular-nums">
                      {new Date(h.created_at).toLocaleString()}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
