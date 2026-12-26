import React, { useState, useEffect, useCallback } from 'react';
import {
  getAdminNotificationsApi,
  createAdminNotificationApi,
  markAdminNotificationReadApi,
  deleteAdminNotificationApi
} from '../../services/adminService';
import { AdminErrorBanner } from '../../components/admin/AdminErrorBanner';
import { Card } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { Select } from '../../components/ui/Select';
import { Skeleton } from '../../components/ui/Skeleton';
import { Toast } from '../../components/ui/Toast';
import { Bell, Send, RefreshCw, Trash2, Check } from 'lucide-react';

export const AdminNotifications: React.FC = () => {
  const [notifications, setNotifications] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [title, setTitle] = useState('');
  const [message, setMessage] = useState('');
  const [type, setType] = useState<'ANNOUNCEMENT' | 'MAINTENANCE' | 'VERIFICATION' | 'ALERT'>('ANNOUNCEMENT');
  const [targetAudience, setTargetAudience] = useState<'ALL' | 'PATIENTS' | 'DOCTORS' | 'ADMINS'>('ALL');
  const [isSending, setIsSending] = useState(false);
  const [toastMsg, setToastMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [errorStatus, setErrorStatus] = useState<number | undefined>(undefined);

  const loadNotifications = useCallback(async () => {
    setIsLoading(true);
    setErrorMsg('');
    setErrorStatus(undefined);
    const res = await getAdminNotificationsApi();
    if (res.ok && Array.isArray(res.data?.notifications)) {
      setNotifications(res.data.notifications);
    } else {
      setErrorStatus(res.status);
      setErrorMsg(res.data?.error || res.data?.message || 'Failed to load platform notifications.');
    }
    setIsLoading(false);
  }, []);

  useEffect(() => {
    loadNotifications();
  }, [loadNotifications]);

  const handleBroadcast = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !message.trim()) return;
    setIsSending(true);
    const res = await createAdminNotificationApi({ title: title.trim(), message: message.trim(), type, targetAudience });
    setIsSending(false);
    if (res.ok) {
      setTitle('');
      setMessage('');
      setToastMsg('Platform notification published.');
      loadNotifications();
    } else {
      setToastMsg(`Error: ${res.data?.error || 'Failed to publish notification'}`);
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
          <span className="gold-accent-pill" style={{ fontSize: '0.68rem', marginBottom: '8px' }}>Broadcast &amp; Alerts</span>
          <h1 style={{ margin: 0, fontSize: '1.45rem', fontWeight: 800, color: 'var(--text-main)' }}>Platform Notifications</h1>
          <p style={{ margin: '4px 0 0 0', fontSize: '0.85rem', color: 'var(--text-muted)' }}>
            Publish system-wide announcements, scheduled maintenance advisories, and role-targeted operational alerts.
          </p>
        </div>
        <Button variant="outline" onClick={loadNotifications} isLoading={isLoading}>
          <RefreshCw size={15} /> Refresh
        </Button>
      </div>

      <AdminErrorBanner error={errorMsg} statusCode={errorStatus} onRetry={loadNotifications} />

      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1.35fr)', gap: '20px', alignItems: 'start' }} className="tablet-stack-grid">
        <Card style={{ padding: '22px', borderRadius: '18px' }}>
          <h3 style={{ margin: '0 0 14px 0', fontSize: '1rem', fontWeight: 800, color: 'var(--text-main)' }}>Publish System Announcement or Alert</h3>
          <form onSubmit={handleBroadcast} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
            <Input label="Notification Title *" placeholder="e.g. Scheduled Sunday Maintenance Window" value={title} onChange={(e) => setTitle(e.target.value)} required />
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }} className="grid-2-mobile">
              <Select
                label="Alert Category"
                value={type}
                onChange={(val) => setType(val as any)}
                options={[
                  { value: 'ANNOUNCEMENT', label: 'System Announcement' },
                  { value: 'MAINTENANCE', label: 'Maintenance Notice' },
                  { value: 'VERIFICATION', label: 'Verification Notice' },
                  { value: 'ALERT', label: 'Security / Platform Alert' }
                ]}
              />
              <Select
                label="Target Audience"
                value={targetAudience}
                onChange={(val) => setTargetAudience(val as any)}
                options={[
                  { value: 'ALL', label: 'All Platform Users' },
                  { value: 'PATIENTS', label: 'Patients Only' },
                  { value: 'DOCTORS', label: 'Doctors Only' },
                  { value: 'ADMINS', label: 'Admins Only' }
                ]}
              />
            </div>
            <div>
              <label style={{ display: 'block', fontSize: '0.84rem', fontWeight: 600, color: 'var(--text-main)', marginBottom: '6px' }}>
                Message Body *
              </label>
              <textarea
                rows={4}
                placeholder="Write a clear message body..."
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                required
                className="input"
                style={{
                  width: '100%',
                  padding: '10px 12px',
                  borderRadius: '10px',
                  border: '1px solid var(--border)',
                  backgroundColor: 'var(--surface)',
                  color: 'var(--text-main)',
                  fontSize: '0.86rem',
                  fontFamily: 'inherit',
                  resize: 'vertical'
                }}
              />
            </div>
            <div>
              <Button type="submit" isLoading={isSending} style={{ width: '100%' }}>
                <Send size={14} /> Broadcast Notification
              </Button>
            </div>
          </form>
        </Card>

        <Card style={{ padding: '22px', borderRadius: '18px' }}>
          <h3 style={{ margin: '0 0 14px 0', fontSize: '1rem', fontWeight: 800, color: 'var(--text-main)' }}>
            Recent System &amp; Verification Notifications ({notifications.length})
          </h3>
          {isLoading ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
              {[1, 2, 3].map((idx) => (
                <Skeleton key={idx} width="100%" height="72px" borderRadius="12px" />
              ))}
            </div>
          ) : notifications.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '32px', color: 'var(--text-muted)' }}>
              <Bell size={28} style={{ margin: '0 auto 8px auto', opacity: 0.45 }} />
              No notifications recorded yet.
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', maxHeight: '480px', overflowY: 'auto' }}>
              {notifications.map((n) => {
                const id = n.id || n._id;
                return (
                  <div key={id} style={{ padding: '12px 14px', borderRadius: '12px', border: '1px solid var(--border)', backgroundColor: n.isRead ? 'var(--surface)' : 'var(--primary-light)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
                    <div style={{ flex: 1, minWidth: '200px' }}>
                      <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
                        <span style={{ fontSize: '0.68rem', fontWeight: 800, padding: '2px 8px', borderRadius: '9999px', backgroundColor: 'var(--surface-raised)', border: '1px solid var(--border)', color: 'var(--text-main)' }}>{n.type}</span>
                        <span style={{ fontSize: '0.72rem', fontWeight: 700, color: 'var(--primary)' }}>Audience: {n.targetAudience}</span>
                      </div>
                      <div style={{ fontWeight: 800, marginTop: '5px', color: 'var(--text-main)' }}>{n.title}</div>
                      <div style={{ fontSize: '0.84rem', color: 'var(--text-muted)', marginTop: '2px' }}>{n.message}</div>
                    </div>
                    <div style={{ display: 'flex', gap: '6px' }}>
                      {!n.isRead && (
                        <Button size="sm" variant="outline" onClick={async () => { await markAdminNotificationReadApi(id); loadNotifications(); }}>
                          <Check size={13} /> Mark Read
                        </Button>
                      )}
                      <Button size="sm" variant="danger" onClick={async () => { await deleteAdminNotificationApi(id); loadNotifications(); }}>
                        <Trash2 size={13} />
                      </Button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </Card>
      </div>

      {toastMsg && <Toast message={toastMsg} onClose={() => setToastMsg('')} />}
    </div>
  );
};
