import React, { useState, useEffect, useCallback } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { getAdminUsersApi, getAdminOverviewApi, deleteAdminUserApi } from '../../services/adminService';
import { useAuth } from '../../context/AuthContext';
import { AdminErrorBanner } from '../../components/admin/AdminErrorBanner';
import { DeleteUserModal, DeleteUserTarget } from '../../components/admin/DeleteUserModal';
import { Card } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { Select } from '../../components/ui/Select';
import { Skeleton } from '../../components/ui/Skeleton';
import { Toast } from '../../components/ui/Toast';
import { Search, RefreshCw, Users, ArrowRight, ShieldCheck, Trash2 } from 'lucide-react';

export const AdminUsers: React.FC = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const { user: currentAdmin } = useAuth();
  const isSuperAdmin = !currentAdmin?.adminRole || currentAdmin?.adminRole === 'SUPER_ADMIN';

  const [users, setUsers] = useState<any[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [overviewCounts, setOverviewCounts] = useState<{
    totalUsers: number;
    totalPatients: number;
    totalDoctors: number;
  } | null>(null);
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [page, setPage] = useState(1);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');
  const [errorStatus, setErrorStatus] = useState<number | undefined>(undefined);
  const [deleteTarget, setDeleteTarget] = useState<DeleteUserTarget | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState('');
  const [toastMsg, setToastMsg] = useState('');

  useEffect(() => {
    const stateToast = (location.state as { toastMsg?: string } | null)?.toastMsg;
    if (stateToast) {
      setToastMsg(stateToast);
      navigate(location.pathname, { replace: true, state: null });
    }
  }, [location.pathname, location.state, navigate]);

  const loadUsers = useCallback(async () => {
    setIsLoading(true);
    setErrorMsg('');
    setErrorStatus(undefined);
    const [res, overviewRes] = await Promise.all([
      getAdminUsersApi({ search: search.trim(), role: roleFilter, status: statusFilter, page, limit: 25 }),
      getAdminOverviewApi().catch(() => ({ ok: false, status: 0, data: null }))
    ]);
    if (res.ok && Array.isArray(res.data?.users)) {
      setUsers(res.data.users);
      setTotalCount(Number(res.data.count ?? res.data.users.length));
    } else {
      setErrorStatus(res.status);
      setErrorMsg(res.data?.error || res.data?.message || 'Failed to load unified user directory.');
    }
    if (overviewRes.ok && overviewRes.data?.overview) {
      const ov = overviewRes.data.overview;
      setOverviewCounts({
        totalUsers: Number(ov.totalUsers ?? 0),
        totalPatients: Number(ov.totalPatients ?? 0),
        totalDoctors: Number(ov.totalDoctors ?? 0)
      });
    }
    setIsLoading(false);
  }, [search, roleFilter, statusFilter, page]);

  useEffect(() => {
    loadUsers();
  }, [loadUsers]);

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    const target = deleteTarget;
    setIsDeleting(true);
    setDeleteError('');
    const res = await deleteAdminUserApi(target.id);
    setIsDeleting(false);
    if (res.ok && res.data?.success) {
      setDeleteTarget(null);
      setUsers((prev) => prev.filter((item) => item.id !== target.id));
      setTotalCount((prev) => Math.max(0, prev - 1));
      setToastMsg(res.data?.message || 'User deleted successfully.');
      await loadUsers();
    } else {
      const msg = res.data?.error || res.data?.message || 'Failed to delete user.';
      setDeleteError(msg);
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
          <span className="gold-accent-pill" style={{ fontSize: '0.68rem', marginBottom: '8px' }}>
            Unified Identity Registry
          </span>
          <h1 style={{ margin: 0, fontSize: '1.45rem', fontWeight: 800, color: 'var(--text-main)' }}>Unified User Management</h1>
          <p style={{ margin: '4px 0 0 0', fontSize: '0.85rem', color: 'var(--text-muted)' }}>
            Centralized identity directory linking patient, practitioner, and administrative roles.
          </p>
        </div>
        <Button variant="outline" onClick={loadUsers} isLoading={isLoading}>
          <RefreshCw size={15} /> Refresh Registry
        </Button>
      </div>

      <AdminErrorBanner error={errorMsg} statusCode={errorStatus} onRetry={loadUsers} />

      {overviewCounts && (
        <div
          data-testid="admin-users-counts"
          style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '12px' }}
        >
          <Card style={{ padding: '14px 18px', borderRadius: '14px' }}>
            <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)', fontWeight: 700 }}>Total Registered Users</div>
            <div className="tabular-nums" style={{ fontSize: '1.35rem', fontWeight: 800, color: 'var(--text-main)', marginTop: '2px' }}>
              {overviewCounts.totalUsers}
            </div>
          </Card>
          <Card style={{ padding: '14px 18px', borderRadius: '14px' }}>
            <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)', fontWeight: 700 }}>Total Patients</div>
            <div className="tabular-nums" style={{ fontSize: '1.35rem', fontWeight: 800, color: '#059669', marginTop: '2px' }}>
              {overviewCounts.totalPatients}
            </div>
          </Card>
          <Card style={{ padding: '14px 18px', borderRadius: '14px' }}>
            <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)', fontWeight: 700 }}>Total Doctors</div>
            <div className="tabular-nums" style={{ fontSize: '1.35rem', fontWeight: 800, color: '#0f766e', marginTop: '2px' }}>
              {overviewCounts.totalDoctors}
            </div>
          </Card>
        </div>
      )}

      <Card style={{ padding: '18px', borderRadius: '18px' }}>
        <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap', alignItems: 'center', marginBottom: '16px' }}>
          <div style={{ flex: '1 1 260px' }}>
            <Input
              placeholder="Search by Name, Email, User ID, Phone..."
              value={search}
              onChange={(e) => { setSearch(e.target.value); setPage(1); }}
              icon={<Search size={16} />}
            />
          </div>

          <div style={{ minWidth: '150px' }}>
            <Select
              value={roleFilter}
              onChange={(val) => { setRoleFilter(val); setPage(1); }}
              options={[
                { value: 'ALL', label: 'All Roles' },
                { value: 'PATIENT', label: 'Patients' },
                { value: 'DOCTOR', label: 'Doctors' },
                { value: 'ADMIN', label: 'Admins' }
              ]}
            />
          </div>

          <div style={{ minWidth: '175px' }}>
            <Select
              value={statusFilter}
              onChange={(val) => { setStatusFilter(val); setPage(1); }}
              options={[
                { value: 'ALL', label: 'All Statuses' },
                { value: 'ACTIVE', label: 'Active' },
                { value: 'PENDING', label: 'Pending Verification' },
                { value: 'SUSPENDED', label: 'Suspended' }
              ]}
            />
          </div>

          <span className="tabular-nums" style={{ fontSize: '0.82rem', color: 'var(--text-muted)', fontWeight: 700, padding: '6px 12px', backgroundColor: 'var(--surface-raised)', borderRadius: '9999px', border: '1px solid var(--border)' }}>
            Showing {users.length} of {totalCount}
          </span>
        </div>

        {isLoading ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', padding: '12px 0' }}>
            {[1, 2, 3, 4, 5].map((i) => (
              <Skeleton key={i} width="100%" height="52px" borderRadius="10px" />
            ))}
          </div>
        ) : users.length === 0 ? (
          <div style={{ padding: '44px 20px', textAlign: 'center', color: 'var(--text-muted)' }}>
            <Users size={34} style={{ margin: '0 auto 10px auto', opacity: 0.45 }} />
            <p style={{ margin: 0, fontWeight: 700, color: 'var(--text-main)' }}>No matching user accounts found.</p>
          </div>
        ) : (
          <div className="saas-table-wrap">
            <table className="saas-table">
              <thead>
                <tr>
                  <th>User ID / Name</th>
                  <th>Email &amp; Phone</th>
                  <th>Assigned Roles</th>
                  <th>Linked Profiles</th>
                  <th>Status</th>
                  <th style={{ textAlign: 'right' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {users.map((u) => (
                  <tr key={u.id}>
                    <td>
                      <div style={{ fontWeight: 800, color: 'var(--text-main)' }}>{u.fullName}</div>
                      <div style={{ fontFamily: 'monospace', fontSize: '0.74rem', color: 'var(--text-muted)' }}>{u.userId}</div>
                    </td>
                    <td>
                      <div style={{ fontWeight: 600, color: 'var(--text-main)' }}>{u.email}</div>
                      <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                        {u.phone || 'No phone'} • {u.emailVerified ? 'Verified' : 'Unverified'}
                      </div>
                    </td>
                    <td>
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px' }}>
                        {(u.roles || []).map((r: string) => (
                          <span
                            key={r}
                            style={{
                              padding: '2px 8px',
                              borderRadius: '9999px',
                              fontSize: '0.7rem',
                              fontWeight: 800,
                              backgroundColor: r === 'DOCTOR' ? 'var(--primary-light)' : r === 'ADMIN' ? 'var(--gold-light)' : 'var(--info-light)',
                              color: r === 'DOCTOR' ? 'var(--primary)' : r === 'ADMIN' ? 'var(--gold-deep)' : 'var(--info)'
                            }}
                          >
                            {r}
                          </span>
                        ))}
                      </div>
                    </td>
                    <td style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>
                      {u.linkedProfiles?.healthId && <div>JHID: <code>{u.linkedProfiles.healthId}</code></div>}
                      {u.linkedProfiles?.patientProfileId && <div>Patient Profile Linked</div>}
                      {u.linkedProfiles?.doctorProfileId && (
                        <div>Doctor: {u.linkedProfiles.doctorVerificationStatus || 'PENDING'}</div>
                      )}
                      {!u.linkedProfiles?.patientProfileId && !u.linkedProfiles?.doctorProfileId && <span>Identity Only</span>}
                    </td>
                    <td>
                      <span
                        style={{
                          padding: '3px 9px',
                          borderRadius: '9999px',
                          fontSize: '0.72rem',
                          fontWeight: 800,
                          backgroundColor: u.accountStatus === 'SUSPENDED' ? 'var(--danger-light)' : 'var(--primary-light)',
                          color: u.accountStatus === 'SUSPENDED' ? 'var(--danger)' : 'var(--primary)'
                        }}
                      >
                        {u.accountStatus}
                      </span>
                    </td>
                    <td style={{ textAlign: 'right' }}>
                      <div style={{ display: 'inline-flex', gap: '8px', alignItems: 'center', justifyContent: 'flex-end', flexWrap: 'wrap' }}>
                        <Button size="sm" variant="outline" onClick={() => navigate(`/admin/users/${encodeURIComponent(u.id)}`)}>
                          <ShieldCheck size={14} /> Inspect <ArrowRight size={14} />
                        </Button>
                        {isSuperAdmin && u.role !== 'ADMIN' && !(u.roles || []).includes('ADMIN') && u.id !== currentAdmin?.id && (
                          <Button
                            size="sm"
                            variant="outline"
                            style={{ color: '#dc2626', borderColor: '#fca5a5', backgroundColor: '#fef2f2' }}
                            onClick={() => {
                              setDeleteError('');
                              setDeleteTarget({
                                id: u.id,
                                name: u.fullName || u.email,
                                email: u.email,
                                roleLabel: (u.roles || [u.role]).filter(Boolean).join(', ')
                              });
                            }}
                          >
                            <Trash2 size={14} style={{ color: '#dc2626' }} /> Delete User
                          </Button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {totalCount > 25 && (
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', marginTop: '14px' }}>
            <Button size="sm" variant="outline" disabled={page <= 1} onClick={() => setPage((p) => Math.max(1, p - 1))}>
              Previous
            </Button>
            <Button size="sm" variant="outline" disabled={page * 25 >= totalCount} onClick={() => setPage((p) => p + 1)}>
              Next
            </Button>
          </div>
        )}
      </Card>

      <DeleteUserModal
        target={deleteTarget}
        isDeleting={isDeleting}
        errorMsg={deleteError}
        onCancel={() => {
          if (!isDeleting) {
            setDeleteTarget(null);
            setDeleteError('');
          }
        }}
        onConfirm={handleConfirmDelete}
      />

      {toastMsg && <Toast message={toastMsg} onClose={() => setToastMsg('')} />}
    </div>
  );
};
