import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  Building2,
  Clock,
  GraduationCap,
  Mail,
  MapPin,
  Megaphone,
  Phone,
  ShieldCheck,
} from 'lucide-react';
import { apiFetch, type AnnouncementRecord } from '../lib/api';
import { PWAInstallButton } from '../lib/pwa';
import { GeometricDivider } from './IslamicDecor';

interface PublicInfo {
  schoolName: string;
  portalTitle: string;
  tagline: string;
  currentSession: string;
  contact: {
    address: string;
    email: string;
    phone: string;
    officeHours: string;
  };
  announcements: AnnouncementRecord[];
}

interface HomePageProps {
  onSelectStudentLogin: () => void;
  onSelectAdminLogin: () => void;
}

export const HomePage: React.FC<HomePageProps> = ({ onSelectStudentLogin, onSelectAdminLogin }) => {
  const [info, setInfo] = useState<PublicInfo | null>(null);

  useEffect(() => {
    apiFetch<PublicInfo>('/api/public/info')
      .then(setInfo)
      .catch(() => undefined);
  }, []);

  return (
    <div className="min-h-screen flex flex-col islamic-lattice-light text-[#183528]">
      {/* Strict 3-Zone Top Bar Contract */}
      <header className="sticky top-0 z-30 border-b border-[#075B37]/12 bg-[#FFFDF5]/95 backdrop-blur-sm">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-8 px-4 sm:px-6 lg:px-8 py-3.5">
          <a href="#top" className="font-serif text-lg sm:text-xl font-bold tracking-tight text-[#075B37] whitespace-nowrap shrink-0">
            Usman Ibn Affan – Alwasiyya
          </a>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-[#183528]/80">
            <a href="#portals" className="hover:text-[#075B37] transition-colors whitespace-nowrap shrink-0">
              Portals
            </a>
            <a href="#academics" className="hover:text-[#075B37] transition-colors whitespace-nowrap shrink-0">
              Academics
            </a>
            <a href="#announcements" className="hover:text-[#075B37] transition-colors whitespace-nowrap shrink-0">
              Announcements
            </a>
            <a href="#contact" className="hover:text-[#075B37] transition-colors whitespace-nowrap shrink-0">
              Contact
            </a>
          </nav>

          <div className="flex items-center gap-3 shrink-0">
            <PWAInstallButton />
            <button
              type="button"
              onClick={onSelectStudentLogin}
              className="rounded-lg bg-[#075B37] px-4 py-2 text-xs font-semibold text-[#FFFDF5] hover:bg-[#128653] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Student Login
            </button>
          </div>
        </div>
      </header>

      <main id="top" className="flex-1">
        {/* Hero Architectural Section */}
        <section className="relative overflow-hidden border-b border-[#C9A646]/25">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-12 lg:py-16">
            <div className="grid lg:grid-cols-12 gap-8 lg:gap-12 items-stretch">
              <div className="lg:col-span-6 flex flex-col justify-center">
                <div className="flex items-center gap-4 mb-6">
                  <img
                    src="/src/assets/images/school_crest_emblem_1796827290376.jpg"
                    alt="Usman Ibn Affan Alwasiyya School Crest"
                    className="w-16 h-16 sm:w-20 sm:h-20 rounded-xl object-cover border border-[#C9A646]/50 bg-[#FFFDF5] shadow-sm"
                  />
                  <div>
                    <p className="text-xs font-medium tracking-wider text-[#075B37]">
                      Academic Session {info?.currentSession || '2026/2027'}
                    </p>
                    <p className="text-sm font-medium text-[#183528]/75 mt-0.5">
                      Knowledge · Character · Excellence
                    </p>
                  </div>
                </div>

                <h1 className="font-serif text-4xl sm:text-5xl font-bold tracking-tight text-[#075B37] leading-[1.12] [text-wrap:balance]">
                  Usman Ibn Affan – Alwasiyya Student Portal
                </h1>

                <p className="mt-5 max-w-xl text-base leading-relaxed text-[#183528]/80">
                  Welcome to the official digital academic gateway of Usman Ibn Affan Alwasiyya.
                  Students and academic administrators connect here to manage admissions, verified
                  examination results, school fees, and institutional clearances with integrity.
                </p>

                <div className="mt-8 flex flex-wrap items-center gap-4">
                  <button
                    type="button"
                    onClick={onSelectStudentLogin}
                    className="inline-flex items-center gap-2.5 rounded-lg bg-[#075B37] px-6 py-3 text-sm font-semibold text-[#FFFDF5] hover:bg-[#128653] transition-colors cursor-pointer"
                  >
                    <GraduationCap className="w-4 h-4 text-[#C9A646]" />
                    Enter Student Portal
                    <ArrowRight className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={onSelectAdminLogin}
                    className="inline-flex items-center gap-2.5 rounded-lg border border-[#075B37]/30 bg-[#FFFDF5] px-6 py-3 text-sm font-semibold text-[#075B37] hover:bg-[#F5F0E3] transition-colors cursor-pointer"
                  >
                    <ShieldCheck className="w-4 h-4 text-[#C9A646]" />
                    Administration Portal
                  </button>
                </div>
              </div>

              <div className="lg:col-span-6">
                <div className="relative h-64 sm:h-80 lg:h-full min-h-[340px] overflow-hidden rounded-2xl border border-[#C9A646]/40 bg-[#075B37]">
                  <img
                    src="/src/assets/images/hero_campus_arch_1796827291439.jpg"
                    alt="Usman Ibn Affan Alwasiyya Academy Courtyard"
                    className="h-full w-full object-cover"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-[#075B37]/85 via-[#075B37]/20 to-transparent" />
                  <div className="absolute bottom-0 left-0 right-0 p-6 text-[#FFFDF5]">
                    <p className="text-xs font-medium text-[#C9A646]">
                      Islamic &amp; Contemporary Scholarship
                    </p>
                    <p className="font-serif text-xl sm:text-2xl font-semibold mt-1">
                      Nurturing disciplined minds grounded in Qur&apos;anic values and academic rigor.
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Two Major Portal Access Cards */}
        <section id="portals" className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-14">
          <div className="max-w-2xl">
            <p className="text-xs font-semibold tracking-wider text-[#128653]">Portal Access</p>
            <h2 className="font-serif text-3xl sm:text-4xl font-bold text-[#075B37] mt-1">
              Select Your Portal Gateway
            </h2>
            <p className="mt-2 text-sm text-[#183528]/75">
              Separate, role-protected authentication spaces for enrolled students and authorized school officials.
            </p>
          </div>

          <div className="mt-8 grid md:grid-cols-2 gap-6">
            {/* A. Student Portal Card */}
            <div className="flex flex-col justify-between rounded-2xl border border-[#075B37]/20 bg-[#FFFDF5] p-7 sm:p-8 shadow-xs">
              <div>
                <div className="flex items-center justify-between gap-4">
                  <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-[#075B37] text-[#C9A646]">
                    <GraduationCap className="w-6 h-6" />
                  </div>
                  <span className="text-xs font-medium text-[#128653] tabular-nums">
                    Section A · Student Access
                  </span>
                </div>
                <h3 className="font-serif text-2xl font-bold text-[#075B37] mt-5">
                  Student Portal
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-[#183528]/80">
                  Sign in with your school registration number to view your personal academic profile,
                  published examination results, downloadable PDF report cards, school fee balance,
                  and five-stage clearance status.
                </p>
                <div className="mt-5 pt-5 border-t border-[#075B37]/10 grid grid-cols-2 gap-2 text-xs text-[#183528]/75">
                  <span>· Verified Term Results</span>
                  <span>· PDF Report Cards</span>
                  <span>· Fee Ledger &amp; Evidence</span>
                  <span>· 5-Stage Clearance Tracker</span>
                </div>
              </div>

              <div className="mt-7">
                <button
                  type="button"
                  onClick={onSelectStudentLogin}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-[#075B37] px-5 py-3 text-sm font-semibold text-[#FFFDF5] hover:bg-[#128653] transition-colors cursor-pointer"
                >
                  Student Portal Login
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* B. Administration Portal Card */}
            <div className="flex flex-col justify-between rounded-2xl border border-[#C9A646]/45 islamic-lattice-green p-7 sm:p-8 text-[#FFFDF5]">
              <div>
                <div className="flex items-center justify-between gap-4">
                  <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-[#C9A646] text-[#183528]">
                    <ShieldCheck className="w-6 h-6" />
                  </div>
                  <span className="text-xs font-medium text-[#C9A646] tabular-nums">
                    Section B · Staff &amp; Leadership
                  </span>
                </div>
                <h3 className="font-serif text-2xl font-bold text-[#FFFDF5] mt-5">
                  Administration Portal
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-[#FFFDF5]/85">
                  Protected administrative command centre for Admissions, Academic Results, Finance
                  Verification, Student Clearances, Announcements, Document Vault, and Role-Based
                  Staff Governance.
                </p>
                <div className="mt-5 pt-5 border-t border-[#FFFDF5]/15 grid grid-cols-2 gap-2 text-xs text-[#FFFDF5]/80">
                  <span>· Student Admissions &amp; Photo</span>
                  <span>· Bulk &amp; PDF Result Publishing</span>
                  <span>· Fee &amp; Receipt Verification</span>
                  <span>· Role-Based Access Control</span>
                </div>
              </div>

              <div className="mt-7">
                <button
                  type="button"
                  onClick={onSelectAdminLogin}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-[#C9A646] px-5 py-3 text-sm font-bold text-[#183528] hover:bg-[#d7b65b] transition-colors cursor-pointer"
                >
                  Administration Portal Login
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>
        </section>

        {/* Academic Pillars */}
        <section id="academics" className="border-y border-[#075B37]/12 bg-[#F5F0E3]/70 py-12">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="grid sm:grid-cols-3 gap-6">
              <div className="rounded-xl border border-[#075B37]/15 bg-[#FFFDF5] p-6">
                <BookOpen className="w-6 h-6 text-[#075B37]" />
                <h3 className="font-serif text-xl font-bold text-[#075B37] mt-3">
                  Integrated Curriculum
                </h3>
                <p className="mt-1.5 text-sm text-[#183528]/75">
                  Tahfiz, Islamiyya, Primary, Junior Secondary, and Senior Secondary streams governed
                  under unified academic standards.
                </p>
              </div>
              <div className="rounded-xl border border-[#075B37]/15 bg-[#FFFDF5] p-6">
                <ShieldCheck className="w-6 h-6 text-[#075B37]" />
                <h3 className="font-serif text-xl font-bold text-[#075B37] mt-3">
                  Verified Records &amp; Privacy
                </h3>
                <p className="mt-1.5 text-sm text-[#183528]/75">
                  Every student accesses only their own published results, fee receipts, and clearance
                  milestones through authenticated sessions.
                </p>
              </div>
              <div className="rounded-xl border border-[#075B37]/15 bg-[#FFFDF5] p-6">
                <Building2 className="w-6 h-6 text-[#075B37]" />
                <h3 className="font-serif text-xl font-bold text-[#075B37] mt-3">
                  Transparent Governance
                </h3>
                <p className="mt-1.5 text-sm text-[#183528]/75">
                  Full audit trails on result corrections, fee approvals, and clearance sign-offs
                  across all administrative offices.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* Live Announcements Preview */}
        <section id="announcements" className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-14">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div>
              <p className="text-xs font-semibold tracking-wider text-[#128653]">Notice Board</p>
              <h2 className="font-serif text-3xl font-bold text-[#075B37] mt-1">
                School Announcements
              </h2>
            </div>
            <span className="text-xs text-[#183528]/65">
              Published directly by School Administration
            </span>
          </div>

          <GeometricDivider />

          {!info || info.announcements.length === 0 ? (
            <div className="rounded-2xl border border-[#075B37]/15 bg-[#FFFDF5] p-8 text-center">
              <Megaphone className="w-7 h-7 text-[#075B37]/50 mx-auto" />
              <p className="mt-3 font-serif text-xl font-semibold text-[#075B37]">
                No Public Announcements Yet
              </p>
              <p className="mt-1 text-sm text-[#183528]/70 max-w-md mx-auto">
                Official notices regarding examination timetables, school resumption, and fee
                deadlines will appear here once published by administration.
              </p>
            </div>
          ) : (
            <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-5">
              {info.announcements.map((a) => (
                <article
                  key={a.id}
                  className="rounded-xl border border-[#075B37]/15 bg-[#FFFDF5] p-6 flex flex-col justify-between"
                >
                  <div>
                    <div className="flex items-center gap-2 text-xs text-[#128653] font-medium">
                      <span>{a.category}</span>
                      <span aria-hidden="true">·</span>
                      <span className="tabular-nums text-[#183528]/60">
                        {new Date(a.created_at).toLocaleDateString()}
                      </span>
                    </div>
                    <h3 className="font-serif text-xl font-bold text-[#075B37] mt-2">{a.title}</h3>
                    <p className="mt-2 text-sm leading-relaxed text-[#183528]/80 line-clamp-4">
                      {a.content}
                    </p>
                  </div>
                  <p className="mt-4 pt-3 border-t border-[#075B37]/10 text-xs text-[#183528]/60">
                    Issued by {a.author_name}
                  </p>
                </article>
              ))}
            </div>
          )}
        </section>

        {/* Contact Information */}
        <section id="contact" className="border-t border-[#075B37]/12 bg-[#F5F0E3]/65 py-12">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-6">
              <div className="flex items-start gap-3">
                <MapPin className="w-5 h-5 text-[#075B37] mt-0.5 shrink-0" />
                <div>
                  <h4 className="text-sm font-semibold text-[#075B37]">Campus Address</h4>
                  <p className="mt-1 text-xs leading-relaxed text-[#183528]/75">
                    {info?.contact.address || 'Alwasiyya Academic Complex, Sabon Gari Crescent, Kano State'}
                  </p>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <Phone className="w-5 h-5 text-[#075B37] mt-0.5 shrink-0" />
                <div>
                  <h4 className="text-sm font-semibold text-[#075B37]">Registrar &amp; Helpdesk</h4>
                  <p className="mt-1 text-xs font-mono tabular-nums text-[#183528]/75">
                    {info?.contact.phone || '+234 (0) 803 450 2890'}
                  </p>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <Mail className="w-5 h-5 text-[#075B37] mt-0.5 shrink-0" />
                <div>
                  <h4 className="text-sm font-semibold text-[#075B37]">Official Email</h4>
                  <p className="mt-1 text-xs text-[#183528]/75">
                    {info?.contact.email || 'admissions@alwasiyyaportal.edu.ng'}
                  </p>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <Clock className="w-5 h-5 text-[#075B37] mt-0.5 shrink-0" />
                <div>
                  <h4 className="text-sm font-semibold text-[#075B37]">Administrative Hours</h4>
                  <p className="mt-1 text-xs text-[#183528]/75">
                    {info?.contact.officeHours || 'Monday – Friday · 7:30 AM – 3:30 PM'}
                  </p>
                </div>
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* Footer with School Identity */}
      <footer className="bg-[#075B37] text-[#FFFDF5] border-t border-[#C9A646]/35">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-8 flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <img
              src="/src/assets/images/school_crest_emblem_1796827290376.jpg"
              alt="Alwasiyya Crest"
              className="w-9 h-9 rounded-lg object-cover border border-[#C9A646]/60"
            />
            <div>
              <p className="font-serif text-base font-bold">Usman Ibn Affan – Alwasiyya Student Portal</p>
              <p className="text-xs text-[#C9A646]">Knowledge · Character · Excellence</p>
            </div>
          </div>
          <p className="text-xs text-[#FFFDF5]/75">
            &copy; {new Date().getFullYear()} Usman Ibn Affan Alwasiyya. All rights reserved.
          </p>
        </div>
      </footer>
    </div>
  );
};
