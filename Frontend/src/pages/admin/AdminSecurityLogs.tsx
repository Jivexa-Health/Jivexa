import React, { useState, useEffect, useCallback } from 'react';
import { getAdminSecurityLogsApi } from '../../services/adminService';
import { AdminErrorBanner } from '../../components/admin/AdminErrorBanner';
import { Card } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { Select } from '../../components/ui/Select';
import { Modal } from '../../components/ui/Modal';
import { Skeleton } from '../../components/ui/Skeleton';
import { FileLock2, RefreshCw, Search, Eye } from 'lucide-react';

export const AdminSecurityLogs: React.FC = () => {
  const [logs, setLogs] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [category, setCategory] = useState('ALL');
  const [search, setSearch] = useState('');
  const [selectedLog, setSelectedLog] = useState<any>(null);
  const [errorMsg, setErrorMsg] = useState('');
  const [errorStatus, setErrorStatus] = useState<number | undefined>(undefined);

  const loadLogs = useCallback(async () => {
    setIsLoading(true);
    setErrorMsg('');
    setErrorStatus(undefined);
    const res = await getAdminSecurityLogsApi(category, search);
    if (res.ok && Array.isArray(res.data?.logs)) {
      setLogs(res.data.logs);
    } else {
      setErrorStatus(res.status);
      setErrorMsg(res.data?.error || res.data?.message || 'Failed to load security audit logs.');
    }
    setIsLoading(false);
  }, [category, search]);

  useEffect(() => {
    loadLogs();
  }, [loadLogs]);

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
          <span className="gold-accent-pill" style={{ fontSize: '0.68rem', marginBottom: '8px' }}>Immutable Audit Log</span>
          <h1 style={{ margin: 0, fontSize: '1.45rem', fontWeight: 800, color: 'var(--text-main)' }}>Security &amp; Audit Logs</h1>
          <p style={{ margin: '4px 0 0 0', fontSize: '0.85rem', color: 'var(--text-muted)' }}>
            Chronological record of admin logins, verification approvals, account suspensions, and consent updates.
          </p>
        </div>
        <Button variant="outline" onClick={loadLogs} isLoading={isLoading}>
          <RefreshCw size={15} /> Refresh Logs
        </Button>
      </div>

      <AdminErrorBanner error={errorMsg} statusCode={errorStatus} onRetry={loadLogs} />

      <Card style={{ padding: '16px 20px', borderRadius: '18px' }}>
        <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap', alignItems: 'center' }}>
          <div style={{ flex: 1, minWidth: '220px' }}>
            <Input placeholder="Search action, actor ID, or details..." value={search} onChange={(e) => setSearch(e.target.value)} icon={<Search size={16} />} />
          </div>
          <div style={{ minWidth: '215px' }}>
            <Select
              value={category}
              onChange={(val) => setCategory(val)}
              options={[
                { value: 'ALL', label: 'All Events' },
                { value: 'ADMIN_AUTH', label: 'Admin Login History' },
                { value: 'FAILED_LOGINS', label: 'Failed Login Attempts' },
                { value: 'VERIFICATION', label: 'Doctor Approvals' },
                { value: 'STATUS_CHANGES', label: 'Account Status Changes' },
                { value: 'PERMISSIONS', label: 'Permission & Consent Changes' },
                { value: 'SUSPICIOUS', label: 'Suspicious Activity' }
              ]}
            />
          </div>
          <span className="tabular-nums" style={{ fontSize: '0.8rem', fontWeight: 700, color: 'var(--text-muted)', padding: '6px 12px', borderRadius: '9999px', backgroundColor: 'var(--surface-raised)', border: '1px solid var(--border)' }}>
            {logs.length} events
          </span>
        </div>
      </Card>

      <Card style={{ padding: 0, borderRadius: '18px', overflow: 'hidden' }}>
        <div className="saas-table-wrap" style={{ border: 'none', borderRadius: 0 }}>
          <table className="saas-table">
            <thead>
              <tr>
                <th>Timestamp</th>
                <th>Action</th>
                <th>Actor Role</th>
                <th>Target</th>
                <th>IP &amp; Context</th>
                <th style={{ textAlign: 'right' }}>Detail</th>
              </tr>
            </thead>
            <tbody>
              {isLoading ? (
                <tr>
                  <td colSpan={6} style={{ padding: '20px' }}>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                      {[1, 2, 3, 4].map((idx) => (
                        <Skeleton key={idx} width="100%" height="44px" borderRadius="8px" />
                      ))}
                    </div>
                  </td>
                </tr>
              ) : logs.length === 0 ? (
                <tr>
                  <td colSpan={6} style={{ padding: '40px', textAlign: 'center', color: 'var(--text-muted)' }}>
                    <FileLock2 size={30} style={{ margin: '0 auto 8px auto', opacity: 0.45 }} />
                    <div>No audit events match this filter.</div>
                  </td>
                </tr>
              ) : (
                logs.map((l, idx) => (
                  <tr key={l.id || l._id || idx}>
                    <td className="tabular-nums" style={{ whiteSpace: 'nowrap', color: 'var(--text-muted)' }}>
                      {l.createdAt ? new Date(l.createdAt).toLocaleString() : '—'}
                    </td>
                    <td style={{ fontWeight: 800, color: String(l.action).includes('FAILED') || String(l.action).includes('LOCKED') ? 'var(--danger)' : 'var(--text-main)' }}>
                      {l.action}
                    </td>
                    <td>
                      <span style={{ fontSize: '0.72rem', fontWeight: 700, padding: '2px 8px', borderRadius: '9999px', backgroundColor: 'var(--surface-raised)', border: '1px solid var(--border)' }}>
                        {l.actorRole}
                      </span>
                    </td>
                    <td style={{ color: 'var(--text-muted)' }}>{l.targetType || 'User'} ({String(l.targetId || '').slice(0, 14)})</td>
                    <td style={{ color: 'var(--text-muted)', maxWidth: '280px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {l.ip ? `IP: ${l.ip} ` : ''}{l.details ? JSON.stringify(l.details) : ''}
                    </td>
                    <td style={{ textAlign: 'right' }}>
                      <Button size="sm" variant="outline" onClick={() => setSelectedLog(l)}>
                        <Eye size={13} /> Inspect
                      </Button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </Card>

      <Modal isOpen={Boolean(selectedLog)} onClose={() => setSelectedLog(null)} title="Security Audit Event Details">
        {selectedLog && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', fontSize: '0.85rem' }}>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px', padding: '14px', borderRadius: '12px', backgroundColor: 'var(--surface-raised)', border: '1px solid var(--border)' }} className="grid-2-mobile">
              <div><strong>Action:</strong><br />{selectedLog.action}</div>
              <div><strong>Actor Role:</strong><br />{selectedLog.actorRole}</div>
              <div><strong>Target Type:</strong><br />{selectedLog.targetType || 'User'}</div>
              <div><strong>Target ID:</strong><br /><code>{selectedLog.targetId || '—'}</code></div>
              <div className="tabular-nums"><strong>Timestamp:</strong><br />{selectedLog.createdAt ? new Date(selectedLog.createdAt).toLocaleString() : '—'}</div>
              <div className="tabular-nums"><strong>Source IP:</strong><br />{selectedLog.ip || 'Not recorded'}</div>
            </div>
            <div>
              <strong style={{ display: 'block', marginBottom: '6px' }}>Structured Payload Context</strong>
              <pre style={{ margin: 0, padding: '12px', borderRadius: '10px', backgroundColor: 'var(--surface-raised)', border: '1px solid var(--border)', fontSize: '0.78rem', overflowX: 'auto' }}>
                {JSON.stringify(selectedLog.details || {}, null, 2)}
              </pre>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};
