import React, { useState, useEffect, useCallback } from 'react';
import { getAdminAnalyticsApi } from '../../services/adminService';
import { AdminErrorBanner } from '../../components/admin/AdminErrorBanner';
import { Card } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { RefreshCw, BarChart3 } from 'lucide-react';

export const AdminAnalytics: React.FC = () => {
  const [analytics, setAnalytics] = useState<any>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');
  const [errorStatus, setErrorStatus] = useState<number | undefined>(undefined);

  const loadAnalytics = useCallback(async () => {
    setIsLoading(true);
    setErrorMsg('');
    setErrorStatus(undefined);
    const res = await getAdminAnalyticsApi();
    if (res.ok && res.data?.analytics) {
      setAnalytics(res.data.analytics);
    } else {
      setErrorStatus(res.status);
      setErrorMsg(res.data?.error || res.data?.message || 'Failed to load platform analytics.');
    }
    setIsLoading(false);
  }, []);

  useEffect(() => {
    loadAnalytics();
  }, [loadAnalytics]);

  const maxApptCount = Math.max(1, ...(analytics?.appointmentStatuses || []).map((s: any) => s.count || 0));

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
        <div>
          <span style={{ fontSize: '0.74rem', fontWeight: 800, color: '#059669', textTransform: 'uppercase' }}>Data Intelligence</span>
          <h1 style={{ margin: '4px 0 0 0', fontSize: '1.5rem', fontWeight: 800 }}>Reports &amp; Platform Analytics</h1>
        </div>
        <Button variant="outline" onClick={loadAnalytics} isLoading={isLoading}>
          <RefreshCw size={15} /> Refresh Analytics
        </Button>
      </div>

      <AdminErrorBanner error={errorMsg} statusCode={errorStatus} onRetry={loadAnalytics} />

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: '20px' }}>
        <Card style={{ padding: '22px', borderRadius: '18px' }}>
          <h3 style={{ margin: '0 0 14px 0', fontSize: '1rem', fontWeight: 800, display: 'flex', alignItems: 'center', gap: '8px' }}>
            <BarChart3 size={18} style={{ color: '#059669' }} /> Appointment Status Distribution
          </h3>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
            {(analytics?.appointmentStatuses || []).map((st: any) => (
              <div key={st.status}>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.82rem', marginBottom: '4px' }}>
                  <span>{st.status}</span>
                  <strong>{st.count}</strong>
                </div>
                <div style={{ height: '8px', borderRadius: '4px', backgroundColor: '#f1f5f9', overflow: 'hidden' }}>
                  <div style={{ height: '100%', width: `${Math.round((st.count / maxApptCount) * 100)}%`, backgroundColor: '#059669', borderRadius: '4px' }} />
                </div>
              </div>
            ))}
          </div>
        </Card>

        <Card style={{ padding: '22px', borderRadius: '18px' }}>
          <h3 style={{ margin: '0 0 14px 0', fontSize: '1rem', fontWeight: 800 }}>Doctor Registrations by Specialization</h3>
          {(analytics?.doctorSpecializations || []).length === 0 ? (
            <p style={{ color: '#64748b', fontSize: '0.85rem' }}>No doctor specialization data yet.</p>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              {(analytics?.doctorSpecializations || []).map((sp: any) => (
                <div key={sp.specialization} style={{ display: 'flex', justifyContent: 'space-between', padding: '8px 10px', borderRadius: '8px', backgroundColor: '#f8fafc', fontSize: '0.84rem' }}>
                  <span>{sp.specialization}</span>
                  <strong>{sp.count}</strong>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>

      <AdminErrorBanner error={errorMsg} statusCode={errorStatus} onRetry={loadAnalytics} />

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: '20px' }}>
        <Card style={{ padding: '22px', borderRadius: '18px' }}>
          <h3 style={{ margin: '0 0 14px 0', fontSize: '1rem', fontWeight: 800 }}>Monthly User Growth</h3>
          {(analytics?.userGrowth || []).length === 0 ? (
            <p style={{ color: '#64748b', fontSize: '0.85rem' }}>No user growth history yet.</p>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              {(analytics?.userGrowth || []).map((m: any) => (
                <div key={m.month} style={{ display: 'flex', justifyContent: 'space-between', padding: '8px 10px', borderRadius: '8px', border: '1px solid #e2e8f0', fontSize: '0.84rem' }}>
                  <strong>{m.month}</strong>
                  <span>Patients: {m.patients} • Doctors: {m.doctors} • Total: <strong>{m.total}</strong></span>
                </div>
              ))}
            </div>
          )}
        </Card>

        <Card style={{ padding: '22px', borderRadius: '18px' }}>
          <h3 style={{ margin: '0 0 14px 0', fontSize: '1rem', fontWeight: 800 }}>AI Daily Usage Trend (IST)</h3>
          {(analytics?.aiUsageTrend || []).length === 0 ? (
            <p style={{ color: '#64748b', fontSize: '0.85rem' }}>No recorded AI daily usage snapshots yet.</p>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              {(analytics?.aiUsageTrend || []).map((d: any) => (
                <div key={d.dateKey} style={{ display: 'flex', justifyContent: 'space-between', padding: '8px 10px', borderRadius: '8px', border: '1px solid #e2e8f0', fontSize: '0.84rem' }}>
                  <strong>{d.dateKey}</strong>
                  <span>Reports: {d.reports} • Chats: {d.chats} • Tokens: <strong>{d.tokens}</strong></span>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>
    </div>
  );
};
