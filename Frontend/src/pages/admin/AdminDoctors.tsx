import React, { useState, useEffect, useCallback } from 'react';
import {
  getAdminDoctorsApi,
  getAdminDoctorDetailApi,
  updateDoctorStatusAdminApi,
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
import { Search, RefreshCw, Stethoscope, Building2, Eye, Ban, CheckCircle2, Trash2 } from 'lucide-react';

export const AdminDoctors: React.FC = () => {
  const { user: currentAdmin } = useAuth();
  const isSuperAdmin = !currentAdmin?.adminRole || currentAdmin?.adminRole === 'SUPER_ADMIN';
  const [doctors, setDoctors] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [specFilter, setSpecFilter] = useState('ALL');
  const [selectedDoc, setSelectedDoc] = useState<any>(null);
  const [docAppts, setDocAppts] = useState<any[]>([]);
  const [detailLoading, setDetailLoading] = useState(false);
  const [confirmDoc, setConfirmDoc] = useState<any>(null);
  const [confirmLoading, setConfirmLoading] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<DeleteUserTarget | null>(null);
  const [deleteLoading, setDeleteLoading] = useState(false);
  const [deleteError, setDeleteError] = useState('');
  const [toastMsg, setToastMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [errorStatus, setErrorStatus] = useState<number | undefined>(undefined);

  const loadDoctors = useCallback(async () => {
    setIsLoading(true);
    setErrorMsg('');
    setErrorStatus(undefined);
    const res = await getAdminDoctorsApi();
    if (res.ok && Array.isArray(res.data?.doctors)) {
      setDoctors(res.data.doctors);
    } else {
      setErrorStatus(res.status);
      setErrorMsg(res.data?.error || res.data?.message || 'Failed to load doctors directory.');
    }
    setIsLoading(false);
  }, []);

  useEffect(() => {
    loadDoctors();
  }, [loadDoctors]);

  const handleOpenDetail = async (id: string) => {
    setSelectedDoc({ id });
    setDetailLoading(true);
    const res = await getAdminDoctorDetailApi(id);
    if (res.ok && res.data?.doctor) {
      setSelectedDoc(res.data.doctor);
      setDocAppts(res.data.appointments || []);
    }
    setDetailLoading(false);
  };

  const handleConfirmToggleStatus = async () => {
    if (!confirmDoc) return;
    const doc = confirmDoc;
    const nextStatus = doc.status === 'Active' ? 'SUSPENDED' : 'ACTIVE';
    setConfirmLoading(true);
    const res = await updateDoctorStatusAdminApi(doc.id, nextStatus, 'Admin directory status toggle');
    setConfirmLoading(false);
    setConfirmDoc(null);
    if (res.ok) {
      setToastMsg(`${doc.name} account updated to ${nextStatus}.`);
      loadDoctors();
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
      if (selectedDoc?.id === target.id) {
        setSelectedDoc(null);
      }
      setDoctors((prev) => prev.filter((item) => item.id !== target.id));
      setToastMsg(res.data?.message || 'User deleted successfully.');
      await loadDoctors();
    } else {
      setDeleteError(res.data?.error || res.data?.message || 'Failed to delete user.');
    }
  };

  const specializations = Array.from(new Set(doctors.map((d) => d.specialization).filter(Boolean)));
  const q = search.trim().toLowerCase();
  const filtered = doctors.filter((d) => {
    if (specFilter !== 'ALL' && d.specialization !== specFilter) return false;
    if (!q) return true;
    return [d.name, d.email, d.specialization, d.qualifications, d.clinicName, d.city, d.nmcRegistrationNumber]
      .join(' ')
      .toLowerCase()
      .includes(q);
  });

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
        <div>
          <span style={{ fontSize: '0.74rem', fontWeight: 800, color: '#059669', textTransform: 'uppercase' }}>Practitioner Directory</span>
          <h1 style={{ margin: '4px 0 0 0', fontSize: '1.5rem', fontWeight: 800 }}>Doctor Management</h1>
        </div>
        <Button variant="outline" onClick={loadDoctors} isLoading={isLoading}>
          <RefreshCw size={15} /> Refresh
        </Button>
      </div>

      <AdminErrorBanner error={errorMsg} statusCode={errorStatus} onRetry={loadDoctors} />

      <Card style={{ padding: '16px', borderRadius: '16px' }}>
        <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap', alignItems: 'center' }}>
          <div style={{ flex: 1, minWidth: '240px' }}>
            <Input
              placeholder="Search by doctor name, NMC reg, clinic, city, or specialization..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              icon={<Search size={16} />}
            />
          </div>
          <select
            value={specFilter}
            onChange={(e) => setSpecFilter(e.target.value)}
            style={{ height: '40px', borderRadius: '10px', border: '1px solid #cbd5e1', padding: '0 12px', fontSize: '0.85rem' }}
          >
            <option value="ALL">All Specializations</option>
            {specializations.map((s) => (
              <option key={s} value={s}>{s}</option>
            ))}
          </select>
        </div>
      </Card>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(340px, 1fr))', gap: '16px' }}>
        {isLoading ? (
          <Card style={{ padding: '32px' }}>Loading doctors...</Card>
        ) : filtered.length === 0 ? (
          <Card style={{ padding: '36px', textAlign: 'center', color: '#64748b' }}>
            <Stethoscope size={32} style={{ margin: '0 auto 8px auto', opacity: 0.5 }} />
            No doctors match your search criteria.
          </Card>
        ) : (
          filtered.map((d) => {
            const verStatus = d.doctorVerification?.status || d.verificationStatus || 'PENDING';
            return (
              <Card key={d.id} hoverable style={{ padding: '20px', borderRadius: '16px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '8px' }}>
                  <div>
                    <h3 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 800, color: 'var(--text-main)' }}>{d.name}</h3>
                    <div style={{ fontSize: '0.82rem', color: 'var(--primary)', fontWeight: 700, marginTop: '2px' }}>
                      {d.specialization} • {d.experienceYears} yrs exp
                    </div>
                    <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginTop: '2px' }}>{d.qualifications}</div>
                  </div>
                  <span
                    style={{
                      fontSize: '0.7rem',
                      fontWeight: 800,
                      padding: '3px 9px',
                      borderRadius: '9999px',
                      backgroundColor: verStatus === 'APPROVED' ? 'var(--primary-light)' : verStatus === 'REJECTED' ? 'var(--error-light)' : 'var(--gold-light)',
                      color: verStatus === 'APPROVED' ? 'var(--primary)' : verStatus === 'REJECTED' ? 'var(--error)' : 'var(--gold-deep)'
                    }}
                  >
                    {verStatus}
                  </span>
                </div>

                <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)', display: 'flex', flexDirection: 'column', gap: '4px' }}>
                  <div><Building2 size={13} style={{ verticalAlign: 'middle', marginRight: '5px' }} />{d.clinicName || 'Clinic'} {d.city ? `• ${d.city}` : ''}</div>
                  <div>Fee: <strong style={{ color: 'var(--text-main)' }}>₹{d.consultationFee}</strong> • Appointments: <strong style={{ color: 'var(--text-main)' }}>{d.appointmentsCount ?? 0}</strong></div>
                  <div>Availability: {d.availabilityText || (d.availableDays || []).join(', ')}</div>
                  <div>Account: <strong style={{ color: d.status === 'Active' ? 'var(--primary)' : 'var(--error)' }}>{d.status}</strong></div>
                </div>

                <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginTop: 'auto', paddingTop: '10px', borderTop: '1px solid var(--border)' }}>
                  <Button size="sm" variant="outline" onClick={() => handleOpenDetail(d.id)}>
                    <Eye size={13} /> View Profile
                  </Button>
                  <Button
                    size="sm"
                    variant={d.status === 'Active' ? 'danger' : 'primary'}
                    onClick={() => setConfirmDoc(d)}
                  >
                    {d.status === 'Active' ? <><Ban size={13} /> Suspend</> : <><CheckCircle2 size={13} /> Activate</>}
                  </Button>
                  {isSuperAdmin && d.id !== currentAdmin?.id && (
                    <Button
                      size="sm"
                      variant="outline"
                      style={{ color: '#dc2626', borderColor: '#fca5a5', backgroundColor: '#fef2f2' }}
                      onClick={() => {
                        setDeleteError('');
                        setDeleteTarget({
                          id: d.id,
                          name: d.name || d.email,
                          email: d.email,
                          roleLabel: 'DOCTOR'
                        });
                      }}
                    >
                      <Trash2 size={13} style={{ color: '#dc2626' }} /> Delete User
                    </Button>
                  )}
                </div>
              </Card>
            );
          })
        )}
      </div>

      <Modal isOpen={Boolean(selectedDoc)} onClose={() => setSelectedDoc(null)} title={`Doctor Profile — ${selectedDoc?.name || ''}`}>
        {detailLoading ? (
          <p>Loading doctor profile...</p>
        ) : selectedDoc ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '14px', fontSize: '0.85rem' }}>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px', backgroundColor: '#f8fafc', padding: '14px', borderRadius: '12px' }}>
              <div><strong>Email:</strong> {selectedDoc.email}</div>
              <div><strong>Phone:</strong> {selectedDoc.phone || '—'}</div>
              <div><strong>Specialization:</strong> {selectedDoc.specialization}</div>
              <div><strong>Qualifications:</strong> {selectedDoc.qualifications}</div>
              <div><strong>Experience:</strong> {selectedDoc.experienceYears} years</div>
              <div><strong>Fee:</strong> ₹{selectedDoc.consultationFee}</div>
              <div><strong>NMC Reg #:</strong> {selectedDoc.nmcRegistrationNumber || '—'}</div>
              <div><strong>Medical Council:</strong> {selectedDoc.stateMedicalCouncil || '—'}</div>
              <div style={{ gridColumn: '1 / -1' }}>
                <strong>Clinic:</strong> {selectedDoc.clinicName} — {[selectedDoc.clinicAddress, selectedDoc.city, selectedDoc.state, selectedDoc.pincode].filter(Boolean).join(', ')}
              </div>
              <div style={{ gridColumn: '1 / -1' }}>
                <strong>Slots:</strong> {(selectedDoc.availableSlots || []).join(', ')}
              </div>
            </div>
            <div>
              <h4 style={{ margin: '0 0 8px 0' }}>Appointments ({docAppts.length})</h4>
              <div style={{ maxHeight: '200px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '6px' }}>
                {docAppts.length === 0 ? (
                  <p style={{ color: '#64748b', margin: 0 }}>No appointments recorded.</p>
                ) : (
                  docAppts.map((a) => (
                    <div key={a.id || a._id} style={{ padding: '8px 10px', border: '1px solid #e2e8f0', borderRadius: '8px', display: 'flex', justifyContent: 'space-between' }}>
                      <span>{a.patientName} — {a.date} {a.time}</span>
                      <strong>{a.status}</strong>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        ) : null}
      </Modal>

      <Modal
        isOpen={Boolean(confirmDoc)}
        onClose={() => !confirmLoading && setConfirmDoc(null)}
        title={confirmDoc?.status === 'Active' ? 'Confirm Doctor Suspension' : 'Confirm Doctor Reactivation'}
      >
        {confirmDoc && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '16px', fontSize: '0.88rem' }}>
            <p style={{ margin: 0, color: '#334155' }}>
              Are you sure you want to{' '}
              <strong>{confirmDoc.status === 'Active' ? 'suspend' : 'reactivate'}</strong> <strong>{confirmDoc.name}</strong>?{' '}
              {confirmDoc.status === 'Active'
                ? 'Suspended doctors are immediately hidden from Patient Find Doctor.'
                : 'Reactivating restores directory eligibility.'}
            </p>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
              <Button variant="outline" size="sm" onClick={() => setConfirmDoc(null)} disabled={confirmLoading}>
                Cancel
              </Button>
              <Button
                variant={confirmDoc.status === 'Active' ? 'danger' : 'primary'}
                size="sm"
                isLoading={confirmLoading}
                onClick={handleConfirmToggleStatus}
              >
                {confirmDoc.status === 'Active' ? 'Confirm Suspend' : 'Confirm Activate'}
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
