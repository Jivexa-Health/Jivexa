import React, { useState, useEffect, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { getAdminUserDetailApi, manageAdminUserRoleApi, deleteAdminUserApi } from '../../services/adminService';
import { useAuth } from '../../context/AuthContext';
import { AdminErrorBanner } from '../../components/admin/AdminErrorBanner';
import { DeleteUserModal, DeleteUserTarget } from '../../components/admin/DeleteUserModal';
import { Card } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { Skeleton } from '../../components/ui/Skeleton';
import { Toast } from '../../components/ui/Toast';
import { ArrowLeft, ShieldCheck, User, Stethoscope, Calendar, FileLock2, RefreshCw, Trash2 } from 'lucide-react';

export const AdminUserDetail: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { user: currentAdmin } = useAuth();
  const [detail, setDetail] = useState<any>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isMutating, setIsMutating] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [errorStatus, setErrorStatus] = useState<number | undefined>(undefined);
  const [toastMsg, setToastMsg] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<DeleteUserTarget | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState('');

  const isSuperAdmin = !currentAdmin?.adminRole || currentAdmin?.adminRole === 'SUPER_ADMIN';

  const loadDetail = useCallback(async () => {
    if (!id) return;
    setIsLoading(true);
    setErrorMsg('');
    setErrorStatus(undefined);
    const res = await getAdminUserDetailApi(id);
    if (res.ok && res.data?.user) {
      setDetail(res.data);
    } else {
      setErrorStatus(res.status);
      setErrorMsg(res.data?.error || 'Failed to load user detail.');
    }
    setIsLoading(false);
  }, [id]);

  useEffect(() => {
    loadDetail();
  }, [loadDetail]);

  const handleAction = async (
    action: 'APPROVE_ROLE' | 'REVOKE_ROLE' | 'ACTIVATE_ROLE' | 'SUSPEND_USER' | 'REACTIVATE_USER',
    targetRole?: 'PATIENT' | 'DOCTOR'
  ) => {
    if (!id) return;
    setIsMutating(true);
    const res = await manageAdminUserRoleApi(id, { action, targetRole });
    setIsMutating(false);
    if (res.ok && res.data?.success) {
      setToastMsg(res.data.message || 'Account updated.');
      await loadDetail();
    } else {
      setToastMsg(`Error: ${res.data?.error || 'Action failed'}`);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setIsDeleting(true);
    setDeleteError('');
    const res = await deleteAdminUserApi(deleteTarget.id);
    setIsDeleting(false);
    if (res.ok && res.data?.success) {
      setDeleteTarget(null);
      navigate('/admin/users', {
        replace: true,
        state: { toastMsg: res.data?.message || 'User deleted successfully.' }
      });
    } else {
      const msg = res.data?.error || res.data?.message || 'Failed to delete user.';
      setDeleteError(msg);
      setToastMsg(`Error: ${msg}`);
    }
  };

  const u = detail?.user;
  const pat = detail?.linkedProfiles?.patientProfile;
  const doc = detail?.linkedProfiles?.doctorProfile;
  const isProtectedAdmin = !u || u.role === 'ADMIN' || (u.roles || []).includes('ADMIN') || u.id === currentAdmin?.id;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }} className="animate-fade-in">
      <div
        className="saas-card gold-hairline-top"
        style={{
          borderRadius: '18px',
          padding: '20px 24px',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '12px'
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '14px', flexWrap: 'wrap' }}>
          <Button variant="outline" size="sm" onClick={() => navigate('/admin/users')}>
            <ArrowLeft size={15} /> Back to Users
          </Button>
          <div>
            <span className="gold-accent-pill" style={{ fontSize: '0.68rem', marginBottom: '4px' }}>Unified User Inspection</span>
            <h1 style={{ margin: '2px 0 0 0', fontSize: '1.4rem', fontWeight: 800, color: 'var(--text-main)' }}>{u?.fullName || 'User Detail'}</h1>
          </div>
        </div>
        <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
          <Button variant="outline" onClick={loadDetail} isLoading={isLoading}>
            <RefreshCw size={15} /> Refresh
          </Button>
          {isSuperAdmin && u && !isProtectedAdmin && (
            <Button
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
              <Trash2 size={15} style={{ color: '#dc2626' }} /> Delete User
            </Button>
          )}
        </div>
      </div>

      <AdminErrorBanner error={errorMsg} statusCode={errorStatus} onRetry={loadDetail} />

      {isLoading && !u && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: '18px' }}>
          {[1, 2, 3].map((i) => (
            <Card key={i} style={{ padding: '20px', borderRadius: '18px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <Skeleton width="55%" height="20px" />
              <Skeleton width="100%" height="16px" />
              <Skeleton width="85%" height="16px" />
              <Skeleton width="70%" height="16px" />
            </Card>
          ))}
        </div>
      )}

      {u && (
        <>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: '18px' }}>
            <Card style={{ padding: '22px', borderRadius: '18px' }}>
              <h3 style={{ margin: '0 0 12px 0', fontSize: '1rem', fontWeight: 800, color: 'var(--text-main)', display: 'flex', alignItems: 'center', gap: '8px' }}>
                <ShieldCheck size={18} style={{ color: 'var(--primary)' }} /> Core Identity
              </h3>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', fontSize: '0.86rem', color: 'var(--text-main)' }}>
                <div><strong>Unified User ID:</strong> <code>{u.userId}</code></div>
                <div><strong>Internal ID:</strong> <code>{u.id}</code></div>
                <div><strong>Normalized Email:</strong> {u.email} ({u.emailVerified ? 'Verified' : 'Unverified'})</div>
                <div><strong>Phone:</strong> {u.phone || '—'}</div>
                <div><strong>Account Status:</strong> <strong>{u.accountStatus}</strong></div>
                <div><strong>Assigned Roles:</strong> {(u.roles || []).join(', ')}</div>
                <div className="tabular-nums"><strong>Registered:</strong> {u.createdAt ? new Date(u.createdAt).toLocaleString() : '—'}</div>
              </div>

              {isSuperAdmin && u.role !== 'ADMIN' && (
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', marginTop: '16px', paddingTop: '12px', borderTop: '1px solid var(--border)' }}>
                  {u.accountStatus === 'SUSPENDED' ? (
                    <Button size="sm" isLoading={isMutating} onClick={() => handleAction('REACTIVATE_USER')}>Reactivate Account</Button>
                  ) : (
                    <Button size="sm" variant="outline" isLoading={isMutating} onClick={() => handleAction('SUSPEND_USER')}>Suspend Account</Button>
                  )}
                  <Button size="sm" variant="outline" isLoading={isMutating} onClick={() => handleAction('ACTIVATE_ROLE', 'PATIENT')}>
                    Activate PATIENT
                  </Button>
                  <Button size="sm" isLoading={isMutating} onClick={() => handleAction('APPROVE_ROLE', 'DOCTOR')}>
                    Approve DOCTOR Role
                  </Button>
                  {(u.roles || []).includes('DOCTOR') && (
                    <Button size="sm" variant="ghost" isLoading={isMutating} onClick={() => handleAction('REVOKE_ROLE', 'DOCTOR')}>
                      Revoke DOCTOR
                    </Button>
                  )}
                </div>
              )}
            </Card>

            <Card style={{ padding: '22px', borderRadius: '18px' }}>
              <h3 style={{ margin: '0 0 12px 0', fontSize: '1rem', fontWeight: 800, color: 'var(--text-main)', display: 'flex', alignItems: 'center', gap: '8px' }}>
                <User size={18} style={{ color: 'var(--info)' }} /> Linked Patient Profile
              </h3>
              {pat ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '7px', fontSize: '0.86rem', color: 'var(--text-main)' }}>
                  <div><strong>Patient Profile ID:</strong> <code>{pat.id}</code></div>
                  <div><strong>Patient Code:</strong> {pat.patientId || '—'}</div>
                  <div><strong>Health ID (JHID):</strong> <code>{pat.healthId || u.healthId || '—'}</code></div>
                  <div><strong>Gender / Blood Group:</strong> {pat.gender || '—'} / {pat.bloodGroup || '—'}</div>
                </div>
              ) : (
                <p style={{ margin: 0, fontSize: '0.85rem', color: 'var(--text-muted)' }}>No linked PatientProfile record on this account.</p>
              )}
            </Card>

            <Card style={{ padding: '22px', borderRadius: '18px' }}>
              <h3 style={{ margin: '0 0 12px 0', fontSize: '1rem', fontWeight: 800, color: 'var(--text-main)', display: 'flex', alignItems: 'center', gap: '8px' }}>
                <Stethoscope size={18} style={{ color: 'var(--primary)' }} /> Linked Doctor Profile
              </h3>
              {doc ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '7px', fontSize: '0.86rem', color: 'var(--text-main)' }}>
                  <div><strong>Doctor Profile ID:</strong> <code>{doc.id}</code></div>
                  <div><strong>Verification Status:</strong> <strong>{doc.verificationStatus}</strong></div>
                  <div><strong>Specialization:</strong> {doc.specialization || '—'}</div>
                  <div><strong>Qualification:</strong> {doc.qualification || '—'}</div>
                  <div><strong>Reg No.:</strong> {doc.medicalRegistrationNumber || '—'}</div>
                  <div><strong>Clinic:</strong> {doc.clinicName || '—'} ({doc.city || '—'})</div>
                </div>
              ) : (
                <p style={{ margin: 0, fontSize: '0.85rem', color: 'var(--text-muted)' }}>No linked DoctorProfile record on this account.</p>
              )}
            </Card>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: '18px' }}>
            <Card style={{ padding: '22px', borderRadius: '18px' }}>
              <h3 style={{ margin: '0 0 12px 0', fontSize: '1rem', fontWeight: 800, color: 'var(--text-main)', display: 'flex', alignItems: 'center', gap: '8px' }}>
                <Calendar size={18} style={{ color: 'var(--primary)' }} /> Related Appointments ({(detail?.relatedAppointments || []).length})
              </h3>
              {(detail?.relatedAppointments || []).length === 0 ? (
                <p style={{ color: 'var(--text-muted)', fontSize: '0.84rem', margin: 0 }}>No appointments recorded.</p>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  {detail.relatedAppointments.map((a: any) => (
                    <div key={a.id} style={{ padding: '10px 12px', borderRadius: '10px', backgroundColor: 'var(--surface-raised)', border: '1px solid var(--border)', fontSize: '0.82rem', color: 'var(--text-main)' }}>
                      <strong className="tabular-nums">{a.date} {a.time}</strong> — {a.status} ({a.patientName} &harr; {a.doctorName})
                    </div>
                  ))}
                </div>
              )}
            </Card>

            <Card style={{ padding: '22px', borderRadius: '18px' }}>
              <h3 style={{ margin: '0 0 12px 0', fontSize: '1rem', fontWeight: 800, color: 'var(--text-main)', display: 'flex', alignItems: 'center', gap: '8px' }}>
                <FileLock2 size={18} style={{ color: 'var(--primary)' }} /> Account Audit History
              </h3>
              {(detail?.auditHistory || []).length === 0 ? (
                <p style={{ color: 'var(--text-muted)', fontSize: '0.84rem', margin: 0 }}>No audit entries recorded.</p>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', maxHeight: '280px', overflowY: 'auto' }}>
                  {detail.auditHistory.map((log: any, idx: number) => (
                    <div key={log._id || idx} style={{ padding: '10px 12px', borderRadius: '10px', border: '1px solid var(--border)', backgroundColor: 'var(--surface-raised)', fontSize: '0.8rem', color: 'var(--text-main)' }}>
                      <strong>{log.action}</strong> • <span className="tabular-nums">{log.createdAt ? new Date(log.createdAt).toLocaleString() : ''}</span>
                    </div>
                  ))}
                </div>
              )}
            </Card>
          </div>
        </>
      )}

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
