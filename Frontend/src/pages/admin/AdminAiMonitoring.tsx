import React, { useState, useEffect, useCallback } from 'react';
import { getAdminAiMonitoringApi } from '../../services/adminService';
import { AdminErrorBanner } from '../../components/admin/AdminErrorBanner';
import { Card } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { Skeleton } from '../../components/ui/Skeleton';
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
          <span className="gold-accent-pill" style={{ fontSize: '0.68rem', marginBottom: '8px' }}>AI &amp; Infrastructure Health</span>
          <h1 style={{ margin: 0, fontSize: '1.45rem', fontWeight: 800, color: 'var(--text-main)' }}>AI Usage &amp; System Monitoring</h1>
          <p style={{ margin: '4px 0 0 0', fontSize: '0.85rem', color: 'var(--text-muted)' }}>
            Live Gemini model routing telemetry, fallback quota activations, and IST daily usage caps.
          </p>
        </div>
        <Button variant="outline" onClick={loadData} isLoading={isLoading}>
          <RefreshCw size={15} /> Refresh Telemetry
        </Button>
      </div>

      <AdminErrorBanner error={errorMsg} statusCode={errorStatus} onRetry={loadData} />

      {isLoading && !monitoring && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '16px' }} className="grid-2-mobile">
          {[1, 2, 3, 4].map((idx) => (
            <Card key={idx} style={{ padding: '18px', borderRadius: '16px' }}>
              <Skeleton width="65%" height="14px" />
              <Skeleton width="50%" height="26px" style={{ marginTop: '10px' }} />
            </Card>
          ))}
        </div>
      )}

      {/* Explicit Service Health Status Matrix */}
      <Card style={{ padding: '20px', borderRadius: '18px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px', flexWrap: 'wrap', gap: '8px' }}>
          <h3 style={{ margin: 0, fontSize: '1rem', fontWeight: 800, color: 'var(--text-main)' }}>Live Service Availability Matrix</h3>
          {srv?.resilientModeActive && (
            <span style={{ fontSize: '0.72rem', fontWeight: 800, padding: '4px 10px', borderRadius: '9999px', backgroundColor: 'var(--warning-light)', color: 'var(--warning)', border: '1px solid var(--warning)' }}>
              LOCAL RESILIENT MODE ACTIVE (MongoDB Atlas Disconnected)
            </span>
          )}
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(185px, 1fr))', gap: '12px' }}>
          {[
            { label: 'Gemini API', status: srv?.geminiApiStatus || (srv?.chatbotConfigured ? 'OPERATIONAL' : 'UNAVAILABLE') },
            { label: 'AI Chatbot', status: srv?.aiChatbotStatus || (srv?.chatbotConfigured ? 'OPERATIONAL' : 'UNAVAILABLE') },
            { label: 'Report Analyzer AI', status: srv?.aiReportAnalyzerStatus || (srv?.reportAnalyzerConfigured ? 'OPERATIONAL' : 'UNAVAILABLE') },
            { label: 'Backend Service', status: srv?.backendHealthStatus || 'OPERATIONAL' },
            { label: 'MongoDB Atlas', status: srv?.databaseStatus || (srv?.databaseConnected ? 'CONNECTED' : 'DISCONNECTED') }
          ].map((item) => {
            const st = badgeStyle(item.status);
            return (
              <div key={item.label} style={{ padding: '12px 14px', borderRadius: '12px', border: '1px solid var(--border)', backgroundColor: 'var(--surface-raised)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
                <span style={{ fontSize: '0.82rem', fontWeight: 700, color: 'var(--text-main)' }}>{item.label}</span>
                <span style={{ fontSize: '0.68rem', fontWeight: 800, padding: '3px 8px', borderRadius: '9999px', backgroundColor: st.bg, color: st.color, border: `1px solid ${st.border}` }}>
                  {item.status}
                </span>
              </div>
            );
          })}
        </div>
        {srv?.databaseMessage && (
          <div className="tabular-nums" style={{ marginTop: '12px', fontSize: '0.78rem', color: 'var(--text-muted)' }}>
            Database Note: {srv.databaseMessage} • Server Uptime: {srv?.uptimeSeconds ?? 0}s
          </div>
        )}
      </Card>

      {/* Model & Fallback Status Grid */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '16px' }}>
        <Card style={{ padding: '18px 20px', borderRadius: '16px' }}>
          <div style={{ fontSize: '0.72rem', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase' }}>Primary Gemini Model</div>
          <div style={{ fontSize: '1.15rem', fontWeight: 800, color: 'var(--primary)', marginTop: '6px' }}>{srv?.primaryModel || 'gemini-2.5-flash'}</div>
          <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginTop: '4px' }}>
            {srv?.chatbotConfigured ? 'Key Active (Masked)' : 'Unconfigured'}
          </div>
        </Card>
        <Card style={{ padding: '18px 20px', borderRadius: '16px' }}>
          <div style={{ fontSize: '0.72rem', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase' }}>Fallback Model</div>
          <div style={{ fontSize: '1.15rem', fontWeight: 800, color: 'var(--secondary)', marginTop: '6px' }}>{srv?.fallbackModel || 'gemini-3.5-flash-lite'}</div>
          <div className="tabular-nums" style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginTop: '4px' }}>
            Activations: <strong>{live?.fallbackActivations ?? 0}</strong> ({live?.fallbackSuccesses ?? 0} succeeded)
          </div>
        </Card>
        <Card style={{ padding: '18px 20px', borderRadius: '16px' }}>
          <div style={{ fontSize: '0.72rem', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase' }}>Avg Response Latency</div>
          <div className="tabular-nums" style={{ fontSize: '1.45rem', fontWeight: 800, color: 'var(--text-main)', marginTop: '6px' }}>{live?.avgLatencyMs ?? 0} ms</div>
          <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginTop: '4px' }}>Last model: {srv?.lastModelUsed || '—'}</div>
        </Card>
        <Card style={{ padding: '18px 20px', borderRadius: '16px' }}>
          <div style={{ fontSize: '0.72rem', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase' }}>Quota &amp; API Errors</div>
          <div className="tabular-nums" style={{ fontSize: '1.45rem', fontWeight: 800, color: (live?.quotaErrors || 0) > 0 ? 'var(--danger)' : 'var(--primary)', marginTop: '6px' }}>
            {live?.quotaErrors ?? 0} / {live?.backendErrors ?? 0}
          </div>
          <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginTop: '4px' }}>Quota (429) / Backend Errors</div>
        </Card>
      </div>

      {/* Daily IST Usage & Configured Guardrails */}
      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1fr)', gap: '20px' }} className="tablet-stack-grid">
        <Card style={{ padding: '20px', borderRadius: '18px' }}>
          <h3 style={{ margin: '0 0 14px 0', fontSize: '1rem', fontWeight: 800, color: 'var(--text-main)', display: 'flex', alignItems: 'center', gap: '8px' }}>
            <Zap size={17} style={{ color: 'var(--primary)' }} /> Today&apos;s IST Usage ({monitoring?.todayIstDate || 'Today'})
          </h3>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', fontSize: '0.86rem' }}>
            {[
              { label: 'AI Report Analyzer Runs', val: today?.reportAnalyses ?? 0, cap: limits?.dailyReportAnalysisLimit ?? 3 },
              { label: 'Health AI Chatbot Requests', val: today?.chatbotRequests ?? 0, cap: limits?.dailyChatbotLimit ?? 30 },
              { label: 'Report Assistant Queries', val: today?.reportChatRequests ?? 0, cap: limits?.dailyReportChatLimit ?? 20 }
            ].map((row) => {
              const barPct = Math.min(100, row.cap > 0 ? Math.round((row.val / row.cap) * 100) : 0);
              return (
                <div key={row.label} style={{ display: 'flex', flexDirection: 'column', gap: '5px', borderBottom: '1px solid var(--border)', paddingBottom: '10px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span style={{ color: 'var(--text-main)', fontWeight: 600 }}>{row.label} <span style={{ color: 'var(--text-muted)', fontSize: '0.78rem' }}>(Cap: {row.cap}/user/day)</span></span>
                    <strong className="tabular-nums" style={{ color: 'var(--text-main)' }}>{row.val}</strong>
                  </div>
                  <div style={{ height: '6px', borderRadius: '9999px', backgroundColor: 'var(--surface-raised)', overflow: 'hidden' }}>
                    <div style={{ width: `${barPct}%`, height: '100%', backgroundColor: barPct >= 90 ? 'var(--warning)' : 'var(--primary)', borderRadius: '9999px' }} />
                  </div>
                </div>
              );
            })}
            <div style={{ display: 'flex', justifyContent: 'space-between', paddingTop: '2px' }}>
              <span style={{ color: 'var(--text-main)', fontWeight: 600 }}>Total Recorded Tokens (Prompt + Candidate)</span>
              <strong className="tabular-nums" style={{ color: 'var(--text-main)' }}>{today?.totalTokens ?? 0}</strong>
            </div>
          </div>
        </Card>

        <Card style={{ padding: '20px', borderRadius: '18px' }}>
          <h3 style={{ margin: '0 0 14px 0', fontSize: '1rem', fontWeight: 800, color: 'var(--text-main)', display: 'flex', alignItems: 'center', gap: '8px' }}>
            <Cpu size={17} style={{ color: 'var(--secondary)' }} /> Engine &amp; Safety Telemetry
          </h3>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', fontSize: '0.86rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', borderBottom: '1px solid var(--border)', paddingBottom: '8px' }}>
              <span style={{ color: 'var(--text-main)' }}>Total Pipeline Requests</span>
              <strong className="tabular-nums">{live?.totalRequests ?? 0}</strong>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', borderBottom: '1px solid var(--border)', paddingBottom: '8px' }}>
              <span style={{ color: 'var(--text-main)' }}>Successful Gemini Generations</span>
              <strong className="tabular-nums" style={{ color: 'var(--primary)' }}>{live?.geminiSuccesses ?? 0}</strong>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', borderBottom: '1px solid var(--border)', paddingBottom: '8px' }}>
              <span style={{ color: 'var(--text-main)' }}>Emergency Safety Detections</span>
              <strong className="tabular-nums" style={{ color: 'var(--danger)' }}>{live?.emergencyDetections ?? 0}</strong>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <span style={{ color: 'var(--text-main)' }}>Off-Topic Guardrail Refusals</span>
              <strong className="tabular-nums">{live?.refusedOffTopic ?? 0}</strong>
            </div>
          </div>
        </Card>
      </div>

      {/* Recent Sanitized Errors */}
      <Card style={{ padding: '20px', borderRadius: '18px' }}>
        <h3 style={{ margin: '0 0 12px 0', fontSize: '1rem', fontWeight: 800, color: 'var(--text-main)' }}>Recent Sanitized API / Quota Events</h3>
        {(monitoring?.recentErrors || []).length === 0 ? (
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', color: 'var(--primary)', fontSize: '0.86rem' }}>
            <CheckCircle2 size={16} /> No recent Gemini API or quota errors logged.
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            {(monitoring?.recentErrors || []).map((err: any, idx: number) => (
              <div key={idx} style={{ padding: '10px 12px', borderRadius: '10px', backgroundColor: 'var(--danger-light)', border: '1px solid var(--danger)', fontSize: '0.8rem', color: 'var(--danger)' }}>
                <div style={{ fontWeight: 800, display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <AlertTriangle size={14} /> [{err.category}] {err.feature} ({err.model})
                </div>
                <div style={{ marginTop: '2px' }}>{err.message}</div>
                <div className="tabular-nums" style={{ fontSize: '0.72rem', opacity: 0.75, marginTop: '2px' }}>{new Date(err.timestamp).toLocaleString()}</div>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
};
