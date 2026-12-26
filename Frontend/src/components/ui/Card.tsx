import React from 'react';

export interface CardProps {
  title?: React.ReactNode;
  subtitle?: React.ReactNode;
  headerAction?: React.ReactNode;
  children?: React.ReactNode;
  footer?: React.ReactNode;
  className?: string;
  style?: React.CSSProperties;
  bodyStyle?: React.CSSProperties;
  hoverable?: boolean;
  headingLevel?: 'h1' | 'h2' | 'h3' | 'h4' | 'h5' | 'h6' | 'div';
}

export const Card: React.FC<CardProps> = ({
  title,
  subtitle,
  headerAction,
  children,
  footer,
  className = '',
  style,
  bodyStyle,
  hoverable = false,
  headingLevel = 'h3',
}) => {
  const HeadingTag = headingLevel;

  return (
    <div
      className={`card saas-card ${hoverable ? 'card-hover saas-card-interactive' : ''} ${className}`}
      style={{
        backgroundColor: 'var(--surface)',
        borderRadius: '16px',
        border: '1px solid var(--border)',
        padding: '22px 24px',
        boxShadow: 'var(--shadow-saas)',
        transition: 'transform 0.18s cubic-bezier(0.22, 1, 0.36, 1), box-shadow 0.18s cubic-bezier(0.22, 1, 0.36, 1), border-color 0.18s ease',
        ...style,
      }}
    >
      {(title || headerAction) && (
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px', flexWrap: 'wrap', marginBottom: subtitle ? '4px' : '16px' }}>
          {title && (
            <HeadingTag style={{ fontSize: 'var(--font-size-md, 1.05rem)', fontWeight: 750, color: 'var(--text-main)', margin: 0, letterSpacing: '-0.02em' }}>
              {title}
            </HeadingTag>
          )}
          {headerAction && <div>{headerAction}</div>}
        </div>
      )}
      {subtitle && <div style={{ fontSize: '0.86rem', color: 'var(--text-muted)', marginBottom: '16px', marginTop: 0, lineHeight: '1.5' }}>{subtitle}</div>}
      <div style={bodyStyle}>{children}</div>
      {footer && <div style={{ marginTop: '20px', paddingTop: '16px', borderTop: '1px solid var(--border)' }}>{footer}</div>}
    </div>
  );
};
