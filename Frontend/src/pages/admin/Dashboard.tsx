import React, { useState, useEffect, useCallback } from 'react';
import { Card } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { Toast } from '../../components/ui/Toast';
import { Shield, Users, Calendar, Activity, Check, AlertOctagon, Heart, Terminal, Stethoscope, RefreshCw } from 'lucide-react';
import { adminListUsersApi, adminUpdateUserStatusApi, adminGetMetricsApi } from '../../services/doctorService';

interface UserAdminRecord {
  id: string;
  name: string;
  email: string;
  role: 'PATIENT' | 'DOCTOR' | 'PHARMACY' | 'ADMIN' | 'AMBULANCE_PARTNER';
  status: 'Active' | 'Suspended';
}

export const AdminDashboard: React.FC = () => {
  const [usersList, setUsersList] = useState<UserAdminRecord[]>([]);
  const [metrics, setMetrics] = useState<any>(null);
  const [auditLogs, setAuditLogs] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [toastMsg, setToastMsg] = useState('');

  const loadData = useCallback(async () => {
    setIsLoading(true);
    try {
      const [usersRes, metricsRes] = await Promise.all([
        adminListUsersApi(),
        adminGetMetricsApi()
      ]);

      if (usersRes.success && Array.isArray(usersRes.users)) {
        setUsersList(usersRes.users);
      }
      if (metricsRes.success) {
        if (metricsRes.stats) setMetrics(metricsRes.stats);
        if (metricsRes.auditLogs) setAuditLogs(metricsRes.auditLogs);
      }
    } catch (e) {
      console.warn('[Admin Dashboard] Failed to load data:', e);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleToggleStatus = async (id: string, currentStatus: string) => {
    const nextStatus = currentStatus === 'Active' ? 'Suspended' : 'Active';
    const res = await adminUpdateUserStatusApi(id, nextStatus);
    if (res.success) {
      setUsersList((prev) => prev.map((u) => u.id === id ? { ...u, status: nextStatus } : u));
      const targetUser = usersList.find((u) => u.id === id);
      setToastMsg(`User account for ${targetUser?.name || 'user'} is now: ${nextStatus.toUpperCase()}`);
    } else {
      setToastMsg(`Error: ${res.error || 'Failed to update user status'}`);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '32px' }}>
      
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '16px' }}>
        <div>
          <span style={{ fontSize: '0.78rem', color: 'var(--text-light)', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.05em' }}>Security Console</span>
          <h1 style={{ fontWeight: 800, marginTop: '2px' }}>Administrative Dashboard</h1>
          <p style={{ color: 'var(--text-muted)', fontSize: '0.9rem', marginTop: '4px' }}>
            Platform metrics, registered user audits, and compliance logs.
          </p>
        </div>
        <div style={{ display: 'flex', gap: '10px' }}>
          <Button variant="outline" onClick={loadData}>
            <RefreshCw size={15} className={isLoading ? 'animate-spin' : ''} />
            Refresh
          </Button>
          <a 
            href="#/admin/doctors"
            style={{
              backgroundColor: 'var(--primary)',
              color: 'white',
              borderRadius: '12px',
              padding: '12px 24px',
              fontWeight: 800,
              fontSize: '0.9rem',
              textDecoration: 'none',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '8px',
              boxShadow: '0 4px 14px rgba(15, 118, 110, 0.3)'
            }}
          >
            <Stethoscope size={18} />
            Doctor Verification Admin
          </a>
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '20px' }} className="grid-2-mobile">
        <div className="card" style={{ display: 'flex', gap: '16px', alignItems: 'center' }}>
          <div style={{ padding: '10px', backgroundColor: 'var(--primary-light)', color: 'var(--primary)', borderRadius: '8px' }}>
            <Users size={20} />
          </div>
          <div>
            <span style={{ fontSize: '0.75rem', color: 'var(--text-light)', fontWeight: 600 }}>TOTAL USERS</span>
            <h3 style={{ fontSize: '1.25rem', fontWeight: 700, marginTop: '2px' }}>{metrics?.totalUsers ?? usersList.length}</h3>
          </div>
        </div>

        <div className="card" style={{ display: 'flex', gap: '16px', alignItems: 'center' }}>
          <div style={{ padding: '10px', backgroundColor: 'var(--secondary-light)', color: 'var(--secondary)', borderRadius: '8px' }}>
            <Calendar size={20} />
          </div>
          <div>
            <span style={{ fontSize: '0.75rem', color: 'var(--text-light)', fontWeight: 600 }}>CLINIC APPTS</span>
            <h3 style={{ fontSize: '1.25rem', fontWeight: 700, marginTop: '2px' }}>{metrics?.appointments?.total ?? 0}</h3>
          </div>
        </div>

        <div className="card" style={{ display: 'flex', gap: '16px', alignItems: 'center' }}>
          <div style={{ padding: '10px', backgroundColor: 'var(--info-light)', color: 'var(--info)', borderRadius: '8px' }}>
            <Shield size={20} />
          </div>
          <div>
            <span style={{ fontSize: '0.75rem', color: 'var(--text-light)', fontWeight: 600 }}>VERIFIED DOCTORS</span>
            <h3 style={{ fontSize: '1.25rem', fontWeight: 700, marginTop: '2px', color: 'var(--secondary)' }}>
              {metrics?.approvedDoctors ?? 0} / {metrics?.doctors ?? 0}
            </h3>
          </div>
        </div>

        <div className="card" style={{ display: 'flex', gap: '16px', alignItems: 'center' }}>
          <div style={{ padding: '10px', backgroundColor: 'var(--error-light)', color: 'var(--error)', borderRadius: '8px' }}>
            <Activity size={20} />
          </div>
          <div>
            <span style={{ fontSize: '0.75rem', color: 'var(--text-light)', fontWeight: 600 }}>SYS HEALTH</span>
            <h3 style={{ fontSize: '1.25rem', fontWeight: 700, marginTop: '2px', color: 'var(--secondary)' }}>99.9%</h3>
          </div>
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '2fr 1.2fr', gap: '32px' }} className="grid-2-mobile">
        
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          <h3 style={{ fontSize: '1.1rem', fontWeight: 700 }}>Platform Users Audit</h3>
          <div className="card" style={{ padding: 0, backgroundColor: 'white', overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '0.85rem' }}>
              <thead>
                <tr style={{ backgroundColor: 'var(--surface-raised)', borderBottom: '1px solid var(--border)' }}>
                  <th style={{ padding: '12px 18px', fontWeight: 700 }}>User Name</th>
                  <th style={{ padding: '12px 18px', fontWeight: 700 }}>Email Address</th>
                  <th style={{ padding: '12px 18px', fontWeight: 700 }}>Account Role</th>
                  <th style={{ padding: '12px 18px', fontWeight: 700 }}>Status</th>
                  <th style={{ padding: '12px 18px', fontWeight: 700 }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {usersList.length === 0 ? (
                  <tr>
                    <td colSpan={5} style={{ padding: '24px', textAlign: 'center', color: 'var(--text-muted)' }}>
                      {isLoading ? 'Loading users...' : 'No users found'}
                    </td>
                  </tr>
                ) : (
                  usersList.map((usr) => (
                    <tr key={usr.id} style={{ borderBottom: '1px solid var(--border)' }}>
                      <td style={{ padding: '12px 18px', fontWeight: 600 }}>{usr.name}</td>
                      <td style={{ padding: '12px 18px', color: 'var(--text-muted)' }}>{usr.email}</td>
                      <td style={{ padding: '12px 18px' }}>
                        <span style={{ fontSize: '0.7rem', fontWeight: 600 }}>{usr.role}</span>
                      </td>
                      <td style={{ padding: '12px 18px' }}>
                        <span style={{
                          fontSize: '0.72rem',
                          fontWeight: 700,
                          color: usr.status === 'Active' ? 'var(--secondary)' : 'var(--error)'
                        }}>
                          {usr.status}
                        </span>
                      </td>
                      <td style={{ padding: '12px 18px' }}>
                        {usr.role !== 'ADMIN' && (
                          <button
                            onClick={() => handleToggleStatus(usr.id, usr.status)}
                            style={{
                              background: 'transparent',
                              border: '1px solid var(--border)',
                              borderRadius: '4px',
                              padding: '4px 10px',
                              fontSize: '0.72rem',
                              fontWeight: 600,
                              cursor: 'pointer',
                              color: usr.status === 'Active' ? 'var(--error)' : 'var(--secondary)',
                              transition: 'all var(--transition-fast)'
                            }}
                            onMouseOver={(e) => e.currentTarget.style.backgroundColor = 'var(--surface-raised)'}
                            onMouseOut={(e) => e.currentTarget.style.backgroundColor = 'transparent'}
                          >
                            {usr.status === 'Active' ? 'Suspend' : 'Activate'}
                          </button>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          <h3 style={{ fontSize: '1.1rem', fontWeight: 700, display: 'flex', alignItems: 'center', gap: '8px' }}>
            <Terminal size={18} />
            <span>Audit & Compliance Activity</span>
          </h3>
          <Card bodyStyle={{ backgroundColor: 'var(--text-main)', color: '#10b981', fontFamily: 'monospace', fontSize: '0.8rem', padding: '16px', maxHeight: '420px', overflowY: 'auto' }}>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              {auditLogs.length === 0 ? (
                <div>No recent activity logs recorded yet.</div>
              ) : (
                auditLogs.map((log, idx) => (
                  <div key={idx} style={{ borderBottom: '1px solid rgba(255,255,255,0.08)', paddingBottom: '6px' }}>
                    <span style={{ color: 'rgba(255,255,255,0.4)', marginRight: '8px' }}>
                      [{log.createdAt ? new Date(log.createdAt).toLocaleTimeString() : 'LOG'}]
                    </span>
                    <span style={{ color: '#38bdf8', marginRight: '6px' }}>[{log.action}]</span>
                    <span>Role: {log.actorRole} • Target: {log.targetType || 'User'}</span>
                  </div>
                ))
              )}
            </div>
          </Card>
        </div>

      </div>

      {toastMsg && (
        <Toast message={toastMsg} onClose={() => setToastMsg('')} />
      )}

    </div>
  );
};
