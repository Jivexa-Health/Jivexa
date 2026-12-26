import React, { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { getAdminOverviewApi, getBackendHealthPublicApi } from '../../services/adminService';
import { AdminErrorBanner } from '../../components/admin/AdminErrorBanner';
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
  Terminal,
  CheckCircle2,
  XCircle,
  LifeBuoy
} from 'lucide-react';

export const AdminOverview: React.FC = () => {
  const [overview, setOverview] = useState<any>(null);
  const [publicHealth, setPublicHealth] = useState<any>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');
  const [errorStatus, setErrorStatus] = useState<number | undefined>(undefined);

  const loadOverview = useCallback(async () => {
    setIsLoading(true);
    setErrorMsg('');
    setErrorStatus(undefined);

    const [res, healthRes] = await Promise.all([
      getAdminOverviewApi(),
      getBackendHealthPublicApi().catch(() => ({ ok: false, status: 0, data: null }))
    ]);

    if (healthRes.data && typeof healthRes.data === 'object') {
      setPublicHealth(healthRes.data);
    }

    if (res.ok && res.data?.overview) {
      setOverview(res.data.overview);
    } else {
      setOverview(null);
      setErrorStatus(res.status);
      setErrorMsg(
        res.data?.error ||
          res.data?.message ||
          (res.status === 0
            ? 'Unable to reach JIVEXA backend server. Please verify connectivity.'
            : `Failed to load platform overview (HTTP ${res.status}).`)
      );
    }
    setIsLoading(false);
  }, []);

  useEffect(() => {
    loadOverview();
  }, [loadOverview]);

  const formatMetric = (val: number | undefined | null) => {
    if (isLoading && !overview) return '…';
    if (!overview && errorMsg) return '—';
    return val ?? 0;
  };

  const metricCards = [
    { label: 'Total Registered Users', value: formatMetric(overview?.totalUsers), icon: <Users size={20} />, bg: '#f0fdfa', color: '#0f766e', link: '/admin/patients' },
    { label: 'Total Patients', value: formatMetric(overview?.totalPatients), icon: <Users size={20} />, bg: '#ecfdf5', color: '#059669', link: '/admin/patients' },
    { label: 'Total Doctors', value: formatMetric(overview?.totalDoctors), icon: <Stethoscope size={20} />, bg: '#f0fdfa', color: '#0f766e', link: '/admin/doctors' },
    { label: 'Pending Doctor Approvals', value: formatMetric(overview?.pendingDoctorApprovals ?? overview?.pendingDoctorVerifications), icon: <BadgeCheck size={20} />, bg: '#fffbeb', color: '#d97706', link: '/admin/doctor-verification' },
    { label: 'Approved Doctors', value: formatMetric(overview?.approvedDoctors), icon: <CheckCircle2 size={20} />, bg: '#ecfdf5', color: '#047857', link: '/admin/doctors' },
    { label: 'Rejected Doctors', value: formatMetric(overview?.rejectedDoctors), icon: <XCircle size={20} />, bg: '#fef2f2', color: '#dc2626', link: '/admin/doctor-verification' },
    { label: 'Total Appointments', value: formatMetric(overview?.totalAppointments), icon: <Calendar size={20} />, bg: '#eff6ff', color: '#2563eb', link: '/admin/appointments' },
    { label: 'Pending Appointments', value: formatMetric(overview?.pendingAppointments ?? overview?.appointmentsBreakdown?.pending), icon: <Clock size={20} />, bg: '#fffbeb', color: '#b45309', link: '/admin/appointments' },
    { label: 'Completed Appointments', value: formatMetric(overview?.completedAppointments ?? overview?.appointmentsBreakdown?.completed), icon: <CheckCircle2 size={20} />, bg: '#f0fdfa', color: '#0f766e', link: '/admin/appointments' },
    { label: 'Cancelled Appointments', value: formatMetric(overview?.cancelledAppointments ?? overview?.appointmentsBreakdown?.cancelled), icon: <XCircle size={20} />, bg: '#f8fafc', color: '#475569', link: '/admin/appointments' },
    { label: 'Total Medical Reports', value: formatMetric(overview?.totalMedicalReports), icon: <Activity size={20} />, bg: '#ecfeff', color: '#0e7490', link: '/admin/health-records' },
    { label: 'Total Health Records', value: formatMetric(overview?.totalHealthRecords), icon: <Activity size={20} />, bg: '#ecfdf5', color: '#047857', link: '/admin/health-records' },
    { label: 'Total AI Requests', value: formatMetric(overview?.totalAiRequests ?? overview?.aiRequestsTotal), icon: <Cpu size={20} />, bg: '#f5f3ff', color: '#7c3aed', link: '/admin/ai-monitoring' },
    { label: 'Daily AI Usage', value: formatMetric(overview?.dailyAiUsage ?? overview?.aiRequestsToday), icon: <Cpu size={20} />, bg: '#eef2ff', color: '#4f46e5', link: '/admin/ai-monitoring' },
    { label: 'Open Support Tickets', value: formatMetric(overview?.openSupportTickets), icon: <LifeBuoy size={20} />, bg: '#fff7ed', color: '#c2410c', link: '/admin/support' }
  ];

  const health = overview?.backendHealth;
  const isDbHealthy = Boolean(health?.dbConnected ?? publicHealth?.mongodb?.connected);
  const derivedDbStatus = health
    ? (isDbHealthy ? 'CONNECTED' : 'DISCONNECTED')
    : isLoading
      ? 'CHECKING'
      : publicHealth?.mongodb?.connected
        ? 'CONNECTED'
        : publicHealth?.status
          ? 'DISCONNECTED'
          : 'UNAVAILABLE';
  const derivedDbLabel =
    health?.database ||
    (isLoading
      ? 'Checking...'
      : publicHealth?.mongodb?.connected
        ? `MongoDB Atlas (${publicHealth?.mongodb?.name || 'connected'})`
        : publicHealth?.activeDatabase || 'Unavailable');

  const formatStorageBytes = (bytes?: number | null) => {
    if (bytes === undefined || bytes === null || !Number.isFinite(bytes)) return 'Unavailable';
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }} className="animate-fade-in">
      <div className="saas-card gold-hairline-top" style={{ padding: '22px 26px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
        <div>
          <span className="gold-accent-pill" style={{ fontSize: '0.68rem', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: '6px' }}>
            Executive Control Overview
          </span>
          <h1 style={{ margin: '4px 0 0 0', fontSize: '1.55rem', fontWeight: 800, color: 'var(--text-main)' }}>
            Platform Command Center
          </h1>
          <p style={{ margin: '4px 0 0 0', fontSize: '0.86rem', color: 'var(--text-muted)' }}>
            Real-time operational telemetry across JIVEXA patients, practitioners, appointments, and AI systems.
          </p>
        </div>

        <Button variant="outline" onClick={loadOverview} isLoading={isLoading}>
          <RefreshCw size={15} />
          Refresh Telemetry
        </Button>
      </div>

      <AdminErrorBanner error={errorMsg} statusCode={errorStatus} onRetry={loadOverview} />

      {/* KPI Metrics Grid */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(215px, 1fr))', gap: '14px' }}>
        {metricCards.map((m) => (
          <Link key={m.label} to={m.link} style={{ textDecoration: 'none' }}>
            <Card
              hoverable
              style={{
                padding: '18px 20px',
                borderRadius: '16px',
                display: 'flex',
                alignItems: 'center',
                gap: '14px'
              }}
            >
              <div style={{ width: '44px', height: '44px', borderRadius: '12px', backgroundColor: m.bg, color: m.color, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                {m.icon}
              </div>
              <div>
                <div style={{ fontSize: '0.72rem', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.03em' }}>{m.label}</div>
                <div className="tabular-nums" style={{ fontSize: '1.5rem', fontWeight: 800, color: 'var(--text-main)', marginTop: '2px' }}>{m.value}</div>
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
                backgroundColor:
                  derivedDbStatus === 'CONNECTED'
                    ? '#ecfdf5'
                    : derivedDbStatus === 'CHECKING'
                      ? '#fffbeb'
                      : '#fef2f2',
                color:
                  derivedDbStatus === 'CONNECTED'
                    ? '#047857'
                    : derivedDbStatus === 'CHECKING'
                      ? '#b45309'
                      : '#b91c1c'
              }}
            >
              {derivedDbStatus}
            </span>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', fontSize: '0.86rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', padding: '8px 0', borderBottom: '1px solid #f1f5f9' }}>
              <span style={{ color: '#64748b' }}>Active Database &amp; Env</span>
              <strong style={{ color: '#0f172a' }}>
                {derivedDbLabel}{health?.environment ? ` • ${health.environment}` : ''}
              </strong>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', padding: '8px 0', borderBottom: '1px solid #f1f5f9' }}>
              <span style={{ color: '#64748b' }}>Collections / Storage</span>
              <strong style={{ color: '#0f172a' }}>
                {health?.collectionCount !== null && health?.collectionCount !== undefined
                  ? `${health.collectionCount} collections`
                  : 'Unavailable'}
                {' • '}
                {health?.storageStats?.available
                  ? formatStorageBytes(health.storageStats.storageSizeBytes)
                  : 'Unavailable'}
              </strong>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', padding: '8px 0', borderBottom: '1px solid #f1f5f9' }}>
              <span style={{ color: '#64748b' }}>Backend API &amp; Uptime</span>
              <strong style={{ color: '#0f172a' }}>
                {health?.backendApiStatus || (publicHealth?.status ? 'HEALTHY' : 'Unavailable')} ({health ? `${health.uptimeSeconds}s` : '—'})
              </strong>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', padding: '8px 0', borderBottom: '1px solid #f1f5f9' }}>
              <span style={{ color: '#64748b' }}>Last DB Check</span>
              <strong style={{ color: '#0f172a' }}>
                {health?.lastCheckedAt ? new Date(health.lastCheckedAt).toLocaleString() : '—'}
              </strong>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', padding: '8px 0', borderBottom: '1px solid #f1f5f9' }}>
              <span style={{ color: '#64748b' }}>AI Provider</span>
              <strong style={{ color: health?.geminiConfigured ? '#059669' : '#64748b' }}>
                {health ? (health.geminiConfigured ? 'Gemini API Configured' : 'Unconfigured') : '—'}
              </strong>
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
          <div className="saas-table-wrap">
            <table className="saas-table">
              <thead>
                <tr>
                  <th>Timestamp</th>
                  <th>Action</th>
                  <th>Actor Role</th>
                  <th>Target</th>
                </tr>
              </thead>
              <tbody>
                {(overview?.recentActivity || []).map((log: any, idx: number) => (
                  <tr key={log.id || log._id || idx}>
                    <td style={{ color: 'var(--text-muted)', whiteSpace: 'nowrap' }}>
                      {log.createdAt ? new Date(log.createdAt).toLocaleString() : '—'}
                    </td>
                    <td style={{ fontWeight: 700, color: 'var(--text-main)' }}>{log.action}</td>
                    <td>
                      <span style={{ fontSize: '0.72rem', fontWeight: 700, padding: '3px 9px', borderRadius: '9999px', backgroundColor: 'var(--surface-raised)', border: '1px solid var(--border)', color: 'var(--text-main)' }}>
                        {log.actorRole}
                      </span>
                    </td>
                    <td style={{ color: 'var(--text-muted)' }}>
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
