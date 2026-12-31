import React, { useState, useEffect } from 'react';
import { useNavigate, Link, useLocation } from 'react-router-dom';
import { useAuth, UserRole } from '../../context/AuthContext';
import { Card } from '../../components/ui/Card';
import { Input } from '../../components/ui/Input';
import { Select } from '../../components/ui/Select';
import { Button } from '../../components/ui/Button';
import { Modal } from '../../components/ui/Modal';
import { OtpVerificationPanel } from '../../components/auth/OtpVerificationPanel';
import { BrandLogo } from '../../components/common/BrandLogo';
import { RoleIllustrationGraphic } from '../../components/common/RoleIllustrations';
import { AvailabilityScheduleEditor } from '../../components/doctor/AvailabilityScheduleEditor';
import {
  AvailabilitySchedule,
  createDefaultAvailabilitySchedule,
  validateAvailabilityScheduleClient
} from '../../utils/scheduleUtils';
import {
  Check, Lock, Mail, User, Stethoscope, Pill, Siren,
  CheckCircle2, AlertTriangle, Award, Building2, Phone, FileCheck
} from 'lucide-react';

// --- ROLE HIGHLIGHTS CONFIGURATION ---
const roleHighlights: Record<UserRole, {
  badge: string;
  title: string;
  desc: string;
  gradient: string;
  features: string[];
}> = {
  PATIENT: {
    badge: 'HEALTH VAULT',
    title: 'Your Complete Health Records & Digital Care.',
    desc: 'Easily manage your health records, lab reports, verified doctor appointments, and Digital Health ID in one secure place.',
    gradient: 'linear-gradient(155deg, #064e3b 0%, #065f46 52%, #0f766e 100%)',
    features: ['Instant Lab Report Analysis', 'Verified Doctor Booking', 'Secure Health ID Access']
  },
  DOCTOR: {
    badge: 'DOCTOR PORTAL',
    title: 'Streamlined Practice & Patient Appointment Management.',
    desc: 'Register your medical practice, manage consultation schedules, accept or review appointments, and view consented patient reports.',
    gradient: 'linear-gradient(155deg, #064e3b 0%, #047857 52%, #0d9488 100%)',
    features: ['Credential Verification Workflow', 'Appointment & Slot Management', 'Consent-Based Report Access']
  },
  AMBULANCE_PARTNER: {
    badge: 'COMING SOON (V4)',
    title: 'Emergency Dispatch Fleet.',
    desc: 'Ambulance partner onboarding is coming soon.',
    gradient: 'linear-gradient(155deg, #7f1d1d 0%, #991b1b 100%)',
    features: ['Coming Soon (V4)']
  },
  PHARMACY: {
    badge: 'COMING SOON (V3)',
    title: 'Pharmacy Hub.',
    desc: 'Pharmacy onboarding is coming soon.',
    gradient: 'linear-gradient(155deg, #78350f 0%, #92400e 100%)',
    features: ['Coming Soon (V3)']
  },
  ADMIN: {
    badge: 'ADMIN PORTAL',
    title: 'Administrative Security & System Control.',
    desc: 'Platform analytics, practitioner verification, and security compliance.',
    gradient: 'linear-gradient(155deg, #0f172a 0%, #064e3b 100%)',
    features: ['System Verification', 'Practitioner Licensing', 'Platform Controls']
  }
};

// --- LEFT HERO ILLUSTRATION PANEL ---
const AuthHeroPanel: React.FC<{ activeRole: UserRole }> = ({ activeRole }) => {
  const graphic = roleHighlights[activeRole] || roleHighlights.PATIENT;

  return (
    <div
      style={{
        flex: '1.05',
        background: graphic.gradient,
        borderRadius: '28px',
        padding: '36px 32px',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'flex-start',
        gap: '24px',
        color: 'white',
        position: 'relative',
        overflow: 'hidden',
        boxShadow: '0 24px 48px -12px rgba(2, 132, 199, 0.35)',
        height: '100%',
        transition: 'background 0.4s cubic-bezier(0.16, 1, 0.3, 1)',
        boxSizing: 'border-box'
      }}
      className="sr-mobile-hide"
    >
      <div
        style={{
          position: 'absolute',
          top: '-10%',
          right: '-10%',
          width: '360px',
          height: '360px',
          borderRadius: '50%',
          background: 'radial-gradient(circle, rgba(255, 255, 255, 0.2) 0%, transparent 70%)',
          filter: 'blur(45px)',
          pointerEvents: 'none'
        }}
      />

      <div
        style={{
          position: 'relative',
          zIndex: 10,
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: '12px',
          width: '100%',
          boxSizing: 'border-box'
        }}
      >
        <div style={{ flexShrink: 0 }}>
          <BrandLogo size="sm" variant="light" />
        </div>
        <span
          style={{
            fontSize: '0.68rem',
            fontWeight: 800,
            letterSpacing: '0.06em',
            textTransform: 'uppercase',
            backgroundColor: 'rgba(255, 255, 255, 0.18)',
            color: '#ffffff',
            padding: '6px 14px',
            borderRadius: '16px',
            backdropFilter: 'blur(8px)',
            WebkitBackdropFilter: 'blur(8px)',
            border: '1px solid rgba(255, 255, 255, 0.25)',
            whiteSpace: 'nowrap',
            flexShrink: 0
          }}
        >
          {graphic.badge}
        </span>
      </div>

      <div style={{ position: 'relative', zIndex: 10, margin: '12px 0 8px 0', display: 'flex', justifyContent: 'center', alignItems: 'center', width: '100%' }}>
        <RoleIllustrationGraphic role={activeRole} />
      </div>

      <div style={{ position: 'relative', zIndex: 10, display: 'flex', flexDirection: 'column', gap: '10px' }}>
        <h2 style={{ fontSize: '1.55rem', fontWeight: 900, color: 'white', lineHeight: '1.25', letterSpacing: '-0.02em' }}>
          {graphic.title}
        </h2>
        <p style={{ fontSize: '0.88rem', color: '#e2e8f0', lineHeight: '1.55' }}>
          {graphic.desc}
        </p>
        <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', marginTop: '4px' }}>
          {graphic.features.map((feat) => (
            <span
              key={feat}
              style={{
                fontSize: '0.74rem',
                fontWeight: 700,
                backgroundColor: 'rgba(255, 255, 255, 0.14)',
                color: '#ffffff',
                padding: '4px 10px',
                borderRadius: '8px',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '4px'
              }}
            >
              <Check size={12} style={{ color: '#fde68a' }} />
              {feat}
            </span>
          ))}
        </div>
      </div>
    </div>
  );
};

// --- SELECTABLE ACCOUNT CATEGORY CARDS (FOR REGISTRATION PAGE) ---
const RoleSelectorCards: React.FC<{ activeRole: UserRole; onSelectRole: (role: UserRole) => void }> = ({
  activeRole,
  onSelectRole
}) => {
  const [notice, setNotice] = useState<string | null>(null);

  const roles = [
    {
      id: 'PATIENT' as UserRole,
      title: 'Patient',
      desc: 'Personal Health & Doctor Booking',
      icon: <User size={18} style={{ color: activeRole === 'PATIENT' ? 'var(--primary)' : 'var(--text-muted)' }} />,
      color: 'var(--primary)',
      active: true,
      soonLabel: ''
    },
    {
      id: 'DOCTOR' as UserRole,
      title: 'Doctor',
      desc: 'Clinical Practice & Appointments',
      icon: <Stethoscope size={18} style={{ color: activeRole === 'DOCTOR' ? 'var(--secondary)' : 'var(--text-muted)' }} />,
      color: 'var(--secondary)',
      active: true,
      soonLabel: ''
    },
    {
      id: 'PHARMACY' as UserRole,
      title: 'Pharmacy',
      desc: 'Coming Soon (V3)',
      icon: <Pill size={18} style={{ color: 'var(--text-muted)' }} />,
      color: '#f59e0b',
      active: false,
      soonLabel: 'COMING SOON'
    },
    {
      id: 'AMBULANCE_PARTNER' as UserRole,
      title: 'Ambulance',
      desc: 'Coming Soon (V4)',
      icon: <Siren size={18} style={{ color: 'var(--text-muted)' }} />,
      color: '#ef4444',
      active: false,
      soonLabel: 'COMING SOON'
    }
  ];

  const handleCardClick = (r: (typeof roles)[0]) => {
    if (!r.active) {
      setNotice(`${r.title} onboarding is ${r.desc}. Currently Patient and Doctor registrations are active.`);
      return;
    }
    setNotice(null);
    onSelectRole(r.id);
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginBottom: '20px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <label style={{ fontSize: '0.84rem', fontWeight: 800, color: 'var(--text-main)', letterSpacing: '-0.01em' }}>
          Select Account Category:
        </label>
        <span style={{ fontSize: '0.72rem', fontWeight: 700, color: 'var(--primary)', backgroundColor: 'rgba(16, 185, 129, 0.1)', padding: '2px 8px', borderRadius: '10px' }}>
          Patient & Doctor Active
        </span>
      </div>

      {notice && (
        <div style={{ fontSize: '0.78rem', color: 'var(--primary-dark)', backgroundColor: 'var(--primary-light)', border: '1px solid rgba(5, 150, 105, 0.25)', padding: '7px 11px', borderRadius: '8px', fontWeight: 600 }}>
          {notice}
        </div>
      )}

      <div className="grid-2-mobile" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
        {roles.map((r) => {
          const isSelected = activeRole === r.id;
          const isRestricted = !r.active;
          return (
            <div
              key={r.id}
              role="button"
              tabIndex={0}
              onClick={() => handleCardClick(r)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  handleCardClick(r);
                }
              }}
              style={{
                border: isSelected ? `2px solid ${r.color}` : '1.5px solid var(--border)',
                backgroundColor: isSelected ? 'var(--surface-raised)' : 'var(--surface)',
                borderRadius: 'var(--radius-md)',
                padding: '12px 14px',
                cursor: isRestricted ? 'not-allowed' : 'pointer',
                opacity: isRestricted ? 0.68 : 1,
                display: 'flex',
                alignItems: 'center',
                gap: '10px',
                transition: 'all 0.18s cubic-bezier(0.4, 0, 0.2, 1)',
                boxShadow: isSelected ? '0 6px 18px -4px rgba(15, 118, 110, 0.2)' : 'none',
                position: 'relative'
              }}
            >
              <div
                style={{
                  width: '36px',
                  height: '36px',
                  borderRadius: '8px',
                  backgroundColor: isSelected ? 'var(--surface)' : 'var(--surface-raised)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  flexShrink: 0
                }}
              >
                {r.icon}
              </div>

              <div style={{ flex: 1, minWidth: 0, paddingRight: '12px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <h4 style={{ fontSize: '0.88rem', fontWeight: 800, color: 'var(--text-main)', margin: 0, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                    {r.title}
                  </h4>
                  {isRestricted && (
                    <span style={{ fontSize: '0.6rem', fontWeight: 800, padding: '1px 6px', borderRadius: '6px', backgroundColor: 'var(--surface-raised)', border: '1px solid var(--border)', color: 'var(--text-muted)' }}>
                      {r.soonLabel}
                    </span>
                  )}
                </div>
                <p style={{ fontSize: '0.72rem', color: 'var(--text-muted)', marginTop: '2px', lineHeight: '1.2', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', marginBottom: 0 }}>
                  {r.desc}
                </p>
              </div>

              {isSelected && (
                <div style={{ position: 'absolute', top: '8px', right: '8px' }}>
                  <CheckCircle2 size={15} style={{ color: r.color }} />
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};

const SPECIALIZATIONS = [
  'General Physician',
  'Cardiologist',
  'Dermatologist',
  'Pediatrician',
  'Orthopedic Surgeon',
  'Neurologist',
  'Gynecologist',
  'Endocrinologist',
  'ENT Specialist',
  'Psychiatrist'
].map((s) => ({ value: s, label: s }));

// --- UNIFIED LOGIN VIEW (PATIENT & DOCTOR) ---
export const Login: React.FC = () => {
  const { isAuthenticated, role, login, sendOTP } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const [loginMode, setLoginMode] = useState<'password' | 'otp'>('password');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [emailError, setEmailError] = useState('');
  const [passwordError, setPasswordError] = useState('');
  const [error, setError] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [pendingOtp, setPendingOtp] = useState<{
    email: string;
    maskedEmail?: string;
    purpose: string;
    message?: string;
    cooldownSeconds: number;
    expiresInSeconds: number;
  } | null>(null);

  const routeForRole = (userRole: UserRole) => {
    const dashboardRoutes: Record<UserRole, string> = {
      PATIENT: '/patient/dashboard',
      DOCTOR: '/doctor/dashboard',
      PHARMACY: '/pharmacy/dashboard',
      ADMIN: '/admin/dashboard',
      AMBULANCE_PARTNER: '/ambulance/dashboard'
    };
    return dashboardRoutes[userRole] || '/patient/dashboard';
  };

  useEffect(() => {
    if (isAuthenticated && role) {
      navigate(routeForRole(role), { replace: true });
    }
  }, [isAuthenticated, role, navigate]);

  const handleOtpModeSend = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedEmail = email.trim();
    setEmailError('');
    setPasswordError('');
    setError('');

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!trimmedEmail || !emailRegex.test(trimmedEmail)) {
      setEmailError('Please enter a valid email address (e.g. user@domain.com).');
      return;
    }

    setIsLoading(true);
    try {
      const res = await sendOTP(trimmedEmail, 'login_otp');
      if (res.success || res.code === 'OTP_COOLDOWN_ACTIVE') {
        setPendingOtp({
          email: res.email || trimmedEmail,
          maskedEmail: res.maskedEmail,
          purpose: res.otpPurpose || 'login_otp',
          message: res.success
            ? res.message
            : `A verification code was recently sent to ${res.maskedEmail || trimmedEmail}. Enter it or wait ${res.retryAfterSeconds || 60}s to resend.`,
          cooldownSeconds: res.retryAfterSeconds || res.cooldownSeconds || 60,
          expiresInSeconds: res.expiresInSeconds || 300
        });
      } else {
        setError(res.error || 'Could not send login OTP code.');
      }
    } catch {
      setError('An unexpected error occurred requesting OTP.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedEmail = email.trim();
    const trimmedPassword = password.trim();

    let hasError = false;
    setEmailError('');
    setPasswordError('');
    setError('');

    if (!trimmedEmail) {
      setEmailError('Please enter your email address.');
      hasError = true;
    } else {
      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      if (!emailRegex.test(trimmedEmail)) {
        setEmailError('Please enter a valid email address (e.g. user@domain.com).');
        hasError = true;
      }
    }

    if (!trimmedPassword) {
      setPasswordError('Please enter your password.');
      hasError = true;
    } else if (trimmedPassword.length < 3) {
      setPasswordError('Password must be at least 3 characters long.');
      hasError = true;
    }

    if (hasError) return;

    setIsLoading(true);

    try {
      const res = await login(trimmedEmail, trimmedPassword);
      if (res.success && res.role) {
        navigate(routeForRole(res.role), { replace: true });
      } else if (res.requireOtp || res.requireEmailConfirmation) {
        setPendingOtp({
          email: res.email || trimmedEmail,
          maskedEmail: res.maskedEmail,
          purpose: res.otpPurpose || 'signup_verification',
          message: res.message || res.error,
          cooldownSeconds: res.retryAfterSeconds || res.cooldownSeconds || 60,
          expiresInSeconds: res.expiresInSeconds || 300
        });
      } else {
        const errMsg = res.error || 'Login failed. Please check your credentials.';
        if (errMsg.toLowerCase().includes('password')) {
          setPasswordError(errMsg);
        } else {
          setEmailError(errMsg);
        }
      }
    } catch (err) {
      setEmailError('An unexpected error occurred during login.');
    } finally {
      setIsLoading(false);
    }
  };

  const verifiedBanner = new URLSearchParams(location.search).get('verified') === 'true';

  return (
    <div
      style={{
        display: 'flex',
        justifyContent: 'center',
        alignItems: 'center',
        minHeight: 'calc(100vh - var(--header-height) - 40px)',
        padding: '24px 20px',
        background: 'radial-gradient(circle at 50% 20%, rgba(2, 132, 199, 0.08) 0%, rgba(16, 185, 129, 0.04) 50%, transparent 80%)'
      }}
    >
      <div
        className="flex-col-mobile"
        style={{
          display: 'flex',
          maxWidth: '1040px',
          width: '100%',
          gap: '32px',
          alignItems: 'stretch'
        }}
      >
        <AuthHeroPanel activeRole="PATIENT" />

        <div style={{ flex: '1', display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>
          <Card
            title={
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', width: '100%' }}>
                <div style={{ display: 'none' }} className="sr-mobile-block">
                  <BrandLogo size="md" />
                </div>
                <h2 style={{ fontSize: '1.4rem', fontWeight: 900, color: 'var(--text-main)', letterSpacing: '-0.02em', margin: 0 }}>
                  {pendingOtp ? 'Verify Sign-In Code' : 'Sign In to JIVEXA Health'}
                </h2>
                <span style={{ fontSize: '0.84rem', color: 'var(--text-muted)' }}>
                  {pendingOtp
                    ? 'Complete email OTP verification to access your dashboard.'
                    : 'Enter your Patient or Doctor credentials or sign in with Email OTP.'}
                </span>
              </div>
            }
            className="mobile-p-16 gold-hairline-top"
            style={{ width: '100%', borderRadius: '20px', boxShadow: 'var(--shadow-xl)', padding: '32px' }}
          >
            {verifiedBanner && !pendingOtp && (
              <div
                style={{
                  backgroundColor: '#ecfdf5',
                  border: '1px solid #a7f3d0',
                  padding: '10px 14px',
                  borderRadius: '12px',
                  color: '#065f46',
                  fontSize: '0.84rem',
                  fontWeight: 600,
                  marginBottom: '16px'
                }}
              >
                Your email verification status has been updated. Sign in to continue.
              </div>
            )}

            {error && !pendingOtp && (
              <div
                style={{
                  backgroundColor: 'var(--error-light)',
                  border: '1px solid var(--error)',
                  padding: '12px 14px',
                  borderRadius: '14px',
                  color: 'var(--error)',
                  fontSize: '0.86rem',
                  fontWeight: 600,
                  display: 'flex',
                  alignItems: 'center',
                  gap: '8px',
                  marginBottom: '16px'
                }}
              >
                <AlertTriangle size={18} />
                <span>{error}</span>
              </div>
            )}

            {pendingOtp ? (
              <OtpVerificationPanel
                email={pendingOtp.email}
                maskedEmail={pendingOtp.maskedEmail}
                purpose={pendingOtp.purpose}
                initialMessage={pendingOtp.message}
                initialCooldownSeconds={pendingOtp.cooldownSeconds}
                initialExpiresInSeconds={pendingOtp.expiresInSeconds}
                onVerified={(res) => {
                  const target = routeForRole(res.role || 'PATIENT');
                  navigate(target, { replace: true });
                }}
                onBack={() => {
                  setPendingOtp(null);
                  setError('');
                }}
                backLabel="Back to Sign In"
              />
            ) : (
              <>
                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: '1fr 1fr',
                    gap: '6px',
                    padding: '4px',
                    backgroundColor: 'var(--surface-raised)',
                    borderRadius: '12px',
                    border: '1px solid var(--border)',
                    marginBottom: '18px'
                  }}
                >
                  <button
                    type="button"
                    onClick={() => {
                      setLoginMode('password');
                      setError('');
                      setEmailError('');
                      setPasswordError('');
                    }}
                    style={{
                      padding: '8px 12px',
                      borderRadius: '9px',
                      border: 'none',
                      cursor: 'pointer',
                      fontSize: '0.82rem',
                      fontWeight: 700,
                      backgroundColor: loginMode === 'password' ? 'var(--primary)' : 'transparent',
                      color: loginMode === 'password' ? '#ffffff' : 'var(--text-muted)',
                      transition: 'all 0.18s ease'
                    }}
                  >
                    Password Sign In
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setLoginMode('otp');
                      setError('');
                      setEmailError('');
                      setPasswordError('');
                    }}
                    style={{
                      padding: '8px 12px',
                      borderRadius: '9px',
                      border: 'none',
                      cursor: 'pointer',
                      fontSize: '0.82rem',
                      fontWeight: 700,
                      backgroundColor: loginMode === 'otp' ? 'var(--primary)' : 'transparent',
                      color: loginMode === 'otp' ? '#ffffff' : 'var(--text-muted)',
                      transition: 'all 0.18s ease'
                    }}
                  >
                    Email OTP Sign In
                  </button>
                </div>

                {loginMode === 'password' ? (
                  <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
                    <Input
                      label="Email Address *"
                      type="text"
                      placeholder="name@domain.com"
                      icon={<Mail size={16} />}
                      value={email}
                      onChange={(e) => {
                        setEmail(e.target.value);
                        if (emailError) setEmailError('');
                        if (error) setError('');
                      }}
                      error={emailError}
                      required
                    />

                    <Input
                      label="Password *"
                      type="password"
                      placeholder="••••••••"
                      icon={<Lock size={16} />}
                      value={password}
                      onChange={(e) => {
                        setPassword(e.target.value);
                        if (passwordError) setPasswordError('');
                        if (error) setError('');
                      }}
                      error={passwordError}
                      required
                    />

                    <div style={{ textAlign: 'right' }}>
                      <Link to="/forgot-password" style={{ fontSize: '0.82rem', fontWeight: 700, color: 'var(--primary)' }}>
                        Forgot password?
                      </Link>
                    </div>

                    <Button type="submit" isLoading={isLoading} fullWidth style={{ height: '46px', fontSize: '0.98rem', fontWeight: 800 }}>
                      Sign In
                    </Button>

                    <div style={{ textAlign: 'center', fontSize: '0.86rem', color: 'var(--text-muted)', marginTop: '6px' }}>
                      Don't have an account?{' '}
                      <Link to="/signup" style={{ fontWeight: 800, color: 'var(--primary)' }}>
                        Create Account
                      </Link>
                    </div>
                  </form>
                ) : (
                  <form onSubmit={handleOtpModeSend} style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
                    <Input
                      label="Registered Email Address *"
                      type="email"
                      placeholder="name@domain.com"
                      icon={<Mail size={16} />}
                      value={email}
                      onChange={(e) => {
                        setEmail(e.target.value);
                        if (emailError) setEmailError('');
                        if (error) setError('');
                      }}
                      error={emailError}
                      required
                    />

                    <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)', margin: 0, lineHeight: 1.5 }}>
                      We will send a secure one-time 6-digit verification code via Brevo valid for 5 minutes.
                    </p>

                    <Button type="submit" isLoading={isLoading} fullWidth style={{ height: '46px', fontSize: '0.98rem', fontWeight: 800 }}>
                      Send 6-Digit Login OTP
                    </Button>

                    <div style={{ textAlign: 'center', fontSize: '0.86rem', color: 'var(--text-muted)', marginTop: '6px' }}>
                      Don't have an account?{' '}
                      <Link to="/signup" style={{ fontWeight: 800, color: 'var(--primary)' }}>
                        Create Account
                      </Link>
                    </div>
                  </form>
                )}
              </>
            )}
          </Card>
        </div>
      </div>
    </div>
  );
};

// --- UNIFIED REGISTRATION VIEW (PATIENT & DOCTOR ACTIVE; AMBULANCE & PHARMACY COMING SOON) ---
export const Signup: React.FC = () => {
  const { signup, sendOTP } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();

  const getInitialRole = (): UserRole => {
    const params = new URLSearchParams(location.search);
    const roleParam = params.get('role')?.toUpperCase();
    if (roleParam === 'DOCTOR') return 'DOCTOR';
    return 'PATIENT';
  };

  const [role, setRole] = useState<UserRole>(getInitialRole);

  // Common Fields
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  // Doctor Registration Fields
  const [qualification, setQualification] = useState('');
  const [specialization, setSpecialization] = useState('General Physician');
  const [registrationNumber, setRegistrationNumber] = useState('');
  const [clinicName, setClinicName] = useState('');
  const [clinicAddress, setClinicAddress] = useState('');
  const [availabilitySchedule, setAvailabilitySchedule] = useState<AvailabilitySchedule>(() =>
    createDefaultAvailabilitySchedule()
  );
  const [scheduleError, setScheduleError] = useState('');

  // Inline Pre-Signup Email OTP Verification State
  const [verifiedEmail, setVerifiedEmail] = useState('');
  const [emailVerificationToken, setEmailVerificationToken] = useState('');
  const [isSendingOtp, setIsSendingOtp] = useState(false);
  const [isOtpModalOpen, setIsOtpModalOpen] = useState(false);
  const [otpModalData, setOtpModalData] = useState<{
    email: string;
    maskedEmail?: string;
    message?: string;
    resendAvailableAtMs: number;
    expiresAtMs: number;
  } | null>(null);

  // Field Level Error States
  const [nameError, setNameError] = useState('');
  const [emailError, setEmailError] = useState('');
  const [passwordError, setPasswordError] = useState('');
  const [confirmError, setConfirmError] = useState('');
  const [error, setError] = useState('');
  const [isLoading, setIsLoading] = useState(false);

  // Explicit Consent Checkboxes (Strictly unselected by default)
  const [termsPrivacyConsent, setTermsPrivacyConsent] = useState(false);
  const [medicalAiConsent, setMedicalAiConsent] = useState(false);
  const [doctorTermsConsent, setDoctorTermsConsent] = useState(false);
  const [consentError, setConsentError] = useState('');

  const normalizedEmail = email.trim().toLowerCase();
  const isValidEmailFormat = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail);
  const isEmailVerified = Boolean(
    isValidEmailFormat && verifiedEmail === normalizedEmail && emailVerificationToken
  );

  useEffect(() => {
    setRole(getInitialRole());
  }, [location.search]);

  const handleRoleSwitch = (nextRole: UserRole) => {
    setRole(nextRole);
    setError('');
    setNameError('');
    setEmailError('');
    setPasswordError('');
    setConfirmError('');
    setTermsPrivacyConsent(false);
    setMedicalAiConsent(false);
    setDoctorTermsConsent(false);
    setConsentError('');
    setScheduleError('');
  };

  const handleEmailChange = (nextValue: string) => {
    setEmail(nextValue);
    const nextNormalized = nextValue.trim().toLowerCase();
    if (verifiedEmail && nextNormalized !== verifiedEmail) {
      setVerifiedEmail('');
      setEmailVerificationToken('');
    }
    if (otpModalData && nextNormalized !== otpModalData.email) {
      setOtpModalData(null);
      setIsOtpModalOpen(false);
    }
    if (emailError) setEmailError('');
    if (error) setError('');
  };

  const handleSendRegistrationOtp = async () => {
    const cleanEmail = email.trim().toLowerCase();
    setEmailError('');
    setError('');

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setEmailError('Please enter a valid email address (e.g. user@domain.com).');
      return;
    }

    // Reopen existing active modal cleanly if cooldown is still running for this email
    if (
      otpModalData &&
      otpModalData.email === cleanEmail &&
      Date.now() < otpModalData.expiresAtMs &&
      Date.now() < otpModalData.resendAvailableAtMs
    ) {
      setIsOtpModalOpen(true);
      return;
    }

    setIsSendingOtp(true);
    try {
      const res = await sendOTP(cleanEmail, 'signup_verification', {
        preSignup: true,
        name: name.trim() || undefined
      });
      if (res.success || res.code === 'OTP_COOLDOWN_ACTIVE') {
        const cooldownSec = res.retryAfterSeconds || res.cooldownSeconds || 60;
        const expiresSec = res.expiresInSeconds || 300;
        setOtpModalData({
          email: cleanEmail,
          maskedEmail: res.maskedEmail,
          message: res.success
            ? res.message
            : `A verification code was recently sent to ${res.maskedEmail || cleanEmail}. Please enter it below or wait ${cooldownSec}s to resend.`,
          resendAvailableAtMs: Date.now() + cooldownSec * 1000,
          expiresAtMs: Date.now() + expiresSec * 1000
        });
        setIsOtpModalOpen(true);
      } else {
        setEmailError(res.error || 'Could not send verification OTP. Please try again.');
      }
    } catch {
      setEmailError('Unable to send OTP email right now. Please try again.');
    } finally {
      setIsSendingOtp(false);
    }
  };

  const handleSignupSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = name.trim();
    const trimmedEmail = email.trim().toLowerCase();
    const trimmedPhone = phone.trim();
    const trimmedPassword = password.trim();
    const trimmedConfirm = confirmPassword.trim();

    let hasError = false;
    setNameError('');
    setEmailError('');
    setPasswordError('');
    setConfirmError('');
    setConsentError('');
    setError('');

    if (!trimmedName) {
      setNameError('Please enter your full name.');
      hasError = true;
    } else if (trimmedName.length < 3) {
      setNameError('Full name must be at least 3 characters long.');
      hasError = true;
    }

    if (!trimmedEmail) {
      setEmailError('Please enter your email address.');
      hasError = true;
    } else {
      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      if (!emailRegex.test(trimmedEmail)) {
        setEmailError('Please enter a valid email address (e.g. user@domain.com).');
        hasError = true;
      } else if (!isEmailVerified) {
        setEmailError('Please verify your email address with OTP before creating your account.');
        hasError = true;
      }
    }

    if (role === 'DOCTOR') {
      if (!trimmedPhone) {
        setError('Please enter your phone number.');
        hasError = true;
      } else if (!qualification.trim()) {
        setError('Please enter your medical qualification (e.g. MBBS, MD).');
        hasError = true;
      } else if (!specialization.trim()) {
        setError('Please select your medical specialization.');
        hasError = true;
      } else if (!registrationNumber.trim()) {
        setError('Please enter your medical registration number.');
        hasError = true;
      } else if (!clinicName.trim() || !clinicAddress.trim()) {
        setError('Please enter your clinic/hospital name and address.');
        hasError = true;
      }
    }

    if (!trimmedPassword) {
      setPasswordError('Please choose a password.');
      hasError = true;
    } else if (trimmedPassword.length < 8) {
      setPasswordError('Password must be at least 8 characters long.');
      hasError = true;
    } else if (!/[A-Z]/.test(trimmedPassword)) {
      setPasswordError('Password must contain at least one uppercase letter (A-Z).');
      hasError = true;
    } else if (!/[a-z]/.test(trimmedPassword)) {
      setPasswordError('Password must contain at least one lowercase letter (a-z).');
      hasError = true;
    } else if (!/[0-9]/.test(trimmedPassword)) {
      setPasswordError('Password must contain at least one number (0-9).');
      hasError = true;
    } else if (!/[^A-Za-z0-9]/.test(trimmedPassword)) {
      setPasswordError('Password must contain at least one special symbol (@!#$ etc.).');
      hasError = true;
    }

    if (!trimmedConfirm) {
      setConfirmError('Please confirm your password.');
      hasError = true;
    } else if (trimmedPassword !== trimmedConfirm) {
      setConfirmError('Passwords do not match. Please re-enter your password.');
      hasError = true;
    }

    const missingConsent =
      !termsPrivacyConsent ||
      !medicalAiConsent ||
      (role === 'DOCTOR' && !doctorTermsConsent);

    if (missingConsent) {
      setConsentError(
        role === 'DOCTOR'
          ? 'Please review and check all three required legal and practitioner consent boxes before creating your Doctor account.'
          : 'Please review and check both required legal and clinical consent boxes before creating your Patient account.'
      );
      hasError = true;
    }

    if (role === 'DOCTOR') {
      const schedErr = validateAvailabilityScheduleClient(availabilitySchedule);
      if (schedErr) {
        setScheduleError(schedErr);
        hasError = true;
      } else {
        setScheduleError('');
      }
    }

    if (hasError) return;

    setIsLoading(true);

    try {
      const extraFields: Record<string, any> =
        role === 'DOCTOR'
          ? {
              emailVerificationToken,
              phone: trimmedPhone,
              professionalDetails: {
                qualifications: qualification.trim(),
                specialization: specialization.trim(),
                nmcRegistrationNumber: registrationNumber.trim(),
                clinicName: clinicName.trim(),
                clinicAddress: clinicAddress.trim(),
                consultationTypes: ['In-Person', 'Video'],
                slotDurationMinutes: availabilitySchedule.slotDurationMinutes,
                availabilitySchedule
              }
            }
          : {
              emailVerificationToken,
              ...(trimmedPhone ? { phone: trimmedPhone } : {})
            };

      const res = await signup(trimmedEmail, trimmedName, role, trimmedPassword, extraFields);
      if (res.success && res.role && !res.requireOtp) {
        const targetRoute =
          res.role === 'DOCTOR'
            ? '/doctor/dashboard'
            : res.role === 'ADMIN'
              ? '/admin/dashboard'
              : '/patient/dashboard';
        navigate(targetRoute, { replace: true });
      } else {
        const errMsg = res.error || 'Registration failed.';
        if (res.code === 'EMAIL_VERIFICATION_REQUIRED' || res.code === 'EMAIL_VERIFICATION_INVALID') {
          setVerifiedEmail('');
          setEmailVerificationToken('');
          setEmailError(errMsg);
        } else if (errMsg.toLowerCase().includes('password')) {
          setPasswordError(errMsg);
        } else if (errMsg.toLowerCase().includes('name')) {
          setNameError(errMsg);
        } else if (errMsg.toLowerCase().includes('email') || errMsg.toLowerCase().includes('already exists') || errMsg.toLowerCase().includes('already registered')) {
          setEmailError(errMsg);
        } else {
          setError(errMsg);
        }
      }
    } catch {
      setEmailError('An unexpected error occurred during registration.');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div
      style={{
        display: 'flex',
        justifyContent: 'center',
        alignItems: 'center',
        minHeight: 'calc(100vh - var(--header-height) - 40px)',
        padding: '24px 20px',
        background: 'radial-gradient(circle at 50% 20%, rgba(2, 132, 199, 0.08) 0%, rgba(16, 185, 129, 0.04) 50%, transparent 80%)'
      }}
    >
      <div
        className="flex-col-mobile"
        style={{
          display: 'flex',
          maxWidth: '1080px',
          width: '100%',
          gap: '32px',
          alignItems: 'stretch'
        }}
      >
        <AuthHeroPanel activeRole={role} />

        <div style={{ flex: '1.15', display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>
          <Card
            title={
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', width: '100%' }}>
                <div style={{ display: 'none' }} className="sr-mobile-block">
                  <BrandLogo size="md" />
                </div>
                <h2 style={{ fontSize: '1.4rem', fontWeight: 900, color: 'var(--text-main)', letterSpacing: '-0.02em', margin: 0 }}>
                  {role === 'DOCTOR' ? 'Create Doctor Account' : 'Create Patient Account'}
                </h2>
                <span style={{ fontSize: '0.84rem', color: 'var(--text-muted)' }}>
                  Select your account category below, verify your email with OTP, and register.
                </span>
              </div>
            }
            className="mobile-p-16 gold-hairline-top"
            style={{ width: '100%', borderRadius: '20px', boxShadow: 'var(--shadow-xl)', padding: '32px' }}
          >
            {error && (
              <div
                style={{
                  backgroundColor: 'var(--error-light)',
                  border: '1px solid var(--error)',
                  padding: '12px 14px',
                  borderRadius: '14px',
                  color: 'var(--error)',
                  fontSize: '0.86rem',
                  fontWeight: 600,
                  display: 'flex',
                  alignItems: 'center',
                  gap: '8px',
                  marginBottom: '16px'
                }}
              >
                <AlertTriangle size={18} />
                <span>{error}</span>
              </div>
            )}

            <RoleSelectorCards activeRole={role} onSelectRole={handleRoleSwitch} />

            <form onSubmit={handleSignupSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
              <Input
                label={role === 'DOCTOR' ? "Doctor's Full Name *" : 'Full Name *'}
                placeholder={role === 'DOCTOR' ? 'Dr. Full Name' : 'Your Full Name'}
                icon={<User size={16} />}
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                  if (nameError) setNameError('');
                  if (error) setError('');
                }}
                error={nameError}
                required
              />

              <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                <label style={{ fontSize: '0.84rem', fontWeight: 650, color: 'var(--text-main)', letterSpacing: '-0.01em' }}>
                  Email Address *
                </label>
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px', width: '100%' }}>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <Input
                      type="text"
                      placeholder="name@domain.com"
                      icon={<Mail size={16} />}
                      value={email}
                      onChange={(e) => handleEmailChange(e.target.value)}
                      error={emailError ? ' ' : undefined}
                      required
                    />
                  </div>
                  {isEmailVerified ? (
                    <span
                      role="status"
                      aria-label="Email verified"
                      style={{
                        height: '42px',
                        padding: '0 14px',
                        borderRadius: '10px',
                        backgroundColor: '#ecfdf5',
                        border: '1.5px solid #10b981',
                        color: '#047857',
                        fontSize: '0.84rem',
                        fontWeight: 800,
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '6px',
                        flexShrink: 0,
                        whiteSpace: 'nowrap'
                      }}
                    >
                      <CheckCircle2 size={16} style={{ color: '#059669' }} />
                      Verified
                    </span>
                  ) : (
                    <Button
                      type="button"
                      variant="secondary"
                      disabled={!isValidEmailFormat || isSendingOtp}
                      isLoading={isSendingOtp}
                      onClick={handleSendRegistrationOtp}
                      style={{
                        height: '42px',
                        minWidth: '108px',
                        flexShrink: 0,
                        fontWeight: 800,
                        borderRadius: '10px'
                      }}
                    >
                      Send OTP
                    </Button>
                  )}
                </div>
                {emailError && (
                  <span style={{ fontSize: '0.78rem', color: 'var(--error)', fontWeight: 600 }}>
                    {emailError}
                  </span>
                )}
                {otpModalData && !isEmailVerified && !isOtpModalOpen && otpModalData.email === normalizedEmail && (
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: '0.78rem', color: 'var(--primary-dark)' }}>
                    <span>OTP sent to {otpModalData.maskedEmail || otpModalData.email}.</span>
                    <button
                      type="button"
                      onClick={() => setIsOtpModalOpen(true)}
                      style={{
                        background: 'none',
                        border: 'none',
                        padding: 0,
                        color: 'var(--primary)',
                        fontWeight: 800,
                        cursor: 'pointer',
                        textDecoration: 'underline'
                      }}
                    >
                      Enter OTP
                    </button>
                  </div>
                )}
              </div>

              <Input
                label={role === 'DOCTOR' ? 'Phone Number *' : 'Phone Number (Optional)'}
                type="tel"
                placeholder="+91 98765 43210"
                icon={<Phone size={16} />}
                value={phone}
                onChange={(e) => {
                  setPhone(e.target.value);
                  if (role === 'DOCTOR' && error) setError('');
                }}
                required={role === 'DOCTOR'}
              />

              {role === 'DOCTOR' && (
                <>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }} className="grid-2-mobile">
                    <Input
                      label="Medical Qualification *"
                      placeholder="e.g. MBBS, MD (Cardiology)"
                      icon={<Award size={16} />}
                      value={qualification}
                      onChange={(e) => {
                        setQualification(e.target.value);
                        if (error) setError('');
                      }}
                      required
                    />
                    <Select
                      label="Specialization *"
                      options={SPECIALIZATIONS}
                      value={specialization}
                      onChange={(val) => setSpecialization(val)}
                    />
                  </div>

                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }} className="grid-2-mobile">
                    <Input
                      label="Medical Registration Number *"
                      placeholder="e.g. MCI-123456"
                      icon={<FileCheck size={16} />}
                      value={registrationNumber}
                      onChange={(e) => {
                        setRegistrationNumber(e.target.value);
                        if (error) setError('');
                      }}
                      required
                    />
                    <Input
                      label="Clinic / Hospital Name *"
                      placeholder="e.g. City Care Clinic"
                      icon={<Building2 size={16} />}
                      value={clinicName}
                      onChange={(e) => {
                        setClinicName(e.target.value);
                        if (error) setError('');
                      }}
                      required
                    />
                  </div>

                  <Input
                    label="Clinic / Hospital Address & City *"
                    placeholder="Street, Area, City"
                    value={clinicAddress}
                    onChange={(e) => {
                      setClinicAddress(e.target.value);
                      if (error) setError('');
                    }}
                    required
                  />

                  <div
                    style={{
                      border: '1px solid rgba(5, 150, 105, 0.25)',
                      borderRadius: '14px',
                      padding: '14px 16px',
                      backgroundColor: 'var(--surface-raised)',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '10px'
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '6px' }}>
                      <strong style={{ fontSize: '0.9rem', color: 'var(--text-main)' }}>
                        Clinic Availability Schedule *
                      </strong>
                      <span style={{ fontSize: '0.74rem', color: 'var(--primary-dark)', fontWeight: 700 }}>
                        15-Min Auto Slots
                      </span>
                    </div>
                    <AvailabilityScheduleEditor
                      compact
                      value={availabilitySchedule}
                      onChange={(next) => {
                        setAvailabilitySchedule(next);
                        if (scheduleError) setScheduleError('');
                      }}
                      validationError={scheduleError}
                    />
                  </div>

                  <div style={{ fontSize: '0.78rem', color: 'var(--primary-dark)', backgroundColor: 'var(--primary-light)', border: '1px solid rgba(5, 150, 105, 0.25)', borderRadius: '10px', padding: '9px 12px' }}>
                    Doctor accounts are created with <strong>Pending Verification</strong> status and appear in Patient Find Doctor only after credential verification approval.
                  </div>
                </>
              )}

              <div className="grid-2-mobile" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                <Input
                  label="Password *"
                  type="password"
                  placeholder="••••••••"
                  icon={<Lock size={16} />}
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    if (passwordError) setPasswordError('');
                    if (error) setError('');
                  }}
                  error={passwordError}
                  required
                />

                <Input
                  label="Confirm Password *"
                  type="password"
                  placeholder="••••••••"
                  icon={<Lock size={16} />}
                  value={confirmPassword}
                  onChange={(e) => {
                    setConfirmPassword(e.target.value);
                    if (confirmError) setConfirmError('');
                    if (error) setError('');
                  }}
                  error={confirmError}
                  required
                />
              </div>

              {/* Explicit Legal & Clinical Consent Checkboxes (Unselected by default) */}
              <div
                style={{
                  border: `1.5px solid ${consentError ? 'var(--error)' : 'var(--border)'}`,
                  backgroundColor: consentError ? 'var(--error-light)' : 'var(--surface-raised)',
                  borderRadius: '14px',
                  padding: '14px 16px',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '11px',
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                  <span style={{ fontSize: '0.8rem', fontWeight: 800, color: 'var(--text-main)' }}>
                    Consent &amp; Legal Acknowledgments *
                  </span>
                  <span style={{ fontSize: '0.68rem', fontWeight: 700, color: 'var(--primary-dark)', backgroundColor: 'var(--primary-light)', padding: '2px 8px', borderRadius: '9999px' }}>
                    Required
                  </span>
                </div>

                <label
                  htmlFor="signup-consent-terms-privacy"
                  style={{
                    display: 'flex',
                    alignItems: 'flex-start',
                    gap: '10px',
                    cursor: 'pointer',
                    fontSize: '0.8rem',
                    lineHeight: 1.55,
                    color: 'var(--text-muted)',
                  }}
                >
                  <input
                    id="signup-consent-terms-privacy"
                    type="checkbox"
                    checked={termsPrivacyConsent}
                    onChange={(e) => {
                      setTermsPrivacyConsent(e.target.checked);
                      if (consentError) setConsentError('');
                    }}
                    style={{
                      width: '17px',
                      height: '17px',
                      marginTop: '2px',
                      accentColor: 'var(--primary)',
                      flexShrink: 0,
                      cursor: 'pointer',
                    }}
                  />
                  <span>
                    I have read and agree to the{' '}
                    <Link to="/terms" target="_blank" rel="noopener noreferrer" onClick={(e) => e.stopPropagation()} style={{ color: 'var(--primary)', fontWeight: 750, textDecoration: 'underline' }}>
                      Terms &amp; Conditions
                    </Link>
                    ,{' '}
                    <Link to="/privacy" target="_blank" rel="noopener noreferrer" onClick={(e) => e.stopPropagation()} style={{ color: 'var(--primary)', fontWeight: 750, textDecoration: 'underline' }}>
                      Privacy Policy
                    </Link>
                    ,{' '}
                    <Link to="/cookie-policy" target="_blank" rel="noopener noreferrer" onClick={(e) => e.stopPropagation()} style={{ color: 'var(--primary)', fontWeight: 750, textDecoration: 'underline' }}>
                      Cookie Policy
                    </Link>
                    , and{' '}
                    <Link to="/data-deletion" target="_blank" rel="noopener noreferrer" onClick={(e) => e.stopPropagation()} style={{ color: 'var(--primary)', fontWeight: 750, textDecoration: 'underline' }}>
                      Data Deletion Policy
                    </Link>
                    , and explicitly consent to the collection, storage, and processing of my{' '}
                    {role === 'DOCTOR'
                      ? 'account, clinic, and medical registration data.'
                      : 'personal and health information (including Digital Health ID and uploaded records).'}
                  </span>
                </label>

                {role === 'DOCTOR' && (
                  <label
                    htmlFor="signup-consent-doctor-terms"
                    style={{
                      display: 'flex',
                      alignItems: 'flex-start',
                      gap: '10px',
                      cursor: 'pointer',
                      fontSize: '0.8rem',
                      lineHeight: 1.55,
                      color: 'var(--text-muted)',
                    }}
                  >
                    <input
                      id="signup-consent-doctor-terms"
                      type="checkbox"
                      checked={doctorTermsConsent}
                      onChange={(e) => {
                        setDoctorTermsConsent(e.target.checked);
                        if (consentError) setConsentError('');
                      }}
                      style={{
                        width: '17px',
                        height: '17px',
                        marginTop: '2px',
                        accentColor: 'var(--primary)',
                        flexShrink: 0,
                        cursor: 'pointer',
                      }}
                    />
                    <span>
                      I agree to the{' '}
                      <Link to="/doctor-terms" target="_blank" rel="noopener noreferrer" onClick={(e) => e.stopPropagation()} style={{ color: 'var(--primary)', fontWeight: 750, textDecoration: 'underline' }}>
                        Doctor Terms &amp; Conditions
                      </Link>{' '}
                      and{' '}
                      <Link to="/refund-policy" target="_blank" rel="noopener noreferrer" onClick={(e) => e.stopPropagation()} style={{ color: 'var(--primary)', fontWeight: 750, textDecoration: 'underline' }}>
                        Refund &amp; Cancellation Policy
                      </Link>
                      , confirm that my NMC / State Medical Council registration details are valid and active, and undertake to comply with India’s Telemedicine Practice Guidelines, 2020.
                    </span>
                  </label>
                )}

                <label
                  htmlFor="signup-consent-medical-ai"
                  style={{
                    display: 'flex',
                    alignItems: 'flex-start',
                    gap: '10px',
                    cursor: 'pointer',
                    fontSize: '0.8rem',
                    lineHeight: 1.55,
                    color: 'var(--text-muted)',
                  }}
                >
                  <input
                    id="signup-consent-medical-ai"
                    type="checkbox"
                    checked={medicalAiConsent}
                    onChange={(e) => {
                      setMedicalAiConsent(e.target.checked);
                      if (consentError) setConsentError('');
                    }}
                    style={{
                      width: '17px',
                      height: '17px',
                      marginTop: '2px',
                      accentColor: 'var(--primary)',
                      flexShrink: 0,
                      cursor: 'pointer',
                    }}
                  />
                  <span>
                    I acknowledge the{' '}
                    <Link to="/disclaimer" target="_blank" rel="noopener noreferrer" onClick={(e) => e.stopPropagation()} style={{ color: 'var(--primary)', fontWeight: 750, textDecoration: 'underline' }}>
                      Medical Disclaimer
                    </Link>
                    ,{' '}
                    <Link to="/ai-policy" target="_blank" rel="noopener noreferrer" onClick={(e) => e.stopPropagation()} style={{ color: 'var(--primary)', fontWeight: 750, textDecoration: 'underline' }}>
                      AI Usage &amp; Disclaimer Policy
                    </Link>
                    {role === 'PATIENT' && (
                      <>
                        , and{' '}
                        <Link to="/refund-policy" target="_blank" rel="noopener noreferrer" onClick={(e) => e.stopPropagation()} style={{ color: 'var(--primary)', fontWeight: 750, textDecoration: 'underline' }}>
                          Refund &amp; Cancellation Policy
                        </Link>
                      </>
                    )}
                    , and understand that Jivexa Health is <strong>not an emergency medical service</strong>
                    {role === 'DOCTOR'
                      ? ' and that I remain solely responsible for clinical consultations and digital prescriptions.'
                      : ' and AI-generated outputs are informational only and not medical diagnoses.'}
                  </span>
                </label>

                <div style={{ fontSize: '0.73rem', color: 'var(--text-light)' }}>
                  Questions or complaints? See our{' '}
                  <Link to="/grievance-policy" target="_blank" rel="noopener noreferrer" style={{ color: 'var(--primary)', fontWeight: 700, textDecoration: 'underline' }}>
                    Grievance Redressal Policy
                  </Link>
                  .
                </div>

                {consentError && (
                  <div role="alert" style={{ fontSize: '0.79rem', color: 'var(--error)', fontWeight: 700 }}>
                    {consentError}
                  </div>
                )}
              </div>

              {!isEmailVerified && (
                <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', textAlign: 'center', marginTop: '2px' }}>
                  Please verify your email address with OTP above before creating your account.
                </div>
              )}

              <Button
                type="submit"
                isLoading={isLoading}
                disabled={!isEmailVerified || isLoading}
                fullWidth
                style={{ height: '48px', fontSize: '1rem', fontWeight: 800, marginTop: '6px' }}
              >
                {role === 'DOCTOR' ? 'Create Doctor Account' : 'Create Patient Account'}
              </Button>

              <div style={{ textAlign: 'center', fontSize: '0.86rem', color: 'var(--text-muted)', marginTop: '4px' }}>
                Already have an account?{' '}
                <Link to="/login" style={{ fontWeight: 800, color: 'var(--primary)' }}>
                  Sign In
                </Link>
              </div>
            </form>
          </Card>
        </div>
      </div>

      <Modal
        isOpen={Boolean(isOtpModalOpen && otpModalData)}
        onClose={() => setIsOtpModalOpen(false)}
        title="Verify Your Email Address"
      >
        {otpModalData && (
          <OtpVerificationPanel
            email={otpModalData.email}
            maskedEmail={otpModalData.maskedEmail}
            purpose="signup_verification"
            initialMessage={otpModalData.message}
            initialCooldownSeconds={Math.max(0, Math.ceil((otpModalData.resendAvailableAtMs - Date.now()) / 1000))}
            initialExpiresInSeconds={Math.max(0, Math.ceil((otpModalData.expiresAtMs - Date.now()) / 1000))}
            submitLabel="Verify OTP"
            showBackButton={false}
            sendOtpExtra={{ preSignup: true, name: name.trim() || undefined }}
            onOtpSent={(res) => {
              const nextCooldown = res.retryAfterSeconds || res.cooldownSeconds || 60;
              const nextExpires = res.expiresInSeconds || 300;
              setOtpModalData((prev) =>
                prev
                  ? {
                      ...prev,
                      resendAvailableAtMs: Date.now() + nextCooldown * 1000,
                      ...(res.success ? { expiresAtMs: Date.now() + nextExpires * 1000 } : {})
                    }
                  : prev
              );
            }}
            onVerified={(res) => {
              if (res.verificationToken) {
                setVerifiedEmail(otpModalData.email);
                setEmailVerificationToken(res.verificationToken);
                setIsOtpModalOpen(false);
                setEmailError('');
                setError('');
              }
            }}
          />
        )}
      </Modal>
    </div>
  );
};

export const Verify: React.FC = () => {
  const { sendOTP, user } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();

  const params = new URLSearchParams(location.search);
  const state = (location.state as { email?: string; purpose?: string; maskedEmail?: string } | null) || null;
  const initialEmail = state?.email || params.get('email') || user?.email || '';
  const initialPurpose = state?.purpose || params.get('purpose') || 'signup_verification';

  const [email, setEmail] = useState(initialEmail);
  const [otpRequested, setOtpRequested] = useState(Boolean(initialEmail));
  const [maskedEmail, setMaskedEmail] = useState(state?.maskedEmail || '');
  const [cooldownSeconds, setCooldownSeconds] = useState(0);
  const [expiresInSeconds, setExpiresInSeconds] = useState(300);
  const [statusMsg, setStatusMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [loading, setLoading] = useState(false);

  const handleRequestOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setStatusMsg('');
    setLoading(true);
    const res = await sendOTP(email.trim(), initialPurpose);
    setLoading(false);
    if (res.success || res.code === 'OTP_COOLDOWN_ACTIVE') {
      setMaskedEmail(res.maskedEmail || email.trim());
      setCooldownSeconds(res.retryAfterSeconds || res.cooldownSeconds || 60);
      setExpiresInSeconds(res.expiresInSeconds || 300);
      setStatusMsg(res.message || 'Verification code sent to your email.');
      setOtpRequested(true);
    } else {
      setErrorMsg(res.error || 'Could not send verification code.');
    }
  };

  return (
    <div style={{ maxWidth: '480px', margin: '48px auto', padding: '0 20px' }} className="animate-fade-in">
      <Card
        className="gold-hairline-top"
        title={
          <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
            <h2 style={{ fontSize: '1.35rem', fontWeight: 800, color: 'var(--text-main)', margin: 0 }}>
              Verify Email via OTP
            </h2>
            <p style={{ fontSize: '0.84rem', color: 'var(--text-muted)', margin: 0 }}>
              Enter your 6-digit verification code sent from Jivexa Health.
            </p>
          </div>
        }
        style={{ padding: '28px 30px', borderRadius: '20px', boxShadow: 'var(--shadow-xl)' }}
      >
        {otpRequested && email ? (
          <OtpVerificationPanel
            email={email}
            maskedEmail={maskedEmail}
            purpose={initialPurpose}
            initialMessage={statusMsg}
            initialCooldownSeconds={cooldownSeconds}
            initialExpiresInSeconds={expiresInSeconds}
            onVerified={(res) => {
              const roleTarget = res.role === 'DOCTOR' ? '/doctor/dashboard' : '/patient/dashboard';
              navigate(roleTarget, { replace: true });
            }}
            onBack={() => setOtpRequested(false)}
            backLabel="Change email address"
          />
        ) : (
          <form onSubmit={handleRequestOtp} style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
            {errorMsg && (
              <div style={{ color: 'var(--error)', backgroundColor: 'var(--error-light)', padding: '10px 14px', borderRadius: '10px', fontSize: '0.84rem', fontWeight: 600 }}>
                {errorMsg}
              </div>
            )}
            <Input
              label="Account Email Address *"
              type="email"
              placeholder="name@domain.com"
              icon={<Mail size={16} />}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />
            <Button type="submit" isLoading={loading} fullWidth style={{ height: '46px', fontWeight: 800 }}>
              Send 6-Digit Verification OTP
            </Button>
          </form>
        )}
      </Card>
    </div>
  );
};

export const ForgotPassword: React.FC = () => {
  const { resetPassword, completePasswordReset } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [resetToken, setResetToken] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [step, setStep] = useState<'request' | 'confirm'>('request');
  const [msg, setMsg] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleRequestReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    setMsg('');
    const res = await resetPassword(email);
    setLoading(false);
    if (res.success) {
      setMsg(res.message || 'If an account matches that email, password reset instructions have been sent.');
      setStep('confirm');
    } else {
      setError(res.error || 'Password reset request failed.');
    }
  };

  const handleConfirmReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    setMsg('');
    const res = await completePasswordReset(email, resetToken, newPassword);
    setLoading(false);
    if (res.success) {
      setMsg(res.message || 'Password updated securely. Redirecting to login...');
      setTimeout(() => navigate('/login', { replace: true }), 1200);
    } else {
      setError(res.error || 'Invalid or expired reset token.');
    }
  };

  return (
    <div style={{ maxWidth: '460px', margin: '56px auto', padding: '0 20px' }} className="animate-fade-in">
      <Card
        className="gold-hairline-top"
        title={
          <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
            <span className="gold-accent-pill" style={{ width: 'fit-content', fontSize: '0.68rem', textTransform: 'uppercase' }}>
              Account Security
            </span>
            <h2 style={{ fontSize: '1.35rem', fontWeight: 800, color: 'var(--text-main)', margin: '6px 0 0 0' }}>
              Reset Account Password
            </h2>
            <p style={{ fontSize: '0.84rem', color: 'var(--text-muted)', fontWeight: 400, margin: 0 }}>
              Verify your registered email address to receive a secure password reset token.
            </p>
          </div>
        }
        style={{ padding: '28px 30px', borderRadius: '20px', boxShadow: 'var(--shadow-xl)' }}
      >
        {step === 'request' ? (
          <form onSubmit={handleRequestReset} style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
            {msg && <div style={{ color: '#15803d', backgroundColor: '#dcfce7', padding: '10px 14px', borderRadius: '10px', fontSize: '0.86rem', fontWeight: 700 }}>{msg}</div>}
            {error && <div style={{ color: 'var(--error)', backgroundColor: 'var(--error-light)', padding: '10px 14px', borderRadius: '10px', fontSize: '0.86rem', fontWeight: 600 }}>{error}</div>}
            <Input label="Email Address" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
            <Button type="submit" isLoading={loading} style={{ borderRadius: '12px', fontWeight: 800 }}>Send Reset Instructions</Button>
          </form>
        ) : (
          <form onSubmit={handleConfirmReset} style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
            {msg && <div style={{ color: '#15803d', backgroundColor: '#dcfce7', padding: '10px 14px', borderRadius: '10px', fontSize: '0.86rem', fontWeight: 700 }}>{msg}</div>}
            {error && <div style={{ color: 'var(--error)', backgroundColor: 'var(--error-light)', padding: '10px 14px', borderRadius: '10px', fontSize: '0.86rem', fontWeight: 600 }}>{error}</div>}
            <Input label="Email Address" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
            <Input label="Reset Token" value={resetToken} onChange={(e) => setResetToken(e.target.value)} placeholder="Paste token from email" required />
            <Input label="New Password" type="password" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} placeholder="Minimum 8 characters" required />
            <Button type="submit" isLoading={loading} style={{ borderRadius: '12px', fontWeight: 800 }}>Set New Password</Button>
            <Button type="button" variant="ghost" onClick={() => setStep('request')}>Request Another Token</Button>
          </form>
        )}
      </Card>
    </div>
  );
};
