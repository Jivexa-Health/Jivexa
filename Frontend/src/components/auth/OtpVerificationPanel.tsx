import React, { useEffect, useState } from 'react';
import { MailCheck, ShieldCheck, RefreshCw, ArrowLeft, AlertTriangle, Clock } from 'lucide-react';
import { useAuth, AuthActionResult } from '../../context/AuthContext';
import { Input } from '../ui/Input';
import { Button } from '../ui/Button';

export interface OtpVerificationPanelProps {
  email: string;
  maskedEmail?: string;
  purpose: string;
  initialMessage?: string;
  initialCooldownSeconds?: number;
  initialExpiresInSeconds?: number;
  submitLabel?: string;
  showBackButton?: boolean;
  sendOtpExtra?: { preSignup?: boolean; name?: string };
  onOtpSent?: (result: AuthActionResult) => void;
  onVerified: (result: AuthActionResult) => void;
  onBack?: () => void;
  backLabel?: string;
}

const getPurposeMeta = (purpose: string) => {
  switch (purpose) {
    case 'login_2fa':
      return {
        badge: 'TWO-FACTOR AUTHENTICATION',
        title: 'Enter 6-Digit Security Code',
        subtitle: 'We sent a two-factor verification code to your registered email.'
      };
    case 'login_otp':
      return {
        badge: 'EMAIL OTP SIGN IN',
        title: 'Verify Your Sign-In Code',
        subtitle: 'Enter the 6-digit login code delivered to your email inbox.'
      };
    default:
      return {
        badge: 'EMAIL VERIFICATION',
        title: 'Verify Your Email Address',
        subtitle: 'Enter the 6-digit verification code sent to activate your Jivexa Health account.'
      };
  }
};

const formatCountdown = (totalSeconds: number) => {
  const safe = Math.max(0, totalSeconds);
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
};

export const OtpVerificationPanel: React.FC<OtpVerificationPanelProps> = ({
  email,
  maskedEmail,
  purpose,
  initialMessage = '',
  initialCooldownSeconds = 60,
  initialExpiresInSeconds = 300,
  submitLabel = 'Verify & Continue',
  showBackButton = true,
  sendOtpExtra,
  onOtpSent,
  onVerified,
  onBack,
  backLabel = 'Use a different email'
}) => {
  const { verifyEmail, sendOTP } = useAuth();
  const [otpCode, setOtpCode] = useState('');
  const [cooldownSeconds, setCooldownSeconds] = useState(Math.max(0, initialCooldownSeconds));
  const [expiresSeconds, setExpiresSeconds] = useState(Math.max(0, initialExpiresInSeconds));
  const [errorMsg, setErrorMsg] = useState('');
  const [statusMsg, setStatusMsg] = useState(initialMessage);
  const [isVerifying, setIsVerifying] = useState(false);
  const [isResending, setIsResending] = useState(false);

  const meta = getPurposeMeta(purpose);

  useEffect(() => {
    setCooldownSeconds(Math.max(0, initialCooldownSeconds));
  }, [initialCooldownSeconds, email, purpose]);

  useEffect(() => {
    setExpiresSeconds(Math.max(0, initialExpiresInSeconds));
  }, [initialExpiresInSeconds, email, purpose]);

  useEffect(() => {
    if (cooldownSeconds <= 0 && expiresSeconds <= 0) return;
    const timer = window.setInterval(() => {
      setCooldownSeconds((prev) => (prev > 0 ? prev - 1 : 0));
      setExpiresSeconds((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [cooldownSeconds > 0, expiresSeconds > 0]);

  const handleVerifySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = otpCode.replace(/\D/g, '').slice(0, 6);
    if (cleaned.length !== 6) {
      setErrorMsg('Please enter the complete 6-digit verification code.');
      return;
    }

    setErrorMsg('');
    setIsVerifying(true);
    try {
      const res = await verifyEmail(cleaned, email, purpose);
      if (res.success) {
        onVerified(res);
      } else {
        setErrorMsg(res.error || 'Verification failed. Please check the code and try again.');
      }
    } catch {
      setErrorMsg('Network error verifying OTP code. Please try again.');
    } finally {
      setIsVerifying(false);
    }
  };

  const handleResend = async () => {
    if (cooldownSeconds > 0 || isResending) return;
    setErrorMsg('');
    setIsResending(true);
    try {
      const res = await sendOTP(email, purpose, sendOtpExtra);
      if (res.success) {
        setOtpCode('');
        setCooldownSeconds(res.cooldownSeconds || 60);
        setExpiresSeconds(res.expiresInSeconds || 300);
        setStatusMsg(res.message || `A fresh 6-digit code was sent to ${maskedEmail || email}.`);
        onOtpSent?.(res);
      } else {
        if (res.retryAfterSeconds && res.retryAfterSeconds > 0) {
          setCooldownSeconds(res.retryAfterSeconds);
          onOtpSent?.(res);
        }
        setErrorMsg(res.error || 'Unable to resend verification code.');
      }
    } catch {
      setErrorMsg('Unable to resend verification code. Please try again.');
    } finally {
      setIsResending(false);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
      <div
        style={{
          backgroundColor: 'rgba(16, 185, 129, 0.08)',
          border: '1px solid rgba(5, 150, 105, 0.25)',
          borderRadius: '14px',
          padding: '14px 16px',
          display: 'flex',
          alignItems: 'flex-start',
          gap: '12px'
        }}
      >
        <div
          style={{
            width: '38px',
            height: '38px',
            borderRadius: '10px',
            backgroundColor: 'var(--primary-light)',
            color: 'var(--primary)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            flexShrink: 0
          }}
        >
          <MailCheck size={20} />
        </div>
        <div style={{ flex: 1 }}>
          <span
            style={{
              display: 'inline-block',
              fontSize: '0.66rem',
              fontWeight: 800,
              letterSpacing: '0.07em',
              color: 'var(--primary-dark)',
              marginBottom: '2px'
            }}
          >
            {meta.badge}
          </span>
          <h3 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 800, color: 'var(--text-main)' }}>
            {meta.title}
          </h3>
          <p style={{ margin: '4px 0 0 0', fontSize: '0.82rem', color: 'var(--text-muted)', lineHeight: 1.45 }}>
            {meta.subtitle} Sent to <strong style={{ color: 'var(--text-main)' }}>{maskedEmail || email}</strong>.
          </p>
        </div>
      </div>

      {statusMsg && !errorMsg && (
        <div
          style={{
            backgroundColor: '#ecfdf5',
            border: '1px solid #a7f3d0',
            color: '#065f46',
            padding: '10px 14px',
            borderRadius: '12px',
            fontSize: '0.82rem',
            fontWeight: 600
          }}
        >
          {statusMsg}
        </div>
      )}

      {errorMsg && (
        <div
          style={{
            backgroundColor: 'var(--error-light)',
            border: '1px solid var(--error)',
            padding: '11px 14px',
            borderRadius: '12px',
            color: 'var(--error)',
            fontSize: '0.84rem',
            fontWeight: 600,
            display: 'flex',
            alignItems: 'center',
            gap: '8px'
          }}
        >
          <AlertTriangle size={17} style={{ flexShrink: 0 }} />
          <span>{errorMsg}</span>
        </div>
      )}

      <form onSubmit={handleVerifySubmit} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
        <Input
          label="6-Digit Verification Code *"
          type="text"
          inputMode="numeric"
          autoComplete="one-time-code"
          maxLength={6}
          placeholder="000000"
          icon={<ShieldCheck size={16} />}
          value={otpCode}
          onChange={(e) => {
            const digitsOnly = e.target.value.replace(/\D/g, '').slice(0, 6);
            setOtpCode(digitsOnly);
            if (errorMsg) setErrorMsg('');
          }}
          style={{
            letterSpacing: '0.35em',
            fontWeight: 800,
            fontSize: '1.1rem',
            fontFamily: 'monospace',
            textAlign: 'center'
          }}
          required
        />

        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            fontSize: '0.78rem',
            color: 'var(--text-muted)',
            padding: '0 2px'
          }}
        >
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
            <Clock size={13} />
            {expiresSeconds > 0 ? (
              <span>Code expires in <strong style={{ color: 'var(--text-main)' }}>{formatCountdown(expiresSeconds)}</strong></span>
            ) : (
              <span style={{ color: 'var(--error)', fontWeight: 700 }}>Code expired — request a new one</span>
            )}
          </span>
          <span>Max 5 attempts</span>
        </div>

        <Button
          type="submit"
          isLoading={isVerifying}
          fullWidth
          style={{ height: '46px', fontSize: '0.96rem', fontWeight: 800 }}
        >
          {submitLabel}
        </Button>
      </form>

      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '10px',
          paddingTop: '4px',
          borderTop: '1px solid var(--border)'
        }}
      >
        <Button
          type="button"
          variant="ghost"
          size="sm"
          disabled={cooldownSeconds > 0 || isResending}
          isLoading={isResending}
          onClick={handleResend}
          style={{ fontSize: '0.82rem', fontWeight: 700 }}
        >
          <RefreshCw size={14} />
          {cooldownSeconds > 0 ? `Resend OTP in ${cooldownSeconds}s` : 'Resend OTP'}
        </Button>

        {showBackButton && onBack && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={onBack}
            style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}
          >
            <ArrowLeft size={14} />
            {backLabel}
          </Button>
        )}
      </div>
    </div>
  );
};
