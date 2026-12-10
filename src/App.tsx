/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { Component, useState } from 'react';
import { AdminLoginView, StudentLoginView } from './components/LoginViews';
import { AdminPortal } from './components/AdminPortal';
import { HomePage } from './components/HomePage';
import { StudentPortal } from './components/StudentPortal';
import type { AdminUser, StudentProfile } from './lib/api';
import { OfflineIndicator } from './lib/pwa';

type RouteView =
  | { view: 'home' }
  | { view: 'student-login' }
  | { view: 'admin-login' }
  | { view: 'student-portal'; student: StudentProfile; mustChangePassword: boolean }
  | { view: 'admin-portal'; admin: AdminUser };

class PortalErrorBoundary extends Component<
  { children: React.ReactNode },
  { hasError: boolean; message: string }
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error) {
    return { hasError: true, message: error.message || 'An unexpected portal error occurred.' };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen islamic-lattice-light flex items-center justify-center p-6">
          <div className="max-w-md rounded-2xl border border-[#075B37]/20 bg-[#FFFDF5] p-8 text-center shadow-sm">
            <h1 className="font-serif text-2xl font-bold text-[#075B37]">Portal Recovery</h1>
            <p className="mt-2 text-sm text-[#183528]/75">{this.state.message}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-5 rounded-lg bg-[#075B37] px-5 py-2.5 text-xs font-semibold text-[#FFFDF5] cursor-pointer"
            >
              Reload Portal
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

export default function App() {
  const [route, setRoute] = useState<RouteView>({ view: 'home' });

  return (
    <PortalErrorBoundary>
      {route.view === 'home' && (
        <HomePage
          onSelectStudentLogin={() => setRoute({ view: 'student-login' })}
          onSelectAdminLogin={() => setRoute({ view: 'admin-login' })}
        />
      )}

      {route.view === 'student-login' && (
        <StudentLoginView
          onBack={() => setRoute({ view: 'home' })}
          onSuccess={(student, mustChangePassword) =>
            setRoute({ view: 'student-portal', student, mustChangePassword })
          }
        />
      )}

      {route.view === 'admin-login' && (
        <AdminLoginView
          onBack={() => setRoute({ view: 'home' })}
          onSuccess={(admin) => setRoute({ view: 'admin-portal', admin })}
        />
      )}

      {route.view === 'student-portal' && (
        <StudentPortal
          initialStudent={route.student}
          mustChangeInitialPassword={route.mustChangePassword}
          onLogout={() => setRoute({ view: 'home' })}
        />
      )}

      {route.view === 'admin-portal' && (
        <AdminPortal initialAdmin={route.admin} onLogout={() => setRoute({ view: 'home' })} />
      )}

      <OfflineIndicator />
    </PortalErrorBoundary>
  );
}
