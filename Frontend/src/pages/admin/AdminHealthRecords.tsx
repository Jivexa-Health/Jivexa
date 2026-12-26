import React, { useState, useEffect, useCallback } from 'react';
import { getAdminHealthRecordsOversightApi } from '../../services/adminService';
import { AdminErrorBanner } from '../../components/admin/AdminErrorBanner';
import { Card } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { Skeleton } from '../../components/ui/Skeleton';
import { ShieldAlert, ShieldCheck, Lock, RefreshCw, AlertTriangle } from 'lucide-react';

export const AdminHealthRecords: React.FC = () => {
  const [oversight, setOversight] = useState<any>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');
  const [errorStatus, setErrorStatus] = useState<number | undefined>(undefined);

  const loadData = useCallback(async () => {
    setIsLoading(true);
    setErrorMsg('');
    setErrorStatus(undefined);
    const res = await getAdminHealthRecordsOversightApi();
    if (res.ok && res.data?.oversight) {
      setOversight(res.data.oversight);
    } else {
      setErrorStatus(res.status);
      setErrorMsg(res.data?.error || res.data?.message || 'Failed to load health records oversight.');
    }
    setIsLoading(false);
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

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
          <span className="gold-accent-pill" style={{ fontSize: '0.68rem', marginBottom: '8px' }}>Consent &amp; Privacy Governance</span>
          <h1 style={{ margin: 0, fontSize: '1.45rem', fontWeight: 800, color: 'var(--text-main)' }}>Health Records Oversight</h1>
          <p style={{ margin: '4px 0 0 0', fontSize: '0.85rem', color: 'var(--text-muted)' }}>
            Privacy-preserving oversight of patient-doctor consent sharing and unauthorized access audit events.
          </p>
        </div>
        <Button variant="outline" onClick={loadData} isLoading={isLoading}>
          <RefreshCw size={15} /> Refresh
        </Button>
      </div>

      <AdminErrorBanner error={errorMsg} statusCode={errorStatus} onRetry={loadData} />

      {/* Strict Privacy Guardrail Banner */}
      <div className="saas-card" style={{ backgroundColor: 'var(--primary-light)', borderColor: 'var(--border-brand)', borderRadius: '14px', padding: '14px 18px', display: 'flex', alignItems: 'center', gap: '12px', color: 'var(--primary-dark)', fontSize: '0.86rem' }}>
        <Lock size={20} style={{ flexShrink: 0, color: 'var(--primary)' }} />
        <div>
          <strong>Privacy-Preserving Oversight:</strong> {oversight?.privacyPolicyNotice || 'Administrators monitor consent sharing metadata and unauthorized access alerts only. Unrestricted access to private patient diagnostic data is technically disabled.'}
        </div>
      </div>

      {isLoading && !oversight ? (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '16px' }} className="tablet-grid-2">
          {[1, 2, 3].map((idx) => (
            <Card key={idx} style={{ padding: '18px', borderRadius: '16px' }}>
              <Skeleton width="60%" height="14px" />
              <Skeleton width="45%" height="32px" style={{ marginTop: '10px' }} />
            </Card>
          ))}
        </div>
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '16px' }}>
          <Card style={{ padding: '18px 20px', borderRadius: '16px' }}>
            <div style={{ fontSize: '0.74rem', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase' }}>Vault Documents (Count)</div>
            <div className="tabular-nums" style={{ fontSize: '1.75rem', fontWeight: 900, color: 'var(--text-main)', marginTop: '4px' }}>{oversight?.totalReportsCount ?? 0}</div>
          </Card>
          <Card style={{ padding: '18px 20px', borderRadius: '16px' }}>
            <div style={{ fontSize: '0.74rem', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase' }}>Consented Shares</div>
            <div className="tabular-nums" style={{ fontSize: '1.75rem', fontWeight: 900, marginTop: '4px', color: 'var(--primary)' }}>{oversight?.activeConsentedSharesCount ?? 0}</div>
          </Card>
          <Card style={{ padding: '18px 20px', borderRadius: '16px' }}>
            <div style={{ fontSize: '0.74rem', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase' }}>Unauthorized Alerts</div>
            <div className="tabular-nums" style={{ fontSize: '1.75rem', fontWeight: 900, marginTop: '4px', color: (oversight?.unauthorizedAlertsCount ?? 0) > 0 ? 'var(--danger)' : 'var(--primary)' }}>{oversight?.unauthorizedAlertsCount ?? 0}</div>
          </Card>
        </div>
      )}

      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1fr)', gap: '20px' }} className="tablet-stack-grid">
        <Card style={{ padding: '20px', borderRadius: '18px' }}>
          <h3 style={{ margin: '0 0 12px 0', fontSize: '1.02rem', fontWeight: 800, color: 'var(--text-main)', display: 'flex', alignItems: 'center', gap: '8px' }}>
            <ShieldCheck size={18} style={{ color: 'var(--primary)' }} />
            Patient-Doctor Consent Sharing Activity
          </h3>
          {(oversight?.sharingActivity || []).length === 0 ? (
            <p style={{ color: 'var(--text-muted)', fontSize: '0.85rem' }}>No consented report shares recorded yet.</p>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', maxHeight: '340px', overflowY: 'auto' }}>
              {(oversight?.sharingActivity || []).map((s: any, idx: number) => (
                <div key={idx} style={{ padding: '11px 14px', borderRadius: '12px', border: '1px solid var(--border)', backgroundColor: 'var(--surface-raised)', fontSize: '0.82rem' }}>
                  <div style={{ fontWeight: 700, color: 'var(--text-main)' }}>{s.patientName} → {s.doctorName}</div>
                  <div style={{ color: 'var(--text-muted)', marginTop: '3px' }}>Document: {s.reportTitle} • Status: {s.reviewStatus}</div>
                </div>
              ))}
            </div>
          )}
        </Card>

        <Card style={{ padding: '20px', borderRadius: '18px' }}>
          <h3 style={{ margin: '0 0 12px 0', fontSize: '1.02rem', fontWeight: 800, color: 'var(--text-main)', display: 'flex', alignItems: 'center', gap: '8px' }}>
            <ShieldAlert size={18} style={{ color: 'var(--danger)' }} />
            Unauthorized Access &amp; Denial Alerts
          </h3>
          {(oversight?.unauthorizedAccessAlerts || []).length === 0 ? (
            <p style={{ color: 'var(--text-muted)', fontSize: '0.85rem' }}>Zero unauthorized access attempts detected.</p>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', maxHeight: '340px', overflowY: 'auto' }}>
              {(oversight?.unauthorizedAccessAlerts || []).map((al: any, idx: number) => (
                <div key={idx} style={{ padding: '11px 14px', borderRadius: '12px', backgroundColor: 'var(--danger-light)', border: '1px solid var(--danger)', fontSize: '0.8rem', color: 'var(--danger)' }}>
                  <div style={{ fontWeight: 800, display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <AlertTriangle size={14} /> {al.action}
                  </div>
                  <div className="tabular-nums" style={{ marginTop: '3px' }}>Role: {al.actorRole} • {al.createdAt ? new Date(al.createdAt).toLocaleString() : '—'}</div>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>
    </div>
  );
};
