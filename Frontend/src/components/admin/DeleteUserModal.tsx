import React from 'react';
import { Trash2, AlertTriangle } from 'lucide-react';
import { Modal } from '../ui/Modal';
import { Button } from '../ui/Button';

export interface DeleteUserTarget {
  id: string;
  name: string;
  email?: string;
  roleLabel?: string;
}

export interface DeleteUserModalProps {
  target: DeleteUserTarget | null;
  isDeleting: boolean;
  errorMsg?: string;
  onCancel: () => void;
  onConfirm: () => void;
}

export const DeleteUserModal: React.FC<DeleteUserModalProps> = ({
  target,
  isDeleting,
  errorMsg = '',
  onCancel,
  onConfirm
}) => {
  return (
    <Modal
      isOpen={Boolean(target)}
      onClose={() => !isDeleting && onCancel()}
      title="Delete User Account"
    >
      {target && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px', fontSize: '0.9rem' }}>
          <div
            style={{
              display: 'flex',
              alignItems: 'flex-start',
              gap: '12px',
              backgroundColor: '#fef2f2',
              border: '1px solid #fecaca',
              borderRadius: '12px',
              padding: '14px'
            }}
          >
            <div
              style={{
                width: '36px',
                height: '36px',
                borderRadius: '10px',
                backgroundColor: '#fee2e2',
                color: '#dc2626',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0
              }}
            >
              <Trash2 size={18} />
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
              <p style={{ margin: 0, fontWeight: 700, color: '#991b1b', lineHeight: 1.45 }}>
                Are you sure you want to permanently delete this user? This action cannot be undone.
              </p>
              <div style={{ fontSize: '0.82rem', color: '#7f1d1d' }}>
                Account: <strong>{target.name}</strong>
                {target.email ? ` (${target.email})` : ''}
                {target.roleLabel ? ` • ${target.roleLabel}` : ''}
              </div>
              <div style={{ fontSize: '0.78rem', color: '#64748b', marginTop: '2px' }}>
                Login credentials, OTPs, active sessions, and profile access will be removed. Existing medical records and appointments stay preserved.
              </div>
            </div>
          </div>

          {errorMsg && (
            <div
              role="alert"
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
                backgroundColor: '#fef2f2',
                border: '1px solid #ef4444',
                borderRadius: '10px',
                padding: '10px 12px',
                color: '#b91c1c',
                fontSize: '0.84rem',
                fontWeight: 600
              }}
            >
              <AlertTriangle size={16} style={{ flexShrink: 0 }} />
              <span>{errorMsg}</span>
            </div>
          )}

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', paddingTop: '4px' }}>
            <Button type="button" variant="outline" size="sm" onClick={onCancel} disabled={isDeleting}>
              Cancel
            </Button>
            <Button type="button" variant="danger" size="sm" isLoading={isDeleting} onClick={onConfirm}>
              <Trash2 size={14} /> Permanently Delete
            </Button>
          </div>
        </div>
      )}
    </Modal>
  );
};
