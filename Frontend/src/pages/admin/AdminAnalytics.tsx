import React, { useState, useEffect, useCallback } from 'react';
import { getAdminAnalyticsApi } from '../../services/adminService';
import { AdminErrorBanner } from '../../components/admin/AdminErrorBanner';
import { Card } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { Skeleton } from '../../components/ui/Skeleton';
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
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }} className="animate-fade-in">
      <div
        className="saas-card gold-hairline-top"
        style={{
          borderRadius: '18px',
          padding: '22px 26px',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '16px'
        }}
      >
        <div>
          <span className="gold-accent-pill" style={{ fontSize: '0.68rem', marginBottom: '8px' }}>Data Intelligence</span>
          <h1 style={{ margin: 0, fontSize: '1.45rem', fontWeight: 800, color: 'var(--text-main)' }}>Reports &amp; Platform Analytics</h1>
          <p style={{ margin: '4px 0 0 0', fontSize: '0.85rem', color: 'var(--text-muted)' }}>
            Real-time consultation distribution, clinical specialty coverage, monthly user growth, and IST AI volume.
          </p>
        </div>
        <Button variant="outline" onClick={loadAnalytics} isLoading={isLoading}>
          <RefreshCw size={15} /> Refresh Analytics
        </Button>
      </div>

      <AdminErrorBanner error={errorMsg} statusCode={errorStatus} onRetry={loadAnalytics} />

      {isLoading && !analytics ? (
        <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1fr)', gap: '20px' }} className="tablet-stack-grid">
          {[1, 2, 3, 4].map((idx) => (
            <Card key={idx} style={{ padding: '22px', borderRadius: '18px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <Skeleton width="55%" height="18px" />
              <Skeleton width="100%" height="26px" />
              <Skeleton width="90%" height="26px" />
            </Card>
          ))}
        </div>
      ) : (
        <>
          <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1fr)', gap: '20px' }} className="tablet-stack-grid">
            <Card style={{ padding: '22px', borderRadius: '18px' }}>
              <h3 style={{ margin: '0 0 14px 0', fontSize: '1rem', fontWeight: 800, color: 'var(--text-main)', display: 'flex', alignItems: 'center', gap: '8px' }}>
                <BarChart3 size={18} style={{ color: 'var(--primary)' }} /> Appointment Status Distribution
              </h3>
              {(analytics?.appointmentStatuses || []).length === 0 ? (
                <p style={{ color: 'var(--text-muted)', fontSize: '0.85rem' }}>No appointment data recorded yet.</p>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                  {(analytics?.appointmentStatuses || []).map((st: any) => (
                    <div key={st.status}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.84rem', marginBottom: '5px', color: 'var(--text-main)' }}>
                        <span style={{ fontWeight: 600 }}>{st.status}</span>
                        <strong className="tabular-nums">{st.count}</strong>
                      </div>
                      <div style={{ height: '8px', borderRadius: '9999px', backgroundColor: 'var(--surface-raised)', overflow: 'hidden' }}>
                        <div style={{ height: '100%', width: `${Math.round((st.count / maxApptCount) * 100)}%`, backgroundColor: 'var(--primary)', borderRadius: '9999px' }} />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </Card>

            <Card style={{ padding: '22px', borderRadius: '18px' }}>
              <h3 style={{ margin: '0 0 14px 0', fontSize: '1rem', fontWeight: 800, color: 'var(--text-main)' }}>Doctor Registrations by Specialization</h3>
              {(analytics?.doctorSpecializations || []).length === 0 ? (
                <p style={{ color: 'var(--text-muted)', fontSize: '0.85rem' }}>No doctor specialization data yet.</p>
              ) : (
                <div className="saas-table-wrap">
                  <table className="saas-table">
                    <thead>
                      <tr>
                        <th>Specialization</th>
                        <th style={{ textAlign: 'right' }}>Doctors</th>
                      </tr>
                    </thead>
                    <tbody>
                      {(analytics?.doctorSpecializations || []).map((sp: any) => (
                        <tr key={sp.specialization}>
                          <td style={{ fontWeight: 600 }}>{sp.specialization}</td>
                          <td className="tabular-nums" style={{ textAlign: 'right', fontWeight: 800 }}>{sp.count}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </Card>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1fr)', gap: '20px' }} className="tablet-stack-grid">
            <Card style={{ padding: '22px', borderRadius: '18px' }}>
              <h3 style={{ margin: '0 0 14px 0', fontSize: '1rem', fontWeight: 800, color: 'var(--text-main)' }}>Monthly User Growth</h3>
              {(analytics?.userGrowth || []).length === 0 ? (
                <p style={{ color: 'var(--text-muted)', fontSize: '0.85rem' }}>No user growth history yet.</p>
              ) : (
                <div className="saas-table-wrap">
                  <table className="saas-table">
                    <thead>
                      <tr>
                        <th>Month</th>
                        <th style={{ textAlign: 'right' }}>Patients</th>
                        <th style={{ textAlign: 'right' }}>Doctors</th>
                        <th style={{ textAlign: 'right' }}>Total</th>
                      </tr>
                    </thead>
                    <tbody>
                      {(analytics?.userGrowth || []).map((m: any) => (
                        <tr key={m.month}>
                          <td className="tabular-nums" style={{ fontWeight: 700 }}>{m.month}</td>
                          <td className="tabular-nums" style={{ textAlign: 'right' }}>{m.patients}</td>
                          <td className="tabular-nums" style={{ textAlign: 'right' }}>{m.doctors}</td>
                          <td className="tabular-nums" style={{ textAlign: 'right', fontWeight: 800, color: 'var(--primary)' }}>{m.total}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </Card>

            <Card style={{ padding: '22px', borderRadius: '18px' }}>
              <h3 style={{ margin: '0 0 14px 0', fontSize: '1rem', fontWeight: 800, color: 'var(--text-main)' }}>AI Daily Usage Trend (IST)</h3>
              {(analytics?.aiUsageTrend || []).length === 0 ? (
                <p style={{ color: 'var(--text-muted)', fontSize: '0.85rem' }}>No recorded AI daily usage snapshots yet.</p>
              ) : (
                <div className="saas-table-wrap">
                  <table className="saas-table">
                    <thead>
                      <tr>
                        <th>IST Date</th>
                        <th style={{ textAlign: 'right' }}>Reports</th>
                        <th style={{ textAlign: 'right' }}>Chats</th>
                        <th style={{ textAlign: 'right' }}>Tokens</th>
                      </tr>
                    </thead>
                    <tbody>
                      {(analytics?.aiUsageTrend || []).map((d: any) => (
                        <tr key={d.dateKey}>
                          <td className="tabular-nums" style={{ fontWeight: 700 }}>{d.dateKey}</td>
                          <td className="tabular-nums" style={{ textAlign: 'right' }}>{d.reports}</td>
                          <td className="tabular-nums" style={{ textAlign: 'right' }}>{d.chats}</td>
                          <td className="tabular-nums" style={{ textAlign: 'right', fontWeight: 800, color: 'var(--primary)' }}>{d.tokens}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </Card>
          </div>
        </>
      )}
    </div>
  );
};
