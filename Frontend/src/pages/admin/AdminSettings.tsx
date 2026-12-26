import React, { useState, useEffect, useCallback } from 'react';
import { getAdminSettingsApi, updateAdminSettingsApi, getAdminDatabaseHealthApi } from '../../services/adminService';
import { AdminErrorBanner } from '../../components/admin/AdminErrorBanner';
import { Card } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { Skeleton } from '../../components/ui/Skeleton';
import { Modal } from '../../components/ui/Modal';
import { Toast } from '../../components/ui/Toast';
import { Settings, Save, RefreshCw } from 'lucide-react';

export const AdminSettings: React.FC = () => {
  const [settings, setSettings] = useState<any>({
    maintenanceMode: false,
    maintenanceMessage: '',
    allowDoctorRegistration: true,
    allowPatientRegistration: true,
    requireNmcVerification: true
  });
  const [envInfo, setEnvInfo] = useState<any>(null);
  const [dbHealth, setDbHealth] = useState<any>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [isConfirmOpen, setIsConfirmOpen] = useState(false);
  const [toastMsg, setToastMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [errorStatus, setErrorStatus] = useState<number | undefined>(undefined);

  const loadSettings = useCallback(async () => {
    setIsLoading(true);
    setErrorMsg('');
    setErrorStatus(undefined);
    const [res, healthRes] = await Promise.all([
      getAdminSettingsApi(),
      getAdminDatabaseHealthApi()
    ]);
    if (res.ok && res.data?.settings) {
      setSettings(res.data.settings);
      setEnvInfo(res.data.environmentInfo || null);
    } else {
      setErrorStatus(res.status);
      setErrorMsg(res.data?.error || res.data?.message || 'Failed to load platform settings.');
    }
    if (healthRes.ok && healthRes.data?.health) {
      setDbHealth(healthRes.data.health);
    }
    setIsLoading(false);
  }, []);

  useEffect(() => {
    loadSettings();
  }, [loadSettings]);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    setIsConfirmOpen(true);
  };

  const executeSave = async () => {
    setIsConfirmOpen(false);
    setIsSaving(true);
    const res = await updateAdminSettingsApi(settings);
    setIsSaving(false);
    if (res.ok) {
      setToastMsg('Platform settings saved and audited.');
    } else {
      setToastMsg(`Error: ${res.data?.error || 'Could not update settings'}`);
    }
  };

  const AdminToggleRow = ({
    checked,
    onToggle,
    title,
    subtitle
  }: {
    checked: boolean;
    onToggle: () => void;
    title: string;
    subtitle: string;
  }) => (
    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '16px', padding: '12px 14px', borderRadius: '12px', backgroundColor: 'var(--surface-raised)', border: '1px solid var(--border)' }}>
      <div>
        <div style={{ fontSize: '0.88rem', fontWeight: 700, color: 'var(--text-main)' }}>{title}</div>
        <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)', marginTop: '2px' }}>{subtitle}</div>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={title}
        onClick={onToggle}
        style={{
          width: '46px',
          height: '26px',
          borderRadius: '9999px',
          border: '1px solid',
          borderColor: checked ? 'var(--primary)' : 'var(--border)',
          backgroundColor: checked ? 'var(--primary)' : 'var(--surface)',
          padding: '2px',
          cursor: 'pointer',
          display: 'inline-flex',
          alignItems: 'center',
          justifyContent: checked ? 'flex-end' : 'flex-start',
          transition: 'background-color 0.2s ease',
          flexShrink: 0
        }}
      >
        <span style={{ width: '20px', height: '20px', borderRadius: '50%', backgroundColor: '#ffffff', boxShadow: '0 1px 3px rgba(0,0,0,0.2)' }} />
      </button>
    </div>
  );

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
          <span className="gold-accent-pill" style={{ fontSize: '0.68rem', marginBottom: '8px' }}>Operations Configuration</span>
          <h1 style={{ margin: 0, fontSize: '1.45rem', fontWeight: 800, color: 'var(--text-main)' }}>Platform Settings</h1>
          <p style={{ margin: '4px 0 0 0', fontSize: '0.85rem', color: 'var(--text-muted)' }}>
            Manage registration policies, clinical verification gates, scheduled maintenance advisories, and database diagnostics.
          </p>
        </div>
        <Button variant="outline" onClick={loadSettings} isLoading={isLoading}>
          <RefreshCw size={15} /> Reload
        </Button>
      </div>

      <AdminErrorBanner error={errorMsg} statusCode={errorStatus} onRetry={loadSettings} />

      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1.15fr) minmax(0, 1fr)', gap: '20px', alignItems: 'start' }} className="tablet-stack-grid">
        <Card style={{ padding: '24px', borderRadius: '18px' }}>
          <h3 style={{ margin: '0 0 16px 0', fontSize: '1.05rem', fontWeight: 800, color: 'var(--text-main)', display: 'flex', alignItems: 'center', gap: '8px' }}>
            <Settings size={18} style={{ color: 'var(--primary)' }} /> Operational Governance Controls
          </h3>

          {isLoading ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              {[1, 2, 3, 4].map((idx) => (
                <Skeleton key={idx} width="100%" height="58px" borderRadius="12px" />
              ))}
            </div>
          ) : (
            <form onSubmit={handleSave} style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <AdminToggleRow
                checked={Boolean(settings.requireNmcVerification)}
                onToggle={() => setSettings({ ...settings, requireNmcVerification: !settings.requireNmcVerification })}
                title="Require Admin NMC Verification"
                subtitle="Doctors stay hidden from Patient Find Doctor until approved by an admin."
              />
              <AdminToggleRow
                checked={Boolean(settings.allowDoctorRegistration)}
                onToggle={() => setSettings({ ...settings, allowDoctorRegistration: !settings.allowDoctorRegistration })}
                title="Allow New Doctor Portal Applications"
                subtitle="Accept incoming practitioner registrations into the verification queue."
              />
              <AdminToggleRow
                checked={Boolean(settings.allowPatientRegistration)}
                onToggle={() => setSettings({ ...settings, allowPatientRegistration: !settings.allowPatientRegistration })}
                title="Allow New Patient MVP Registrations"
                subtitle="Permit public patient signups and automatic JHID provisioning."
              />
              <AdminToggleRow
                checked={Boolean(settings.maintenanceMode)}
                onToggle={() => setSettings({ ...settings, maintenanceMode: !settings.maintenanceMode })}
                title="Enable Scheduled Maintenance Banner"
                subtitle="Display maintenance advisory across active patient & doctor sessions."
              />

              <div style={{ marginTop: '4px' }}>
                <Input
                  label="Maintenance Banner Message (Optional)"
                  placeholder="e.g. Scheduled platform maintenance window from 02:00 - 02:30 IST"
                  value={settings.maintenanceMessage || ''}
                  onChange={(e) => setSettings({ ...settings, maintenanceMessage: e.target.value })}
                />
              </div>

              <div style={{ paddingTop: '6px' }}>
                <Button type="submit" isLoading={isSaving}>
                  <Save size={15} /> Save Platform Settings
                </Button>
              </div>
            </form>
          )}
        </Card>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
          {dbHealth && (
            <Card style={{ padding: '22px', borderRadius: '18px' }}>
              <h3 style={{ margin: '0 0 14px 0', fontSize: '1rem', fontWeight: 800, color: 'var(--text-main)' }}>Database Health &amp; Integrity Diagnostics</h3>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px', fontSize: '0.84rem' }} className="grid-2-mobile">
                {[
                  { label: 'Connection', val: dbHealth.databaseConnected ? 'CONNECTED' : dbHealth.databaseStatus || 'DISCONNECTED' },
                  { label: 'Database Name', val: dbHealth.databaseName || 'Unavailable' },
                  { label: 'Collections', val: dbHealth.collectionCount ?? 0 },
                  { label: 'Users', val: dbHealth.userCount ?? 0 },
                  { label: 'Patient Profiles', val: dbHealth.patientProfileCount ?? 0 },
                  { label: 'Doctor Profiles', val: dbHealth.doctorProfileCount ?? 0 },
                  { label: 'Duplicate Email Conflicts', val: dbHealth.duplicateEmailConflicts ?? 0 },
                  { label: 'Missing Profile Refs', val: dbHealth.missingProfileReferences ?? 0 },
                  { label: 'Orphan / Invalid User Refs', val: dbHealth.invalidUserReferences ?? 0 },
                  { label: 'Last Checked', val: dbHealth.lastCheckedAt ? new Date(dbHealth.lastCheckedAt).toLocaleString() : '—' }
                ].map((d) => (
                  <div key={d.label} style={{ padding: '10px 12px', borderRadius: '10px', backgroundColor: 'var(--surface-raised)', border: '1px solid var(--border)' }}>
                    <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)', textTransform: 'uppercase', fontWeight: 700 }}>{d.label}</div>
                    <div className="tabular-nums" style={{ fontWeight: 800, color: 'var(--text-main)', marginTop: '2px' }}>{d.val}</div>
                  </div>
                ))}
              </div>
            </Card>
          )}

          {envInfo && (
            <Card style={{ padding: '20px', borderRadius: '18px' }}>
              <h3 style={{ margin: '0 0 10px 0', fontSize: '0.96rem', fontWeight: 800, color: 'var(--text-main)' }}>Read-Only Runtime Guardrails</h3>
              <div style={{ fontSize: '0.84rem', color: 'var(--text-muted)', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                <div>Environment Mode: <strong style={{ color: 'var(--text-main)' }}>{envInfo.nodeEnv}</strong></div>
                <div>OTP Verification Flag: <strong style={{ color: 'var(--text-main)' }}>{envInfo.otpEnabled ? 'ENABLED' : 'DISABLED (Intentional)'}</strong></div>
                <div className="tabular-nums">Daily Report Limit: <strong style={{ color: 'var(--text-main)' }}>{envInfo.dailyLimits?.dailyReportAnalysisLimit ?? 3}/user/day (12:00 AM IST Reset)</strong></div>
              </div>
            </Card>
          )}
        </div>
      </div>

      <Modal isOpen={isConfirmOpen} onClose={() => setIsConfirmOpen(false)} title="Confirm Operational Settings Update">
        <div style={{ display: 'flex', flexDirection: 'column', gap: '14px', fontSize: '0.88rem' }}>
          <p style={{ margin: 0, color: '#334155' }}>
            Are you sure you want to save these platform governance settings? Changes take effect immediately and are recorded in the security audit log.
          </p>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
            <Button size="sm" variant="outline" onClick={() => setIsConfirmOpen(false)}>Cancel</Button>
            <Button size="sm" isLoading={isSaving} onClick={executeSave}>Confirm &amp; Save</Button>
          </div>
        </div>
      </Modal>

      {toastMsg && <Toast message={toastMsg} onClose={() => setToastMsg('')} />}
    </div>
  );
};
