import React, { useState, useEffect, useCallback } from 'react';
import { getAdminSupportTicketsApi, respondAdminSupportTicketApi } from '../../services/adminService';
import { AdminErrorBanner } from '../../components/admin/AdminErrorBanner';
import { Card } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { Select } from '../../components/ui/Select';
import { Skeleton } from '../../components/ui/Skeleton';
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
          <span className="gold-accent-pill" style={{ fontSize: '0.68rem', marginBottom: '8px' }}>Helpdesk &amp; Escalations</span>
          <h1 style={{ margin: 0, fontSize: '1.45rem', fontWeight: 800, color: 'var(--text-main)' }}>Support &amp; Complaints</h1>
          <p style={{ margin: '4px 0 0 0', fontSize: '0.85rem', color: 'var(--text-muted)' }}>
            Manage escalated patient and doctor support requests, triage priority, and official admin responses.
          </p>
        </div>
        <Button variant="outline" onClick={loadTickets} isLoading={isLoading}>
          <RefreshCw size={15} /> Refresh
        </Button>
      </div>

      <AdminErrorBanner error={errorMsg} statusCode={errorStatus} onRetry={loadTickets} />

      <Card style={{ padding: '16px 20px', borderRadius: '18px' }}>
        <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap', alignItems: 'center' }}>
          <div style={{ flex: 1, minWidth: '220px' }}>
            <Input
              placeholder="Search ticket number, user, or subject..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              icon={<Search size={16} />}
            />
          </div>
          <div style={{ minWidth: '150px' }}>
            <Select
              value={roleFilter}
              onChange={(val) => setRoleFilter(val)}
              options={[
                { value: 'ALL', label: 'All Roles' },
                { value: 'PATIENT', label: 'Patients' },
                { value: 'DOCTOR', label: 'Doctors' }
              ]}
            />
          </div>
          <div style={{ minWidth: '160px' }}>
            <Select
              value={statusFilter}
              onChange={(val) => setStatusFilter(val)}
              options={[
                { value: 'ALL', label: 'All Statuses' },
                { value: 'OPEN', label: 'Open' },
                { value: 'IN_PROGRESS', label: 'In Progress' },
                { value: 'RESOLVED', label: 'Resolved' },
                { value: 'CLOSED', label: 'Closed' }
              ]}
            />
          </div>
        </div>
      </Card>

      {isLoading ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
          {[1, 2, 3].map((idx) => (
            <Card key={idx} style={{ padding: '20px', borderRadius: '18px' }}>
              <Skeleton width="45%" height="18px" />
              <Skeleton width="80%" height="14px" style={{ marginTop: '10px' }} />
            </Card>
          ))}
        </div>
      ) : tickets.length === 0 ? (
        <Card style={{ padding: '48px', borderRadius: '18px', textAlign: 'center', color: 'var(--text-muted)' }}>
          <LifeBuoy size={36} style={{ margin: '0 auto 10px auto', opacity: 0.45 }} />
          No support tickets or complaints match this filter.
        </Card>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
          {tickets.map((t) => {
            const id = t.id || t._id;
            return (
              <Card key={id} hoverable style={{ padding: '22px', borderRadius: '18px' }}>
                <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1.4fr) minmax(0, 1fr)', gap: '20px', alignItems: 'start' }} className="tablet-stack-grid">
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                      <span className="tabular-nums" style={{ fontSize: '0.72rem', fontWeight: 800, backgroundColor: 'var(--surface-raised)', border: '1px solid var(--border)', padding: '2px 8px', borderRadius: '9999px' }}>{t.ticketNumber}</span>
                      <span style={{ fontSize: '0.72rem', fontWeight: 800, color: 'var(--primary)' }}>{t.userRole}</span>
                      <span style={{ fontSize: '0.72rem', fontWeight: 800, color: t.priority === 'URGENT' || t.priority === 'HIGH' ? 'var(--danger)' : 'var(--text-muted)' }}>Priority: {t.priority}</span>
                    </div>
                    <h3 style={{ margin: '8px 0 4px 0', fontSize: '1.05rem', fontWeight: 800, color: 'var(--text-main)' }}>{t.subject}</h3>
                    <p style={{ margin: '0 0 8px 0', fontSize: '0.86rem', color: 'var(--text-muted)', lineHeight: 1.55 }}>{t.description}</p>
                    <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                      Submitted by: <strong style={{ color: 'var(--text-main)' }}>{t.userName}</strong> ({t.userEmail || '—'}) • Category: {t.category}
                    </div>
                    {t.adminResponse && (
                      <div style={{ marginTop: '10px', padding: '10px 12px', borderRadius: '10px', backgroundColor: 'var(--primary-light)', border: '1px solid var(--border-brand)', fontSize: '0.82rem', color: 'var(--primary-dark)' }}>
                        <strong>Admin Response:</strong> {t.adminResponse}
                      </div>
                    )}
                  </div>

                  <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', padding: '14px', borderRadius: '14px', backgroundColor: 'var(--surface-raised)', border: '1px solid var(--border)' }}>
                    <Select
                      label="Ticket Status"
                      value={statusMap[id] || t.status}
                      onChange={(val) => setStatusMap({ ...statusMap, [id]: val })}
                      options={[
                        { value: 'OPEN', label: 'OPEN' },
                        { value: 'IN_PROGRESS', label: 'IN_PROGRESS' },
                        { value: 'RESOLVED', label: 'RESOLVED' },
                        { value: 'CLOSED', label: 'CLOSED' }
                      ]}
                    />
                    <textarea
                      rows={3}
                      placeholder="Write admin resolution note..."
                      value={replyMap[id] ?? ''}
                      onChange={(e) => setReplyMap({ ...replyMap, [id]: e.target.value })}
                      className="input"
                      style={{
                        width: '100%',
                        padding: '10px 12px',
                        borderRadius: '10px',
                        border: '1px solid var(--border)',
                        backgroundColor: 'var(--surface)',
                        color: 'var(--text-main)',
                        fontSize: '0.84rem',
                        fontFamily: 'inherit',
                        resize: 'vertical'
                      }}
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
