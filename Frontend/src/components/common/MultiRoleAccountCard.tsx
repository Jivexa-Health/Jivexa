import React, { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { Card } from '../ui/Card';
import { Button } from '../ui/Button';
import { Input } from '../ui/Input';
import { ShieldCheck, Stethoscope, User, ArrowRightLeft, PlusCircle, CheckCircle2 } from 'lucide-react';

export const MultiRoleAccountCard: React.FC = () => {
  const { user, role, roles, applyForRole, switchActiveRole } = useAuth();
  const navigate = useNavigate();
  const [showDoctorForm, setShowDoctorForm] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [switching, setSwitching] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const [phone, setPhone] = useState(user?.phone || '');
  const [qualification, setQualification] = useState('');
  const [specialization, setSpecialization] = useState('');
  const [registrationNumber, setRegistrationNumber] = useState('');
  const [experienceYears, setExperienceYears] = useState('3');
  const [clinicName, setClinicName] = useState('');
  const [clinicAddress, setClinicAddress] = useState('');
  const [city, setCity] = useState('');
  const [consultationFee, setConsultationFee] = useState('500');
  const [doctorRoleConsent, setDoctorRoleConsent] = useState(false);

  if (!user) return null;

  const activeRoles = (roles && roles.length > 0 ? roles : [role || 'PATIENT']).filter(
    (r) => String(user.roleStatuses?.[r] || '').toUpperCase() !== 'REVOKED'
  );
  const hasPatient = activeRoles.includes('PATIENT');
  const hasDoctor = activeRoles.includes('DOCTOR');

  const handleApplyDoctor = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!doctorRoleConsent) {
      setError('Please read and accept the Doctor Terms & Conditions and clinical declarations before submitting.');
      return;
    }
    setSubmitting(true);
    setError('');
    setSuccess('');
    const res = await applyForRole({
      targetRole: 'DOCTOR',
      phone: phone.trim(),
      qualification: qualification.trim(),
      specialization: specialization.trim(),
      medicalRegistrationNumber: registrationNumber.trim(),
      experienceYears: Number(experienceYears) || 0,
      clinicName: clinicName.trim(),
      clinicAddress: clinicAddress.trim(),
      city: city.trim(),
      consultationFee: Number(consultationFee) || 500
    });
    setSubmitting(false);
    if (res.success) {
      setShowDoctorForm(false);
      setSuccess(res.message || 'Doctor role application submitted under your existing account.');
    } else {
      setError(res.error || 'Could not submit doctor role application.');
    }
  };

  const handleApplyPatient = async () => {
    setSubmitting(true);
    setError('');
    setSuccess('');
    const res = await applyForRole({ targetRole: 'PATIENT' });
    setSubmitting(false);
    if (res.success) {
      setSuccess(res.message || 'Patient role enabled on your unified account.');
    } else {
      setError(res.error || 'Could not enable patient role.');
    }
  };

  const handleSwitch = async (target: 'PATIENT' | 'DOCTOR') => {
    setSwitching(true);
    setError('');
    setSuccess('');
    const res = await switchActiveRole(target);
    setSwitching(false);
    if (res.success) {
      navigate(target === 'DOCTOR' ? '/doctor/dashboard' : '/patient/dashboard', { replace: true });
    } else {
      setError(res.error || 'Failed to switch role workspace');
    }
  };

  const statusColors: Record<string, { bg: string; fg: string }> = {
    ACTIVE: { bg: 'var(--success-light)', fg: 'var(--primary)' },
    APPROVED: { bg: 'var(--success-light)', fg: 'var(--primary)' },
    PENDING: { bg: 'var(--gold-light)', fg: 'var(--gold-deep)' },
    INFO_REQUESTED: { bg: 'var(--info-light)', fg: 'var(--info)' },
    REJECTED: { bg: 'var(--error-light)', fg: 'var(--error)' }
  };

  return (
    <Card
      title={
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <ShieldCheck size={20} style={{ color: 'var(--primary)' }} />
          <span>Unified Identity & Service Roles</span>
        </div>
      }
    >
      <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
            gap: '12px',
            padding: '14px 16px',
            borderRadius: '12px',
            backgroundColor: 'var(--surface-raised)',
            border: '1px solid var(--border)'
          }}
        >
          <div>
            <div style={{ fontSize: '0.72rem', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase' }}>
              Unified User ID
            </div>
            <div style={{ fontFamily: 'monospace', fontWeight: 800, fontSize: '0.94rem', color: 'var(--text-main)', marginTop: '2px' }}>
              {user.userId || user.id}
            </div>
          </div>
          <div>
            <div style={{ fontSize: '0.72rem', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase' }}>
              Verified Email
            </div>
            <div style={{ fontWeight: 700, fontSize: '0.9rem', color: 'var(--text-main)', marginTop: '2px' }}>
              {user.normalizedEmail || user.email}
            </div>
          </div>
        </div>

        {error && (
          <div style={{ padding: '10px 14px', borderRadius: '10px', backgroundColor: '#fef2f2', color: '#dc2626', fontSize: '0.84rem', fontWeight: 600 }}>
            {error}
          </div>
        )}
        {success && (
          <div style={{ padding: '10px 14px', borderRadius: '10px', backgroundColor: '#ecfdf5', color: '#047857', fontSize: '0.84rem', fontWeight: 700, display: 'flex', alignItems: 'center', gap: '8px' }}>
            <CheckCircle2 size={16} />
            <span>{success}</span>
          </div>
        )}

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px', alignItems: 'center' }}>
          {(['PATIENT', 'DOCTOR'] as const).map((r) => {
            const held = activeRoles.includes(r);
            const rawStatus = held
              ? r === 'DOCTOR'
                ? user.doctorVerification?.status || user.roleStatuses?.DOCTOR || 'PENDING'
                : user.roleStatuses?.PATIENT || 'ACTIVE'
              : 'NOT_APPLIED';
            const badge = statusColors[rawStatus] || { bg: '#f1f5f9', fg: '#64748b' };
            return (
              <div
                key={r}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '10px',
                  padding: '10px 14px',
                  borderRadius: '12px',
                  border: role === r ? '1.5px solid var(--primary)' : '1px solid var(--border)',
                  backgroundColor: role === r ? '#f0fdf4' : '#ffffff'
                }}
              >
                {r === 'DOCTOR' ? <Stethoscope size={17} color="#059669" /> : <User size={17} color="#0284c7" />}
                <div>
                  <div style={{ fontSize: '0.84rem', fontWeight: 800, color: 'var(--text-dark)' }}>
                    {r === 'DOCTOR' ? 'Doctor Practice' : 'Patient Care'}
                  </div>
                  <span
                    style={{
                      display: 'inline-block',
                      marginTop: '2px',
                      fontSize: '0.7rem',
                      fontWeight: 800,
                      padding: '2px 8px',
                      borderRadius: '99px',
                      backgroundColor: badge.bg,
                      color: badge.fg
                    }}
                  >
                    {rawStatus.replace('_', ' ')}
                  </span>
                </div>
                {held && role !== r && (
                  <Button size="sm" variant="outline" isLoading={switching} onClick={() => handleSwitch(r)}>
                    <ArrowRightLeft size={14} />
                    Switch
                  </Button>
                )}
              </div>
            );
          })}
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px' }}>
          {!hasDoctor && (
            <Button type="button" variant="outline" onClick={() => setShowDoctorForm((v) => !v)}>
              <PlusCircle size={15} />
              {showDoctorForm ? 'Cancel Doctor Application' : 'Apply for Doctor Role on This Account'}
            </Button>
          )}
          {!hasPatient && (
            <Button type="button" variant="outline" isLoading={submitting} onClick={handleApplyPatient}>
              <PlusCircle size={15} />
              Enable Patient Care Role on This Account
            </Button>
          )}
        </div>

        {showDoctorForm && !hasDoctor && (
          <form
            onSubmit={handleApplyDoctor}
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
              gap: '12px',
              padding: '16px',
              borderRadius: '14px',
              border: '1px solid var(--border)',
              backgroundColor: '#f8fafc'
            }}
          >
            <Input label="Contact Phone *" value={phone} onChange={(e) => setPhone(e.target.value)} required />
            <Input label="Qualification *" placeholder="e.g., MBBS, MD" value={qualification} onChange={(e) => setQualification(e.target.value)} required />
            <Input label="Specialization *" placeholder="e.g., Cardiology" value={specialization} onChange={(e) => setSpecialization(e.target.value)} required />
            <Input label="Medical Registration No. *" placeholder="NMC / State Council ID" value={registrationNumber} onChange={(e) => setRegistrationNumber(e.target.value)} required />
            <Input label="Experience (Years)" type="number" min="0" value={experienceYears} onChange={(e) => setExperienceYears(e.target.value)} />
            <Input label="Consultation Fee (INR)" type="number" min="0" value={consultationFee} onChange={(e) => setConsultationFee(e.target.value)} />
            <Input label="Clinic / Hospital Name *" value={clinicName} onChange={(e) => setClinicName(e.target.value)} required />
            <Input label="City *" value={city} onChange={(e) => setCity(e.target.value)} required />
            <div style={{ gridColumn: '1 / -1' }}>
              <Input label="Clinic Address *" value={clinicAddress} onChange={(e) => setClinicAddress(e.target.value)} required />
            </div>
            <div style={{ gridColumn: '1 / -1' }}>
              <label
                htmlFor="multirole-doctor-consent"
                style={{
                  display: 'flex',
                  alignItems: 'flex-start',
                  gap: '10px',
                  cursor: 'pointer',
                  fontSize: '0.8rem',
                  lineHeight: 1.55,
                  color: 'var(--text-muted)',
                  padding: '10px 12px',
                  borderRadius: '10px',
                  backgroundColor: 'var(--surface)',
                  border: '1px solid var(--border)',
                }}
              >
                <input
                  id="multirole-doctor-consent"
                  type="checkbox"
                  checked={doctorRoleConsent}
                  onChange={(e) => {
                    setDoctorRoleConsent(e.target.checked);
                    if (error) setError('');
                  }}
                  style={{ width: '16px', height: '16px', marginTop: '2px', accentColor: 'var(--primary)', flexShrink: 0, cursor: 'pointer' }}
                />
                <span>
                  I accept the{' '}
                  <Link to="/doctor-terms" target="_blank" rel="noopener noreferrer" onClick={(e) => e.stopPropagation()} style={{ color: 'var(--primary)', fontWeight: 700, textDecoration: 'underline' }}>
                    Doctor Terms &amp; Conditions
                  </Link>
                  ,{' '}
                  <Link to="/disclaimer" target="_blank" rel="noopener noreferrer" onClick={(e) => e.stopPropagation()} style={{ color: 'var(--primary)', fontWeight: 700, textDecoration: 'underline' }}>
                    Medical Disclaimer
                  </Link>
                  , and{' '}
                  <Link to="/refund-policy" target="_blank" rel="noopener noreferrer" onClick={(e) => e.stopPropagation()} style={{ color: 'var(--primary)', fontWeight: 700, textDecoration: 'underline' }}>
                    Refund &amp; Cancellation Policy
                  </Link>
                  , confirm my registration details are active and accurate, and agree to comply with the Telemedicine Practice Guidelines, 2020.
                </span>
              </label>
            </div>
            <div style={{ gridColumn: '1 / -1', display: 'flex', justifyContent: 'flex-end' }}>
              <Button type="submit" isLoading={submitting}>
                Submit Doctor Application (Same User ID)
              </Button>
            </div>
          </form>
        )}
      </div>
    </Card>
  );
};
