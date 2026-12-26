import React, { useState, useEffect, useCallback } from 'react';
import { useAuth } from '../../context/AuthContext';
import { getAdminRolesApi, createSubAdminApi, updateAdminAccountApi } from '../../services/adminService';
import { AdminErrorBanner } from '../../components/admin/AdminErrorBanner';
import { Card } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { Select } from '../../components/ui/Select';
import { Skeleton } from '../../components/ui/Skeleton';
import { Modal } from '../../components/ui/Modal';
import { Toast } from '../../components/ui/Toast';
import { KeyRound, UserPlus, RefreshCw, ShieldCheck } from 'lucide-react';

export const AdminRoles: React.FC = () => {
  const { user } = useAuth();
  const [roleDefinitions, setRoleDefinitions] = useState<any[]>([]);
  const [admins, setAdmins] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [newName, setNewName] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [newAdminRole, setNewAdminRole] = useState('VERIFICATION_ADMIN');
  const [isCreating, setIsCreating] = useState(false);
  const [confirmAdmin, setConfirmAdmin] = useState<any>(null);
  const [toastMsg, setToastMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [errorStatus, setErrorStatus] = useState<number | undefined>(undefined);

  const isSuperAdmin = (user?.adminRole || 'SUPER_ADMIN') === 'SUPER_ADMIN';

  const loadRoles = useCallback(async () => {
    setIsLoading(true);
    setErrorMsg('');
    setErrorStatus(undefined);
    const res = await getAdminRolesApi();
    if (res.ok) {
      setRoleDefinitions(res.data?.roleDefinitions || []);
      setAdmins(res.data?.admins || []);
    } else {
      setErrorStatus(res.status);
      setErrorMsg(res.data?.error || res.data?.message || 'Failed to load admin roles.');
    }
    setIsLoading(false);
  }, []);

  useEffect(() => {
    loadRoles();
  }, [loadRoles]);

  const handleCreateAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsCreating(true);
    const res = await createSubAdminApi({
      name: newName,
      email: newEmail,
      password: newPassword,
      adminRole: newAdminRole
    });
    setIsCreating(false);
    if (res.ok) {
      setNewName('');
      setNewEmail('');
      setNewPassword('');
      setToastMsg(`Created ${newAdminRole} account successfully.`);
      loadRoles();
    } else {
      setToastMsg(`Error: ${res.data?.error || 'Could not create admin'}`);
    }
  };

  const handleToggleAdminStatus = async (a: any) => {
    const nextSt = a.accountStatus === 'SUSPENDED' ? 'ACTIVE' : 'SUSPENDED';
    const res = await updateAdminAccountApi(a.id, { accountStatus: nextSt });
    if (res.ok) {
      setToastMsg(`Admin ${a.name} updated to ${nextSt}.`);
      loadRoles();
    } else {
      setToastMsg(`Error: ${res.data?.error || 'Could not update admin account'}`);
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
          <span className="gold-accent-pill" style={{ fontSize: '0.68rem', marginBottom: '8px' }}>Access Control Architecture</span>
          <h1 style={{ margin: 0, fontSize: '1.45rem', fontWeight: 800, color: 'var(--text-main)' }}>Roles &amp; Permissions</h1>
          <p style={{ margin: '4px 0 0 0', fontSize: '0.85rem', color: 'var(--text-muted)' }}>
            Configure role-based governance scopes and provision verified administrative sub-accounts.
          </p>
        </div>
        <Button variant="outline" onClick={loadRoles} isLoading={isLoading}>
          <RefreshCw size={15} /> Refresh
        </Button>
      </div>

      <AdminErrorBanner error={errorMsg} statusCode={errorStatus} onRetry={loadRoles} />

      {isLoading && roleDefinitions.length === 0 ? (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '14px' }}>
          {[1, 2, 3].map((idx) => (
            <Card key={idx} style={{ padding: '18px', borderRadius: '16px' }}>
              <Skeleton width="55%" height="18px" />
              <Skeleton width="90%" height="14px" style={{ marginTop: '10px' }} />
            </Card>
          ))}
        </div>
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '14px' }}>
          {roleDefinitions.map((r) => (
            <Card key={r.key} hoverable style={{ padding: '18px', borderRadius: '16px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontWeight: 800, color: 'var(--text-main)' }}>
                <KeyRound size={16} style={{ color: 'var(--primary)' }} />
                {r.label}
              </div>
              <p style={{ margin: '6px 0 10px 0', fontSize: '0.8rem', color: 'var(--text-muted)' }}>{r.description}</p>
              <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                {(r.permissions || []).map((p: string) => (
                  <span key={p} style={{ fontSize: '0.7rem', fontWeight: 700, padding: '2px 8px', borderRadius: '9999px', backgroundColor: 'var(--primary-light)', color: 'var(--primary)' }}>
                    {p === '*' ? 'ALL PERMISSIONS (*)' : p}
                  </span>
                ))}
              </div>
            </Card>
          ))}
        </div>
      )}

      {/* Super Admin Provisioning Form */}
      {isSuperAdmin && (
        <Card style={{ padding: '22px', borderRadius: '18px' }}>
          <h3 style={{ margin: '0 0 14px 0', fontSize: '1rem', fontWeight: 800, color: 'var(--text-main)', display: 'flex', alignItems: 'center', gap: '8px' }}>
            <UserPlus size={18} style={{ color: 'var(--primary)' }} /> Provision Additional Admin Account (Super Admin Only)
          </h3>
          <form onSubmit={handleCreateAdmin} style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(195px, 1fr))', gap: '12px', alignItems: 'end' }}>
            <Input label="Full Name" placeholder="e.g. Verification Officer" value={newName} onChange={(e) => setNewName(e.target.value)} required />
            <Input label="Email" type="email" placeholder="officer@jivexahealth.com" value={newEmail} onChange={(e) => setNewEmail(e.target.value)} required />
            <Input label="Temporary Password" type="password" placeholder="Min 8 strong chars" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} required />
            <Select
              label="Admin Role"
              value={newAdminRole}
              onChange={(val) => setNewAdminRole(val)}
              options={[
                { value: 'VERIFICATION_ADMIN', label: 'Verification Admin' },
                { value: 'SUPPORT_ADMIN', label: 'Support Admin' },
                { value: 'OPERATIONS_ADMIN', label: 'Operations Admin' },
                { value: 'TECHNICAL_ADMIN', label: 'Technical Admin' },
                { value: 'SUPER_ADMIN', label: 'Super Admin' }
              ]}
            />
            <Button type="submit" isLoading={isCreating} style={{ height: '42px' }}>Create Admin</Button>
          </form>
        </Card>
      )}

      {/* Existing Admins Directory */}
      <Card style={{ padding: 0, borderRadius: '18px', overflow: 'hidden' }}>
        <div className="saas-table-wrap" style={{ border: 'none', borderRadius: 0 }}>
          <table className="saas-table">
            <thead>
              <tr>
                <th>Administrator</th>
                <th>Email</th>
                <th>Admin Role</th>
                <th>Status</th>
                {isSuperAdmin && <th style={{ textAlign: 'right' }}>Action</th>}
              </tr>
            </thead>
            <tbody>
              {admins.map((a) => (
                <tr key={a.id}>
                  <td style={{ fontWeight: 700, color: 'var(--text-main)' }}>
                    <ShieldCheck size={14} style={{ verticalAlign: 'middle', color: 'var(--primary)', marginRight: '6px' }} />
                    {a.name}
                  </td>
                  <td>{a.email}</td>
                  <td>
                    <span style={{ fontSize: '0.72rem', fontWeight: 800, padding: '2px 9px', borderRadius: '9999px', backgroundColor: 'var(--gold-light)', color: 'var(--gold-deep)' }}>
                      {a.adminRole}
                    </span>
                  </td>
                  <td>
                    <span style={{
                      fontSize: '0.72rem',
                      fontWeight: 800,
                      padding: '2px 9px',
                      borderRadius: '9999px',
                      backgroundColor: a.accountStatus === 'SUSPENDED' ? 'var(--danger-light)' : 'var(--primary-light)',
                      color: a.accountStatus === 'SUSPENDED' ? 'var(--danger)' : 'var(--primary)'
                    }}>
                      {a.status}
                    </span>
                  </td>
                  {isSuperAdmin && (
                    <td style={{ textAlign: 'right' }}>
                      {a.id !== user?.id && (
                        <Button size="sm" variant={a.accountStatus === 'SUSPENDED' ? 'primary' : 'danger'} onClick={() => setConfirmAdmin(a)}>
                          {a.accountStatus === 'SUSPENDED' ? 'Reactivate' : 'Suspend'}
                        </Button>
                      )}
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <Modal isOpen={Boolean(confirmAdmin)} onClose={() => setConfirmAdmin(null)} title="Confirm Administrator Account Change">
        {confirmAdmin && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '14px', fontSize: '0.88rem' }}>
            <p style={{ margin: 0, color: '#334155' }}>
              Are you sure you want to{' '}
              <strong>{confirmAdmin.accountStatus === 'SUSPENDED' ? 'reactivate' : 'suspend'}</strong> admin{' '}
              <strong>{confirmAdmin.name}</strong> ({confirmAdmin.adminRole})?
            </p>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
              <Button size="sm" variant="outline" onClick={() => setConfirmAdmin(null)}>Cancel</Button>
              <Button
                size="sm"
                variant={confirmAdmin.accountStatus === 'SUSPENDED' ? 'primary' : 'danger'}
                onClick={async () => {
                  const target = confirmAdmin;
                  setConfirmAdmin(null);
                  await handleToggleAdminStatus(target);
                }}
              >
                Confirm
              </Button>
            </div>
          </div>
        )}
      </Modal>

      {toastMsg && <Toast message={toastMsg} onClose={() => setToastMsg('')} />}
    </div>
  );
};
