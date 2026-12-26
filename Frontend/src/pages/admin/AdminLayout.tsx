import React, { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { BrandLogo } from '../../components/common/BrandLogo';
import { ThemeToggle } from '../../components/common/ThemeToggle';
import {
  LayoutDashboard,
  Users,
  Stethoscope,
  BadgeCheck,
  Calendar,
  ShieldAlert,
  Cpu,
  LifeBuoy,
  Bell,
  BarChart3,
  FileLock2,
  KeyRound,
  Settings,
  LogOut,
  Menu,
  X,
  ShieldCheck
} from 'lucide-react';

interface AdminNavItem {
  label: string;
  path: string;
  icon: React.ReactNode;
}

const ADMIN_NAV_ITEMS: AdminNavItem[] = [
  { label: 'Overview', path: '/admin/dashboard', icon: <LayoutDashboard size={17} /> },
  { label: 'Unified Users', path: '/admin/users', icon: <Users size={17} /> },
  { label: 'Patients', path: '/admin/patients', icon: <Users size={17} /> },
  { label: 'Doctors', path: '/admin/doctors', icon: <Stethoscope size={17} /> },
  { label: 'Doctor Verification', path: '/admin/doctor-verification', icon: <BadgeCheck size={17} /> },
  { label: 'Appointments', path: '/admin/appointments', icon: <Calendar size={17} /> },
  { label: 'Health Records Oversight', path: '/admin/health-records', icon: <ShieldAlert size={17} /> },
  { label: 'AI & API Monitoring', path: '/admin/ai-monitoring', icon: <Cpu size={17} /> },
  { label: 'Support & Complaints', path: '/admin/support', icon: <LifeBuoy size={17} /> },
  { label: 'Notifications', path: '/admin/notifications', icon: <Bell size={17} /> },
  { label: 'Reports & Analytics', path: '/admin/analytics', icon: <BarChart3 size={17} /> },
  { label: 'Security & Audit Logs', path: '/admin/security-logs', icon: <FileLock2 size={17} /> },
  { label: 'Roles & Permissions', path: '/admin/roles', icon: <KeyRound size={17} /> },
  { label: 'Settings', path: '/admin/settings', icon: <Settings size={17} /> }
];

export const AdminLayout: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [mobileOpen, setMobileOpen] = useState(false);

  const handleAdminLogout = async () => {
    await logout();
    navigate('/admin/login', { replace: true });
  };

  const renderNavLinks = (onSelect?: () => void) => (
    <nav style={{ flex: 1, padding: '12px 10px', display: 'flex', flexDirection: 'column', gap: '3px', overflowY: 'auto' }}>
      {ADMIN_NAV_ITEMS.map((item) => {
        const isActive =
          location.pathname === item.path ||
          (item.path === '/admin/users' && location.pathname.startsWith('/admin/users/'));
        return (
          <Link
            key={item.path}
            to={item.path}
            onClick={onSelect}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '11px',
              padding: '9px 12px',
              borderRadius: '10px',
              fontSize: '0.86rem',
              fontWeight: isActive ? 700 : 500,
              color: isActive ? 'var(--primary)' : 'var(--text-muted)',
              backgroundColor: isActive ? 'var(--primary-light)' : 'transparent',
              borderLeft: isActive ? '3px solid var(--primary)' : '3px solid transparent',
              textDecoration: 'none',
              transition: 'all 0.15s ease'
            }}
          >
            <span style={{ color: isActive ? 'var(--primary)' : 'var(--text-light)', display: 'flex' }}>{item.icon}</span>
            <span>{item.label}</span>
          </Link>
        );
      })}
    </nav>
  );

  return (
    <div className="admin-console-shell" style={{ display: 'flex', height: '100vh', overflow: 'hidden', backgroundColor: 'var(--background)', color: 'var(--text-main)' }}>
      {/* Desktop Sidebar */}
      <aside
        className="admin-sidebar-desktop"
        style={{
          width: '264px',
          backgroundColor: 'var(--surface)',
          borderRight: '1px solid var(--border)',
          display: 'flex',
          flexDirection: 'column',
          flexShrink: 0
        }}
      >
        <div
          style={{
            height: '66px',
            padding: '0 16px',
            borderBottom: '1px solid var(--border)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '8px'
          }}
        >
          <BrandLogo size="sm" />
          <span
            className="gold-accent-pill"
            style={{
              fontSize: '0.58rem',
              padding: '2px 8px',
              letterSpacing: '0.04em'
            }}
          >
            ADMIN OS
          </span>
        </div>

        <div
          style={{
            margin: '12px 12px 4px',
            padding: '10px 12px',
            borderRadius: '12px',
            border: '1px solid var(--border)',
            backgroundColor: 'var(--surface-raised)',
            display: 'flex',
            alignItems: 'center',
            gap: '10px'
          }}
        >
          <div
            style={{
              width: '36px',
              height: '36px',
              borderRadius: '10px',
              background: 'var(--gradient-brand)',
              border: '1.5px solid rgba(251, 191, 36, 0.45)',
              color: 'white',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontWeight: 800,
              fontSize: '0.95rem',
              flexShrink: 0
            }}
          >
            {user?.name?.charAt(0) || 'A'}
          </div>
          <div style={{ minWidth: 0, flex: 1 }}>
            <div style={{ fontSize: '0.84rem', fontWeight: 700, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', color: 'var(--text-main)' }}>
              {user?.name || 'Administrator'}
            </div>
            <div style={{ fontSize: '0.7rem', fontWeight: 700, color: 'var(--primary)' }}>
              {(user?.adminRole || 'SUPER_ADMIN').replace(/_/g, ' ')}
            </div>
          </div>
        </div>

        {renderNavLinks()}

        <div style={{ padding: '12px', borderTop: '1px solid var(--border)' }}>
          <button
            type="button"
            onClick={handleAdminLogout}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '10px',
              width: '100%',
              padding: '10px 12px',
              borderRadius: '10px',
              border: 'none',
              backgroundColor: 'transparent',
              color: 'var(--error)',
              fontWeight: 600,
              fontSize: '0.86rem',
              cursor: 'pointer'
            }}
          >
            <LogOut size={17} />
            <span>Sign Out</span>
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', minWidth: 0, overflow: 'hidden' }}>
        <header
          style={{
            height: '66px',
            backgroundColor: 'var(--surface-glass)',
            backdropFilter: 'blur(12px)',
            WebkitBackdropFilter: 'blur(12px)',
            borderBottom: '1px solid var(--border)',
            padding: '0 24px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexShrink: 0
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            <button
              type="button"
              className="admin-mobile-menu-btn"
              onClick={() => setMobileOpen(true)}
              aria-label="Open admin menu"
              style={{
                display: 'none',
                background: 'var(--surface-raised)',
                border: '1px solid var(--border)',
                borderRadius: '8px',
                padding: '6px',
                cursor: 'pointer',
                color: 'var(--text-main)'
              }}
            >
              <Menu size={20} />
            </button>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <span style={{ width: '8px', height: '8px', borderRadius: '50%', backgroundColor: 'var(--primary)' }} />
              <span style={{ fontWeight: 700, fontSize: '0.92rem', color: 'var(--text-main)' }}>
                JIVEXA Centralized Admin Control Plane
              </span>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            <ThemeToggle />
            <span className="gold-accent-pill" style={{ fontSize: '0.72rem', padding: '4px 11px' }}>
              <ShieldCheck size={14} />
              {(user?.adminRole || 'SUPER_ADMIN').replace(/_/g, ' ')}
            </span>
          </div>
        </header>

        <main className="admin-console-main" style={{ flex: 1, overflowY: 'auto', padding: '24px' }}>
          <div style={{ maxWidth: '1320px', margin: '0 auto' }}>{children}</div>
        </main>
      </div>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            backgroundColor: 'rgba(15, 23, 42, 0.5)',
            zIndex: 9999,
            display: 'flex'
          }}
          onClick={() => setMobileOpen(false)}
        >
          <div
            style={{
              width: '275px',
              height: '100%',
              backgroundColor: 'var(--surface)',
              display: 'flex',
              flexDirection: 'column',
              boxShadow: 'var(--shadow-xl)'
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div
              style={{
                height: '66px',
                padding: '0 16px',
                borderBottom: '1px solid #e2e8f0',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between'
              }}
            >
              <BrandLogo size="sm" />
              <button
                type="button"
                onClick={() => setMobileOpen(false)}
                style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-muted)' }}
              >
                <X size={20} />
              </button>
            </div>
            {renderNavLinks(() => setMobileOpen(false))}
            <div style={{ padding: '12px', borderTop: '1px solid var(--border)' }}>
              <button
                type="button"
                onClick={handleAdminLogout}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '10px',
                  width: '100%',
                  padding: '10px 12px',
                  border: 'none',
                  backgroundColor: 'transparent',
                  color: 'var(--error)',
                  fontWeight: 600,
                  cursor: 'pointer'
                }}
              >
                <LogOut size={17} />
                <span>Sign Out</span>
              </button>
            </div>
          </div>
        </div>
      )}

      <style>{`
        .admin-console-main table {
          width: 100%;
          border-collapse: collapse;
          font-variant-numeric: tabular-nums;
        }
        .admin-console-main thead th {
          font-size: 0.72rem;
          font-weight: 700;
          text-transform: uppercase;
          letter-spacing: 0.05em;
          color: var(--text-muted) !important;
          background-color: var(--surface-raised) !important;
          border-bottom: 1px solid var(--border) !important;
        }
        .admin-console-main tbody td {
          border-bottom: 1px solid var(--border);
        }
        .admin-console-main tbody tr:hover td {
          background-color: var(--surface-raised);
        }
        .admin-console-main select {
          background-color: var(--surface) !important;
          color: var(--text-main) !important;
          border: 1px solid var(--border) !important;
          border-radius: 10px !important;
        }
        [data-theme='dark'] .admin-console-main [style*="background-color: #ffffff"],
        [data-theme='dark'] .admin-console-main [style*="background-color: #f8fafc"],
        [data-theme='dark'] .admin-console-main [style*="background-color: #f1f5f9"] {
          background-color: var(--surface-raised) !important;
        }
        [data-theme='dark'] .admin-console-main [style*="color: #0f172a"],
        [data-theme='dark'] .admin-console-main [style*="color: #1e293b"],
        [data-theme='dark'] .admin-console-main [style*="color: #334155"] {
          color: var(--text-main) !important;
        }
        [data-theme='dark'] .admin-console-main [style*="color: #475569"],
        [data-theme='dark'] .admin-console-main [style*="color: #64748b"] {
          color: var(--text-muted) !important;
        }
        @media (max-width: 900px) {
          .admin-sidebar-desktop { display: none !important; }
          .admin-mobile-menu-btn { display: inline-flex !important; }
        }
      `}</style>
    </div>
  );
};
