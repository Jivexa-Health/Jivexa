import React, { useState, useEffect, useCallback } from 'react';
import { getAdminDoctorsApi, verifyDoctorAdminApi } from '../../services/adminService';
import { AdminErrorBanner } from '../../components/admin/AdminErrorBanner';
import { Card } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { Modal } from '../../components/ui/Modal';
import { Toast } from '../../components/ui/Toast';
import {
  Stethoscope,
  CheckCircle2,
  XCircle,
  Search,
  RefreshCw,
  Building2,
  ShieldCheck,
  HelpCircle
} from 'lucide-react';

export const AdminDoctorVerification: React.FC = () => {
  const [doctors, setDoctors] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [filterStatus, setFilterStatus] = useState<'ALL' | 'PENDING' | 'INFO_REQUESTED' | 'APPROVED' | 'REJECTED'>('ALL');
  const [notesMap, setNotesMap] = useState<Record<string, string>>({});
  const [actionId, setActionId] = useState<string | null>(null);
  const [rejectConfirmDoc, setRejectConfirmDoc] = useState<any>(null);
  const [toastMsg, setToastMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [errorStatus, setErrorStatus] = useState<number | undefined>(undefined);

  const loadDoctors = useCallback(async () => {
    setIsLoading(true);
    setErrorMsg('');
    setErrorStatus(undefined);
    const res = await getAdminDoctorsApi();
    if (res.ok && res.data?.doctors) {
      setDoctors(res.data.doctors);
    } else {
      setDoctors([]);
      setErrorStatus(res.status);
      setErrorMsg(res.data?.error || res.data?.message || 'Failed to load registered doctors queue.');
    }
    setIsLoading(false);
  }, []);

  useEffect(() => {
    loadDoctors();
  }, [loadDoctors]);

  const handleVerify = async (
    doctorId: string,
    status: 'APPROVED' | 'REJECTED' | 'INFO_REQUESTED'
  ) => {
    const notes = notesMap[doctorId] || '';
    if ((status === 'REJECTED' || status === 'INFO_REQUESTED') && !notes.trim()) {
      setToastMsg('Please enter verification notes explaining the rejection or requested information.');
      return;
    }

    setActionId(doctorId);
    const res = await verifyDoctorAdminApi(doctorId, status, notes);
    setActionId(null);
    if (res.ok) {
      setToastMsg(`Doctor verification updated to ${status}. Audit log recorded.`);
      loadDoctors();
    } else {
      setToastMsg(`Error: ${res.data?.error || 'Failed to update doctor status.'}`);
    }
  };

  const filtered = doctors.filter((d) => {
    const vStatus = d.doctorVerification?.status || d.verificationStatus || 'PENDING';
    if (filterStatus !== 'ALL' && vStatus !== filterStatus) return false;
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return [d.name, d.specialization, d.nmcRegistrationNumber, d.stateMedicalCouncil, d.email, d.city]
      .join(' ')
      .toLowerCase()
      .includes(q);
  });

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
            Credential Verification &amp; Audit Trail
          </span>
          <h1 style={{ margin: 0, fontSize: '1.45rem', fontWeight: 800, color: 'var(--text-main)' }}>Doctor Verification Console</h1>
          <p style={{ margin: '4px 0 0 0', fontSize: '0.86rem', color: 'var(--text-muted)' }}>
            Only APPROVED doctors become visible in Patient MVP Find Doctor. Rejected, pending, and info-requested doctors remain hidden.
          </p>
        </div>
        <Button variant="outline" onClick={loadDoctors} isLoading={isLoading}>
          <RefreshCw size={15} /> Refresh Queue
        </Button>
      </div>

      <AdminErrorBanner error={errorMsg} statusCode={errorStatus} onRetry={loadDoctors} />

      <Card style={{ padding: '16px 20px', borderRadius: '18px' }}>
        <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap', alignItems: 'center' }}>
          <div style={{ flex: 1, minWidth: '240px' }}>
            <Input
              placeholder="Search by doctor name, NMC number, council, specialization, or email..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              icon={<Search size={16} />}
            />
          </div>
          <div className="tab-pill-group" style={{ flexWrap: 'wrap' }}>
            {(['ALL', 'PENDING', 'INFO_REQUESTED', 'APPROVED', 'REJECTED'] as const).map((st) => {
              const count = st === 'ALL' ? doctors.length : doctors.filter((d) => (d.doctorVerification?.status || d.verificationStatus || 'PENDING') === st).length;
              return (
                <button
                  key={st}
                  type="button"
                  className={`tab-pill-btn ${filterStatus === st ? 'active' : ''}`}
                  onClick={() => setFilterStatus(st)}
                  style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}
                >
                  <span>{st.replace('_', ' ')}</span>
                  <span className="tabular-nums" style={{ fontSize: '0.72rem', opacity: 0.8 }}>({count})</span>
                </button>
              );
            })}
          </div>
        </div>
      </Card>

      {isLoading ? (
        <Card style={{ padding: '32px', borderRadius: '18px', textAlign: 'center', color: 'var(--text-muted)' }}>Loading verification applications...</Card>
      ) : filtered.length === 0 ? (
        <Card style={{ padding: '48px', borderRadius: '18px', textAlign: 'center' }}>
          <Stethoscope size={36} style={{ color: 'var(--text-light)', margin: '0 auto 10px auto' }} />
          <p style={{ margin: 0, color: 'var(--text-muted)', fontWeight: 600 }}>No doctor verification applications match this filter.</p>
        </Card>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
          {filtered.map((doc) => {
            const vStatus = doc.doctorVerification?.status || doc.verificationStatus || 'PENDING';
            const history = Array.isArray(doc.doctorVerification?.verificationHistory)
              ? doc.doctorVerification.verificationHistory
              : [];

            return (
              <Card key={doc.id} hoverable style={{ padding: '20px', borderRadius: '16px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '16px' }}>
                  <div style={{ flex: 1, minWidth: '280px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                      <h3 style={{ margin: 0, fontSize: '1.08rem', fontWeight: 800, color: 'var(--text-main)' }}>{doc.name}</h3>
                      <span
                        style={{
                          fontSize: '0.7rem',
                          fontWeight: 800,
                          padding: '3px 10px',
                          borderRadius: '9999px',
                          backgroundColor:
                            vStatus === 'APPROVED'
                              ? 'var(--primary-light)'
                              : vStatus === 'REJECTED'
                                ? 'var(--error-light)'
                                : vStatus === 'INFO_REQUESTED'
                                  ? 'var(--info-light)'
                                  : 'var(--gold-light)',
                          color:
                            vStatus === 'APPROVED'
                              ? 'var(--primary)'
                              : vStatus === 'REJECTED'
                                ? 'var(--error)'
                                : vStatus === 'INFO_REQUESTED'
                                  ? 'var(--info)'
                                  : 'var(--gold-deep)'
                        }}
                      >
                        {vStatus.replace('_', ' ')}
                      </span>
                    </div>

                    <div style={{ fontSize: '0.84rem', color: 'var(--primary)', fontWeight: 700, marginTop: '4px' }}>
                      {doc.specialization} • {doc.qualifications} • {doc.experienceYears} yrs exp
                    </div>
                    <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)', marginTop: '4px' }}>
                      <ShieldCheck size={14} style={{ verticalAlign: 'middle', marginRight: '4px' }} />
                      NMC Reg: <strong style={{ color: 'var(--text-main)' }}>{doc.nmcRegistrationNumber || 'Not provided'}</strong> ({doc.stateMedicalCouncil || 'Medical Council'}) • Email: {doc.email} • Phone: {doc.phone || '—'}
                    </div>
                    {doc.clinicName && (
                      <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)', marginTop: '2px' }}>
                        <Building2 size={14} style={{ verticalAlign: 'middle', marginRight: '4px' }} />
                        {doc.clinicName} — {[doc.clinicAddress, doc.city, doc.state, doc.pincode].filter(Boolean).join(', ')} • Fee: ₹{doc.consultationFee}
                      </div>
                    )}
                    {doc.availabilityText && (
                      <div style={{ fontSize: '0.79rem', color: 'var(--primary-dark)', marginTop: '3px', fontWeight: 600 }}>
                        Schedule: {doc.availabilityText}
                      </div>
                    )}
                    {Array.isArray(doc.doctorVerification?.verificationDocuments) && doc.doctorVerification.verificationDocuments.length > 0 && (
                      <div style={{ marginTop: '8px', display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                        {doc.doctorVerification.verificationDocuments.map((cdoc: any, idx: number) => (
                          <span
                            key={cdoc.id || idx}
                            style={{
                              fontSize: '0.72rem',
                              fontWeight: 700,
                              padding: '3px 9px',
                              borderRadius: '8px',
                              backgroundColor: 'var(--primary-light)',
                              color: 'var(--primary-dark)',
                              border: '1px solid rgba(5, 150, 105, 0.25)'
                            }}
                          >
                            {cdoc.type || 'Credential'}: {cdoc.name}
                            {cdoc.documentNumber ? ` (${cdoc.documentNumber})` : ''}
                          </span>
                        ))}
                      </div>
                    )}

                    {history.length > 0 && (
                      <div style={{ marginTop: '10px', padding: '10px 12px', backgroundColor: 'var(--surface-raised)', border: '1px solid var(--border)', borderRadius: '10px', fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                        <strong style={{ color: 'var(--text-main)' }}>Verification Audit Trail:</strong>
                        {history.slice(-3).map((h: any, idx: number) => (
                          <div key={idx} style={{ marginTop: '3px' }}>
                            • <strong>{h.status}</strong> by {h.reviewedByName || 'Admin'} ({h.reviewedAt ? new Date(h.reviewedAt).toLocaleString() : '—'}){h.notes ? `: "${h.notes}"` : ''}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', minWidth: '260px' }}>
                    <Input
                      placeholder="Review notes / info request reason..."
                      value={notesMap[doc.id] || ''}
                      onChange={(e) => setNotesMap({ ...notesMap, [doc.id]: e.target.value })}
                    />
                    <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                      {vStatus !== 'APPROVED' && (
                        <Button
                          size="sm"
                          isLoading={actionId === doc.id}
                          onClick={() => handleVerify(doc.id, 'APPROVED')}
                        >
                          <CheckCircle2 size={14} /> Approve
                        </Button>
                      )}
                      {vStatus !== 'INFO_REQUESTED' && vStatus !== 'APPROVED' && (
                        <Button
                          size="sm"
                          variant="outline"
                          isLoading={actionId === doc.id}
                          onClick={() => handleVerify(doc.id, 'INFO_REQUESTED')}
                        >
                          <HelpCircle size={14} /> Request Info
                        </Button>
                      )}
                      {vStatus !== 'REJECTED' && (
                        <Button
                          size="sm"
                          variant="danger"
                          isLoading={actionId === doc.id}
                          onClick={() => {
                            if (!(notesMap[doc.id] || '').trim()) {
                              setToastMsg('Please enter verification notes explaining the rejection reason first.');
                              return;
                            }
                            setRejectConfirmDoc(doc);
                          }}
                        >
                          <XCircle size={14} /> Reject
                        </Button>
                      )}
                    </div>
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      <Modal
        isOpen={Boolean(rejectConfirmDoc)}
        onClose={() => !actionId && setRejectConfirmDoc(null)}
        title="Confirm Doctor Rejection"
      >
        {rejectConfirmDoc && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '16px', fontSize: '0.88rem' }}>
            <p style={{ margin: 0, color: '#334155' }}>
              Are you sure you want to reject the verification application for <strong>{rejectConfirmDoc.name}</strong>?
              The rejection reason (&quot;{notesMap[rejectConfirmDoc.id]}&quot;) will be logged in the verification audit trail.
            </p>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
              <Button variant="outline" size="sm" onClick={() => setRejectConfirmDoc(null)} disabled={Boolean(actionId)}>
                Cancel
              </Button>
              <Button
                variant="danger"
                size="sm"
                isLoading={actionId === rejectConfirmDoc.id}
                onClick={async () => {
                  const target = rejectConfirmDoc;
                  setRejectConfirmDoc(null);
                  await handleVerify(target.id, 'REJECTED');
                }}
              >
                Confirm Reject
              </Button>
            </div>
          </div>
        )}
      </Modal>

      {toastMsg && <Toast message={toastMsg} onClose={() => setToastMsg('')} />}
    </div>
  );
};
