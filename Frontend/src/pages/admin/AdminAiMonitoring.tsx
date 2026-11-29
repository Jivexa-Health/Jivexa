import React, { useState, useEffect, useCallback } from 'react';
import { getAdminAiMonitoringApi } from '../../services/adminService';
import { AdminErrorBanner } from '../../components/admin/AdminErrorBanner';
import { Card } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { Cpu, RefreshCw, AlertTriangle, CheckCircle2, Zap } from 'lucide-react';

export const AdminAiMonitoring: React.FC = () => {
  const [monitoring, setMonitoring] = useState<any>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');
  const [errorStatus, setErrorStatus] = useState<number | undefined>(undefined);

  const loadData = useCallback(async () => {
    setIsLoading(true);
    setErrorMsg('');
    setErrorStatus(undefined);
    const res = await getAdminAiMonitoringApi();
    if (res.ok && res.data?.monitoring) {
      setMonitoring(res.data.monitoring);
    } else {
      setErrorStatus(res.status);
      setErrorMsg(res.data?.error || res.data?.message || 'Failed to load AI monitoring telemetry.');
    }
    setIsLoading(false);
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const srv = monitoring?.serviceStatus;
  const live = monitoring?.liveMetrics;
  const today = monitoring?.todayUsage;
  const limits = monitoring?.dailyLimits;

  const badgeStyle = (status?: string) => {
    if (status === 'OPERATIONAL' || status === 'CONNECTED') {
      return { bg: '#ecfdf5', color: '#047857', border: '#a7f3d0' };
    }
    if (status === 'DEGRADED') {
      return { bg: '#fffbeb', color: '#b45309', border: '#fde68a' };
    }
    return { bg: '#fef2f2', color: '#b91c1c', border: '#fecaca' };
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
        <div>
          <span style={{ fontSize: '0.74rem', fontWeight: 800, color: '#059669', textTransform: 'uppercase' }}>AI &amp; Infrastructure Health</span>
          <h1 style={{ margin: '4px 0 0 0', fontSize: '1.5rem', fontWeight: 800 }}>AI Usage &amp; System Monitoring</h1>
        </div>
        <Button variant="outline" onClick={loadData} isLoading={isLoading}>
          <RefreshCw size={15} /> Refresh Telemetry
        </Button>
      </div>

      <AdminErrorBanner error={errorMsg} statusCode={errorStatus} onRetry={loadData} />

      {/* Explicit Service Health Status Matrix */}
      <Card style={{ padding: '18px 20px', borderRadius: '18px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px', flexWrap: 'wrap', gap: '8px' }}>
          <h3 style={{ margin: 0, fontSize: '1rem', fontWeight: 800 }}>Live Service Availability Matrix</h3>
          {srv?.resilientModeActive && (
            <span style={{ fontSize: '0.74rem', fontWeight: 800, padding: '4px 10px', borderRadius: '10px', backgroundColor: '#fffbeb', color: '#b45309', border: '1px solid #fde68a' }}>
              LOCAL RESILIENT MODE ACTIVE (MongoDB Atlas Disconnected)
            </span>
          )}
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '12px' }}>
          {[
            { label: 'Gemini API', status: srv?.geminiApiStatus || (srv?.chatbotConfigured ? 'OPERATIONAL' : 'UNAVAILABLE') },
            { label: 'AI Chatbot', status: srv?.aiChatbotStatus || (srv?.chatbotConfigured ? 'OPERATIONAL' : 'UNAVAILABLE') },
            { label: 'Report Analyzer AI', status: srv?.aiReportAnalyzerStatus || (srv?.reportAnalyzerConfigured ? 'OPERATIONAL' : 'UNAVAILABLE') },
            { label: 'Backend Service', status: srv?.backendHealthStatus || 'OPERATIONAL' },
            { label: 'MongoDB Atlas', status: srv?.databaseStatus || (srv?.databaseConnected ? 'CONNECTED' : 'DISCONNECTED') }
          ].map((item) => {
            const st = badgeStyle(item.status);
            return (
              <div key={item.label} style={{ padding: '12px', borderRadius: '12px', border: '1px solid #e2e8f0', backgroundColor: '#f8fafc', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
                <span style={{ fontSize: '0.82rem', fontWeight: 700, color: '#334155' }}>{item.label}</span>
                <span style={{ fontSize: '0.7rem', fontWeight: 800, padding: '3px 8px', borderRadius: '8px', backgroundColor: st.bg, color: st.color, border: `1px solid ${st.border}` }}>
                  {item.status}
                </span>
              </div>
            );
          })}
        </div>
        {srv?.databaseMessage && (
          <div style={{ marginTop: '10px', fontSize: '0.78rem', color: '#64748b' }}>
            Database Note: {srv.databaseMessage} • Server Uptime: {srv?.uptimeSeconds ?? 0}s
          </div>
        )}
      </Card>

      {/* Model & Fallback Status Grid */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '16px' }}>
        <Card style={{ padding: '18px', borderRadius: '16px' }}>
          <div style={{ fontSize: '0.74rem', fontWeight: 700, color: '#64748b' }}>PRIMARY GEMINI MODEL</div>
          <div style={{ fontSize: '1.15rem', fontWeight: 800, color: '#059669', marginTop: '6px' }}>{srv?.primaryModel || 'gemini-2.5-flash'}</div>
          <div style={{ fontSize: '0.78rem', color: '#475569', marginTop: '4px' }}>
            {srv?.chatbotConfigured ? 'Key Active (Masked)' : 'Unconfigured'}
          </div>
        </Card>
        <Card style={{ padding: '18px', borderRadius: '16px' }}>
          <div style={{ fontSize: '0.74rem', fontWeight: 700, color: '#64748b' }}>FALLBACK MODEL</div>
          <div style={{ fontSize: '1.15rem', fontWeight: 800, color: '#0f766e', marginTop: '6px' }}>{srv?.fallbackModel || 'gemini-3.5-flash-lite'}</div>
          <div style={{ fontSize: '0.78rem', color: '#475569', marginTop: '4px' }}>
            Activations: <strong>{live?.fallbackActivations ?? 0}</strong> ({live?.fallbackSuccesses ?? 0} succeeded)
          </div>
        </Card>
        <Card style={{ padding: '18px', borderRadius: '16px' }}>
          <div style={{ fontSize: '0.74rem', fontWeight: 700, color: '#64748b' }}>AVG RESPONSE LATENCY</div>
          <div style={{ fontSize: '1.45rem', fontWeight: 800, marginTop: '6px' }}>{live?.avgLatencyMs ?? 0} ms</div>
          <div style={{ fontSize: '0.78rem', color: '#475569', marginTop: '4px' }}>Last model: {srv?.lastModelUsed || '—'}</div>
        </Card>
        <Card style={{ padding: '18px', borderRadius: '16px' }}>
          <div style={{ fontSize: '0.74rem', fontWeight: 700, color: '#64748b' }}>QUOTA &amp; API ERRORS</div>
          <div style={{ fontSize: '1.45rem', fontWeight: 800, color: (live?.quotaErrors || 0) > 0 ? '#dc2626' : '#059669', marginTop: '6px' }}>
            {live?.quotaErrors ?? 0} / {live?.backendErrors ?? 0}
          </div>
          <div style={{ fontSize: '0.78rem', color: '#475569', marginTop: '4px' }}>Quota (429) / Backend Errors</div>
        </Card>
      </div>

      {/* Daily IST Usage & Configured Guardrails */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: '20px' }}>
        <Card style={{ padding: '20px', borderRadius: '18px' }}>
          <h3 style={{ margin: '0 0 12px 0', fontSize: '1rem', fontWeight: 800, display: 'flex', alignItems: 'center', gap: '8px' }}>
            <Zap size={17} style={{ color: '#059669' }} /> Today&apos;s IST Usage ({monitoring?.todayIstDate || 'Today'})
          </h3>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', fontSize: '0.86rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', borderBottom: '1px solid #f1f5f9', paddingBottom: '6px' }}>
              <span>AI Report Analyzer Runs (Cap: {limits?.dailyReportAnalysisLimit ?? 3}/user/day)</span>
              <strong>{today?.reportAnalyses ?? 0}</strong>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', borderBottom: '1px solid #f1f5f9', paddingBottom: '6px' }}>
              <span>Health AI Chatbot Requests (Cap: {limits?.dailyChatbotLimit ?? 30}/user/day)</span>
              <strong>{today?.chatbotRequests ?? 0}</strong>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', borderBottom: '1px solid #f1f5f9', paddingBottom: '6px' }}>
              <span>Report Assistant Queries (Cap: {limits?.dailyReportChatLimit ?? 20}/user/day)</span>
              <strong>{today?.reportChatRequests ?? 0}</strong>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <span>Total Recorded Tokens (Prompt + Candidate)</span>
              <strong>{today?.totalTokens ?? 0}</strong>
            </div>
          </div>
        </Card>

        <Card style={{ padding: '20px', borderRadius: '18px' }}>
          <h3 style={{ margin: '0 0 12px 0', fontSize: '1rem', fontWeight: 800, display: 'flex', alignItems: 'center', gap: '8px' }}>
            <Cpu size={17} style={{ color: '#0f766e' }} /> Engine &amp; Safety Telemetry
          </h3>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', fontSize: '0.86rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', borderBottom: '1px solid #f1f5f9', paddingBottom: '6px' }}>
              <span>Total Pipeline Requests</span>
              <strong>{live?.totalRequests ?? 0}</strong>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', borderBottom: '1px solid #f1f5f9', paddingBottom: '6px' }}>
              <span>Successful Gemini Generations</span>
              <strong style={{ color: '#059669' }}>{live?.geminiSuccesses ?? 0}</strong>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', borderBottom: '1px solid #f1f5f9', paddingBottom: '6px' }}>
              <span>Emergency Safety Detections</span>
              <strong style={{ color: '#dc2626' }}>{live?.emergencyDetections ?? 0}</strong>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <span>Off-Topic Guardrail Refusals</span>
              <strong>{live?.refusedOffTopic ?? 0}</strong>
            </div>
          </div>
        </Card>
      </div>

      {/* Recent Sanitized Errors */}
      <Card style={{ padding: '20px', borderRadius: '18px' }}>
        <h3 style={{ margin: '0 0 12px 0', fontSize: '1rem', fontWeight: 800 }}>Recent Sanitized API / Quota Events</h3>
        {(monitoring?.recentErrors || []).length === 0 ? (
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', color: '#059669', fontSize: '0.86rem' }}>
            <CheckCircle2 size={16} /> No recent Gemini API or quota errors logged.
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            {(monitoring?.recentErrors || []).map((err: any, idx: number) => (
              <div key={idx} style={{ padding: '10px 12px', borderRadius: '10px', backgroundColor: '#fef2f2', border: '1px solid #fecaca', fontSize: '0.8rem', color: '#991b1b' }}>
                <div style={{ fontWeight: 800, display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <AlertTriangle size={14} /> [{err.category}] {err.feature} ({err.model})
                </div>
                <div style={{ marginTop: '2px' }}>{err.message}</div>
                <div style={{ fontSize: '0.72rem', opacity: 0.75, marginTop: '2px' }}>{new Date(err.timestamp).toLocaleString()}</div>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
};
