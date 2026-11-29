import React, { useState, useEffect, useCallback } from 'react';
import { getAdminSettingsApi, updateAdminSettingsApi } from '../../services/adminService';
import { AdminErrorBanner } from '../../components/admin/AdminErrorBanner';
import { Card } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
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
    const res = await getAdminSettingsApi();
    if (res.ok && res.data?.settings) {
      setSettings(res.data.settings);
      setEnvInfo(res.data.environmentInfo || null);
    } else {
      setErrorStatus(res.status);
      setErrorMsg(res.data?.error || res.data?.message || 'Failed to load platform settings.');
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

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
        <div>
          <span style={{ fontSize: '0.74rem', fontWeight: 800, color: '#059669', textTransform: 'uppercase' }}>Operations Configuration</span>
          <h1 style={{ margin: '4px 0 0 0', fontSize: '1.5rem', fontWeight: 800 }}>Platform Settings</h1>
        </div>
        <Button variant="outline" onClick={loadSettings} isLoading={isLoading}>
          <RefreshCw size={15} /> Reload
        </Button>
      </div>

      <AdminErrorBanner error={errorMsg} statusCode={errorStatus} onRetry={loadSettings} />

      <Card style={{ padding: '24px', borderRadius: '18px' }}>
        <h3 style={{ margin: '0 0 16px 0', fontSize: '1.05rem', fontWeight: 800, display: 'flex', alignItems: 'center', gap: '8px' }}>
          <Settings size={18} style={{ color: '#059669' }} /> Operational Governance Controls
        </h3>

        <form onSubmit={handleSave} style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          <label style={{ display: 'flex', alignItems: 'center', gap: '10px', cursor: 'pointer', fontSize: '0.9rem', fontWeight: 600 }}>
            <input
              type="checkbox"
              checked={Boolean(settings.requireNmcVerification)}
              onChange={(e) => setSettings({ ...settings, requireNmcVerification: e.target.checked })}
            />
            Require Admin NMC Verification Before Doctors Appear in Patient Find Doctor
          </label>

          <label style={{ display: 'flex', alignItems: 'center', gap: '10px', cursor: 'pointer', fontSize: '0.9rem', fontWeight: 600 }}>
            <input
              type="checkbox"
              checked={Boolean(settings.allowDoctorRegistration)}
              onChange={(e) => setSettings({ ...settings, allowDoctorRegistration: e.target.checked })}
            />
            Allow New Doctor Portal Applications
          </label>

          <label style={{ display: 'flex', alignItems: 'center', gap: '10px', cursor: 'pointer', fontSize: '0.9rem', fontWeight: 600 }}>
            <input
              type="checkbox"
              checked={Boolean(settings.allowPatientRegistration)}
              onChange={(e) => setSettings({ ...settings, allowPatientRegistration: e.target.checked })}
            />
            Allow New Patient MVP Registrations
          </label>

          <label style={{ display: 'flex', alignItems: 'center', gap: '10px', cursor: 'pointer', fontSize: '0.9rem', fontWeight: 600 }}>
            <input
              type="checkbox"
              checked={Boolean(settings.maintenanceMode)}
              onChange={(e) => setSettings({ ...settings, maintenanceMode: e.target.checked })}
            />
            Enable Scheduled Maintenance Banner
          </label>

          <Input
            label="Maintenance Banner Message (Optional)"
            placeholder="e.g. Scheduled platform maintenance window from 02:00 - 02:30 IST"
            value={settings.maintenanceMessage || ''}
            onChange={(e) => setSettings({ ...settings, maintenanceMessage: e.target.value })}
          />

          <div>
            <Button type="submit" isLoading={isSaving}>
              <Save size={15} /> Save Platform Settings
            </Button>
          </div>
        </form>
      </Card>

      {envInfo && (
        <Card style={{ padding: '20px', borderRadius: '18px' }}>
          <h3 style={{ margin: '0 0 10px 0', fontSize: '0.96rem', fontWeight: 800 }}>Read-Only Runtime Guardrails</h3>
          <div style={{ fontSize: '0.84rem', color: '#475569', display: 'flex', flexDirection: 'column', gap: '6px' }}>
            <div>Environment Mode: <strong>{envInfo.nodeEnv}</strong></div>
            <div>OTP Verification Flag: <strong>{envInfo.otpEnabled ? 'ENABLED' : 'DISABLED (Intentional)'}</strong></div>
            <div>Daily Report Limit: <strong>{envInfo.dailyLimits?.dailyReportAnalysisLimit ?? 3}/user/day (12:00 AM IST Reset)</strong></div>
          </div>
        </Card>
      )}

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
