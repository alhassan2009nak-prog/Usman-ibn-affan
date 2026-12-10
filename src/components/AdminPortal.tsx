import React, { useState } from 'react';
import {
  Award,
  ClipboardCheck,
  CreditCard,
  FileText,
  LayoutDashboard,
  LogOut,
  Megaphone,
  Menu,
  Settings,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { ROLE_LABELS, setSessionToken, type AdminRole, type AdminUser } from '../lib/api';
import { PWAInstallButton } from '../lib/pwa';
import { AdminAnnouncementsDocs } from './admin/AdminAnnouncementsDocs';
import { AdminClearanceCenter } from './admin/AdminClearanceCenter';
import { AdminFeesManager } from './admin/AdminFeesManager';
import { AdminOverview } from './admin/AdminOverview';
import { AdminRegisterStudent } from './admin/AdminRegisterStudent';
import { AdminResultsManager } from './admin/AdminResultsManager';
import { AdminSettingsLogs } from './admin/AdminSettingsLogs';
import { AdminStudentDirectory } from './admin/AdminStudentDirectory';

type AdminSection =
  | 'overview'
  | 'register'
  | 'students'
  | 'results'
  | 'fees'
  | 'clearances'
  | 'announcements'
  | 'documents'
  | 'settings';

interface NavDef {
  id: AdminSection;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  allowedRoles: AdminRole[];
}

const ADMIN_NAV: NavDef[] = [
  {
    id: 'overview',
    label: 'Overview & Statistics',
    icon: LayoutDashboard,
    allowedRoles: ['SUPER_ADMIN', 'ADMISSION_OFFICER', 'ACADEMIC_OFFICER', 'FINANCE_OFFICER', 'CLEARANCE_OFFICER'],
  },
  {
    id: 'register',
    label: 'Register New Student',
    icon: UserPlus,
    allowedRoles: ['SUPER_ADMIN', 'ADMISSION_OFFICER'],
  },
  {
    id: 'students',
    label: 'Student Directory',
    icon: Users,
    allowedRoles: ['SUPER_ADMIN', 'ADMISSION_OFFICER', 'ACADEMIC_OFFICER', 'FINANCE_OFFICER', 'CLEARANCE_OFFICER'],
  },
  {
    id: 'results',
    label: 'Result Management',
    icon: Award,
    allowedRoles: ['SUPER_ADMIN', 'ACADEMIC_OFFICER'],
  },
  {
    id: 'fees',
    label: 'School Fees & Payments',
    icon: CreditCard,
    allowedRoles: ['SUPER_ADMIN', 'FINANCE_OFFICER'],
  },
  {
    id: 'clearances',
    label: 'Clearance Centre',
    icon: ClipboardCheck,
    allowedRoles: ['SUPER_ADMIN', 'CLEARANCE_OFFICER'],
  },
  {
    id: 'announcements',
    label: 'Announcements',
    icon: Megaphone,
    allowedRoles: ['SUPER_ADMIN', 'ADMISSION_OFFICER', 'ACADEMIC_OFFICER', 'FINANCE_OFFICER', 'CLEARANCE_OFFICER'],
  },
  {
    id: 'documents',
    label: 'Document Vault',
    icon: FileText,
    allowedRoles: ['SUPER_ADMIN', 'ADMISSION_OFFICER', 'ACADEMIC_OFFICER', 'FINANCE_OFFICER', 'CLEARANCE_OFFICER'],
  },
  {
    id: 'settings',
    label: 'Account & Governance',
    icon: Settings,
    allowedRoles: ['SUPER_ADMIN', 'ADMISSION_OFFICER', 'ACADEMIC_OFFICER', 'FINANCE_OFFICER', 'CLEARANCE_OFFICER'],
  },
];

export const AdminPortal: React.FC<{
  initialAdmin: AdminUser;
  onLogout: () => void;
}> = ({ initialAdmin, onLogout }) => {
  const [admin, setAdmin] = useState<AdminUser>(initialAdmin);
  const [section, setSection] = useState<AdminSection>('overview');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const visibleNav = ADMIN_NAV.filter((n) => n.allowedRoles.includes(admin.role));

  const handleLogout = () => {
    setSessionToken(null);
    onLogout();
  };

  return (
    <div className="min-h-screen flex flex-col lg:flex-row islamic-lattice-light text-[#183528]">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-72 lg:flex-col border-r border-[#C9A646]/30 islamic-lattice-green text-[#FFFDF5] shrink-0">
        <div className="p-6 border-b border-white/15 flex items-center gap-3">
          <img
            src="/src/assets/images/school_crest_emblem_1796827290376.jpg"
            alt="Alwasiyya Crest"
            className="w-10 h-10 rounded-lg object-cover border border-[#C9A646]/60"
          />
          <div className="min-w-0">
            <p className="font-serif text-base font-bold truncate">Alwasiyya Admin</p>
            <p className="text-xs text-[#C9A646] truncate">{ROLE_LABELS[admin.role]}</p>
          </div>
        </div>

        <nav className="flex-1 p-4 space-y-1 overflow-y-auto">
          {visibleNav.map((item) => {
            const Icon = item.icon;
            const active = section === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setSection(item.id)}
                className={`w-full flex items-center gap-3 rounded-lg px-3.5 py-2.5 text-sm font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  active ? 'bg-[#C9A646] text-[#183528] font-semibold' : 'text-[#FFFDF5]/85 hover:bg-white/10'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-white/15">
          <button
            type="button"
            onClick={handleLogout}
            className="w-full flex items-center gap-3 rounded-lg px-3.5 py-2.5 text-sm font-medium text-[#FFFDF5]/90 hover:bg-white/10 transition-colors cursor-pointer"
          >
            <LogOut className="w-4 h-4 text-[#C9A646]" />
            Secure Logout
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="sticky top-0 z-20 border-b border-[#075B37]/12 bg-[#FFFDF5]/95 backdrop-blur-xs px-4 sm:px-6 lg:px-8 py-3.5 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden rounded-lg border border-[#075B37]/20 p-2 text-[#075B37] hover:bg-[#F5F0E3] cursor-pointer"
              aria-label="Open menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <h1 className="font-serif text-xl sm:text-2xl font-bold text-[#075B37] truncate">
                {ADMIN_NAV.find((i) => i.id === section)?.label}
              </h1>
              <p className="text-xs text-[#183528]/65 truncate">
                Signed in as {admin.fullName} · {ROLE_LABELS[admin.role]}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <PWAInstallButton />
          </div>
        </header>

        {/* Mobile Drawer */}
        {mobileMenuOpen && (
          <div className="fixed inset-0 z-50 lg:hidden flex">
            <div className="w-72 islamic-lattice-green text-[#FFFDF5] flex flex-col h-full shadow-2xl">
              <div className="p-5 border-b border-white/15 flex items-center justify-between">
                <span className="font-serif text-lg font-bold">Administration</span>
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(false)}
                  className="p-1.5 rounded-lg hover:bg-white/10 cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <nav className="flex-1 p-4 space-y-1 overflow-y-auto">
                {visibleNav.map((item) => {
                  const Icon = item.icon;
                  const active = section === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        setSection(item.id);
                        setMobileMenuOpen(false);
                      }}
                      className={`w-full flex items-center gap-3 rounded-lg px-3.5 py-2.5 text-sm font-medium cursor-pointer ${
                        active ? 'bg-[#C9A646] text-[#183528] font-semibold' : 'text-[#FFFDF5]/90 hover:bg-white/10'
                      }`}
                    >
                      <Icon className="w-4 h-4" />
                      {item.label}
                    </button>
                  );
                })}
              </nav>
              <div className="p-4 border-t border-white/15">
                <button
                  type="button"
                  onClick={handleLogout}
                  className="w-full flex items-center gap-3 rounded-lg px-3.5 py-2.5 text-sm font-medium text-[#FFFDF5] hover:bg-white/10 cursor-pointer"
                >
                  <LogOut className="w-4 h-4 text-[#C9A646]" />
                  Secure Logout
                </button>
              </div>
            </div>
            <div className="flex-1 bg-black/50" onClick={() => setMobileMenuOpen(false)} />
          </div>
        )}

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto">
          {section === 'overview' && <AdminOverview onNavigate={(tab) => setSection(tab as AdminSection)} />}
          {section === 'register' && <AdminRegisterStudent onRegistered={() => setSection('students')} />}
          {section === 'students' && <AdminStudentDirectory role={admin.role} />}
          {section === 'results' && <AdminResultsManager />}
          {section === 'fees' && <AdminFeesManager />}
          {section === 'clearances' && <AdminClearanceCenter />}
          {section === 'announcements' && <AdminAnnouncementsDocs initialTab="announcements" />}
          {section === 'documents' && <AdminAnnouncementsDocs initialTab="documents" />}
          {section === 'settings' && <AdminSettingsLogs admin={admin} onAdminUpdated={setAdmin} />}
        </main>
      </div>
    </div>
  );
};
