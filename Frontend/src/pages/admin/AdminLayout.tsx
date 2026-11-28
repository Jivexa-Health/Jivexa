import React, { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { BrandLogo } from '../../components/common/BrandLogo';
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

  const handleAdminLogout = () => {
    logout();
    navigate('/admin/login', { replace: true });
  };

  const renderNavLinks = (onSelect?: () => void) => (
    <nav style={{ flex: 1, padding: '12px 10px', display: 'flex', flexDirection: 'column', gap: '3px', overflowY: 'auto' }}>
      {ADMIN_NAV_ITEMS.map((item) => {
        const isActive = location.pathname === item.path;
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
              color: isActive ? '#059669' : '#475569',
              backgroundColor: isActive ? '#ecfdf5' : 'transparent',
              borderLeft: isActive ? '3px solid #059669' : '3px solid transparent',
              textDecoration: 'none',
              transition: 'all 0.15s ease'
            }}
          >
            <span style={{ color: isActive ? '#059669' : '#64748b', display: 'flex' }}>{item.icon}</span>
            <span>{item.label}</span>
          </Link>
        );
      })}
    </nav>
  );

  return (
    <div style={{ display: 'flex', height: '100vh', overflow: 'hidden', backgroundColor: '#f8fafc', color: '#0f172a' }}>
      {/* Desktop Sidebar */}
      <aside
        className="admin-sidebar-desktop"
        style={{
          width: '264px',
          backgroundColor: '#ffffff',
          borderRight: '1px solid #e2e8f0',
          display: 'flex',
          flexDirection: 'column',
          flexShrink: 0
        }}
      >
        <div
          style={{
            height: '66px',
            padding: '0 18px',
            borderBottom: '1px solid #e2e8f0',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between'
          }}
        >
          <BrandLogo size="sm" />
          <span
            style={{
              fontSize: '0.62rem',
              fontWeight: 800,
              padding: '3px 8px',
              borderRadius: '6px',
              backgroundColor: '#ecfdf5',
              color: '#047857',
              border: '1px solid #a7f3d0',
              letterSpacing: '0.04em'
            }}
          >
            ADMIN OS
          </span>
        </div>

        <div
          style={{
            padding: '12px 16px',
            borderBottom: '1px solid #e2e8f0',
            backgroundColor: '#f8fafc',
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
              background: 'linear-gradient(135deg, #059669 0%, #0f766e 100%)',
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
            <div style={{ fontSize: '0.84rem', fontWeight: 700, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              {user?.name || 'Administrator'}
            </div>
            <div style={{ fontSize: '0.7rem', fontWeight: 700, color: '#0f766e' }}>
              {(user?.adminRole || 'SUPER_ADMIN').replace(/_/g, ' ')}
            </div>
          </div>
        </div>

        {renderNavLinks()}

        <div style={{ padding: '12px', borderTop: '1px solid #e2e8f0' }}>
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
              color: '#dc2626',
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
            backgroundColor: '#ffffff',
            borderBottom: '1px solid #e2e8f0',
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
                background: 'none',
                border: '1px solid #e2e8f0',
                borderRadius: '8px',
                padding: '6px',
                cursor: 'pointer',
                color: '#0f172a'
              }}
            >
              <Menu size={20} />
            </button>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <span style={{ width: '8px', height: '8px', borderRadius: '50%', backgroundColor: '#059669' }} />
              <span style={{ fontWeight: 700, fontSize: '0.92rem', color: '#0f172a' }}>
                JIVEXA Centralized Admin Control Plane
              </span>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            <span
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '5px',
                fontSize: '0.75rem',
                fontWeight: 700,
                backgroundColor: '#ecfdf5',
                color: '#047857',
                border: '1px solid #a7f3d0',
                padding: '4px 10px',
                borderRadius: '20px'
              }}
            >
              <ShieldCheck size={14} />
              {(user?.adminRole || 'SUPER_ADMIN').replace(/_/g, ' ')}
            </span>
          </div>
        </header>

        <main style={{ flex: 1, overflowY: 'auto', padding: '24px' }}>
          <div style={{ maxWidth: '1320px', margin: '0 auto' }}>{children}</div>
        </main>
      </div>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            backgroundColor: 'rgba(15, 23, 42, 0.45)',
            zIndex: 200,
            display: 'flex'
          }}
          onClick={() => setMobileOpen(false)}
        >
          <div
            style={{
              width: '275px',
              height: '100%',
              backgroundColor: '#ffffff',
              display: 'flex',
              flexDirection: 'column',
              boxShadow: '0 20px 50px rgba(0,0,0,0.2)'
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
                style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#475569' }}
              >
                <X size={20} />
              </button>
            </div>
            {renderNavLinks(() => setMobileOpen(false))}
            <div style={{ padding: '12px', borderTop: '1px solid #e2e8f0' }}>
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
                  color: '#dc2626',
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
        @media (max-width: 900px) {
          .admin-sidebar-desktop { display: none !important; }
          .admin-mobile-menu-btn { display: inline-flex !important; }
        }
      `}</style>
    </div>
  );
};
