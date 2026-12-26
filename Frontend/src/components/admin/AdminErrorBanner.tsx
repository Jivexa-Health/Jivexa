import React from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { Card } from '../ui/Card';
import { Button } from '../ui/Button';
import { AlertTriangle, RefreshCw, LogIn } from 'lucide-react';

interface AdminErrorBannerProps {
  error: string;
  statusCode?: number;
  onRetry?: () => void;
}

export const AdminErrorBanner: React.FC<AdminErrorBannerProps> = ({ error, statusCode, onRetry }) => {
  const { logout } = useAuth();
  const navigate = useNavigate();

  if (!error) return null;

  const isAuthIssue = statusCode === 401 || statusCode === 403;

  return (
    <Card
      style={{
        padding: '16px 18px',
        backgroundColor: 'var(--error-light)',
        border: '1px solid rgba(239, 68, 68, 0.35)',
        color: 'var(--error)',
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        flexWrap: 'wrap',
        gap: '12px'
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flex: 1, minWidth: '240px' }}>
        <AlertTriangle size={18} style={{ color: 'var(--error)', flexShrink: 0 }} />
        <div>
          <div style={{ fontWeight: 800, fontSize: '0.88rem' }}>
            {isAuthIssue ? 'Administrator Authentication Required' : 'Backend Telemetry Error'}
          </div>
          <div style={{ fontSize: '0.82rem', marginTop: '2px' }}>{error}</div>
        </div>
      </div>

      <div style={{ display: 'flex', gap: '8px', flexShrink: 0 }}>
        {onRetry && (
          <Button size="sm" variant="outline" onClick={onRetry}>
            <RefreshCw size={14} /> Retry
          </Button>
        )}
        {isAuthIssue && (
          <Button
            size="sm"
            onClick={() => {
              logout();
              navigate('/admin/login', { replace: true });
            }}
          >
            <LogIn size={14} /> Sign In as Admin
          </Button>
        )}
      </div>
    </Card>
  );
};
