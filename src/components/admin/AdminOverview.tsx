import React, { useEffect, useState } from 'react';
import {
  Award,
  CheckCircle2,
  ClipboardList,
  CreditCard,
  FileSpreadsheet,
  KeyRound,
  UserCheck,
  Users,
  Wallet,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { apiFetch } from '../../lib/api';

interface DashboardResponse {
  stats: {
    totalStudents: number;
    activeStudents: number;
    pendingRegistrations: number;
    approvedStudents: number;
    paidFeesStudents: number;
    outstandingFeesStudents: number;
    resultsUploaded: number;
    pendingClearances: number;
    resetRequests: number;
    totalFeesCollected: number;
    totalFeesExpected: number;
  };
  charts: {
    classDistribution: Array<{ name: string; count: number }>;
    statusDistribution: Array<{ name: string; count: number }>;
  };
  recentActivities: Array<{
    id: number;
    actor_type: string;
    actor_name: string;
    action: string;
    target_type: string;
    details: string;
    created_at: string;
  }>;
}

const CHART_COLORS = ['#075B37', '#128653', '#C9A646', '#183528', '#6B8F71'];

export const AdminOverview: React.FC<{ onNavigate: (tab: string) => void }> = ({ onNavigate }) => {
  const [data, setData] = useState<DashboardResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    apiFetch<DashboardResponse>('/api/admin/dashboard')
      .then(setData)
      .catch((err) => setError(err instanceof Error ? err.message : 'Unable to load dashboard'))
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return (
      <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {[1, 2, 3, 4, 5, 6, 7, 8].map((i) => (
          <div key={i} className="h-28 rounded-xl border border-[#075B37]/10 bg-[#F5F0E3]/60 animate-pulse" />
        ))}
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="rounded-xl border border-red-200 bg-red-50 p-6 text-sm text-red-800">
        {error || 'Dashboard data unavailable.'}
      </div>
    );
  }

  const kpis = [
    { label: 'Total Registered Students', value: data.stats.totalStudents, icon: Users },
    { label: 'Active Students', value: data.stats.activeStudents, icon: UserCheck },
    { label: 'Pending Registrations', value: data.stats.pendingRegistrations, icon: ClipboardList },
    { label: 'Approved Students', value: data.stats.approvedStudents, icon: CheckCircle2 },
    { label: 'Students with Paid Fees', value: data.stats.paidFeesStudents, icon: CreditCard },
    { label: 'Students with Outstanding Fees', value: data.stats.outstandingFeesStudents, icon: Wallet },
    { label: 'Results Uploaded', value: data.stats.resultsUploaded, icon: Award },
    { label: 'Pending Clearances', value: data.stats.pendingClearances, icon: FileSpreadsheet },
  ];

  return (
    <div className="space-y-6">
      {data.stats.resetRequests > 0 && (
        <div className="rounded-xl border border-[#C9A646]/60 bg-[#F5F0E3] px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3 text-sm text-[#183528]">
            <KeyRound className="w-4 h-4 text-[#075B37] shrink-0" />
            <span>
              <strong>{data.stats.resetRequests}</strong> student password reset request(s) awaiting administrative action.
            </span>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('students')}
            className="text-xs font-semibold text-[#075B37] underline cursor-pointer shrink-0"
          >
            Review in Student Directory
          </button>
        </div>
      )}

      {/* 8 Required KPI Stat Cards */}
      <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {kpis.map((item) => {
          const Icon = item.icon;
          return (
            <div key={item.label} className="rounded-xl border border-[#075B37]/15 bg-[#FFFDF5] p-5">
              <div className="flex items-center justify-between">
                <p className="text-xs font-medium text-[#183528]/70">{item.label}</p>
                <Icon className="w-4 h-4 text-[#128653]" />
              </div>
              <p className="mt-2 font-mono text-2xl font-bold text-[#075B37] tabular-nums">
                {item.value.toLocaleString()}
              </p>
            </div>
          );
        })}
      </div>

      {/* Charts */}
      <div className="grid lg:grid-cols-2 gap-6">
        <div className="rounded-2xl border border-[#075B37]/15 bg-[#FFFDF5] p-6">
          <div className="flex items-center justify-between mb-4">
            <h3 className="font-serif text-xl font-bold text-[#075B37]">Enrollment by Class</h3>
            <span className="text-xs text-[#183528]/60 tabular-nums">
              {data.stats.totalStudents} total
            </span>
          </div>
          {data.charts.classDistribution.length === 0 ? (
            <div className="h-56 flex items-center justify-center text-sm text-[#183528]/60">
              No student records yet. Register students to visualize class enrollment.
            </div>
          ) : (
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data.charts.classDistribution}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#075B3720" />
                  <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#183528' }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#183528' }} />
                  <Tooltip />
                  <Bar dataKey="count" fill="#075B37" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        <div className="rounded-2xl border border-[#075B37]/15 bg-[#FFFDF5] p-6">
          <div className="flex items-center justify-between mb-4">
            <h3 className="font-serif text-xl font-bold text-[#075B37]">Student Status &amp; Fee Collection</h3>
            <span className="text-xs font-mono font-semibold text-[#128653] tabular-nums">
              ₦{data.stats.totalFeesCollected.toLocaleString()} collected
            </span>
          </div>
          {data.charts.statusDistribution.length === 0 ? (
            <div className="h-56 flex items-center justify-center text-sm text-[#183528]/60">
              Admission status breakdown will appear once students are registered.
            </div>
          ) : (
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={data.charts.statusDistribution}
                    dataKey="count"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    outerRadius={84}
                    label={({ name, value }) => `${name}: ${value}`}
                  >
                    {data.charts.statusDistribution.map((_entry, idx) => (
                      <Cell key={idx} fill={CHART_COLORS[idx % CHART_COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip />
                </PieChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </div>

      {/* Recent Activities */}
      <div className="rounded-2xl border border-[#075B37]/15 bg-[#FFFDF5] overflow-hidden">
        <div className="px-6 py-4 border-b border-[#075B37]/12 flex items-center justify-between">
          <h3 className="font-serif text-xl font-bold text-[#075B37]">Recent Portal Activities</h3>
          <span className="text-xs text-[#183528]/60">Audit Trail</span>
        </div>
        {data.recentActivities.length === 0 ? (
          <div className="p-8 text-center text-sm text-[#183528]/65">No activities recorded yet.</div>
        ) : (
          <div className="divide-y divide-[#075B37]/10">
            {data.recentActivities.map((act) => (
              <div key={act.id} className="px-6 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-sm">
                <div>
                  <span className="font-semibold text-[#075B37]">{act.actor_name}</span>{' '}
                  <span className="text-xs font-mono text-[#128653]">{act.action}</span>
                  {act.details && <p className="text-xs text-[#183528]/70 mt-0.5">{act.details}</p>}
                </div>
                <span className="text-xs font-mono text-[#183528]/55 tabular-nums shrink-0">
                  {new Date(act.created_at).toLocaleString()}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
