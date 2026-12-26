import React from 'react';

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'outline' | 'ghost' | 'danger' | 'text';
  size?: 'sm' | 'md' | 'lg';
  isLoading?: boolean;
  fullWidth?: boolean;
  children?: React.ReactNode;
}

export const Button: React.FC<ButtonProps> = ({
  variant = 'primary',
  size = 'md',
  isLoading = false,
  fullWidth = false,
  children,
  className = '',
  disabled,
  style,
  ...props
}) => {
  const getVariantStyles = (): React.CSSProperties => {
    switch (variant) {
      case 'secondary':
        return {
          backgroundColor: 'var(--primary-light)',
          color: 'var(--primary-dark)',
          border: '1px solid rgba(5, 150, 105, 0.24)',
          boxShadow: 'none',
        };
      case 'outline':
        return {
          backgroundColor: 'var(--surface)',
          color: 'var(--text-main)',
          border: '1px solid var(--border)',
          boxShadow: '0 1px 2px rgba(15, 23, 42, 0.04)',
        };
      case 'ghost':
      case 'text':
        return {
          backgroundColor: 'transparent',
          color: 'var(--primary)',
          border: '1px solid transparent',
          padding: '0 10px',
          height: 'auto',
          minHeight: '36px',
          boxShadow: 'none',
        };
      case 'danger':
        return {
          backgroundColor: '#dc2626',
          color: 'white',
          border: '1px solid #b91c1c',
          boxShadow: '0 1px 2px rgba(220, 38, 38, 0.2)',
        };
      case 'primary':
      default:
        return {
          background: 'var(--gradient-brand)',
          color: 'white',
          border: '1px solid rgba(6, 95, 70, 0.2)',
          boxShadow: '0 1px 2px rgba(5, 150, 105, 0.2), 0 4px 12px -2px rgba(5, 150, 105, 0.24)',
        };
    }
  };

  const getSizeStyles = (): React.CSSProperties => {
    switch (size) {
      case 'sm':
        return { padding: '6px 13px', fontSize: '0.82rem', height: '34px', borderRadius: '9px' };
      case 'lg':
        return { padding: '13px 26px', fontSize: '0.98rem', height: '48px', borderRadius: '12px' };
      case 'md':
      default:
        return { padding: '9px 18px', fontSize: '0.89rem', height: '40px', borderRadius: '10px' };
    }
  };

  const baseStyles: React.CSSProperties = {
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    gap: '8px',
    fontWeight: 650,
    letterSpacing: '-0.01em',
    whiteSpace: 'nowrap',
    lineHeight: 1,
    cursor: disabled || isLoading ? 'not-allowed' : 'pointer',
    opacity: disabled || isLoading ? 0.62 : 1,
    transition: 'transform 0.15s ease, box-shadow 0.18s ease, background-color 0.18s ease, border-color 0.18s ease, filter 0.15s ease',
    width: fullWidth ? '100%' : 'auto',
    fontFamily: 'var(--font-sans)',
    boxSizing: 'border-box',
    ...getVariantStyles(),
    ...getSizeStyles(),
    ...(style?.backgroundColor && !style?.background ? { background: style.backgroundColor } : {}),
    ...style,
  };

  return (
    <button
      className={`btn btn-${variant} saas-btn ${className}`}
      disabled={disabled || isLoading}
      style={baseStyles}
      {...props}
    >
      {isLoading ? (
        <span style={{ display: 'inline-block', width: '18px', height: '18px', border: '2px solid currentColor', borderTopColor: 'transparent', borderRadius: '50%', animation: 'spin 0.8s linear infinite' }} />
      ) : (
        children
      )}
    </button>
  );
};
