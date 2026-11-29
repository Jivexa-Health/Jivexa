import React, { useState, useEffect, useCallback } from 'react';
import { useAuth } from '../../context/AuthContext';
import { getAdminRolesApi, createSubAdminApi, updateAdminAccountApi } from '../../services/adminService';
import { AdminErrorBanner } from '../../components/admin/AdminErrorBanner';
import { Card } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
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
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
        <div>
          <span style={{ fontSize: '0.74rem', fontWeight: 800, color: '#059669', textTransform: 'uppercase' }}>Access Control Architecture</span>
          <h1 style={{ margin: '4px 0 0 0', fontSize: '1.5rem', fontWeight: 800 }}>Roles &amp; Permissions</h1>
        </div>
        <Button variant="outline" onClick={loadRoles} isLoading={isLoading}>
          <RefreshCw size={15} /> Refresh
        </Button>
      </div>

      <AdminErrorBanner error={errorMsg} statusCode={errorStatus} onRetry={loadRoles} />

      {/* Role Matrix */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '14px' }}>
        {roleDefinitions.map((r) => (
          <Card key={r.key} style={{ padding: '18px', borderRadius: '16px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontWeight: 800, color: '#0f172a' }}>
              <KeyRound size={16} style={{ color: '#059669' }} />
              {r.label}
            </div>
            <p style={{ margin: '6px 0 10px 0', fontSize: '0.8rem', color: '#64748b' }}>{r.description}</p>
            <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
              {(r.permissions || []).map((p: string) => (
                <span key={p} style={{ fontSize: '0.7rem', fontWeight: 700, padding: '2px 7px', borderRadius: '6px', backgroundColor: '#ecfdf5', color: '#047857' }}>
                  {p === '*' ? 'ALL PERMISSIONS (*)' : p}
                </span>
              ))}
            </div>
          </Card>
        ))}
      </div>

      {/* Super Admin Provisioning Form */}
      {isSuperAdmin && (
        <Card style={{ padding: '22px', borderRadius: '18px' }}>
          <h3 style={{ margin: '0 0 14px 0', fontSize: '1rem', fontWeight: 800, display: 'flex', alignItems: 'center', gap: '8px' }}>
            <UserPlus size={18} style={{ color: '#059669' }} /> Provision Additional Admin Account (Super Admin Only)
          </h3>
          <form onSubmit={handleCreateAdmin} style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: '12px', alignItems: 'end' }}>
            <Input label="Full Name" placeholder="e.g. Verification Officer" value={newName} onChange={(e) => setNewName(e.target.value)} required />
            <Input label="Email" type="email" placeholder="officer@jivexa.in" value={newEmail} onChange={(e) => setNewEmail(e.target.value)} required />
            <Input label="Temporary Password" type="password" placeholder="Min 8 strong chars" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} required />
            <div>
              <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 700, marginBottom: '6px' }}>Admin Role</label>
              <select value={newAdminRole} onChange={(e) => setNewAdminRole(e.target.value)} style={{ width: '100%', height: '42px', borderRadius: '10px', border: '1px solid #cbd5e1', padding: '0 10px' }}>
                <option value="VERIFICATION_ADMIN">Verification Admin</option>
                <option value="SUPPORT_ADMIN">Support Admin</option>
                <option value="OPERATIONS_ADMIN">Operations Admin</option>
                <option value="TECHNICAL_ADMIN">Technical Admin</option>
                <option value="SUPER_ADMIN">Super Admin</option>
              </select>
            </div>
            <Button type="submit" isLoading={isCreating} style={{ height: '42px' }}>Create Admin</Button>
          </form>
        </Card>
      )}

      {/* Existing Admins Directory */}
      <Card style={{ padding: 0, borderRadius: '18px', overflowX: 'auto' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.84rem', textAlign: 'left' }}>
          <thead>
            <tr style={{ backgroundColor: '#f8fafc', borderBottom: '1px solid #e2e8f0', color: '#475569' }}>
              <th style={{ padding: '12px 16px' }}>Administrator</th>
              <th style={{ padding: '12px 16px' }}>Email</th>
              <th style={{ padding: '12px 16px' }}>Admin Role</th>
              <th style={{ padding: '12px 16px' }}>Status</th>
              {isSuperAdmin && <th style={{ padding: '12px 16px' }}>Action</th>}
            </tr>
          </thead>
          <tbody>
            {admins.map((a) => (
              <tr key={a.id} style={{ borderBottom: '1px solid #f1f5f9' }}>
                <td style={{ padding: '12px 16px', fontWeight: 700 }}>
                  <ShieldCheck size={14} style={{ verticalAlign: 'middle', color: '#059669', marginRight: '6px' }} />
                  {a.name}
                </td>
                <td style={{ padding: '12px 16px' }}>{a.email}</td>
                <td style={{ padding: '12px 16px', fontWeight: 700, color: '#0f766e' }}>{a.adminRole}</td>
                <td style={{ padding: '12px 16px' }}>{a.status}</td>
                {isSuperAdmin && (
                  <td style={{ padding: '12px 16px' }}>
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
