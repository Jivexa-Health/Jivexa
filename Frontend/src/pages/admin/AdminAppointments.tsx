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

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
        <div>
          <span style={{ fontSize: '0.74rem', fontWeight: 800, color: '#059669', textTransform: 'uppercase' }}>Clinical Scheduling</span>
          <h1 style={{ margin: '4px 0 0 0', fontSize: '1.5rem', fontWeight: 800 }}>Appointment Management</h1>
        </div>
        <Button variant="outline" onClick={loadAppointments} isLoading={isLoading}>
          <RefreshCw size={15} /> Refresh
        </Button>
      </div>

      <AdminErrorBanner error={errorMsg} statusCode={errorStatus} onRetry={loadAppointments} />

      <Card style={{ padding: '16px', borderRadius: '16px' }}>
        <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap', alignItems: 'center' }}>
          <div style={{ flex: 1, minWidth: '220px' }}>
            <Input
              placeholder="Search patient, doctor, clinic, or appointment ID..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              icon={<Search size={16} />}
            />
          </div>
          <input
            type="date"
            value={dateFilter}
            onChange={(e) => setDateFilter(e.target.value)}
            style={{ height: '40px', borderRadius: '10px', border: '1px solid #cbd5e1', padding: '0 10px' }}
          />
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            style={{ height: '40px', borderRadius: '10px', border: '1px solid #cbd5e1', padding: '0 12px', fontSize: '0.85rem' }}
          >
            <option value="ALL">All Statuses</option>
            <option value="Pending">Pending</option>
            <option value="Confirmed">Confirmed</option>
            <option value="Completed">Completed</option>
            <option value="Rejected">Rejected</option>
            <option value="Cancelled">Cancelled</option>
          </select>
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

      <Card style={{ padding: 0, borderRadius: '18px', overflowX: 'auto' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.84rem', textAlign: 'left' }}>
          <thead>
            <tr style={{ backgroundColor: '#f8fafc', borderBottom: '1px solid #e2e8f0', color: '#475569' }}>
              <th style={{ padding: '12px 16px' }}>Patient</th>
              <th style={{ padding: '12px 16px' }}>Doctor</th>
              <th style={{ padding: '12px 16px' }}>Date &amp; Slot</th>
              <th style={{ padding: '12px 16px' }}>Mode &amp; Fee</th>
              <th style={{ padding: '12px 16px' }}>Status</th>
              <th style={{ padding: '12px 16px' }}>Actions</th>
            </tr>
          </thead>
          <tbody>
            {isLoading ? (
              <tr><td colSpan={6} style={{ padding: '28px', textAlign: 'center', color: '#64748b' }}>Loading appointments...</td></tr>
            ) : appointments.length === 0 ? (
              <tr>
                <td colSpan={6} style={{ padding: '36px', textAlign: 'center', color: '#64748b' }}>
                  <Calendar size={30} style={{ margin: '0 auto 8px auto', opacity: 0.5 }} />
                  No appointments matched your filters.
                </td>
              </tr>
            ) : (
              appointments.map((a) => (
                <tr key={a.id || a._id} style={{ borderBottom: '1px solid #f1f5f9' }}>
                  <td style={{ padding: '12px 16px', fontWeight: 700 }}>{a.patientName}</td>
                  <td style={{ padding: '12px 16px' }}>
                    <div style={{ fontWeight: 700 }}>{a.doctorName}</div>
                    <div style={{ fontSize: '0.75rem', color: '#64748b' }}>{a.doctorSpecialty}</div>
                  </td>
                  <td style={{ padding: '12px 16px' }}>
                    <div>{a.date}</div>
                    <div style={{ fontSize: '0.75rem', color: '#64748b' }}>{a.time}</div>
                  </td>
                  <td style={{ padding: '12px 16px' }}>
                    {a.consultationType} • ₹{a.consultationFee ?? 0}
                  </td>
                  <td style={{ padding: '12px 16px' }}>
                    <span style={{
                      fontSize: '0.74rem',
                      fontWeight: 800,
                      padding: '3px 9px',
                      borderRadius: '10px',
                      backgroundColor: a.status === 'Confirmed' || a.status === 'Completed' ? '#ecfdf5' : a.status === 'Pending' ? '#fffbeb' : '#fef2f2',
                      color: a.status === 'Confirmed' || a.status === 'Completed' ? '#047857' : a.status === 'Pending' ? '#b45309' : '#b91c1c'
                    }}>
                      {a.status}
                    </span>
                  </td>
                  <td style={{ padding: '12px 16px' }}>
                    <Button size="sm" variant="outline" onClick={() => openDetail(a.id || a._id)}>
                      <Eye size={13} /> Inspect
                    </Button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </Card>

      <Modal isOpen={Boolean(detailModal)} onClose={() => setDetailModal(null)} title="Appointment Record & Audit Trail">
        {detailModal && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '14px', fontSize: '0.85rem' }}>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px', backgroundColor: '#f8fafc', padding: '14px', borderRadius: '12px' }}>
              <div><strong>Patient:</strong> {detailModal.appointment.patientName}</div>
              <div><strong>Doctor:</strong> {detailModal.appointment.doctorName}</div>
              <div><strong>Date:</strong> {detailModal.appointment.date}</div>
              <div><strong>Time:</strong> {detailModal.appointment.time}</div>
              <div><strong>Status:</strong> {detailModal.appointment.status}</div>
              <div><strong>Fee:</strong> ₹{detailModal.appointment.consultationFee ?? 0}</div>
              <div style={{ gridColumn: '1 / -1' }}><strong>Reason:</strong> {detailModal.appointment.reason || '—'}</div>
            </div>

            {['Pending', 'Confirmed'].includes(detailModal.appointment.status) && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', padding: '12px', borderRadius: '12px', border: '1px solid #e2e8f0' }}>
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

                <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center', paddingTop: '8px', borderTop: '1px solid #f1f5f9' }}>
                  <input
                    type="date"
                    value={rescheduleDate}
                    onChange={(e) => setRescheduleDate(e.target.value)}
                    style={{ height: '36px', borderRadius: '8px', border: '1px solid #cbd5e1', padding: '0 8px' }}
                  />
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
              <h4 style={{ margin: '0 0 8px 0' }}>Audit History</h4>
              {detailModal.auditHistory.length === 0 ? (
                <p style={{ margin: 0, color: '#64748b' }}>No audit entries recorded for this appointment ID.</p>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', maxHeight: '180px', overflowY: 'auto' }}>
                  {detailModal.auditHistory.map((h: any, idx: number) => (
                    <div key={idx} style={{ padding: '8px 10px', borderRadius: '8px', border: '1px solid #e2e8f0', fontSize: '0.78rem' }}>
                      <strong>{h.action}</strong> by {h.actorRole} • {h.createdAt ? new Date(h.createdAt).toLocaleString() : '—'}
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
          <p style={{ margin: 0, color: '#334155' }}>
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
