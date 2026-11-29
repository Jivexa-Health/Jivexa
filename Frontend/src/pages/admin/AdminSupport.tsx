import React, { useState, useEffect, useCallback } from 'react';
import { getAdminSupportTicketsApi, respondAdminSupportTicketApi } from '../../services/adminService';
import { AdminErrorBanner } from '../../components/admin/AdminErrorBanner';
import { Card } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { Toast } from '../../components/ui/Toast';
import { LifeBuoy, RefreshCw, Search, Send } from 'lucide-react';

export const AdminSupport: React.FC = () => {
  const [tickets, setTickets] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [roleFilter, setRoleFilter] = useState('ALL');
  const [search, setSearch] = useState('');
  const [replyMap, setReplyMap] = useState<Record<string, string>>({});
  const [statusMap, setStatusMap] = useState<Record<string, string>>({});
  const [toastMsg, setToastMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [errorStatus, setErrorStatus] = useState<number | undefined>(undefined);

  const loadTickets = useCallback(async () => {
    setIsLoading(true);
    setErrorMsg('');
    setErrorStatus(undefined);
    const res = await getAdminSupportTicketsApi({
      status: statusFilter,
      userRole: roleFilter,
      search
    });
    if (res.ok && Array.isArray(res.data?.tickets)) {
      setTickets(res.data.tickets);
    } else {
      setErrorStatus(res.status);
      setErrorMsg(res.data?.error || res.data?.message || 'Failed to load support tickets.');
    }
    setIsLoading(false);
  }, [statusFilter, roleFilter, search]);

  useEffect(() => {
    loadTickets();
  }, [loadTickets]);

  const handleRespond = async (t: any) => {
    const id = t.id || t._id;
    const nextStatus = statusMap[id] || (t.status === 'OPEN' ? 'IN_PROGRESS' : 'RESOLVED');
    const replyText = replyMap[id] ?? t.adminResponse ?? '';
    const res = await respondAdminSupportTicketApi(id, nextStatus, replyText);
    if (res.ok) {
      setToastMsg(`Ticket ${t.ticketNumber || id} updated to ${nextStatus}.`);
      loadTickets();
    } else {
      setToastMsg(`Error: ${res.data?.error || 'Failed to respond'}`);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
        <div>
          <span style={{ fontSize: '0.74rem', fontWeight: 800, color: '#059669', textTransform: 'uppercase' }}>Helpdesk &amp; Escalations</span>
          <h1 style={{ margin: '4px 0 0 0', fontSize: '1.5rem', fontWeight: 800 }}>Support &amp; Complaints</h1>
        </div>
        <Button variant="outline" onClick={loadTickets} isLoading={isLoading}>
          <RefreshCw size={15} /> Refresh
        </Button>
      </div>

      <AdminErrorBanner error={errorMsg} statusCode={errorStatus} onRetry={loadTickets} />

      <Card style={{ padding: '16px', borderRadius: '16px' }}>
        <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap', alignItems: 'center' }}>
          <div style={{ flex: 1, minWidth: '220px' }}>
            <Input
              placeholder="Search ticket number, user, or subject..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              icon={<Search size={16} />}
            />
          </div>
          <select value={roleFilter} onChange={(e) => setRoleFilter(e.target.value)} style={{ height: '40px', borderRadius: '10px', border: '1px solid #cbd5e1', padding: '0 10px' }}>
            <option value="ALL">All Roles</option>
            <option value="PATIENT">Patients</option>
            <option value="DOCTOR">Doctors</option>
          </select>
          <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} style={{ height: '40px', borderRadius: '10px', border: '1px solid #cbd5e1', padding: '0 10px' }}>
            <option value="ALL">All Statuses</option>
            <option value="OPEN">Open</option>
            <option value="IN_PROGRESS">In Progress</option>
            <option value="RESOLVED">Resolved</option>
            <option value="CLOSED">Closed</option>
          </select>
        </div>
      </Card>

      {isLoading ? (
        <Card style={{ padding: '32px' }}>Loading support tickets...</Card>
      ) : tickets.length === 0 ? (
        <Card style={{ padding: '48px', textAlign: 'center', color: '#64748b' }}>
          <LifeBuoy size={36} style={{ margin: '0 auto 10px auto', opacity: 0.5 }} />
          No support tickets or complaints match this filter.
        </Card>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
          {tickets.map((t) => {
            const id = t.id || t._id;
            return (
              <Card key={id} style={{ padding: '20px', borderRadius: '18px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '12px' }}>
                  <div style={{ flex: 1, minWidth: '260px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                      <span style={{ fontSize: '0.72rem', fontWeight: 800, backgroundColor: '#f1f5f9', padding: '2px 8px', borderRadius: '6px' }}>{t.ticketNumber}</span>
                      <span style={{ fontSize: '0.72rem', fontWeight: 800, color: '#059669' }}>{t.userRole}</span>
                      <span style={{ fontSize: '0.72rem', fontWeight: 800, color: t.priority === 'URGENT' || t.priority === 'HIGH' ? '#dc2626' : '#64748b' }}>Priority: {t.priority}</span>
                    </div>
                    <h3 style={{ margin: '6px 0 4px 0', fontSize: '1.05rem', fontWeight: 800 }}>{t.subject}</h3>
                    <p style={{ margin: '0 0 8px 0', fontSize: '0.86rem', color: '#475569' }}>{t.description}</p>
                    <div style={{ fontSize: '0.78rem', color: '#64748b' }}>
                      Submitted by: <strong>{t.userName}</strong> ({t.userEmail || '—'}) • Category: {t.category}
                    </div>
                    {t.adminResponse && (
                      <div style={{ marginTop: '10px', padding: '10px 12px', borderRadius: '10px', backgroundColor: '#ecfdf5', border: '1px solid #a7f3d0', fontSize: '0.82rem', color: '#065f46' }}>
                        <strong>Admin Response:</strong> {t.adminResponse}
                      </div>
                    )}
                  </div>

                  <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', minWidth: '280px' }}>
                    <select
                      value={statusMap[id] || t.status}
                      onChange={(e) => setStatusMap({ ...statusMap, [id]: e.target.value })}
                      style={{ height: '38px', borderRadius: '10px', border: '1px solid #cbd5e1', padding: '0 10px', fontSize: '0.84rem' }}
                    >
                      <option value="OPEN">OPEN</option>
                      <option value="IN_PROGRESS">IN_PROGRESS</option>
                      <option value="RESOLVED">RESOLVED</option>
                      <option value="CLOSED">CLOSED</option>
                    </select>
                    <Input
                      placeholder="Write admin resolution note..."
                      value={replyMap[id] ?? ''}
                      onChange={(e) => setReplyMap({ ...replyMap, [id]: e.target.value })}
                    />
                    <Button size="sm" onClick={() => handleRespond(t)}>
                      <Send size={13} /> Save Response &amp; Status
                    </Button>
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {toastMsg && <Toast message={toastMsg} onClose={() => setToastMsg('')} />}
    </div>
  );
};
