import React, { useState, useEffect, useCallback } from 'react';
import { getAdminHealthRecordsOversightApi } from '../../services/adminService';
import { AdminErrorBanner } from '../../components/admin/AdminErrorBanner';
import { Card } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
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
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
        <div>
          <span style={{ fontSize: '0.74rem', fontWeight: 800, color: '#059669', textTransform: 'uppercase' }}>Consent &amp; Privacy Governance</span>
          <h1 style={{ margin: '4px 0 0 0', fontSize: '1.5rem', fontWeight: 800 }}>Health Records Oversight</h1>
        </div>
        <Button variant="outline" onClick={loadData} isLoading={isLoading}>
          <RefreshCw size={15} /> Refresh
        </Button>
      </div>

      <AdminErrorBanner error={errorMsg} statusCode={errorStatus} onRetry={loadData} />

      {/* Strict Privacy Guardrail Banner */}
      <div style={{ backgroundColor: '#ecfdf5', border: '1px solid #a7f3d0', borderRadius: '14px', padding: '14px 18px', display: 'flex', alignItems: 'center', gap: '12px', color: '#065f46', fontSize: '0.86rem' }}>
        <Lock size={20} style={{ flexShrink: 0 }} />
        <div>
          <strong>Privacy-Preserving Oversight:</strong> {oversight?.privacyPolicyNotice || 'Administrators monitor consent sharing metadata and unauthorized access alerts only. Unrestricted access to private patient diagnostic data is technically disabled.'}
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '16px' }}>
        <Card style={{ padding: '18px', borderRadius: '16px' }}>
          <div style={{ fontSize: '0.74rem', fontWeight: 700, color: '#64748b' }}>VAULT DOCUMENTS (COUNT)</div>
          <div style={{ fontSize: '1.6rem', fontWeight: 800, marginTop: '4px' }}>{oversight?.totalReportsCount ?? 0}</div>
        </Card>
        <Card style={{ padding: '18px', borderRadius: '16px' }}>
          <div style={{ fontSize: '0.74rem', fontWeight: 700, color: '#64748b' }}>CONSENTED SHARES</div>
          <div style={{ fontSize: '1.6rem', fontWeight: 800, marginTop: '4px', color: '#059669' }}>{oversight?.activeConsentedSharesCount ?? 0}</div>
        </Card>
        <Card style={{ padding: '18px', borderRadius: '16px' }}>
          <div style={{ fontSize: '0.74rem', fontWeight: 700, color: '#64748b' }}>UNAUTHORIZED ALERTS</div>
          <div style={{ fontSize: '1.6rem', fontWeight: 800, marginTop: '4px', color: '#dc2626' }}>{oversight?.unauthorizedAlertsCount ?? 0}</div>
        </Card>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(360px, 1fr))', gap: '20px' }}>
        <Card style={{ padding: '20px', borderRadius: '18px' }}>
          <h3 style={{ margin: '0 0 12px 0', fontSize: '1.02rem', fontWeight: 800, display: 'flex', alignItems: 'center', gap: '8px' }}>
            <ShieldCheck size={18} style={{ color: '#059669' }} />
            Patient-Doctor Consent Sharing Activity
          </h3>
          {(oversight?.sharingActivity || []).length === 0 ? (
            <p style={{ color: '#64748b', fontSize: '0.85rem' }}>No consented report shares recorded yet.</p>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', maxHeight: '320px', overflowY: 'auto' }}>
              {(oversight?.sharingActivity || []).map((s: any, idx: number) => (
                <div key={idx} style={{ padding: '10px 12px', borderRadius: '10px', border: '1px solid #e2e8f0', fontSize: '0.82rem' }}>
                  <div style={{ fontWeight: 700 }}>{s.patientName} → {s.doctorName}</div>
                  <div style={{ color: '#64748b', marginTop: '2px' }}>Document: {s.reportTitle} • Status: {s.reviewStatus}</div>
                </div>
              ))}
            </div>
          )}
        </Card>

        <Card style={{ padding: '20px', borderRadius: '18px' }}>
          <h3 style={{ margin: '0 0 12px 0', fontSize: '1.02rem', fontWeight: 800, display: 'flex', alignItems: 'center', gap: '8px' }}>
            <ShieldAlert size={18} style={{ color: '#dc2626' }} />
            Unauthorized Access &amp; Denial Alerts
          </h3>
          {(oversight?.unauthorizedAccessAlerts || []).length === 0 ? (
            <p style={{ color: '#64748b', fontSize: '0.85rem' }}>Zero unauthorized access attempts detected.</p>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', maxHeight: '320px', overflowY: 'auto' }}>
              {(oversight?.unauthorizedAccessAlerts || []).map((al: any, idx: number) => (
                <div key={idx} style={{ padding: '10px 12px', borderRadius: '10px', backgroundColor: '#fef2f2', border: '1px solid #fecaca', fontSize: '0.8rem', color: '#991b1b' }}>
                  <div style={{ fontWeight: 800, display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <AlertTriangle size={14} /> {al.action}
                  </div>
                  <div style={{ marginTop: '2px' }}>Role: {al.actorRole} • {al.createdAt ? new Date(al.createdAt).toLocaleString() : '—'}</div>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>
    </div>
  );
};
