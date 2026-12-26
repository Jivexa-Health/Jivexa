import React from 'react';
import { Navigate } from 'react-router-dom';
import { useAuth, UserRole } from '../../context/AuthContext';

interface ProtectedRouteProps {
  children: React.ReactNode;
  allowedRoles?: UserRole[];
  redirectTo?: string;
}

export const ProtectedRoute: React.FC<ProtectedRouteProps> = ({
  children,
  allowedRoles,
  redirectTo = '/login'
}) => {
  const { isAuthenticated, role, roles, user, isLoading } = useAuth();

  if (isLoading) {
    return (
      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          height: '100%',
          minHeight: '100vh',
          width: '100%',
          backgroundColor: 'var(--background)',
          gap: 'var(--space-md)'
        }}
      >
        <div
          style={{
            width: '40px',
            height: '40px',
            borderRadius: '50%',
            border: '3px solid var(--border)',
            borderTopColor: 'var(--primary)',
            animation: 'pulse 1.2s infinite ease-in-out'
          }}
        />
        <span style={{ fontSize: '0.9rem', color: 'var(--text-muted)', fontWeight: 500 }}>
          Verifying JIVEXA credentials...
        </span>
      </div>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to={redirectTo} replace />;
  }

  const effectiveRoles = (roles && roles.length > 0 ? roles : role ? [role] : []).filter(
    (r) => String(user?.roleStatuses?.[r] || '').toUpperCase() !== 'REVOKED'
  );
  const hasAllowedRole = !allowedRoles || allowedRoles.some((r) => effectiveRoles.includes(r));

  if (allowedRoles && role && !hasAllowedRole) {
    const dashboardRoutes: Record<UserRole, string> = {
      PATIENT: '/patient/dashboard',
      DOCTOR: '/doctor/dashboard',
      PHARMACY: '/pharmacy/dashboard',
      ADMIN: '/admin/dashboard',
      AMBULANCE_PARTNER: '/ambulance/dashboard'
    };

    return <Navigate to={dashboardRoutes[role]} replace />;
  }

  return <>{children}</>;
};
