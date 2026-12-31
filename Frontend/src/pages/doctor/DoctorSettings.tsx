import React, { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { useHealthData } from '../../context/HealthDataContext';
import { getOwnDoctorProfileApi, updateOwnDoctorProfileApi } from '../../services/doctorService';
import { Card } from '../../components/ui/Card';
import { Input } from '../../components/ui/Input';
import { Select } from '../../components/ui/Select';
import { Button } from '../../components/ui/Button';
import { Toast } from '../../components/ui/Toast';
import { MultiRoleAccountCard } from '../../components/common/MultiRoleAccountCard';
import {
  AvailabilityScheduleEditor,
  BlockedDateItem
} from '../../components/doctor/AvailabilityScheduleEditor';
import {
  AvailabilitySchedule,
  createDefaultAvailabilitySchedule,
  hydrateScheduleFromProfile,
  validateAvailabilityScheduleClient
} from '../../utils/scheduleUtils';
import {
  DollarSign, MapPin, ArrowLeft, Stethoscope,
  Building, Save, Camera, Trash2, Clock, RefreshCw
} from 'lucide-react';

export const DoctorSettings: React.FC = () => {
  const { user, uploadProfilePhoto, removeProfilePhoto, refreshUser } = useAuth();
  const { refreshDoctors } = useHealthData();
  const navigate = useNavigate();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [isUploadingPhoto, setIsUploadingPhoto] = useState(false);
  const [verificationStatus, setVerificationStatus] = useState<'PENDING' | 'APPROVED' | 'REJECTED'>('PENDING');
  const [toastMsg, setToastMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const [availabilitySchedule, setAvailabilitySchedule] = useState<AvailabilitySchedule>(() =>
    createDefaultAvailabilitySchedule()
  );
  const [blockedDates, setBlockedDates] = useState<BlockedDateItem[]>([]);

  const [form, setForm] = useState({
    name: user?.name || '',
    phone: user?.phone || '',
    specialization: 'General Physician',
    qualifications: 'MBBS',
    experienceYears: '0',
    nmcRegistrationNumber: '',
    stateMedicalCouncil: '',
    clinicName: '',
    clinicAddress: '',
    city: '',
    consultationFee: '500',
    consultationMode: 'Both' as 'In-Person' | 'Video' | 'Both',
    languages: 'English',
    about: ''
  });

  useEffect(() => {
    const loadProfile = async () => {
      setIsLoading(true);
      const res = await getOwnDoctorProfileApi();
      if (res.success && res.profile) {
        const p = res.profile;
        const cTypes: string[] = Array.isArray(p.consultationTypes) ? p.consultationTypes : ['In-Person', 'Video'];
        const mode: 'In-Person' | 'Video' | 'Both' =
          cTypes.includes('In-Person') && cTypes.includes('Video')
            ? 'Both'
            : (cTypes.includes('Video') ? 'Video' : 'In-Person');

        setVerificationStatus(p.doctorVerification?.status || p.verificationStatus || 'PENDING');
        const hydratedSchedule = hydrateScheduleFromProfile(p);
        setAvailabilitySchedule(hydratedSchedule);
        const reasons = hydratedSchedule.blockedDateReasons || {};
        const blockedList: BlockedDateItem[] = Array.isArray(p.blockedDates)
          ? p.blockedDates.map((dt: string) => ({ date: dt, reason: reasons[dt] || '' }))
          : [];
        setBlockedDates(blockedList);

        setForm({
          name: p.name || user?.name || '',
          phone: p.phone || user?.phone || '',
          specialization: p.specialization || 'General Physician',
          qualifications: p.qualifications || 'MBBS',
          experienceYears: String(p.experienceYears ?? 0),
          nmcRegistrationNumber: p.nmcRegistrationNumber || '',
          stateMedicalCouncil: p.stateMedicalCouncil || '',
          clinicName: p.clinicName || '',
          clinicAddress: p.clinicAddress || '',
          city: p.city || '',
          consultationFee: String(p.consultationFee ?? 500),
          consultationMode: mode,
          languages: Array.isArray(p.languages) ? p.languages.join(', ') : 'English',
          about: p.about || ''
        });
      }
      setIsLoading(false);
    };
    loadProfile();
  }, [user?.name, user?.phone]);

  const handlePhotoSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = '';
    setIsUploadingPhoto(true);
    const res = await uploadProfilePhoto(file);
    setIsUploadingPhoto(false);
    if (res.success) {
      setToastMsg('Profile photo updated successfully.');
      refreshDoctors();
    } else {
      setErrorMsg(res.error || 'Failed to upload photo.');
    }
  };

  const handlePhotoRemove = async () => {
    setIsUploadingPhoto(true);
    const res = await removeProfilePhoto();
    setIsUploadingPhoto(false);
    if (res.success) {
      setToastMsg('Profile photo removed.');
      refreshDoctors();
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    const scheduleErr = validateAvailabilityScheduleClient(availabilitySchedule);
    if (scheduleErr) {
      setErrorMsg(scheduleErr);
      return;
    }

    setIsSaving(true);
    const consultationTypes: ('In-Person' | 'Video')[] =
      form.consultationMode === 'Both'
        ? ['In-Person', 'Video']
        : [form.consultationMode];

    const blockedDateReasons: Record<string, string> = {};
    blockedDates.forEach((b) => {
      if (b.reason) blockedDateReasons[b.date] = b.reason;
    });

    const res = await updateOwnDoctorProfileApi({
      name: form.name.trim(),
      phone: form.phone.trim(),
      specialization: form.specialization,
      qualifications: form.qualifications.trim(),
      experienceYears: Number(form.experienceYears) || 0,
      nmcRegistrationNumber: form.nmcRegistrationNumber.trim(),
      stateMedicalCouncil: form.stateMedicalCouncil.trim(),
      clinicName: form.clinicName.trim(),
      clinicAddress: form.clinicAddress.trim(),
      city: form.city.trim(),
      consultationFee: Number(form.consultationFee) || 0,
      consultationTypes,
      availabilitySchedule,
      blockedDates: blockedDates.map((b) => b.date),
      blockedDateReasons,
      slotDurationMinutes: availabilitySchedule.slotDurationMinutes,
      languages: form.languages.split(',').map((l) => l.trim()).filter(Boolean),
      about: form.about.trim()
    });

    setIsSaving(false);
    if (res.success) {
      await refreshUser();
      await refreshDoctors();
      setToastMsg('Doctor profile & automatic slot schedule saved. Existing confirmed appointments preserved.');
    } else {
      setErrorMsg(res.error || 'Failed to save doctor profile.');
    }
  };

  const specialtyOptions = [
    'General Physician',
    'Cardiologist',
    'Dermatologist',
    'Pediatrician',
    'Endocrinologist',
    'Neurologist',
    'Orthopedic Surgeon',
    'Gynecologist',
    'ENT Specialist',
    'Psychiatrist'
  ].map((s) => ({ value: s, label: s }));

  if (isLoading) {
    return (
      <Card style={{ padding: '48px', textAlign: 'center', borderRadius: '20px' }}>
        <RefreshCw size={26} className="animate-spin" style={{ color: 'var(--primary)', margin: '0 auto 10px auto' }} />
        <p style={{ margin: 0, color: 'var(--text-muted)' }}>Loading doctor profile...</p>
      </Card>
    );
  }

  return (
    <div style={{ width: '100%', display: 'flex', flexDirection: 'column', gap: '24px' }} className="animate-fade-in">
      {/* HEADER */}
      <div
        className="saas-card gold-hairline-top"
        style={{
          padding: '24px 28px',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '16px'
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
          <button
            onClick={() => navigate('/doctor/dashboard')}
            aria-label="Back to doctor dashboard"
            style={{
              backgroundColor: 'var(--surface-raised)',
              border: '1px solid var(--border)',
              width: '40px',
              height: '40px',
              borderRadius: '10px',
              cursor: 'pointer',
              color: 'var(--text-main)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0
            }}
          >
            <ArrowLeft size={18} />
          </button>
          <div>
            <h1 style={{ fontSize: '1.42rem', fontWeight: 800, color: 'var(--text-main)', margin: 0 }}>
              Doctor Profile &amp; Clinic Availability
            </h1>
            <p style={{ color: 'var(--text-muted)', fontSize: '0.86rem', marginTop: '4px', marginBottom: 0 }}>
              Manage your personal info, photo, medical credentials, clinic details, fees, and Clinic Availability Schedule.
            </p>
          </div>
        </div>

        <span
          className={verificationStatus === 'APPROVED' ? 'gold-accent-pill' : ''}
          style={{
            backgroundColor: verificationStatus === 'APPROVED' ? 'var(--primary-light)' : verificationStatus === 'REJECTED' ? 'var(--error-light)' : 'var(--gold-light)',
            border: verificationStatus === 'APPROVED' ? '1px solid rgba(5, 150, 105, 0.3)' : verificationStatus === 'REJECTED' ? '1px solid rgba(239, 68, 68, 0.3)' : '1px solid var(--gold-border)',
            color: verificationStatus === 'APPROVED' ? 'var(--primary-dark)' : verificationStatus === 'REJECTED' ? 'var(--error)' : 'var(--gold-deep)',
            padding: '5px 13px',
            borderRadius: '9999px',
            fontSize: '0.74rem',
            fontWeight: 750
          }}
        >
          Verification Status: {verificationStatus}
        </span>
      </div>

      {errorMsg && (
        <div style={{ backgroundColor: 'var(--error-light)', border: '1px solid rgba(239, 68, 68, 0.35)', padding: '12px 16px', borderRadius: '12px', color: 'var(--error)', fontSize: '0.86rem', fontWeight: 600 }}>
          {errorMsg}
        </div>
      )}

      <form onSubmit={handleSave} style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
        {/* PROFILE PHOTO & IDENTITY */}
        <Card title={<div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}><Stethoscope size={20} style={{ color: 'var(--primary)' }} /><span>Profile Photo & Credentials</span></div>}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '18px', flexWrap: 'wrap' }}>
              <div style={{ width: '76px', height: '76px', borderRadius: '20px', overflow: 'hidden', border: '2px solid var(--border)', backgroundColor: 'var(--primary-light)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 900, fontSize: '1.5rem', color: 'var(--primary)' }}>
                {user?.avatarUrl ? (
                  <img src={user.avatarUrl} alt={form.name} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                ) : (
                  <span>{form.name ? form.name.replace(/^Dr\.?\s*/i, '').charAt(0).toUpperCase() : 'D'}</span>
                )}
              </div>
              <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
                <input ref={fileInputRef} type="file" accept="image/jpeg,image/png,image/webp" onChange={handlePhotoSelect} style={{ display: 'none' }} />
                <Button type="button" variant="outline" isLoading={isUploadingPhoto} onClick={() => fileInputRef.current?.click()} style={{ borderRadius: '10px' }}>
                  <Camera size={15} />
                  {user?.avatarUrl ? 'Change Photo' : 'Upload Photo'}
                </Button>
                {user?.avatarUrl && (
                  <Button type="button" variant="danger" onClick={handlePhotoRemove} style={{ borderRadius: '10px' }}>
                    <Trash2 size={15} />
                    Remove
                  </Button>
                )}
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px' }} className="grid-2-mobile">
              <Input label="Doctor Name *" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required />
              <Select label="Medical Specialization *" options={specialtyOptions} value={form.specialization} onChange={(val) => setForm({ ...form, specialization: val })} />
              <Input label="Qualifications *" placeholder="MBBS, MD" value={form.qualifications} onChange={(e) => setForm({ ...form, qualifications: e.target.value })} required />
              <Input label="Experience (Years) *" type="number" min={0} value={form.experienceYears} onChange={(e) => setForm({ ...form, experienceYears: e.target.value })} required />
              <Input label="NMC / Registration Number *" value={form.nmcRegistrationNumber} onChange={(e) => setForm({ ...form, nmcRegistrationNumber: e.target.value })} required />
              <Input label="State Medical Council" value={form.stateMedicalCouncil} onChange={(e) => setForm({ ...form, stateMedicalCouncil: e.target.value })} />
              <Input label="Contact Phone" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
              <Input label="Languages Spoken" placeholder="English, Hindi" value={form.languages} onChange={(e) => setForm({ ...form, languages: e.target.value })} />
            </div>

            <div>
              <label style={{ fontSize: '0.84rem', fontWeight: 650, color: 'var(--text-main)', display: 'block', marginBottom: '6px' }}>About / Professional Bio</label>
              <textarea
                className="input-textarea"
                rows={3}
                value={form.about}
                onChange={(e) => setForm({ ...form, about: e.target.value })}
                placeholder="Describe your clinical focus and patient care approach..."
                style={{ width: '100%', padding: '12px 14px', borderRadius: '10px', border: '1px solid var(--border)', backgroundColor: 'var(--surface)', color: 'var(--text-main)', fontFamily: 'inherit', fontSize: '0.88rem', outline: 'none' }}
              />
            </div>
          </div>
        </Card>

        {/* CLINIC & FEE */}
        <Card title={<div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}><DollarSign size={20} style={{ color: 'var(--primary)' }} /><span>Clinic Details & Consultation Fee</span></div>}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '12px' }} className="grid-2-mobile">
              {(['In-Person', 'Video', 'Both'] as const).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => setForm({ ...form, consultationMode: mode })}
                  style={{
                    padding: '12px',
                    borderRadius: '11px',
                    border: form.consultationMode === mode ? '1.5px solid var(--primary)' : '1px solid var(--border)',
                    backgroundColor: form.consultationMode === mode ? 'var(--primary-light)' : 'var(--surface)',
                    color: form.consultationMode === mode ? 'var(--primary-dark)' : 'var(--text-main)',
                    fontWeight: 700,
                    cursor: 'pointer',
                    transition: 'all 0.15s ease'
                  }}
                >
                  {mode === 'Both' ? 'Both In-Person & Video' : mode}
                </button>
              ))}
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px' }} className="grid-2-mobile">
              <Input label="Consultation Fee (₹) *" type="number" min={0} value={form.consultationFee} onChange={(e) => setForm({ ...form, consultationFee: e.target.value })} required />
              <Input label="Clinic / Hospital Name" icon={<Building size={15} />} value={form.clinicName} onChange={(e) => setForm({ ...form, clinicName: e.target.value })} />
              <Input label="Clinic Address" icon={<MapPin size={15} />} value={form.clinicAddress} onChange={(e) => setForm({ ...form, clinicAddress: e.target.value })} />
              <Input label="City" value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })} />
            </div>
          </div>
        </Card>

        {/* CLINIC AVAILABILITY SCHEDULE */}
        <div id="availability-schedule">
          <Card title={<div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}><Clock size={20} style={{ color: 'var(--primary)' }} /><span>Clinic Availability Schedule</span></div>}>
            <AvailabilityScheduleEditor
              showBlockedDates
              value={availabilitySchedule}
              onChange={(next) => {
                setAvailabilitySchedule(next);
                if (errorMsg) setErrorMsg('');
              }}
              blockedDates={blockedDates}
              onBlockedDatesChange={setBlockedDates}
            />
          </Card>
        </div>

        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '12px' }}>
          <Button type="button" variant="outline" onClick={() => navigate('/doctor/dashboard')}>
            Cancel
          </Button>
          <Button type="submit" isLoading={isSaving} style={{ borderRadius: '12px', padding: '12px 28px', fontWeight: 800 }}>
            <Save size={16} />
            Save Profile & Schedule
          </Button>
        </div>
      </form>

      <MultiRoleAccountCard />

      {toastMsg && <Toast message={toastMsg} onClose={() => setToastMsg('')} />}
    </div>
  );
};
