import React, { useEffect } from 'react';
import { CheckCircle, AlertCircle, Info, X } from 'lucide-react';

export interface ToastProps {
  message: string;
  type?: 'success' | 'error' | 'info';
  onClose: () => void;
  duration?: number;
}

export const Toast: React.FC<ToastProps> = ({ message, type = 'success', onClose, duration = 3000 }) => {
  useEffect(() => {
    const timer = setTimeout(() => {
      onClose();
    }, duration);
    return () => clearTimeout(timer);
  }, [duration, onClose]);

  const getIcon = () => {
    switch (type) {
      case 'error':
        return <AlertCircle size={18} style={{ color: 'var(--error)' }} />;
      case 'info':
        return <Info size={18} style={{ color: 'var(--primary)' }} />;
      case 'success':
      default:
        return <CheckCircle size={18} style={{ color: 'var(--secondary)' }} />;
    }
  };

  return (
    <div
      className="animate-fade-in"
      style={{
        position: 'fixed',
        bottom: '24px',
        right: '24px',
        backgroundColor: 'var(--surface)',
        color: 'var(--text-main)',
        border: '1px solid var(--border)',
        borderLeft: `3px solid ${type === 'error' ? 'var(--error)' : 'var(--primary)'}`,
        borderRadius: '12px',
        padding: '12px 16px',
        boxShadow: 'var(--shadow-lg)',
        display: 'flex',
        alignItems: 'center',
        gap: '10px',
        zIndex: 1100,
        maxWidth: 'min(420px, calc(100vw - 32px))',
        fontSize: '0.86rem',
        fontWeight: 600,
      }}
    >
      {getIcon()}
      <span style={{ flex: 1 }}>{message}</span>
      <button
        onClick={onClose}
        aria-label="Dismiss notification"
        style={{ background: 'transparent', border: 'none', cursor: 'pointer', color: 'var(--text-muted)', display: 'flex', padding: '2px' }}
      >
        <X size={15} />
      </button>
    </div>
  );
};
