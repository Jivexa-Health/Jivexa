import React, { useState, useEffect, useCallback } from 'react';
import {
  getAdminPatientsApi,
  getAdminPatientDetailApi,
  updateAdminPatientStatusApi,
  deleteAdminUserApi
} from '../../services/adminService';
import { useAuth } from '../../context/AuthContext';
import { AdminErrorBanner } from '../../components/admin/AdminErrorBanner';
import { DeleteUserModal, DeleteUserTarget } from '../../components/admin/DeleteUserModal';
import { Card } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { Modal } from '../../components/ui/Modal';
import { Toast } from '../../components/ui/Toast';
import { Search, Users, RefreshCw, ShieldCheck, Eye, Ban, CheckCircle2, Trash2 } from 'lucide-react';

export const AdminPatients: React.FC = () => {
  const { user: currentAdmin } = useAuth();
  const isSuperAdmin = !currentAdmin?.adminRole || currentAdmin?.adminRole === 'SUPER_ADMIN';
  const [patients, setPatients] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'ACTIVE' | 'SUSPENDED'>('ALL');
  const [selectedPatient, setSelectedPatient] = useState<any>(null);
  const [patientAppointments, setPatientAppointments] = useState<any[]>([]);
  const [detailLoading, setDetailLoading] = useState(false);
  const [confirmTarget, setConfirmTarget] = useState<any>(null);
  const [confirmLoading, setConfirmLoading] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<DeleteUserTarget | null>(null);
  const [deleteLoading, setDeleteLoading] = useState(false);
  const [deleteError, setDeleteError] = useState('');
  const [toastMsg, setToastMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [errorStatus, setErrorStatus] = useState<number | undefined>(undefined);

  const loadPatients = useCallback(async () => {
    setIsLoading(true);
    setErrorMsg('');
    setErrorStatus(undefined);
    const res = await getAdminPatientsApi(search, statusFilter);
    if (res.ok && Array.isArray(res.data?.patients)) {
      setPatients(res.data.patients);
    } else {
      setErrorStatus(res.status);
      setErrorMsg(res.data?.error || res.data?.message || 'Failed to load patients directory.');
    }
    setIsLoading(false);
  }, [search, statusFilter]);

  useEffect(() => {
    loadPatients();
  }, [loadPatients]);

  const handleViewDetail = async (id: string) => {
    setDetailLoading(true);
    setSelectedPatient({ id });
    const res = await getAdminPatientDetailApi(id);
    if (res.ok && res.data?.patient) {
      setSelectedPatient(res.data.patient);
      setPatientAppointments(res.data.appointments || []);
    }
    setDetailLoading(false);
  };

  const handleConfirmToggleStatus = async () => {
    if (!confirmTarget) return;
    const p = confirmTarget;
    const nextStatus = p.status === 'Active' ? 'SUSPENDED' : 'ACTIVE';
    setConfirmLoading(true);
    const res = await updateAdminPatientStatusApi(p.id, nextStatus, `Status toggled by admin`);
    setConfirmLoading(false);
    setConfirmTarget(null);
    if (res.ok) {
      setToastMsg(`Patient ${p.name} is now ${nextStatus}.`);
      loadPatients();
      if (selectedPatient?.id === p.id) {
        setSelectedPatient((prev: any) => (prev ? { ...prev, status: nextStatus === 'ACTIVE' ? 'Active' : 'Suspended', accountStatus: nextStatus } : null));
      }
    } else {
      setToastMsg(`Error: ${res.data?.error || 'Could not update status'}`);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    const target = deleteTarget;
    setDeleteLoading(true);
    setDeleteError('');
    const res = await deleteAdminUserApi(target.id);
    setDeleteLoading(false);
    if (res.ok && res.data?.success) {
      setDeleteTarget(null);
      if (selectedPatient?.id === target.id) {
        setSelectedPatient(null);
      }
      setPatients((prev) => prev.filter((item) => item.id !== target.id));
      setToastMsg(res.data?.message || 'User deleted successfully.');
      await loadPatients();
    } else {
      setDeleteError(res.data?.error || res.data?.message || 'Failed to delete user.');
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
        <div>
          <span style={{ fontSize: '0.74rem', fontWeight: 800, color: '#059669', textTransform: 'uppercase' }}>Patient Registry</span>
          <h1 style={{ margin: '4px 0 0 0', fontSize: '1.5rem', fontWeight: 800 }}>Patient Management</h1>
        </div>
        <Button variant="outline" onClick={loadPatients} isLoading={isLoading}>
          <RefreshCw size={15} /> Refresh
        </Button>
      </div>

      <AdminErrorBanner error={errorMsg} statusCode={errorStatus} onRetry={loadPatients} />

      <Card style={{ padding: '16px', borderRadius: '16px' }}>
        <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap', alignItems: 'center' }}>
          <div style={{ flex: 1, minWidth: '240px' }}>
            <Input
              placeholder="Search by patient name, email, phone, or Health ID (JHID)..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              icon={<Search size={16} />}
            />
          </div>
          <div style={{ display: 'flex', gap: '8px' }}>
            {(['ALL', 'ACTIVE', 'SUSPENDED'] as const).map((st) => (
              <Button key={st} size="sm" variant={statusFilter === st ? 'primary' : 'outline'} onClick={() => setStatusFilter(st)}>
                {st}
              </Button>
            ))}
          </div>
        </div>
      </Card>

      <Card style={{ padding: 0, borderRadius: '16px', overflowX: 'auto' }}>
        <table className="saas-table">
          <thead>
            <tr>
              <th>Patient Name</th>
              <th>Contact</th>
              <th>JHID Status</th>
              <th>Appointments</th>
              <th>Account Status</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {isLoading ? (
              <tr><td colSpan={6} style={{ padding: '28px', textAlign: 'center', color: 'var(--text-muted)' }}>Loading patients...</td></tr>
            ) : patients.length === 0 ? (
              <tr>
                <td colSpan={6} style={{ padding: '36px', textAlign: 'center', color: 'var(--text-muted)' }}>
                  <Users size={30} style={{ margin: '0 auto 8px auto', opacity: 0.5 }} />
                  <div>No patient records matched your filter.</div>
                </td>
              </tr>
            ) : (
              patients.map((p) => (
                <tr key={p.id}>
                  <td>
                    <div style={{ fontWeight: 700, color: 'var(--text-main)' }}>{p.name}</div>
                    <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>{p.roleId || p.id.slice(0, 10)}</div>
                  </td>
                  <td>
                    <div>{p.email}</div>
                    <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>{p.phone || 'No phone'}</div>
                  </td>
                  <td>
                    {p.healthId ? (
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', fontSize: '0.76rem', fontWeight: 700, color: 'var(--primary)', backgroundColor: 'var(--primary-light)', padding: '3px 9px', borderRadius: '8px' }}>
                        <ShieldCheck size={13} /> {p.healthId}
                      </span>
                    ) : (
                      <span style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>Unassigned</span>
                    )}
                  </td>
                  <td style={{ fontWeight: 700 }}>{p.appointmentsCount}</td>
                  <td>
                    <span style={{
                      fontSize: '0.74rem',
                      fontWeight: 800,
                      padding: '3px 9px',
                      borderRadius: '9999px',
                      backgroundColor: p.status === 'Active' ? 'var(--primary-light)' : 'var(--error-light)',
                      color: p.status === 'Active' ? 'var(--primary)' : 'var(--error)'
                    }}>
                      {p.status}
                    </span>
                  </td>
                  <td>
                    <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                      <Button size="sm" variant="outline" onClick={() => handleViewDetail(p.id)}>
                        <Eye size={13} /> Profile
                      </Button>
                      <Button
                        size="sm"
                        variant={p.status === 'Active' ? 'danger' : 'primary'}
                        onClick={() => setConfirmTarget(p)}
                      >
                        {p.status === 'Active' ? <><Ban size={13} /> Suspend</> : <><CheckCircle2 size={13} /> Activate</>}
                      </Button>
                      {isSuperAdmin && p.id !== currentAdmin?.id && (
                        <Button
                          size="sm"
                          variant="outline"
                          style={{ color: '#dc2626', borderColor: '#fca5a5', backgroundColor: '#fef2f2' }}
                          onClick={() => {
                            setDeleteError('');
                            setDeleteTarget({
                              id: p.id,
                              name: p.name || p.email,
                              email: p.email,
                              roleLabel: 'PATIENT'
                            });
                          }}
                        >
                          <Trash2 size={13} style={{ color: '#dc2626' }} /> Delete User
                        </Button>
                      )}
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </Card>

      <Modal
        isOpen={Boolean(selectedPatient)}
        onClose={() => setSelectedPatient(null)}
        title={`Patient Profile — ${selectedPatient?.name || ''}`}
      >
        {detailLoading ? (
          <p>Loading profile details...</p>
        ) : selectedPatient ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '16px', fontSize: '0.86rem' }}>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px', backgroundColor: '#f8fafc', padding: '14px', borderRadius: '12px' }}>
              <div><strong>Email:</strong> {selectedPatient.email}</div>
              <div><strong>Phone:</strong> {selectedPatient.phone || '—'}</div>
              <div><strong>JHID:</strong> {selectedPatient.healthId || 'Not issued'}</div>
              <div><strong>Account Status:</strong> {selectedPatient.accountStatus}</div>
              <div><strong>Registered Reports (Count Only):</strong> {selectedPatient.reportsCount ?? 0}</div>
              <div><strong>Joined:</strong> {selectedPatient.createdAt ? new Date(selectedPatient.createdAt).toLocaleDateString() : '—'}</div>
            </div>

            <div>
              <h4 style={{ margin: '0 0 8px 0', fontSize: '0.92rem' }}>Appointment History ({patientAppointments.length})</h4>
              {patientAppointments.length === 0 ? (
                <p style={{ color: '#64748b', margin: 0 }}>No appointments booked yet.</p>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', maxHeight: '240px', overflowY: 'auto' }}>
                  {patientAppointments.map((a) => (
                    <div key={a.id || a._id} style={{ padding: '10px 12px', borderRadius: '10px', border: '1px solid #e2e8f0', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <div>
                        <div style={{ fontWeight: 700 }}>{a.doctorName} ({a.doctorSpecialty})</div>
                        <div style={{ fontSize: '0.78rem', color: '#64748b' }}>{a.date} • {a.time} • {a.consultationType}</div>
                      </div>
                      <span style={{ fontSize: '0.72rem', fontWeight: 800, padding: '2px 8px', borderRadius: '8px', backgroundColor: '#f1f5f9' }}>{a.status}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        ) : null}
      </Modal>

      <Modal
        isOpen={Boolean(confirmTarget)}
        onClose={() => !confirmLoading && setConfirmTarget(null)}
        title={confirmTarget?.status === 'Active' ? 'Confirm Patient Suspension' : 'Confirm Patient Reactivation'}
      >
        {confirmTarget && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '16px', fontSize: '0.88rem' }}>
            <p style={{ margin: 0, color: '#334155' }}>
              Are you sure you want to{' '}
              <strong>{confirmTarget.status === 'Active' ? 'suspend' : 'reactivate'}</strong> the account for{' '}
              <strong>{confirmTarget.name}</strong> ({confirmTarget.email})? This action is recorded in security audit logs.
            </p>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
              <Button variant="outline" size="sm" onClick={() => setConfirmTarget(null)} disabled={confirmLoading}>
                Cancel
              </Button>
              <Button
                variant={confirmTarget.status === 'Active' ? 'danger' : 'primary'}
                size="sm"
                isLoading={confirmLoading}
                onClick={handleConfirmToggleStatus}
              >
                {confirmTarget.status === 'Active' ? 'Confirm Suspend' : 'Confirm Activate'}
              </Button>
            </div>
          </div>
        )}
      </Modal>

      <DeleteUserModal
        target={deleteTarget}
        isDeleting={deleteLoading}
        errorMsg={deleteError}
        onCancel={() => {
          if (!deleteLoading) {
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
