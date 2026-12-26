import React, { useState, useEffect, useCallback } from 'react';
import {
  getAdminAppointmentsApi,
  getAdminAppointmentDetailApi,
  updateAdminAppointmentStatusApi
} from '../../services/adminService';
import { AdminErrorBanner } from '../../components/admin/AdminErrorBanner';
import { Card } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { Select } from '../../components/ui/Select';
import { Skeleton } from '../../components/ui/Skeleton';
import { Modal } from '../../components/ui/Modal';
import { Toast } from '../../components/ui/Toast';
import { Calendar, Search, RefreshCw, Eye } from 'lucide-react';

export const AdminAppointments: React.FC = () => {
  const [appointments, setAppointments] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [dateFilter, setDateFilter] = useState('');
  const [search, setSearch] = useState('');
  const [detailModal, setDetailModal] = useState<{ appointment: any; auditHistory: any[] } | null>(null);
  const [rescheduleDate, setRescheduleDate] = useState('');
  const [rescheduleTime, setRescheduleTime] = useState('');
  const [confirmCancelId, setConfirmCancelId] = useState<string | null>(null);
  const [toastMsg, setToastMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [errorStatus, setErrorStatus] = useState<number | undefined>(undefined);

  const loadAppointments = useCallback(async () => {
    setIsLoading(true);
    setErrorMsg('');
    setErrorStatus(undefined);
    const res = await getAdminAppointmentsApi({
      status: statusFilter,
      date: dateFilter,
      search
    });
    if (res.ok && Array.isArray(res.data?.appointments)) {
      setAppointments(res.data.appointments);
    } else {
      setErrorStatus(res.status);
      setErrorMsg(res.data?.error || res.data?.message || 'Failed to load appointments.');
    }
    setIsLoading(false);
  }, [statusFilter, dateFilter, search]);

  useEffect(() => {
    loadAppointments();
  }, [loadAppointments]);

  const openDetail = async (id: string) => {
    const res = await getAdminAppointmentDetailApi(id);
    if (res.ok && res.data?.appointment) {
      setRescheduleDate(res.data.appointment.date || '');
      setRescheduleTime(res.data.appointment.time || '');
      setDetailModal({
        appointment: res.data.appointment,
        auditHistory: res.data.auditHistory || []
      });
    }
  };

  const handleStatusChange = async (id: string, nextStatus: string) => {
    const res = await updateAdminAppointmentStatusApi(id, nextStatus);
    if (res.ok) {
      setToastMsg(`Appointment status updated to ${nextStatus}.`);
      loadAppointments();
      if (detailModal?.appointment?.id === id) {
        setDetailModal(null);
      }
    } else {
      setToastMsg(`Error: ${res.data?.error || 'Failed to update status'}`);
    }
  };

  const handleReschedule = async () => {
    if (!detailModal?.appointment || !rescheduleDate || !rescheduleTime) return;
    const id = detailModal.appointment.id || detailModal.appointment._id;
    const res = await updateAdminAppointmentStatusApi(id, detailModal.appointment.status, {
      date: rescheduleDate,
      time: rescheduleTime
    });
    if (res.ok) {
      setToastMsg(`Appointment rescheduled to ${rescheduleDate} at ${rescheduleTime}.`);
      setDetailModal(null);
      loadAppointments();
    } else {
      setToastMsg(`Error: ${res.data?.error || 'Failed to reschedule appointment'}`);
    }
  };

  const pendingCount = appointments.filter((a) => a.status === 'Pending').length;
  const confirmedCount = appointments.filter((a) => a.status === 'Confirmed').length;
  const completedCount = appointments.filter((a) => a.status === 'Completed').length;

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
          <span className="gold-accent-pill" style={{ fontSize: '0.68rem', marginBottom: '8px' }}>Clinical Scheduling</span>
          <h1 style={{ margin: 0, fontSize: '1.45rem', fontWeight: 800, color: 'var(--text-main)' }}>Appointment Management</h1>
          <p style={{ margin: '4px 0 0 0', fontSize: '0.85rem', color: 'var(--text-muted)' }}>
            Real-time consultation tracking, status moderation, and audit-logged slot rescheduling.
          </p>
        </div>
        <Button variant="outline" onClick={loadAppointments} isLoading={isLoading}>
          <RefreshCw size={15} /> Refresh
        </Button>
      </div>

      <AdminErrorBanner error={errorMsg} statusCode={errorStatus} onRetry={loadAppointments} />

      {/* SUMMARY KPI STRIP */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '14px' }} className="grid-2-mobile">
        {[
          { label: 'Visible Bookings', val: appointments.length, accent: 'var(--text-main)' },
          { label: 'Pending Review', val: pendingCount, accent: 'var(--gold-deep)' },
          { label: 'Confirmed', val: confirmedCount, accent: 'var(--primary)' },
          { label: 'Completed', val: completedCount, accent: 'var(--info)' }
        ].map((stat) => (
          <Card key={stat.label} style={{ padding: '16px 18px', borderRadius: '16px' }}>
            <span style={{ fontSize: '0.72rem', fontWeight: 700, textTransform: 'uppercase', color: 'var(--text-muted)' }}>{stat.label}</span>
            <div className="tabular-nums" style={{ fontSize: '1.65rem', fontWeight: 900, color: stat.accent, marginTop: '4px' }}>{stat.val}</div>
          </Card>
        ))}
      </div>

      <Card style={{ padding: '16px 20px', borderRadius: '18px' }}>
        <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap', alignItems: 'center' }}>
          <div style={{ flex: 1, minWidth: '220px' }}>
            <Input
              placeholder="Search patient, doctor, clinic, or appointment ID..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              icon={<Search size={16} />}
            />
          </div>
          <div style={{ minWidth: '155px' }}>
            <Input
              type="date"
              value={dateFilter}
              onChange={(e) => setDateFilter(e.target.value)}
            />
          </div>
          <div style={{ minWidth: '160px' }}>
            <Select
              value={statusFilter}
              onChange={(val) => setStatusFilter(val)}
              options={[
                { value: 'ALL', label: 'All Statuses' },
                { value: 'Pending', label: 'Pending' },
                { value: 'Confirmed', label: 'Confirmed' },
                { value: 'Completed', label: 'Completed' },
                { value: 'Rejected', label: 'Rejected' },
                { value: 'Cancelled', label: 'Cancelled' }
              ]}
            />
          </div>
          {(dateFilter || statusFilter !== 'ALL' || search) && (
            <Button
              size="sm"
              variant="outline"
              onClick={() => {
                setDateFilter('');
                setStatusFilter('ALL');
                setSearch('');
              }}
            >
              Reset
            </Button>
          )}
        </div>
      </Card>

      <Card style={{ padding: 0, borderRadius: '18px', overflow: 'hidden' }}>
        <div className="saas-table-wrap" style={{ border: 'none', borderRadius: 0 }}>
          <table className="saas-table">
            <thead>
              <tr>
                <th>Patient</th>
                <th>Doctor</th>
                <th>Date &amp; Slot</th>
                <th>Mode &amp; Fee</th>
                <th>Status</th>
                <th style={{ textAlign: 'right' }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {isLoading ? (
                <tr>
                  <td colSpan={6} style={{ padding: '20px' }}>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                      {[1, 2, 3, 4].map((idx) => (
                        <Skeleton key={idx} width="100%" height="44px" borderRadius="8px" />
                      ))}
                    </div>
                  </td>
                </tr>
              ) : appointments.length === 0 ? (
                <tr>
                  <td colSpan={6} style={{ padding: '40px', textAlign: 'center', color: 'var(--text-muted)' }}>
                    <Calendar size={30} style={{ margin: '0 auto 8px auto', opacity: 0.45 }} />
                    <div>No appointments matched your filters.</div>
                  </td>
                </tr>
              ) : (
                appointments.map((a) => (
                  <tr key={a.id || a._id}>
                    <td style={{ fontWeight: 700, color: 'var(--text-main)' }}>{a.patientName}</td>
                    <td>
                      <div style={{ fontWeight: 700, color: 'var(--text-main)' }}>{a.doctorName}</div>
                      <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>{a.doctorSpecialty}</div>
                    </td>
                    <td className="tabular-nums">
                      <div style={{ fontWeight: 600 }}>{a.date}</div>
                      <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>{a.time}</div>
                    </td>
                    <td className="tabular-nums">
                      {a.consultationType} • ₹{a.consultationFee ?? 0}
                    </td>
                    <td>
                      <span style={{
                        fontSize: '0.72rem',
                        fontWeight: 800,
                        padding: '3px 9px',
                        borderRadius: '9999px',
                        backgroundColor: a.status === 'Confirmed' || a.status === 'Completed' ? 'var(--primary-light)' : a.status === 'Pending' ? 'var(--gold-light)' : 'var(--danger-light)',
                        color: a.status === 'Confirmed' || a.status === 'Completed' ? 'var(--primary)' : a.status === 'Pending' ? 'var(--gold-deep)' : 'var(--danger)'
                      }}>
                        {a.status}
                      </span>
                    </td>
                    <td style={{ textAlign: 'right' }}>
                      <Button size="sm" variant="outline" onClick={() => openDetail(a.id || a._id)}>
                        <Eye size={13} /> Inspect
                      </Button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </Card>

      <Modal isOpen={Boolean(detailModal)} onClose={() => setDetailModal(null)} title="Appointment Record & Audit Trail">
        {detailModal && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '14px', fontSize: '0.85rem' }}>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px', backgroundColor: 'var(--surface-raised)', padding: '14px', borderRadius: '12px', border: '1px solid var(--border)' }} className="grid-2-mobile">
              <div><strong>Patient:</strong> {detailModal.appointment.patientName}</div>
              <div><strong>Doctor:</strong> {detailModal.appointment.doctorName}</div>
              <div className="tabular-nums"><strong>Date:</strong> {detailModal.appointment.date}</div>
              <div className="tabular-nums"><strong>Time:</strong> {detailModal.appointment.time}</div>
              <div><strong>Status:</strong> {detailModal.appointment.status}</div>
              <div className="tabular-nums"><strong>Fee:</strong> ₹{detailModal.appointment.consultationFee ?? 0}</div>
              <div style={{ gridColumn: '1 / -1' }}><strong>Reason:</strong> {detailModal.appointment.reason || '—'}</div>
            </div>

            {['Pending', 'Confirmed'].includes(detailModal.appointment.status) && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', padding: '12px', borderRadius: '12px', border: '1px solid var(--border)' }}>
                <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                  {detailModal.appointment.status === 'Pending' && (
                    <Button size="sm" onClick={() => handleStatusChange(detailModal.appointment.id || detailModal.appointment._id, 'Confirmed')}>
                      Confirm Appointment
                    </Button>
                  )}
                  {detailModal.appointment.status === 'Confirmed' && (
                    <Button size="sm" onClick={() => handleStatusChange(detailModal.appointment.id || detailModal.appointment._id, 'Completed')}>
                      Mark Completed
                    </Button>
                  )}
                  <Button
                    size="sm"
                    variant="danger"
                    onClick={() => setConfirmCancelId(detailModal.appointment.id || detailModal.appointment._id)}
                  >
                    Cancel Appointment
                  </Button>
                </div>

                <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center', paddingTop: '8px', borderTop: '1px solid var(--border)' }}>
                  <div style={{ width: '150px' }}>
                    <Input
                      type="date"
                      value={rescheduleDate}
                      onChange={(e) => setRescheduleDate(e.target.value)}
                    />
                  </div>
                  <Input
                    placeholder="e.g. 10:00 AM"
                    value={rescheduleTime}
                    onChange={(e) => setRescheduleTime(e.target.value)}
                    style={{ width: '130px' }}
                  />
                  <Button size="sm" variant="outline" onClick={handleReschedule}>
                    Reschedule Slot
                  </Button>
                </div>
              </div>
            )}

            <div>
              <h4 style={{ margin: '0 0 8px 0', color: 'var(--text-main)' }}>Audit History</h4>
              {detailModal.auditHistory.length === 0 ? (
                <p style={{ margin: 0, color: 'var(--text-muted)' }}>No audit entries recorded for this appointment ID.</p>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', maxHeight: '180px', overflowY: 'auto' }}>
                  {detailModal.auditHistory.map((h: any, idx: number) => (
                    <div key={idx} style={{ padding: '8px 10px', borderRadius: '8px', border: '1px solid var(--border)', backgroundColor: 'var(--surface-raised)', fontSize: '0.78rem' }}>
                      <strong>{h.action}</strong> by {h.actorRole} • <span className="tabular-nums">{h.createdAt ? new Date(h.createdAt).toLocaleString() : '—'}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </Modal>

      <Modal isOpen={Boolean(confirmCancelId)} onClose={() => setConfirmCancelId(null)} title="Confirm Appointment Cancellation">
        <div style={{ display: 'flex', flexDirection: 'column', gap: '14px', fontSize: '0.88rem' }}>
          <p style={{ margin: 0, color: 'var(--text-muted)' }}>
            Are you sure you want to cancel this appointment? The booked slot will be released immediately and recorded in the audit trail.
          </p>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
            <Button size="sm" variant="outline" onClick={() => setConfirmCancelId(null)}>Keep Appointment</Button>
            <Button
              size="sm"
              variant="danger"
              onClick={async () => {
                const targetId = confirmCancelId;
                setConfirmCancelId(null);
                if (targetId) await handleStatusChange(targetId, 'Cancelled');
              }}
            >
              Confirm Cancel
            </Button>
          </div>
        </div>
      </Modal>

      {toastMsg && <Toast message={toastMsg} onClose={() => setToastMsg('')} />}
    </div>
  );
};
