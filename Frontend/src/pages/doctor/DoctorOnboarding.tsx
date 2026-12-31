import React, { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { useHealthData } from '../../context/HealthDataContext';
import {
  getOwnDoctorProfileApi,
  updateOwnDoctorProfileApi
} from '../../services/doctorService';
import {
  AvailabilityScheduleEditor,
  BlockedDateItem
} from '../../components/doctor/AvailabilityScheduleEditor';
import {
  ALL_WEEKDAYS,
  AvailabilitySchedule,
  createDefaultAvailabilitySchedule,
  format12HourLabel,
  generateDailyRawSlots,
  hydrateScheduleFromProfile,
  validateAvailabilityScheduleClient
} from '../../utils/scheduleUtils';
import { Card } from '../../components/ui/Card';
import { Input } from '../../components/ui/Input';
import { Select } from '../../components/ui/Select';
import { Button } from '../../components/ui/Button';
import { Toast } from '../../components/ui/Toast';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Building2,
  Camera,
  Check,
  CheckCircle2,
  Clock,
  FileCheck2,
  MapPin,
  RefreshCw,
  ShieldCheck,
  Stethoscope,
  Trash2,
  Upload
} from 'lucide-react';

interface CredentialDocumentItem {
  id: string;
  name: string;
  type: string;
  mimeType: string;
  sizeBytes: number;
  documentNumber: string;
  dataUrl: string;
  uploadedAt: string;
}

const SPECIALTY_OPTIONS = [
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

const CREDENTIAL_TYPE_OPTIONS = [
  'Medical Registration Certificate (NMC / SMC)',
  'MBBS / MD / MS Degree Certificate',
  'Specialization / Fellowship Certificate',
  'Clinic Registration / Practice License',
  'Government Issued Photo ID'
];

export const DoctorOnboarding: React.FC = () => {
  const { user, uploadProfilePhoto, removeProfilePhoto, submitRoleVerification, refreshUser } = useAuth();
  const { refreshDoctors } = useHealthData();
  const navigate = useNavigate();

  const photoInputRef = useRef<HTMLInputElement>(null);
  const credentialInputRef = useRef<HTMLInputElement>(null);

  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [isUploadingPhoto, setIsUploadingPhoto] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [toastMsg, setToastMsg] = useState('');

  const [verificationStatus, setVerificationStatus] = useState<'PENDING' | 'APPROVED' | 'REJECTED'>('PENDING');
  const [alreadySubmitted, setAlreadySubmitted] = useState(false);

  const [form, setForm] = useState({
    name: user?.name || '',
    phone: user?.phone || '',
    email: user?.email || '',
    specialization: 'General Physician',
    qualifications: '',
    experienceYears: '0',
    nmcRegistrationNumber: '',
    stateMedicalCouncil: '',
    clinicName: '',
    clinicAddress: '',
    city: '',
    state: '',
    pincode: '',
    consultationFee: '500',
    consultationMode: 'Both' as 'In-Person' | 'Video' | 'Both',
    languages: 'English',
    about: ''
  });

  const [credentials, setCredentials] = useState<CredentialDocumentItem[]>([]);
  const [docType, setDocType] = useState(CREDENTIAL_TYPE_OPTIONS[0]);
  const [docNumberInput, setDocNumberInput] = useState('');

  const [availabilitySchedule, setAvailabilitySchedule] = useState<AvailabilitySchedule>(() =>
    createDefaultAvailabilitySchedule()
  );
  const [blockedDates, setBlockedDates] = useState<BlockedDateItem[]>([]);

  useEffect(() => {
    const loadExisting = async () => {
      setIsLoading(true);
      const res = await getOwnDoctorProfileApi();
      if (res.success && res.profile) {
        const p = res.profile;
        const cTypes: string[] = Array.isArray(p.consultationTypes)
          ? p.consultationTypes
          : ['In-Person', 'Video'];
        const mode: 'In-Person' | 'Video' | 'Both' =
          cTypes.includes('In-Person') && cTypes.includes('Video')
            ? 'Both'
            : cTypes.includes('Video')
              ? 'Video'
              : 'In-Person';

        const vStat = p.doctorVerification?.status || p.verificationStatus || 'PENDING';
        setVerificationStatus(vStat);
        setAlreadySubmitted(
          Boolean(
            p.onboarded &&
              (p.doctorVerification?.submittedForVerification ||
                p.onboardingStep === 'SUBMITTED' ||
                p.onboardingStep === 'COMPLETED' ||
                vStat === 'APPROVED')
          )
        );

        setForm({
          name: p.name || user?.name || '',
          phone: p.phone || user?.phone || '',
          email: p.email || user?.email || '',
          specialization: p.specialization || 'General Physician',
          qualifications: p.qualifications || '',
          experienceYears: String(p.experienceYears ?? 0),
          nmcRegistrationNumber: p.nmcRegistrationNumber || '',
          stateMedicalCouncil: p.stateMedicalCouncil || '',
          clinicName: p.clinicName || '',
          clinicAddress: p.clinicAddress || '',
          city: p.city || '',
          state: p.state || '',
          pincode: p.pincode || '',
          consultationFee: String(p.consultationFee ?? 500),
          consultationMode: mode,
          languages: Array.isArray(p.languages) && p.languages.length > 0 ? p.languages.join(', ') : 'English',
          about: p.about || ''
        });

        const docs = Array.isArray(p.verificationDocuments)
          ? p.verificationDocuments
          : Array.isArray(p.doctorVerification?.verificationDocuments)
            ? p.doctorVerification.verificationDocuments
            : [];
        setCredentials(docs);

        const hydrated = hydrateScheduleFromProfile(p);
        setAvailabilitySchedule(hydrated);
        const reasons = hydrated.blockedDateReasons || {};
        setBlockedDates(
          Array.isArray(p.blockedDates)
            ? p.blockedDates.map((dt: string) => ({ date: dt, reason: reasons[dt] || '' }))
            : []
        );

        if (p.onboardingStep === 'AVAILABILITY' && p.qualifications && p.nmcRegistrationNumber) {
          setStep(2);
        }
      }
      setIsLoading(false);
    };

    loadExisting();
  }, [user?.email, user?.name, user?.phone]);

  const handlePhotoSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = '';
    setErrorMsg('');
    setIsUploadingPhoto(true);
    const res = await uploadProfilePhoto(file);
    setIsUploadingPhoto(false);
    if (res.success) {
      setToastMsg('Profile photo uploaded.');
    } else {
      setErrorMsg(res.error || 'Failed to upload profile photo.');
    }
  };

  const handlePhotoRemove = async () => {
    setIsUploadingPhoto(true);
    await removeProfilePhoto();
    setIsUploadingPhoto(false);
    setToastMsg('Profile photo removed.');
  };

  const handleCredentialUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = '';
    setErrorMsg('');

    const allowedTypes = ['image/jpeg', 'image/png', 'image/webp', 'image/jpg', 'application/pdf'];
    if (!allowedTypes.includes(file.type.toLowerCase())) {
      setErrorMsg('Medical credential files must be JPG, PNG, WEBP, or PDF.');
      return;
    }
    if (file.size > 4 * 1024 * 1024) {
      setErrorMsg('Credential file size must be 4 MB or less.');
      return;
    }
    if (credentials.length >= 10) {
      setErrorMsg('You can attach up to 10 medical credential documents.');
      return;
    }

    const dataUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ''));
      reader.onerror = () => reject(new Error('Could not read file'));
      reader.readAsDataURL(file);
    }).catch(() => '');

    if (!dataUrl) {
      setErrorMsg('Unable to read credential file. Please try another file.');
      return;
    }

    setCredentials((prev) => [
      ...prev,
      {
        id: `cred_${Date.now()}`,
        name: file.name,
        type: docType,
        mimeType: file.type,
        sizeBytes: file.size,
        documentNumber: docNumberInput.trim(),
        dataUrl,
        uploadedAt: new Date().toISOString()
      }
    ]);
    setDocNumberInput('');
    setToastMsg(`Attached "${file.name}".`);
  };

  const handleRemoveCredential = (id: string) => {
    setCredentials((prev) => prev.filter((item) => item.id !== id));
  };

  const buildProfilePayload = (onboardingStepValue: 'PROFILE' | 'AVAILABILITY') => {
    const consultationTypes: ('In-Person' | 'Video')[] =
      form.consultationMode === 'Both' ? ['In-Person', 'Video'] : [form.consultationMode];
    const blockedDateReasons: Record<string, string> = {};
    blockedDates.forEach((b) => {
      if (b.reason) blockedDateReasons[b.date] = b.reason;
    });

    return {
      name: form.name.trim(),
      phone: form.phone.trim(),
      specialization: form.specialization,
      qualifications: form.qualifications.trim(),
      experienceYears: Number(form.experienceYears) || 0,
      nmcRegistrationNumber: form.nmcRegistrationNumber.trim(),
      stateMedicalCouncil: form.stateMedicalCouncil.trim() || 'State Medical Council',
      clinicName: form.clinicName.trim(),
      clinicAddress: form.clinicAddress.trim(),
      city: form.city.trim(),
      state: form.state.trim(),
      pincode: form.pincode.trim(),
      consultationFee: Number(form.consultationFee) || 0,
      consultationTypes,
      languages: form.languages
        .split(',')
        .map((l) => l.trim())
        .filter(Boolean),
      about: form.about.trim(),
      verificationDocuments: credentials,
      availabilitySchedule,
      blockedDates: blockedDates.map((b) => b.date),
      blockedDateReasons,
      slotDurationMinutes: availabilitySchedule.slotDurationMinutes,
      onboardingStep: onboardingStepValue
    };
  };

  const validateProfileStep = (): string | null => {
    if (!form.name.trim() || form.name.trim().length < 3) {
      return 'Please enter your full practitioner name (at least 3 characters).';
    }
    if (!form.phone.trim()) {
      return 'Please enter your mobile contact number.';
    }
    if (!form.qualifications.trim() || form.qualifications.trim().length < 2) {
      return 'Please enter your medical qualification (e.g., MBBS, MD).';
    }
    if (!form.specialization.trim()) {
      return 'Please select your specialization.';
    }
    if (!form.nmcRegistrationNumber.trim()) {
      return 'Please enter your NMC / State Medical Council registration number.';
    }
    if (!form.clinicName.trim() || !form.clinicAddress.trim()) {
      return 'Please enter your clinic/hospital name and address.';
    }
    if (Number(form.experienceYears) < 0 || isNaN(Number(form.experienceYears))) {
      return 'Experience years must be 0 or greater.';
    }
    if (Number(form.consultationFee) < 0 || isNaN(Number(form.consultationFee))) {
      return 'Consultation fee must be 0 or greater.';
    }
    return null;
  };

  const handleSaveProfileStep = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    const err = validateProfileStep();
    if (err) {
      setErrorMsg(err);
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }

    setIsSaving(true);
    const res = await updateOwnDoctorProfileApi(buildProfilePayload('AVAILABILITY'));
    setIsSaving(false);

    if (res.success) {
      await refreshUser();
      setToastMsg('Doctor profile saved. Next: configure your Clinic Availability Schedule.');
      setStep(2);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } else {
      setErrorMsg(res.error || 'Could not save your doctor profile.');
    }
  };

  const handleSaveAvailabilityStep = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    const schedErr = validateAvailabilityScheduleClient(availabilitySchedule);
    if (schedErr) {
      setErrorMsg(schedErr);
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }

    setIsSaving(true);
    const res = await updateOwnDoctorProfileApi(buildProfilePayload('AVAILABILITY'));
    setIsSaving(false);

    if (res.success) {
      await refreshUser();
      setToastMsg('Clinic Availability Schedule saved. Review and submit for verification.');
      setStep(3);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } else {
      setErrorMsg(res.error || 'Could not save your availability schedule.');
    }
  };

  const handleSubmitForVerification = async () => {
    setErrorMsg('');
    const profileErr = validateProfileStep();
    if (profileErr) {
      setErrorMsg(profileErr);
      setStep(1);
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    const schedErr = validateAvailabilityScheduleClient(availabilitySchedule);
    if (schedErr) {
      setErrorMsg(schedErr);
      setStep(2);
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }

    setIsSaving(true);
    const payload = buildProfilePayload('AVAILABILITY');
    const res = await submitRoleVerification(payload);
    setIsSaving(false);

    if (res.success) {
      await refreshUser();
      await refreshDoctors();
      setToastMsg('Profile & schedule submitted! Status is now Pending Verification.');
      navigate('/doctor/dashboard', { replace: true });
    } else {
      setErrorMsg(res.error || 'Failed to submit verification application.');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const firstWorkingDay = availabilitySchedule.workingDays[0] || 'Mon';
  const previewCount = generateDailyRawSlots(
    availabilitySchedule.useCustomWeekdaySchedules
      ? availabilitySchedule.daySchedules[firstWorkingDay]
      : {
          enabled: true,
          openingTime: availabilitySchedule.openingTime,
          closingTime: availabilitySchedule.closingTime,
          breaks: availabilitySchedule.breaks
        },
    availabilitySchedule.slotDurationMinutes
  ).length;

  if (isLoading) {
    return (
      <Card style={{ padding: '48px', textAlign: 'center', borderRadius: '20px' }}>
        <RefreshCw size={26} className="animate-spin" style={{ color: 'var(--primary)', margin: '0 auto 10px auto' }} />
        <p style={{ margin: 0, color: 'var(--text-muted)' }}>Loading Doctor Onboarding...</p>
      </Card>
    );
  }

  return (
    <div style={{ width: '100%', maxWidth: '980px', margin: '0 auto', display: 'flex', flexDirection: 'column', gap: '20px' }} className="animate-fade-in">
      {/* ONBOARDING HERO & STEP PROGRESS */}
      <div
        className="saas-card gold-hairline-top"
        style={{
          padding: '24px 26px',
          borderRadius: '20px',
          display: 'flex',
          flexDirection: 'column',
          gap: '18px'
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '12px' }}>
          <div>
            <span
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                fontSize: '0.72rem',
                fontWeight: 800,
                padding: '4px 10px',
                borderRadius: '9999px',
                backgroundColor: 'var(--primary-light)',
                color: 'var(--primary-dark)',
                border: '1px solid rgba(5, 150, 105, 0.25)',
                marginBottom: '8px'
              }}
            >
              <ShieldCheck size={13} /> Doctor Verification Onboarding
            </span>
            <h1 style={{ fontSize: '1.5rem', fontWeight: 800, margin: 0, color: 'var(--text-main)' }}>
              {step === 1
                ? 'Complete Doctor Profile'
                : step === 2
                  ? 'Configure Clinic Availability Schedule'
                  : 'Review & Submit for Verification'}
            </h1>
            <p style={{ margin: '4px 0 0 0', fontSize: '0.86rem', color: 'var(--text-muted)' }}>
              Complete your clinical credentials and consultation schedule so our verification team can review and activate your practice.
            </p>
          </div>

          {alreadySubmitted && (
            <Button variant="outline" onClick={() => navigate('/doctor/dashboard')} style={{ borderRadius: '10px' }}>
              <ArrowLeft size={15} /> Back to Doctor Dashboard
            </Button>
          )}
        </div>

        {/* STEPPER INDICATOR */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '10px' }} className="grid-2-mobile">
          {[
            { num: '1', label: 'Account & Email', status: 'done' as const },
            {
              num: '2',
              label: 'Complete Profile',
              status: step === 1 ? ('active' as const) : ('done' as const),
              onClick: () => setStep(1)
            },
            {
              num: '3',
              label: 'Clinic Availability',
              status: step === 2 ? ('active' as const) : step > 2 ? ('done' as const) : ('pending' as const),
              onClick: () => {
                if (!validateProfileStep()) setStep(2);
              }
            },
            {
              num: '4',
              label: 'Submit for Review',
              status: step === 3 ? ('active' as const) : ('pending' as const),
              onClick: () => {
                if (!validateProfileStep() && !validateAvailabilityScheduleClient(availabilitySchedule)) setStep(3);
              }
            }
          ].map((item) => {
            const isActive = item.status === 'active';
            const isDone = item.status === 'done';
            return (
              <button
                key={item.num}
                type="button"
                onClick={item.onClick}
                disabled={!item.onClick}
                style={{
                  textAlign: 'left',
                  padding: '10px 12px',
                  borderRadius: '12px',
                  border: isActive
                    ? '1.5px solid var(--primary)'
                    : isDone
                      ? '1px solid rgba(5, 150, 105, 0.35)'
                      : '1px solid var(--border)',
                  backgroundColor: isActive
                    ? 'var(--primary)'
                    : isDone
                      ? 'var(--primary-light)'
                      : 'var(--surface-raised)',
                  color: isActive ? 'white' : isDone ? 'var(--primary-dark)' : 'var(--text-muted)',
                  cursor: item.onClick ? 'pointer' : 'default',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '8px',
                  fontSize: '0.8rem',
                  fontWeight: 750
                }}
              >
                <span
                  style={{
                    width: '22px',
                    height: '22px',
                    borderRadius: '9999px',
                    backgroundColor: isActive ? 'rgba(255,255,255,0.22)' : isDone ? 'var(--primary)' : 'var(--surface)',
                    color: isActive || isDone ? 'white' : 'var(--text-muted)',
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontSize: '0.72rem',
                    fontWeight: 800,
                    flexShrink: 0
                  }}
                >
                  {isDone ? <Check size={13} /> : item.num}
                </span>
                <span style={{ lineHeight: 1.25 }}>{item.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {alreadySubmitted && (
        <div
          style={{
            backgroundColor: verificationStatus === 'APPROVED' ? '#ecfdf5' : '#fffbeb',
            border: `1px solid ${verificationStatus === 'APPROVED' ? '#a7f3d0' : '#fde68a'}`,
            borderRadius: '14px',
            padding: '12px 16px',
            color: verificationStatus === 'APPROVED' ? '#065f46' : '#92400e',
            fontSize: '0.84rem',
            fontWeight: 650
          }}
        >
          Current verification status: <strong>{verificationStatus}</strong>. Updates saved here will preserve all existing confirmed appointments.
        </div>
      )}

      {errorMsg && (
        <div
          style={{
            backgroundColor: 'var(--error-light)',
            border: '1px solid rgba(239, 68, 68, 0.35)',
            borderRadius: '14px',
            padding: '12px 16px',
            color: 'var(--error)',
            fontSize: '0.86rem',
            fontWeight: 650,
            display: 'flex',
            alignItems: 'center',
            gap: '8px'
          }}
        >
          <AlertTriangle size={17} style={{ flexShrink: 0 }} />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* STEP 1: COMPLETE DOCTOR PROFILE */}
      {step === 1 && (
        <form onSubmit={handleSaveProfileStep} style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
          {/* PERSONAL INFORMATION & PHOTO */}
          <Card
            style={{ borderRadius: '20px' }}
            title={
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <Stethoscope size={19} style={{ color: 'var(--primary)' }} />
                <span>Personal Information & Profile Photo</span>
              </div>
            }
          >
            <div style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '16px', flexWrap: 'wrap' }}>
                <div
                  style={{
                    width: '74px',
                    height: '74px',
                    borderRadius: '18px',
                    overflow: 'hidden',
                    border: '2px solid var(--border)',
                    backgroundColor: 'var(--primary-light)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontSize: '1.5rem',
                    fontWeight: 900,
                    color: 'var(--primary)'
                  }}
                >
                  {user?.avatarUrl ? (
                    <img src={user.avatarUrl} alt={form.name} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                  ) : (
                    <span>{form.name ? form.name.replace(/^Dr\.?\s*/i, '').charAt(0).toUpperCase() : 'D'}</span>
                  )}
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                  <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
                    <input
                      ref={photoInputRef}
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      onChange={handlePhotoSelect}
                      style={{ display: 'none' }}
                    />
                    <Button
                      type="button"
                      variant="outline"
                      isLoading={isUploadingPhoto}
                      onClick={() => photoInputRef.current?.click()}
                      style={{ borderRadius: '10px' }}
                    >
                      <Camera size={15} />
                      {user?.avatarUrl ? 'Change Profile Photo' : 'Upload Profile Photo'}
                    </Button>
                    {user?.avatarUrl && (
                      <Button type="button" variant="danger" onClick={handlePhotoRemove} style={{ borderRadius: '10px' }}>
                        <Trash2 size={15} /> Remove
                      </Button>
                    )}
                  </div>
                  <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                    Recommended: clear practitioner headshot (JPG, PNG, WEBP, up to 5 MB).
                  </span>
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '14px' }} className="grid-2-mobile">
                <Input
                  label="Full Name *"
                  placeholder="Dr. Ananya Sharma"
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  required
                />
                <Input
                  label="Mobile Number *"
                  placeholder="+91 98765 43210"
                  value={form.phone}
                  onChange={(e) => setForm({ ...form, phone: e.target.value })}
                  required
                />
                <Input
                  label="Verified Email Address"
                  value={form.email}
                  disabled
                  helperText="Verified via Email OTP"
                />
                <Input
                  label="Languages Spoken"
                  placeholder="English, Hindi"
                  value={form.languages}
                  onChange={(e) => setForm({ ...form, languages: e.target.value })}
                />
              </div>

              <div>
                <label style={{ fontSize: '0.84rem', fontWeight: 650, color: 'var(--text-main)', display: 'block', marginBottom: '6px' }}>
                  Professional Bio / Clinical Summary
                </label>
                <textarea
                  rows={3}
                  value={form.about}
                  onChange={(e) => setForm({ ...form, about: e.target.value })}
                  placeholder="Briefly share your clinical training, areas of expertise, and patient care approach..."
                  style={{
                    width: '100%',
                    padding: '10px 12px',
                    borderRadius: '10px',
                    border: '1px solid var(--border)',
                    backgroundColor: 'var(--surface)',
                    color: 'var(--text-main)',
                    fontFamily: 'inherit',
                    fontSize: '0.88rem',
                    boxSizing: 'border-box'
                  }}
                />
              </div>
            </div>
          </Card>

          {/* MEDICAL QUALIFICATION, REGISTRATION & CLINIC */}
          <Card
            style={{ borderRadius: '20px' }}
            title={
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <Building2 size={19} style={{ color: 'var(--primary)' }} />
                <span>Qualifications, Registration, Clinic & Fees</span>
              </div>
            }
          >
            <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '14px' }} className="grid-2-mobile">
                <Input
                  label="Medical Qualification *"
                  placeholder="e.g., MBBS, MD (General Medicine)"
                  value={form.qualifications}
                  onChange={(e) => setForm({ ...form, qualifications: e.target.value })}
                  required
                />
                <Select
                  label="Specialization *"
                  options={SPECIALTY_OPTIONS}
                  value={form.specialization}
                  onChange={(val) => setForm({ ...form, specialization: val })}
                />
                <Input
                  label="NMC / Registration Number *"
                  placeholder="e.g., NMC-123456"
                  value={form.nmcRegistrationNumber}
                  onChange={(e) => setForm({ ...form, nmcRegistrationNumber: e.target.value })}
                  required
                />
                <Input
                  label="State Medical Council *"
                  placeholder="e.g., Maharashtra Medical Council"
                  value={form.stateMedicalCouncil}
                  onChange={(e) => setForm({ ...form, stateMedicalCouncil: e.target.value })}
                  required
                />
                <Input
                  label="Experience (Years) *"
                  type="number"
                  min={0}
                  max={70}
                  value={form.experienceYears}
                  onChange={(e) => setForm({ ...form, experienceYears: e.target.value })}
                  required
                />
                <Input
                  label="Consultation Fee (₹) *"
                  type="number"
                  min={0}
                  value={form.consultationFee}
                  onChange={(e) => setForm({ ...form, consultationFee: e.target.value })}
                  required
                />
              </div>

              <div>
                <label style={{ fontSize: '0.84rem', fontWeight: 650, color: 'var(--text-main)', display: 'block', marginBottom: '8px' }}>
                  Consultation Mode *
                </label>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '10px' }} className="grid-2-mobile">
                  {(['In-Person', 'Video', 'Both'] as const).map((mode) => (
                    <button
                      key={mode}
                      type="button"
                      onClick={() => setForm({ ...form, consultationMode: mode })}
                      style={{
                        padding: '11px 12px',
                        borderRadius: '10px',
                        border: form.consultationMode === mode ? '1.5px solid var(--primary)' : '1px solid var(--border)',
                        backgroundColor: form.consultationMode === mode ? 'var(--primary-light)' : 'var(--surface)',
                        color: form.consultationMode === mode ? 'var(--primary-dark)' : 'var(--text-main)',
                        fontWeight: 700,
                        fontSize: '0.84rem',
                        cursor: 'pointer'
                      }}
                    >
                      {mode === 'Both' ? 'Both In-Person & Video' : mode}
                    </button>
                  ))}
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '14px' }} className="grid-2-mobile">
                <Input
                  label="Clinic / Hospital Name *"
                  placeholder="e.g., City Care Clinic"
                  value={form.clinicName}
                  onChange={(e) => setForm({ ...form, clinicName: e.target.value })}
                  required
                />
                <Input
                  label="Clinic Address *"
                  icon={<MapPin size={15} />}
                  placeholder="Street, Area, Landmark"
                  value={form.clinicAddress}
                  onChange={(e) => setForm({ ...form, clinicAddress: e.target.value })}
                  required
                />
                <Input
                  label="City"
                  placeholder="e.g., Bengaluru"
                  value={form.city}
                  onChange={(e) => setForm({ ...form, city: e.target.value })}
                />
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                  <Input
                    label="State"
                    placeholder="e.g., Karnataka"
                    value={form.state}
                    onChange={(e) => setForm({ ...form, state: e.target.value })}
                  />
                  <Input
                    label="Pincode"
                    placeholder="560001"
                    value={form.pincode}
                    onChange={(e) => setForm({ ...form, pincode: e.target.value })}
                  />
                </div>
              </div>
            </div>
          </Card>

          {/* MEDICAL CREDENTIALS DOCUMENTS */}
          <Card
            style={{ borderRadius: '20px' }}
            title={
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <FileCheck2 size={19} style={{ color: 'var(--primary)' }} />
                <span>Medical Credentials & Supporting Documents</span>
              </div>
            }
          >
            <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
              <p style={{ margin: 0, fontSize: '0.82rem', color: 'var(--text-muted)' }}>
                Upload your Medical Council registration certificate, degree, or clinic authorization document for admin review (JPG, PNG, WEBP, PDF up to 4 MB each).
              </p>

              <div style={{ display: 'grid', gridTemplateColumns: 'minmax(180px, 1.3fr) minmax(140px, 1fr) auto', gap: '10px', alignItems: 'end' }} className="grid-2-mobile">
                <Select
                  label="Document Type"
                  options={CREDENTIAL_TYPE_OPTIONS}
                  value={docType}
                  onChange={(val) => setDocType(val)}
                />
                <Input
                  label="Certificate / Ref No. (Optional)"
                  placeholder="e.g., REG-2021-889"
                  value={docNumberInput}
                  onChange={(e) => setDocNumberInput(e.target.value)}
                />
                <div>
                  <input
                    ref={credentialInputRef}
                    type="file"
                    accept="image/jpeg,image/png,image/webp,application/pdf"
                    onChange={handleCredentialUpload}
                    style={{ display: 'none' }}
                  />
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => credentialInputRef.current?.click()}
                    style={{ height: '42px', borderRadius: '10px', whiteSpace: 'nowrap' }}
                  >
                    <Upload size={15} /> Attach Document
                  </Button>
                </div>
              </div>

              {credentials.length === 0 ? (
                <div style={{ padding: '12px 14px', borderRadius: '10px', backgroundColor: 'var(--surface-raised)', border: '1px dashed var(--border)', fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                  No supporting documents attached yet. Attaching your registration certificate helps speed up verification.
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  {credentials.map((doc) => (
                    <div
                      key={doc.id}
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        gap: '10px',
                        padding: '10px 12px',
                        borderRadius: '10px',
                        backgroundColor: 'var(--primary-light)',
                        border: '1px solid rgba(5, 150, 105, 0.25)',
                        flexWrap: 'wrap'
                      }}
                    >
                      <div style={{ fontSize: '0.82rem' }}>
                        <strong style={{ color: 'var(--primary-dark)' }}>{doc.type}</strong>
                        <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>
                          {doc.name}
                          {doc.documentNumber ? ` • Ref: ${doc.documentNumber}` : ''}
                        </div>
                      </div>
                      <Button
                        type="button"
                        variant="danger"
                        onClick={() => handleRemoveCredential(doc.id)}
                        style={{ padding: '6px 10px', fontSize: '0.76rem', borderRadius: '8px' }}
                      >
                        <Trash2 size={13} /> Remove
                      </Button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </Card>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '12px' }}>
            <Button type="submit" isLoading={isSaving} style={{ borderRadius: '12px', padding: '12px 26px', fontWeight: 800 }}>
              Save & Continue to Clinic Availability
              <ArrowRight size={16} />
            </Button>
          </div>
        </form>
      )}

      {/* STEP 2: CLINIC AVAILABILITY SCHEDULE */}
      {step === 2 && (
        <form onSubmit={handleSaveAvailabilityStep} style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
          <Card
            style={{ borderRadius: '20px' }}
            title={
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <Clock size={19} style={{ color: 'var(--primary)' }} />
                <span>Clinic Availability Schedule (Automatic Slots)</span>
              </div>
            }
          >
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

          <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '12px' }}>
            <Button type="button" variant="outline" onClick={() => setStep(1)} style={{ borderRadius: '12px' }}>
              <ArrowLeft size={16} /> Back to Doctor Profile
            </Button>
            <Button type="submit" isLoading={isSaving} style={{ borderRadius: '12px', padding: '12px 26px', fontWeight: 800 }}>
              Save & Continue to Verification
              <ArrowRight size={16} />
            </Button>
          </div>
        </form>
      )}

      {/* STEP 3: REVIEW & SUBMIT FOR VERIFICATION */}
      {step === 3 && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
          <Card
            style={{ borderRadius: '20px' }}
            title={
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <CheckCircle2 size={19} style={{ color: 'var(--primary)' }} />
                <span>Review Your Doctor Profile & Clinic Schedule</span>
              </div>
            }
          >
            <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: '1fr 1fr',
                  gap: '12px',
                  padding: '16px',
                  borderRadius: '14px',
                  backgroundColor: 'var(--surface-raised)',
                  border: '1px solid var(--border)',
                  fontSize: '0.85rem'
                }}
                className="grid-2-mobile"
              >
                <div><span style={{ color: 'var(--text-muted)' }}>Practitioner Name</span><br /><strong>{form.name}</strong></div>
                <div><span style={{ color: 'var(--text-muted)' }}>Mobile & Email</span><br /><strong>{form.phone} • {form.email}</strong></div>
                <div><span style={{ color: 'var(--text-muted)' }}>Qualification</span><br /><strong>{form.qualifications}</strong></div>
                <div><span style={{ color: 'var(--text-muted)' }}>Specialization</span><br /><strong>{form.specialization} ({form.experienceYears} yrs exp)</strong></div>
                <div><span style={{ color: 'var(--text-muted)' }}>NMC / State Council</span><br /><strong>{form.nmcRegistrationNumber} ({form.stateMedicalCouncil || 'State Medical Council'})</strong></div>
                <div><span style={{ color: 'var(--text-muted)' }}>Consultation Fee & Mode</span><br /><strong>₹{form.consultationFee} • {form.consultationMode === 'Both' ? 'In-Person & Video' : form.consultationMode}</strong></div>
                <div style={{ gridColumn: '1 / -1' }}>
                  <span style={{ color: 'var(--text-muted)' }}>Clinic Address</span><br />
                  <strong>{[form.clinicName, form.clinicAddress, form.city, form.state, form.pincode].filter(Boolean).join(', ')}</strong>
                </div>
                <div style={{ gridColumn: '1 / -1' }}>
                  <span style={{ color: 'var(--text-muted)' }}>Attached Medical Credentials</span><br />
                  <strong>{credentials.length > 0 ? credentials.map((d) => `${d.type} (${d.name})`).join(', ') : 'Registration number entered (0 uploaded files)'}</strong>
                </div>
              </div>

              <div
                style={{
                  padding: '16px',
                  borderRadius: '14px',
                  backgroundColor: 'var(--primary-light)',
                  border: '1px solid rgba(5, 150, 105, 0.25)',
                  fontSize: '0.85rem'
                }}
              >
                <strong style={{ color: 'var(--primary-dark)', display: 'block', marginBottom: '6px' }}>
                  Clinic Availability Schedule ({availabilitySchedule.slotDurationMinutes}-Min Auto Slots • Asia/Kolkata)
                </strong>
                <div style={{ color: 'var(--primary-dark)', lineHeight: 1.55 }}>
                  <div>
                    <strong>Working Days:</strong> {availabilitySchedule.workingDays.join(', ')}
                    {' • '}
                    <strong>Weekly Off:</strong> {availabilitySchedule.weeklyOffDays.length > 0 ? availabilitySchedule.weeklyOffDays.join(', ') : 'None'}
                  </div>
                  <div>
                    <strong>Hours:</strong>{' '}
                    {availabilitySchedule.useCustomWeekdaySchedules
                      ? ALL_WEEKDAYS.filter((d) => availabilitySchedule.workingDays.includes(d))
                          .map((d) => {
                            const cfg = availabilitySchedule.daySchedules[d];
                            return `${d} ${format12HourLabel(cfg.openingTime)}–${format12HourLabel(cfg.closingTime)}`;
                          })
                          .join(' | ')
                      : `${format12HourLabel(availabilitySchedule.openingTime)} – ${format12HourLabel(availabilitySchedule.closingTime)} (${previewCount} automatic slots/day)`}
                  </div>
                </div>
              </div>

              <div
                style={{
                  padding: '12px 14px',
                  borderRadius: '12px',
                  backgroundColor: '#fffbeb',
                  border: '1px solid #fde68a',
                  color: '#92400e',
                  fontSize: '0.82rem'
                }}
              >
                <strong>Verification Notice:</strong> Submitting sends your profile and credentials to JIVEXA Admin review with status <strong>Pending Verification</strong>. Your public profile and automatic slots become bookable by patients immediately upon Admin approval.
              </div>
            </div>
          </Card>

          <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '12px' }}>
            <Button type="button" variant="outline" onClick={() => setStep(2)} style={{ borderRadius: '12px' }}>
              <ArrowLeft size={16} /> Back to Availability Schedule
            </Button>
            <Button
              type="button"
              isLoading={isSaving}
              onClick={handleSubmitForVerification}
              style={{ borderRadius: '12px', padding: '12px 28px', fontWeight: 800 }}
            >
              <ShieldCheck size={17} />
              Submit for Verification
            </Button>
          </div>
        </div>
      )}

      {toastMsg && <Toast message={toastMsg} onClose={() => setToastMsg('')} />}
    </div>
  );
};
