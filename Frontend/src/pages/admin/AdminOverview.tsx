import React, { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { getAdminOverviewApi } from '../../services/adminService';
import { Card } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import {
  Users,
  Stethoscope,
  BadgeCheck,
  Calendar,
  Clock,
  Cpu,
  Activity,
  RefreshCw,
  ArrowRight,
  Terminal
} from 'lucide-react';

export const AdminOverview: React.FC = () => {
  const [overview, setOverview] = useState<any>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');

  const loadOverview = useCallback(async () => {
    setIsLoading(true);
    setErrorMsg('');
    const res = await getAdminOverviewApi();
    if (res.ok && res.data?.overview) {
      setOverview(res.data.overview);
    } else {
      setErrorMsg(res.data?.error || 'Failed to load platform overview');
    }
    setIsLoading(false);
  }, []);

  useEffect(() => {
    loadOverview();
  }, [loadOverview]);

  const metricCards = [
    { label: 'Total Patients', value: overview?.totalPatients ?? 0, icon: <Users size={20} />, bg: '#ecfdf5', color: '#059669', link: '/admin/patients' },
    { label: 'Total Doctors', value: overview?.totalDoctors ?? 0, icon: <Stethoscope size={20} />, bg: '#f0fdfa', color: '#0f766e', link: '/admin/doctors' },
    { label: 'Pending Verifications', value: overview?.pendingDoctorVerifications ?? 0, icon: <BadgeCheck size={20} />, bg: '#fffbeb', color: '#d97706', link: '/admin/doctor-verification' },
    { label: 'Total Appointments', value: overview?.totalAppointments ?? 0, icon: <Calendar size={20} />, bg: '#eff6ff', color: '#2563eb', link: '/admin/appointments' },
    { label: "Today's Appointments", value: overview?.todayAppointments ?? 0, icon: <Clock size={20} />, bg: '#f0fdf4', color: '#15803d', link: '/admin/appointments' },
    { label: 'AI Requests', value: overview?.aiRequestsTotal ?? 0, icon: <Cpu size={20} />, bg: '#f5f3ff', color: '#7c3aed', link: '/admin/ai-monitoring' }
  ];

  const health = overview?.backendHealth;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
        <div>
          <span style={{ fontSize: '0.75rem', fontWeight: 800, color: '#059669', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
            Executive Control Overview
          </span>
          <h1 style={{ margin: '4px 0 0 0', fontSize: '1.6rem', fontWeight: 800, color: '#0f172a' }}>
            Platform Command Center
          </h1>
          <p style={{ margin: '4px 0 0 0', fontSize: '0.88rem', color: '#64748b' }}>
            Real-time operational telemetry across JIVEXA patients, practitioners, appointments, and AI systems.
          </p>
        </div>

        <Button variant="outline" onClick={loadOverview} isLoading={isLoading}>
          <RefreshCw size={15} />
          Refresh Telemetry
        </Button>
      </div>

      {errorMsg && (
        <Card style={{ padding: '16px', backgroundColor: '#fef2f2', border: '1px solid #fecaca', color: '#b91c1c' }}>
          {errorMsg}
        </Card>
      )}

      {/* KPI Metrics Grid */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: '16px' }}>
        {metricCards.map((m) => (
          <Link key={m.label} to={m.link} style={{ textDecoration: 'none' }}>
            <Card
              style={{
                padding: '18px 20px',
                borderRadius: '16px',
                border: '1px solid #e2e8f0',
                backgroundColor: '#ffffff',
                display: 'flex',
                alignItems: 'center',
                gap: '14px'
              }}
            >
              <div style={{ width: '44px', height: '44px', borderRadius: '12px', backgroundColor: m.bg, color: m.color, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                {m.icon}
              </div>
              <div>
                <div style={{ fontSize: '0.74rem', fontWeight: 700, color: '#64748b', textTransform: 'uppercase' }}>{m.label}</div>
                <div style={{ fontSize: '1.5rem', fontWeight: 800, color: '#0f172a', marginTop: '2px' }}>{m.value}</div>
              </div>
            </Card>
          </Link>
        ))}
      </div>

      {/* Backend Health & Appointment Breakdown */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: '20px' }}>
        <Card style={{ padding: '22px', borderRadius: '18px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
            <h3 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 800, display: 'flex', alignItems: 'center', gap: '8px' }}>
              <Activity size={18} style={{ color: '#059669' }} />
              Backend Infrastructure Health
            </h3>
            <span
              style={{
                fontSize: '0.72rem',
                fontWeight: 800,
                padding: '3px 10px',
                borderRadius: '12px',
                backgroundColor: health?.status === 'HEALTHY' ? '#ecfdf5' : '#fffbeb',
                color: health?.status === 'HEALTHY' ? '#047857' : '#b45309'
              }}
            >
              {health?.status || 'CHECKING'}
            </span>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', fontSize: '0.86rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', padding: '8px 0', borderBottom: '1px solid #f1f5f9' }}>
              <span style={{ color: '#64748b' }}>Primary Database</span>
              <strong style={{ color: '#0f172a' }}>{health?.database || 'Checking...'}</strong>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', padding: '8px 0', borderBottom: '1px solid #f1f5f9' }}>
              <span style={{ color: '#64748b' }}>Server Uptime</span>
              <strong style={{ color: '#0f172a' }}>{health ? `${health.uptimeSeconds}s` : '—'}</strong>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', padding: '8px 0', borderBottom: '1px solid #f1f5f9' }}>
              <span style={{ color: '#64748b' }}>Primary Gemini Model</span>
              <strong style={{ color: '#059669' }}>{health?.primaryModel || 'gemini-2.5-flash'}</strong>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', padding: '8px 0' }}>
              <span style={{ color: '#64748b' }}>Quota Fallback Model</span>
              <strong style={{ color: '#0f766e' }}>{health?.fallbackModel || 'gemini-3.5-flash-lite'}</strong>
            </div>
          </div>
        </Card>

        <Card style={{ padding: '22px', borderRadius: '18px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
            <h3 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 800 }}>Quick Action Queues</h3>
            <span style={{ fontSize: '0.78rem', color: '#64748b' }}>Live DB State</span>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
            <Link
              to="/admin/doctor-verification"
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                padding: '12px 14px',
                borderRadius: '12px',
                backgroundColor: '#fffbeb',
                border: '1px solid #fde68a',
                color: '#92400e',
                textDecoration: 'none',
                fontWeight: 700,
                fontSize: '0.88rem'
              }}
            >
              <span>Pending Doctor Verifications ({overview?.pendingDoctorVerifications ?? 0})</span>
              <ArrowRight size={16} />
            </Link>

            <Link
              to="/admin/support"
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                padding: '12px 14px',
                borderRadius: '12px',
                backgroundColor: '#eff6ff',
                border: '1px solid #bfdbfe',
                color: '#1e40af',
                textDecoration: 'none',
                fontWeight: 700,
                fontSize: '0.88rem'
              }}
            >
              <span>Open Support &amp; Complaints ({overview?.openSupportTickets ?? 0})</span>
              <ArrowRight size={16} />
            </Link>

            <Link
              to="/admin/security-logs"
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                padding: '12px 14px',
                borderRadius: '12px',
                backgroundColor: '#ecfdf5',
                border: '1px solid #a7f3d0',
                color: '#065f46',
                textDecoration: 'none',
                fontWeight: 700,
                fontSize: '0.88rem'
              }}
            >
              <span>Inspect Security &amp; Audit Trail</span>
              <ArrowRight size={16} />
            </Link>
          </div>
        </Card>
      </div>

      {/* Recent Platform Activity */}
      <Card style={{ padding: '22px', borderRadius: '18px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px' }}>
          <h3 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 800, display: 'flex', alignItems: 'center', gap: '8px' }}>
            <Terminal size={18} style={{ color: '#0f766e' }} />
            Recent Platform Activity
          </h3>
          <Link to="/admin/security-logs" style={{ fontSize: '0.82rem', fontWeight: 700, color: '#059669', textDecoration: 'none' }}>
            View All Logs →
          </Link>
        </div>

        {(overview?.recentActivity || []).length === 0 ? (
          <p style={{ margin: 0, color: '#64748b', fontSize: '0.86rem' }}>No recent platform audit events yet.</p>
        ) : (
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.84rem', textAlign: 'left' }}>
              <thead>
                <tr style={{ borderBottom: '1px solid #e2e8f0', color: '#64748b' }}>
                  <th style={{ padding: '10px 12px' }}>Timestamp</th>
                  <th style={{ padding: '10px 12px' }}>Action</th>
                  <th style={{ padding: '10px 12px' }}>Actor Role</th>
                  <th style={{ padding: '10px 12px' }}>Target</th>
                </tr>
              </thead>
              <tbody>
                {(overview?.recentActivity || []).map((log: any, idx: number) => (
                  <tr key={log.id || log._id || idx} style={{ borderBottom: '1px solid #f1f5f9' }}>
                    <td style={{ padding: '10px 12px', color: '#64748b', whiteSpace: 'nowrap' }}>
                      {log.createdAt ? new Date(log.createdAt).toLocaleString() : '—'}
                    </td>
                    <td style={{ padding: '10px 12px', fontWeight: 700, color: '#0f172a' }}>{log.action}</td>
                    <td style={{ padding: '10px 12px' }}>
                      <span style={{ fontSize: '0.72rem', fontWeight: 700, padding: '2px 8px', borderRadius: '8px', backgroundColor: '#f1f5f9', color: '#334155' }}>
                        {log.actorRole}
                      </span>
                    </td>
                    <td style={{ padding: '10px 12px', color: '#475569' }}>
                      {log.targetType || 'System'} {log.targetId ? `(${String(log.targetId).slice(0, 14)})` : ''}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
};
