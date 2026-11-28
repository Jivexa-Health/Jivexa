import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { BrandLogo } from '../../components/common/BrandLogo';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { ShieldCheck, Lock, Mail, Eye, EyeOff, AlertTriangle } from 'lucide-react';

export const AdminLogin: React.FC = () => {
  const { isAuthenticated, role, adminLogin } = useAuth();
  const navigate = useNavigate();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    if (isAuthenticated && role === 'ADMIN') {
      navigate('/admin/dashboard', { replace: true });
    }
  }, [isAuthenticated, role, navigate]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail || !password) {
      setErrorMsg('Please enter your administrator email and password.');
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await adminLogin(cleanEmail, password);
      if (res.success && res.role === 'ADMIN') {
        navigate('/admin/dashboard', { replace: true });
      } else {
        setErrorMsg(res.error || 'Authentication failed. Check your administrator credentials.');
      }
    } catch (err: any) {
      setErrorMsg(err.message || 'Unable to reach authentication server.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div
      style={{
        minHeight: '100vh',
        backgroundColor: '#f8fafc',
        backgroundImage:
          'radial-gradient(circle at 20% 20%, rgba(5, 150, 105, 0.08) 0%, transparent 45%), radial-gradient(circle at 80% 80%, rgba(15, 118, 110, 0.08) 0%, transparent 45%)',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '24px'
      }}
    >
      <div
        style={{
          width: '100%',
          maxWidth: '440px',
          backgroundColor: '#ffffff',
          borderRadius: '24px',
          border: '1px solid #e2e8f0',
          boxShadow: '0 20px 50px rgba(15, 23, 42, 0.08)',
          overflow: 'hidden'
        }}
      >
        <div
          style={{
            background: 'linear-gradient(135deg, #0f766e 0%, #059669 100%)',
            padding: '28px 32px',
            color: 'white'
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '16px' }}>
            <BrandLogo size="sm" variant="light" />
            <span
              style={{
                fontSize: '0.68rem',
                fontWeight: 800,
                backgroundColor: 'rgba(255,255,255,0.18)',
                padding: '4px 10px',
                borderRadius: '20px',
                letterSpacing: '0.06em',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '5px'
              }}
            >
              <ShieldCheck size={13} />
              RESTRICTED ACCESS
            </span>
          </div>
          <h1 style={{ margin: 0, fontSize: '1.45rem', fontWeight: 800, color: 'white', letterSpacing: '-0.02em' }}>
            JIVEXA Centralized Admin
          </h1>
          <p style={{ margin: '6px 0 0 0', fontSize: '0.84rem', color: 'rgba(255,255,255,0.85)' }}>
            Authorized healthcare operations, verification &amp; security console.
          </p>
        </div>

        <form onSubmit={handleSubmit} style={{ padding: '32px', display: 'flex', flexDirection: 'column', gap: '18px' }}>
          {errorMsg && (
            <div
              role="alert"
              style={{
                backgroundColor: '#fef2f2',
                border: '1px solid #fecaca',
                color: '#b91c1c',
                borderRadius: '12px',
                padding: '12px 14px',
                fontSize: '0.84rem',
                fontWeight: 600,
                display: 'flex',
                alignItems: 'center',
                gap: '10px'
              }}
            >
              <AlertTriangle size={17} style={{ flexShrink: 0 }} />
              <span>{errorMsg}</span>
            </div>
          )}

          <Input
            label="Administrator Email"
            type="email"
            placeholder="admin@jivexa.in"
            icon={<Mail size={16} />}
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            autoComplete="email"
            required
          />

          <div style={{ position: 'relative' }}>
            <Input
              label="Password"
              type={showPassword ? 'text' : 'password'}
              placeholder="Enter administrator password"
              icon={<Lock size={16} />}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete="current-password"
              required
            />
            <button
              type="button"
              onClick={() => setShowPassword((prev) => !prev)}
              aria-label={showPassword ? 'Hide password' : 'Show password'}
              style={{
                position: 'absolute',
                right: '12px',
                top: '36px',
                background: 'none',
                border: 'none',
                cursor: 'pointer',
                color: '#64748b',
                padding: '4px'
              }}
            >
              {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
            </button>
          </div>

          <Button
            type="submit"
            isLoading={isSubmitting}
            style={{
              width: '100%',
              height: '46px',
              borderRadius: '12px',
              backgroundColor: '#059669',
              fontWeight: 800,
              fontSize: '0.94rem',
              marginTop: '4px'
            }}
          >
            Sign In to Admin Console
          </Button>

          <div
            style={{
              marginTop: '8px',
              paddingTop: '16px',
              borderTop: '1px solid #f1f5f9',
              textAlign: 'center',
              fontSize: '0.76rem',
              color: '#64748b'
            }}
          >
            All administrator login attempts, IP addresses, and console actions are audited and rate-limited.
          </div>
        </form>
      </div>
    </div>
  );
};
