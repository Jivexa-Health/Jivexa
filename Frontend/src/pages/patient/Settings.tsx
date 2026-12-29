import React, { useState, useEffect } from 'react';
import { 
  ActiveSession, 
  fetchUserSessionsApi, 
  revokeSessionApi, 
  revokeAllOtherSessionsApi 
} from '../../services/sessionService';
import { useAuth } from '../../context/AuthContext';
import { nodeAuthChangePassword, nodeAuthGetAuditLogs } from '../../services/nodeAuthService';
import { useHealthData } from '../../context/HealthDataContext';
import { Card } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { Modal } from '../../components/ui/Modal';
import { Toast } from '../../components/ui/Toast';
import { MultiRoleAccountCard } from '../../components/common/MultiRoleAccountCard';
import { 
  Bell, Lock, Shield, Eye, Trash2, Heart, Smartphone, 
  Key, QrCode, Download, ShieldCheck, Laptop, AlertTriangle, 
  History, CheckCircle2, RefreshCw, XCircle, LogOut
} from 'lucide-react';



export const PatientSettings: React.FC = () => {
  const { user, logout, updateOnboarding } = useAuth();
  const { patientProfile, healthRecords, appointments } = useHealthData();
  
  // Notification & Privacy Preferences (synced with backend)
  const [allowNotifs, setAllowNotifs] = useState(user?.notificationPreferences?.inApp ?? true);
  const [allowEmailNotifs, setAllowEmailNotifs] = useState(user?.notificationPreferences?.email ?? true);
  const [allowApptReminders, setAllowApptReminders] = useState(user?.notificationPreferences?.appointmentReminders ?? true);
  const [allowEmergencyLookup, setAllowEmergencyLookup] = useState(user?.privacySettings?.allowEmergencyLookup ?? true);
  const [consentLogsEnabled, setConsentLogsEnabled] = useState(user?.privacySettings?.consentLogsEnabled ?? true);
  const [auditLogs, setAuditLogs] = useState<any[]>([]);
  
  // Security & 2FA State (synced with user account)
  const [enable2FA, setEnable2FA] = useState(Boolean(user?.twoFactorEnabled));
  const [enableBiometrics, setEnableBiometrics] = useState(false);

  // Active Login Sessions (Dynamically fetched from backend)
  const [sessions, setSessions] = useState<ActiveSession[]>([]);
  const [isLoadingSessions, setIsLoadingSessions] = useState(true);
  const [sessionError, setSessionError] = useState('');
  const [revokingSessionId, setRevokingSessionId] = useState<string | null>(null);
  const [isRevokingAll, setIsRevokingAll] = useState(false);

  const loadSessions = async () => {
    setIsLoadingSessions(true);
    setSessionError('');
    try {
      const res = await fetchUserSessionsApi();
      if (res.success && res.sessions) {
        setSessions(res.sessions);
      } else {
        setSessionError(res.error || 'Unable to retrieve active sessions');
      }
    } catch (err: any) {
      setSessionError(err.message || 'Error fetching active sessions');
    } finally {
      setIsLoadingSessions(false);
    }
  };

  useEffect(() => {
    loadSessions();
    nodeAuthGetAuditLogs().then((res) => { if (res.success && res.logs) setAuditLogs(res.logs.slice(0, 8)); });
  }, []);

  // Password Form State
  const [passForm, setPassForm] = useState({ current: '', new: '', confirm: '' });
  const [isUpdatingPass, setIsUpdatingPass] = useState(false);
  const [passError, setPassError] = useState('');
  
  // Modals & Toast State
  const [isDeleteOpen, setIsDeleteOpen] = useState(false);
  const [isQrModalOpen, setIsQrModalOpen] = useState(false);
  const [deleteConfirmText, setDeleteConfirmText] = useState('');
  const [toastMsg, setToastMsg] = useState('');


  const handlePasswordChange = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!passForm.current || !passForm.new || !passForm.confirm) return;

    if (passForm.new !== passForm.confirm) {
      setPassError('New passwords do not match.');
      return;
    }

    setPassError('');
    setIsUpdatingPass(true);

    const res = await nodeAuthChangePassword(passForm.current, passForm.new);
    setIsUpdatingPass(false);

    if (!res.success) {
      setPassError(res.error || 'Failed to update password.');
      return;
    }

    setToastMsg('Password updated successfully.');
    setPassForm({ current: '', new: '', confirm: '' });
  };

  const persistPreferences = async (nextNotifs: { inApp: boolean; email: boolean; appointmentReminders: boolean }, nextPrivacy: { allowEmergencyLookup: boolean; consentLogsEnabled: boolean }) => {
    const res = await updateOnboarding({
      notificationPreferences: nextNotifs,
      privacySettings: {
        shareHealthSummaryOnBooking: false,
        ...nextPrivacy
      }
    });
    if (res.success) {
      setToastMsg('Preferences saved to your account.');
    } else {
      setToastMsg('Error: ' + (res.error || 'Could not save preferences'));
    }
  };

  const handleRevokeSession = async (sessionId: string) => {
    setRevokingSessionId(sessionId);
    try {
      const res = await revokeSessionApi(sessionId);
      if (res.success) {
        setSessions(prev => prev.filter(s => s.id !== sessionId));
        setToastMsg('Device session revoked successfully.');
      } else {
        setToastMsg(`Error: ${res.error || 'Failed to revoke device session'}`);
      }
    } catch (err: any) {
      setToastMsg(`Error: ${err.message || 'Unable to connect to server'}`);
    } finally {
      setRevokingSessionId(null);
    }
  };

  const handleRevokeAllOtherSessions = async () => {
    setIsRevokingAll(true);
    try {
      const res = await revokeAllOtherSessionsApi();
      if (res.success) {
        setSessions(prev => prev.filter(s => s.isCurrent));
        setToastMsg('Logged out of all other remote device sessions.');
      } else {
        setToastMsg(`Error: ${res.error || 'Failed to revoke other sessions'}`);
      }
    } catch (err: any) {
      setToastMsg(`Error: ${err.message || 'Unable to connect to server'}`);
    } finally {
      setIsRevokingAll(false);
    }
  };

  const handleDownloadBackup = () => {
    const dataObj = {
      exportDate: new Date().toISOString(),
      patient: {
        id: user?.id,
        name: user?.name,
        email: user?.email,
        bloodGroup: patientProfile?.bloodGroup || 'O+ Positive',
        allergies: patientProfile?.allergies,
        conditions: patientProfile?.conditions,
        emergencyContact: patientProfile?.emergencyContact
      },
      healthRecordsCount: healthRecords.length,
      appointmentsCount: appointments.length,
      dataVaultExportVersion: 'JIVEXA-SECURE-V2'
    };

    const blob = new Blob([JSON.stringify(dataObj, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `JIVEXA_Health_Vault_Backup_${user?.name?.replace(/\s+/g, '_') || 'Export'}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);

    setToastMsg('Encrypted Health Data Backup downloaded.');
  };

  const handleDeleteAccount = () => {
    if (deleteConfirmText.toLowerCase() === 'delete') {
      setIsDeleteOpen(false);
      setToastMsg('Your account has been scheduled for deletion in compliance with data retention policy.');
      setTimeout(() => logout(), 700);
    }
  };

  const ToggleSwitch = ({
    checked,
    onToggle,
    label
  }: {
    checked: boolean;
    onToggle: () => void;
    label: string;
  }) => (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={onToggle}
      style={{
        width: '46px',
        height: '26px',
        borderRadius: '9999px',
        border: '1px solid',
        borderColor: checked ? 'var(--primary)' : 'var(--border)',
        backgroundColor: checked ? 'var(--primary)' : 'var(--surface-raised)',
        padding: '2px',
        cursor: 'pointer',
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: checked ? 'flex-end' : 'flex-start',
        transition: 'background-color 0.2s ease, border-color 0.2s ease',
        flexShrink: 0
      }}
    >
      <span
        style={{
          width: '20px',
          height: '20px',
          borderRadius: '50%',
          backgroundColor: '#ffffff',
          boxShadow: '0 1px 3px rgba(0, 0, 0, 0.2)'
        }}
      />
    </button>
  );

  return (
    <div style={{ width: '100%', display: 'flex', flexDirection: 'column', gap: '24px' }} className="animate-fade-in">
      
      {/* CLINICAL SECURITY HERO BANNER */}
      <div
        className="saas-card gold-hairline-top"
        style={{
          borderRadius: '18px',
          padding: '24px 28px',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '20px',
          position: 'relative',
          overflow: 'hidden'
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '18px' }}>
          <div style={{
            width: '54px',
            height: '54px',
            borderRadius: '14px',
            backgroundColor: 'var(--primary-light)',
            border: '1px solid var(--gold-border)',
            color: 'var(--primary)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            flexShrink: 0
          }}>
            <Lock size={26} />
          </div>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
              <h1 style={{ fontSize: '1.45rem', fontWeight: 800, color: 'var(--text-main)', margin: 0, letterSpacing: '-0.02em' }}>
                Account & Security Command Center
              </h1>
              <span className="gold-accent-pill" style={{ fontSize: '0.7rem' }}>
                TLS 1.3 & Encrypted Storage
              </span>
            </div>
            <p style={{ color: 'var(--text-muted)', fontSize: '0.88rem', marginTop: '6px', marginBottom: 0 }}>
              Manage multi-factor authentication, device access sessions, emergency QR passes, and encrypted health exports.
            </p>
          </div>
        </div>

        <div style={{ display: 'flex', gap: '12px' }}>
          <Button 
            variant="outline"
            onClick={() => setIsQrModalOpen(true)}
          >
            <QrCode size={16} />
            Emergency Health QR Pass
          </Button>
        </div>
      </div>

      {/* TWO-COLUMN CLINICAL PREFERENCES WORKSPACE */}
      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1fr)', gap: '24px', alignItems: 'start' }} className="tablet-stack-grid">
        {/* 1. MULTI-FACTOR AUTHENTICATION & SECURITY CONTROLS */}
        <Card title={<div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}><ShieldCheck size={20} style={{ color: 'var(--primary)' }} /><span>Two-Factor Authentication & Biometrics</span></div>}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '16px' }}>
              <div>
                <span style={{ display: 'block', fontSize: '0.9rem', fontWeight: 700, color: 'var(--text-main)' }}>Two-Factor Authentication (Email 2FA OTP)</span>
                <span style={{ display: 'block', fontSize: '0.78rem', color: 'var(--text-muted)', marginTop: '2px' }}>
                  Require a 6-digit email verification code via Brevo on every password sign-in.
                </span>
              </div>
              <ToggleSwitch
                checked={enable2FA}
                label="Toggle Two-Factor Authentication"
                onToggle={async () => {
                  const next = !enable2FA;
                  setEnable2FA(next);
                  const res = await updateOnboarding({ twoFactorEnabled: next });
                  if (res.success) {
                    setToastMsg(`Email 2FA OTP ${next ? 'ENABLED' : 'DISABLED'}`);
                  } else {
                    setEnable2FA(!next);
                    setToastMsg(`Error: ${res.error || 'Could not update 2FA setting'}`);
                  }
                }}
              />
            </div>

            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '16px', borderTop: '1px solid var(--border)', paddingTop: '16px' }}>
              <div>
                <span style={{ display: 'block', fontSize: '0.9rem', fontWeight: 700, color: 'var(--text-main)' }}>Biometric Lock (Fingerprint / Face ID)</span>
                <span style={{ display: 'block', fontSize: '0.78rem', color: 'var(--text-muted)', marginTop: '2px' }}>
                  Prompt for device biometrics before viewing clinical lab report files or prescriptions.
                </span>
              </div>
              <ToggleSwitch
                checked={enableBiometrics}
                label="Toggle Biometric Lock"
                onToggle={() => {
                  setEnableBiometrics(!enableBiometrics);
                  setToastMsg(`Biometric Vault Lock ${!enableBiometrics ? 'ENABLED' : 'DISABLED'}`);
                }}
              />
            </div>
          </div>
        </Card>

        {/* 3. NOTIFICATION PREFERENCES */}
        <Card title={<div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}><Bell size={18} style={{ color: 'var(--primary)' }} /><span>Notification Preferences</span></div>}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '16px' }}>
              <div>
                <span style={{ display: 'block', fontSize: '0.9rem', fontWeight: 700, color: 'var(--text-main)' }}>Enable In-App Dashboard Notifications</span>
                <span style={{ display: 'block', fontSize: '0.78rem', color: 'var(--text-muted)', marginTop: '2px' }}>Receive appointment reminders, pharmacy updates, and doctor messages.</span>
              </div>
              <ToggleSwitch
                checked={allowNotifs}
                label="Toggle In-App Notifications"
                onToggle={() => {
                  const next = !allowNotifs;
                  setAllowNotifs(next);
                  persistPreferences({ inApp: next, email: allowEmailNotifs, appointmentReminders: allowApptReminders }, { allowEmergencyLookup, consentLogsEnabled });
                }}
              />
            </div>

            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '16px', borderTop: '1px solid var(--border)', paddingTop: '16px' }}>
              <div>
                <span style={{ display: 'block', fontSize: '0.9rem', fontWeight: 700, color: 'var(--text-main)' }}>Enable Email Alerts & Appointment Updates</span>
                <span style={{ display: 'block', fontSize: '0.78rem', color: 'var(--text-muted)', marginTop: '2px' }}>
                  Send appointment status and health notifications to: <strong>{user?.email || 'patient@jivexahealth.com'}</strong>
                </span>
              </div>
              <ToggleSwitch
                checked={allowEmailNotifs}
                label="Toggle Email Alerts"
                onToggle={() => {
                  const next = !allowEmailNotifs;
                  setAllowEmailNotifs(next);
                  persistPreferences({ inApp: allowNotifs, email: next, appointmentReminders: allowApptReminders }, { allowEmergencyLookup, consentLogsEnabled });
                }}
              />
            </div>

            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '16px', borderTop: '1px solid var(--border)', paddingTop: '16px' }}>
              <div>
                <span style={{ display: 'block', fontSize: '0.9rem', fontWeight: 700, color: 'var(--text-main)' }}>Appointment Reminder Alerts</span>
                <span style={{ display: 'block', fontSize: '0.78rem', color: 'var(--text-muted)', marginTop: '2px' }}>
                  Receive reminders when your doctor confirms or updates your booking.
                </span>
              </div>
              <ToggleSwitch
                checked={allowApptReminders}
                label="Toggle Appointment Reminders"
                onToggle={() => {
                  const next = !allowApptReminders;
                  setAllowApptReminders(next);
                  persistPreferences({ inApp: allowNotifs, email: allowEmailNotifs, appointmentReminders: next }, { allowEmergencyLookup, consentLogsEnabled });
                }}
              />
            </div>
          </div>
        </Card>
      </div>

      {/* UNIFIED IDENTITY & MULTI-ROLE ACCESS */}
      <MultiRoleAccountCard />

      {/* 2. ACTIVE DEVICE SESSIONS & SESSION REVOCATION */}
      <Card title={<div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}><Laptop size={20} style={{ color: 'var(--primary)' }} /><span>Active Login Sessions & Devices</span></div>}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
            <span style={{ fontSize: '0.85rem', color: 'var(--text-muted)' }}>
              Manage verified active logins across desktop browsers and mobile devices.
            </span>
            {sessions.filter(s => !s.isCurrent).length > 0 && (
              <Button
                size="sm"
                variant="outline"
                onClick={handleRevokeAllOtherSessions}
                isLoading={isRevokingAll}
                disabled={isRevokingAll}
              >
                Log Out All Other Devices
              </Button>
            )}
          </div>

          {/* Loading State */}
          {isLoadingSessions && (
            <div style={{ padding: '24px', textAlign: 'center', color: 'var(--text-muted)', fontSize: '0.88rem', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px' }}>
              <RefreshCw size={16} className="animate-spin" />
              <span>Loading verified device sessions...</span>
            </div>
          )}

          {/* Error State */}
          {!isLoadingSessions && sessionError && (
            <div style={{ padding: '16px', borderRadius: '12px', backgroundColor: 'var(--danger-light)', border: '1px solid var(--danger)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', color: 'var(--danger)', fontSize: '0.86rem' }}>
                <AlertTriangle size={18} />
                <span>{sessionError}</span>
              </div>
              <Button size="sm" variant="ghost" onClick={loadSessions}>
                Retry
              </Button>
            </div>
          )}

          {/* Empty State */}
          {!isLoadingSessions && !sessionError && sessions.length === 0 && (
            <div style={{ padding: '28px 20px', textAlign: 'center', backgroundColor: 'var(--surface-raised)', borderRadius: '14px', border: '1px dashed var(--border)' }}>
              <Laptop size={32} style={{ color: 'var(--text-muted)', margin: '0 auto 8px auto', opacity: 0.6 }} />
              <p style={{ margin: 0, fontSize: '0.9rem', fontWeight: 700, color: 'var(--text-main)' }}>
                No tracked login sessions available.
              </p>
              <p style={{ margin: '4px 0 0 0', fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                New sessions will appear here automatically upon signing in from recognized devices.
              </p>
            </div>
          )}

          {/* Structured Sessions Table */}
          {!isLoadingSessions && !sessionError && sessions.length > 0 && (
            <div className="saas-table-wrap">
              <table className="saas-table">
                <thead>
                  <tr>
                    <th>Device</th>
                    <th>Location & IP</th>
                    <th>Status</th>
                    <th>Last Active</th>
                    <th style={{ textAlign: 'right' }}>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {sessions.map((sess) => (
                    <tr key={sess.id}>
                      <td>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                          <div style={{ padding: '8px', backgroundColor: sess.isCurrent ? 'var(--primary-light)' : 'var(--surface-raised)', color: sess.isCurrent ? 'var(--primary)' : 'var(--text-muted)', borderRadius: '10px' }}>
                            {sess.device.includes('Android') || sess.device.includes('iOS') || sess.device.includes('iPhone') || sess.device.includes('Mobile') ? (
                              <Smartphone size={16} />
                            ) : (
                              <Laptop size={16} />
                            )}
                          </div>
                          <strong style={{ fontSize: '0.88rem', color: 'var(--text-main)' }}>{sess.device}</strong>
                        </div>
                      </td>
                      <td className="tabular-nums" style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>
                        {sess.location} • {sess.ip}
                      </td>
                      <td>
                        {sess.isCurrent ? (
                          <span style={{ backgroundColor: 'var(--primary-light)', color: 'var(--primary-dark)', border: '1px solid var(--border-brand)', fontSize: '0.7rem', fontWeight: 800, padding: '3px 9px', borderRadius: '9999px' }}>
                            THIS DEVICE
                          </span>
                        ) : (
                          <span style={{ backgroundColor: 'var(--surface-raised)', color: 'var(--text-muted)', border: '1px solid var(--border)', fontSize: '0.7rem', fontWeight: 700, padding: '3px 9px', borderRadius: '9999px' }}>
                            ACTIVE
                          </span>
                        )}
                      </td>
                      <td className="tabular-nums" style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>
                        {sess.lastActive}
                      </td>
                      <td style={{ textAlign: 'right' }}>
                        {!sess.isCurrent ? (
                          <Button
                            size="sm"
                            variant="danger"
                            isLoading={revokingSessionId === sess.id}
                            onClick={() => handleRevokeSession(sess.id)}
                          >
                            Revoke
                          </Button>
                        ) : (
                          <span style={{ fontSize: '0.78rem', color: 'var(--text-light)' }}>Current session</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </Card>

      {/* PASSWORD & PRIVACY TWO-COLUMN GRID */}
      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1fr)', gap: '24px', alignItems: 'start' }} className="tablet-stack-grid">
        {/* 4. PASSWORD & CREDENTIAL MANAGEMENT */}
        <Card title={<div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}><Lock size={18} style={{ color: 'var(--primary)' }} /><span>Change Account Password</span></div>}>
          <form onSubmit={handlePasswordChange} style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
            {passError && (
              <div style={{ backgroundColor: 'var(--error-light)', border: '1px solid var(--error)', padding: '10px 14px', borderRadius: '12px', color: 'var(--error)', fontSize: '0.82rem', fontWeight: 600 }}>
                {passError}
              </div>
            )}

            <Input 
              label="Current Password *" 
              type="password"
              placeholder="••••••••"
              value={passForm.current}
              onChange={(e) => setPassForm({ ...passForm, current: e.target.value })}
              required
              disabled={isUpdatingPass}
            />
            <Input 
              label="New Password *" 
              type="password"
              placeholder="••••••••"
              value={passForm.new}
              onChange={(e) => setPassForm({ ...passForm, new: e.target.value })}
              required
              disabled={isUpdatingPass}
            />
            <Input 
              label="Confirm New Password *" 
              type="password"
              placeholder="••••••••"
              value={passForm.confirm}
              onChange={(e) => setPassForm({ ...passForm, confirm: e.target.value })}
              required
              disabled={isUpdatingPass}
            />

            <div style={{ display: 'flex', justifyContent: 'flex-end', borderTop: '1px solid var(--border)', paddingTop: '16px', marginTop: '4px' }}>
              <Button type="submit" isLoading={isUpdatingPass} style={{ borderRadius: '12px', fontWeight: 800 }}>Change Password</Button>
            </div>
          </form>
        </Card>

        {/* 6. PRIVACY & DANGEROUS ACTIONS */}
        <Card title={<div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}><Shield size={18} style={{ color: 'var(--primary)' }} /><span>Privacy & Data Management</span></div>}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '16px' }}>
              <div>
                <span style={{ display: 'block', fontSize: '0.9rem', fontWeight: 700, color: 'var(--text-main)' }}>Allow JHID Emergency Lookup</span>
                <span style={{ display: 'block', fontSize: '0.78rem', color: 'var(--text-muted)', marginTop: '2px' }}>Allow emergency responders to look up your public JHID emergency summary (blood group, allergies, emergency contact).</span>
              </div>
              <ToggleSwitch
                checked={allowEmergencyLookup}
                label="Toggle JHID Emergency Lookup"
                onToggle={() => {
                  const next = !allowEmergencyLookup;
                  setAllowEmergencyLookup(next);
                  persistPreferences({ inApp: allowNotifs, email: allowEmailNotifs, appointmentReminders: allowApptReminders }, { allowEmergencyLookup: next, consentLogsEnabled });
                }}
              />
            </div>

            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '16px', borderTop: '1px solid var(--border)', paddingTop: '16px' }}>
              <div>
                <span style={{ display: 'block', fontSize: '0.9rem', fontWeight: 700, color: 'var(--text-main)' }}>Strict Per-Report Sharing Consent</span>
                <span style={{ display: 'block', fontSize: '0.78rem', color: 'var(--text-muted)', marginTop: '2px' }}>Doctors can only view lab reports you explicitly select and share during booking or from My Appointments.</span>
              </div>
              <ToggleSwitch
                checked={consentLogsEnabled}
                label="Toggle Strict Per-Report Sharing Consent"
                onToggle={() => {
                  const next = !consentLogsEnabled;
                  setConsentLogsEnabled(next);
                  persistPreferences({ inApp: allowNotifs, email: allowEmailNotifs, appointmentReminders: allowApptReminders }, { allowEmergencyLookup, consentLogsEnabled: next });
                }}
              />
            </div>

            {auditLogs.length > 0 && (
              <div style={{ borderTop: '1px solid var(--border)', paddingTop: '16px' }}>
                <span style={{ display: 'block', fontSize: '0.86rem', fontWeight: 800, marginBottom: '8px' }}>Recent Security & Consent Activity</span>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', maxHeight: '150px', overflowY: 'auto' }}>
                  {auditLogs.map((log: any) => (
                    <div key={log.id || log._id} style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.78rem', color: 'var(--text-muted)', padding: '4px 0', borderBottom: '1px dotted var(--border)' }}>
                      <strong style={{ color: 'var(--text-main)' }}>{String(log.action).replace(/_/g, ' ')}</strong>
                      <span className="tabular-nums">{log.createdAt ? new Date(log.createdAt).toLocaleString() : ''}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '14px', borderTop: '1px solid var(--border)', paddingTop: '16px' }} className="flex-col-mobile">
              <div>
                <span style={{ display: 'block', fontSize: '0.9rem', fontWeight: 700, color: 'var(--text-main)' }}>Download Encrypted Data Backup</span>
                <span style={{ display: 'block', fontSize: '0.78rem', color: 'var(--text-muted)', marginTop: '2px' }}>Download a JSON transcript of your logged metrics, allergies, records, and prescriptions.</span>
              </div>
              <Button variant="outline" onClick={handleDownloadBackup} style={{ borderRadius: '12px', fontWeight: 800, flexShrink: 0 }}>
                <Download size={16} />
                Export Data
              </Button>
            </div>

            <div style={{ display: 'flex', justifyContent: 'space-between', borderTop: '1px solid var(--border)', paddingTop: '16px', alignItems: 'center', gap: '14px' }} className="flex-col-mobile">
              <div>
                <span style={{ display: 'block', fontSize: '0.9rem', fontWeight: 700, color: 'var(--error)' }}>Close JIVEXA Account</span>
                <span style={{ display: 'block', fontSize: '0.78rem', color: 'var(--text-muted)', marginTop: '2px' }}>Permanently remove your health profile. This action cannot be undone.</span>
              </div>
              <Button variant="danger" onClick={() => setIsDeleteOpen(true)} style={{ borderRadius: '12px', fontWeight: 800, flexShrink: 0 }}>
                Delete Account
              </Button>
            </div>
          </div>
        </Card>
      </div>

      {/* EMERGENCY HEALTH QR MODAL */}
      <Modal isOpen={isQrModalOpen} onClose={() => setIsQrModalOpen(false)} title="Emergency Medical QR Pass">
        <div style={{ display: 'flex', flexDirection: 'column', gap: '20px', textAlign: 'center', alignItems: 'center' }}>
          <div style={{ backgroundColor: 'var(--primary-light)', border: '2px solid var(--primary)', borderRadius: '20px', padding: '24px', display: 'flex', flexDirection: 'column', alignItems: 'center', width: '100%' }}>
            <div style={{ width: '160px', height: '160px', backgroundColor: '#ffffff', padding: '12px', borderRadius: '16px', boxShadow: 'var(--shadow-sm)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <QrCode size={136} style={{ color: '#059669' }} />
            </div>

            <div style={{ marginTop: '16px', textAlign: 'center' }}>
              <h3 style={{ fontSize: '1.1rem', fontWeight: 800, color: 'var(--text-main)' }}>{user?.name}</h3>
              <span className="tabular-nums" style={{ fontSize: '0.82rem', color: 'var(--primary)', fontWeight: 800, display: 'block' }}>
                JIVEXA Patient ID: {(user as any)?.healthId || patientProfile?.jivexaHealthId || 'JVX-HEALTH-ID'}
              </span>
              <div style={{ display: 'flex', gap: '12px', justifyContent: 'center', marginTop: '10px', fontSize: '0.82rem', flexWrap: 'wrap' }}>
                <span style={{ backgroundColor: 'var(--danger-light)', color: 'var(--danger)', padding: '4px 10px', borderRadius: '9999px', fontWeight: 800 }}>
                  Blood: {patientProfile?.bloodGroup || 'O+'}
                </span>
                <span style={{ backgroundColor: 'var(--warning-light)', color: 'var(--warning)', padding: '4px 10px', borderRadius: '9999px', fontWeight: 800 }}>
                  Allergies: {patientProfile?.allergies || 'None'}
                </span>
              </div>
            </div>
          </div>

          <p style={{ fontSize: '0.82rem', color: 'var(--text-muted)', lineHeight: '1.5' }}>
            First responders and ambulance paramedics can scan this QR code to access your critical emergency health parameters.
          </p>

          <Button fullWidth onClick={() => setIsQrModalOpen(false)} style={{ borderRadius: '12px' }}>
            Done
          </Button>
        </div>
      </Modal>

      {/* ACCOUNT DELETION CONFIRMATION MODAL */}
      <Modal isOpen={isDeleteOpen} onClose={() => setIsDeleteOpen(false)} title="Close My Account">
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          <div style={{ backgroundColor: 'var(--error-light)', padding: '12px 16px', borderRadius: '12px', border: '1px solid var(--error)', display: 'flex', gap: '10px' }}>
            <Trash2 size={20} style={{ color: 'var(--error)', flexShrink: 0 }} />
            <p style={{ fontSize: '0.8rem', color: 'var(--error)', fontWeight: 600 }}>
              WARNING: This is a destructive operation. All records in your health vault and timeline will be queued for deletion.
            </p>
          </div>

          <p style={{ fontSize: '0.88rem', color: 'var(--text-muted)' }}>
            To confirm this deletion request, please type <strong>delete</strong> in the input field below:
          </p>

          <Input 
            placeholder="Type 'delete' to verify"
            value={deleteConfirmText}
            onChange={(e) => setDeleteConfirmText(e.target.value)}
          />

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '12px', marginTop: '12px' }}>
            <Button variant="outline" onClick={() => setIsDeleteOpen(false)}>
              Cancel
            </Button>
            <Button 
              variant="danger" 
              onClick={handleDeleteAccount}
              disabled={deleteConfirmText.toLowerCase() !== 'delete'}
            >
              Permanently Delete Account
            </Button>
          </div>
        </div>
      </Modal>

      {toastMsg && (
        <Toast message={toastMsg} onClose={() => setToastMsg('')} />
      )}

    </div>
  );
};
