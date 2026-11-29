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
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
        <div>
          <span style={{ fontSize: '0.74rem', fontWeight: 800, color: '#059669', textTransform: 'uppercase' }}>Broadcast &amp; Alerts</span>
          <h1 style={{ margin: '4px 0 0 0', fontSize: '1.5rem', fontWeight: 800 }}>Platform Notifications</h1>
        </div>
        <Button variant="outline" onClick={loadNotifications} isLoading={isLoading}>
          <RefreshCw size={15} /> Refresh
        </Button>
      </div>

      <AdminErrorBanner error={errorMsg} statusCode={errorStatus} onRetry={loadNotifications} />

      <Card style={{ padding: '22px', borderRadius: '18px' }}>
        <h3 style={{ margin: '0 0 14px 0', fontSize: '1rem', fontWeight: 800 }}>Publish System Announcement or Alert</h3>
        <form onSubmit={handleBroadcast} style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '12px' }}>
            <Input placeholder="Notification Title" value={title} onChange={(e) => setTitle(e.target.value)} required />
            <select value={type} onChange={(e) => setType(e.target.value as any)} style={{ height: '40px', borderRadius: '10px', border: '1px solid #cbd5e1', padding: '0 10px' }}>
              <option value="ANNOUNCEMENT">System Announcement</option>
              <option value="MAINTENANCE">Maintenance Notice</option>
              <option value="VERIFICATION">Verification Notice</option>
              <option value="ALERT">Security / Platform Alert</option>
            </select>
            <select value={targetAudience} onChange={(e) => setTargetAudience(e.target.value as any)} style={{ height: '40px', borderRadius: '10px', border: '1px solid #cbd5e1', padding: '0 10px' }}>
              <option value="ALL">All Platform Users</option>
              <option value="PATIENTS">Patients Only</option>
              <option value="DOCTORS">Doctors Only</option>
              <option value="ADMINS">Admins Only</option>
            </select>
          </div>
          <Input placeholder="Notification message body..." value={message} onChange={(e) => setMessage(e.target.value)} required />
          <div>
            <Button type="submit" isLoading={isSending}>
              <Send size={14} /> Broadcast Notification
            </Button>
          </div>
        </form>
      </Card>

      <Card style={{ padding: '20px', borderRadius: '18px' }}>
        <h3 style={{ margin: '0 0 14px 0', fontSize: '1rem', fontWeight: 800 }}>Recent System &amp; Verification Notifications ({notifications.length})</h3>
        {notifications.length === 0 ? (
          <div style={{ textAlign: 'center', padding: '24px', color: '#64748b' }}>
            <Bell size={28} style={{ margin: '0 auto 8px auto', opacity: 0.5 }} />
            No notifications recorded yet.
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
            {notifications.map((n) => {
              const id = n.id || n._id;
              return (
                <div key={id} style={{ padding: '12px 14px', borderRadius: '12px', border: '1px solid #e2e8f0', backgroundColor: n.isRead ? '#ffffff' : '#f0fdf4', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
                  <div>
                    <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
                      <span style={{ fontSize: '0.7rem', fontWeight: 800, padding: '2px 7px', borderRadius: '6px', backgroundColor: '#e2e8f0' }}>{n.type}</span>
                      <span style={{ fontSize: '0.72rem', fontWeight: 700, color: '#059669' }}>Audience: {n.targetAudience}</span>
                    </div>
                    <div style={{ fontWeight: 800, marginTop: '4px' }}>{n.title}</div>
                    <div style={{ fontSize: '0.84rem', color: '#475569' }}>{n.message}</div>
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

      {toastMsg && <Toast message={toastMsg} onClose={() => setToastMsg('')} />}
    </div>
  );
};
