import React, { useState, useEffect, useCallback } from 'react';
import { getAdminSecurityLogsApi } from '../../services/adminService';
import { AdminErrorBanner } from '../../components/admin/AdminErrorBanner';
import { Card } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { FileLock2, RefreshCw, Search } from 'lucide-react';

export const AdminSecurityLogs: React.FC = () => {
  const [logs, setLogs] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [category, setCategory] = useState('ALL');
  const [search, setSearch] = useState('');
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
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
        <div>
          <span style={{ fontSize: '0.74rem', fontWeight: 800, color: '#059669', textTransform: 'uppercase' }}>Immutable Audit Log</span>
          <h1 style={{ margin: '4px 0 0 0', fontSize: '1.5rem', fontWeight: 800 }}>Security &amp; Audit Logs</h1>
        </div>
        <Button variant="outline" onClick={loadLogs} isLoading={isLoading}>
          <RefreshCw size={15} /> Refresh Logs
        </Button>
      </div>

      <AdminErrorBanner error={errorMsg} statusCode={errorStatus} onRetry={loadLogs} />

      <Card style={{ padding: '16px', borderRadius: '16px' }}>
        <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap', alignItems: 'center' }}>
          <div style={{ flex: 1, minWidth: '220px' }}>
            <Input placeholder="Search action, actor ID, or details..." value={search} onChange={(e) => setSearch(e.target.value)} icon={<Search size={16} />} />
          </div>
          <select value={category} onChange={(e) => setCategory(e.target.value)} style={{ height: '40px', borderRadius: '10px', border: '1px solid #cbd5e1', padding: '0 12px', fontSize: '0.84rem' }}>
            <option value="ALL">All Events</option>
            <option value="ADMIN_AUTH">Admin Login History</option>
            <option value="FAILED_LOGINS">Failed Login Attempts</option>
            <option value="VERIFICATION">Doctor Approvals</option>
            <option value="STATUS_CHANGES">Account Status Changes</option>
            <option value="PERMISSIONS">Permission &amp; Consent Changes</option>
            <option value="SUSPICIOUS">Suspicious Activity</option>
          </select>
        </div>
      </Card>

      <Card style={{ padding: 0, borderRadius: '18px', overflowX: 'auto' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.82rem', textAlign: 'left' }}>
          <thead>
            <tr style={{ backgroundColor: '#f8fafc', borderBottom: '1px solid #e2e8f0', color: '#475569' }}>
              <th style={{ padding: '12px 16px' }}>Timestamp</th>
              <th style={{ padding: '12px 16px' }}>Action</th>
              <th style={{ padding: '12px 16px' }}>Actor Role</th>
              <th style={{ padding: '12px 16px' }}>Target</th>
              <th style={{ padding: '12px 16px' }}>IP &amp; Context</th>
            </tr>
          </thead>
          <tbody>
            {isLoading ? (
              <tr><td colSpan={5} style={{ padding: '28px', textAlign: 'center', color: '#64748b' }}>Loading audit logs...</td></tr>
            ) : logs.length === 0 ? (
              <tr>
                <td colSpan={5} style={{ padding: '36px', textAlign: 'center', color: '#64748b' }}>
                  <FileLock2 size={30} style={{ margin: '0 auto 8px auto', opacity: 0.5 }} />
                  No audit events match this filter.
                </td>
              </tr>
            ) : (
              logs.map((l, idx) => (
                <tr key={l.id || l._id || idx} style={{ borderBottom: '1px solid #f1f5f9' }}>
                  <td style={{ padding: '10px 16px', whiteSpace: 'nowrap', color: '#64748b' }}>
                    {l.createdAt ? new Date(l.createdAt).toLocaleString() : '—'}
                  </td>
                  <td style={{ padding: '10px 16px', fontWeight: 700, color: String(l.action).includes('FAILED') || String(l.action).includes('LOCKED') ? '#dc2626' : '#0f172a' }}>
                    {l.action}
                  </td>
                  <td style={{ padding: '10px 16px' }}>{l.actorRole}</td>
                  <td style={{ padding: '10px 16px', color: '#475569' }}>{l.targetType || 'User'} ({String(l.targetId || '').slice(0, 14)})</td>
                  <td style={{ padding: '10px 16px', color: '#64748b', maxWidth: '300px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {l.ip ? `IP: ${l.ip} ` : ''}{l.details ? JSON.stringify(l.details) : ''}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </Card>
    </div>
  );
};
