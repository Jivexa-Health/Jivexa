import React, { useState } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { useHealthData } from '../../context/HealthDataContext';
import { BrandLogo } from '../common/BrandLogo';
import { ThemeToggle } from '../common/ThemeToggle';
import {
  Menu, X, Bell, LogOut, User as UserIcon, Shield, Heart,
  Activity, MessageSquare, Clipboard, Calendar, FileText,
  UserCheck, Pill, Settings, HelpCircle, ChevronRight, Home, Info, Phone, AlertTriangle, ListOrdered, BookOpen, Siren, Navigation, Clock, ShieldCheck
} from 'lucide-react';
import { isPatientMvpOnly } from '../../config';

// --- PUBLIC LAYOUT ---
export const PublicLayout: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const { isAuthenticated, role, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const handleCTA = () => {
    if (isAuthenticated) {
      const routes = {
        PATIENT: '/patient/dashboard',
        DOCTOR: '/doctor/dashboard',
        PHARMACY: '/pharmacy/dashboard',
        ADMIN: '/admin/dashboard',
        AMBULANCE_PARTNER: '/partner/ambulance',
      };
      navigate(routes[role!]);
    } else {
      navigate('/login');
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', minHeight: '100vh', backgroundColor: 'var(--background)' }}>
      {/* Disclaimer Top Bar */}
      <div style={{
        background: 'linear-gradient(90deg, #065f46 0%, #059669 50%, #0f766e 100%)',
        color: 'white',
        padding: '7px var(--space-md)',
        fontSize: '0.78rem',
        textAlign: 'center',
        fontWeight: 500,
        borderBottom: '1px solid rgba(245, 158, 11, 0.35)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        gap: '8px',
        flexWrap: 'wrap'
      }}>
        <span style={{
          fontSize: '0.66rem',
          fontWeight: 800,
          letterSpacing: '0.06em',
          padding: '2px 7px',
          borderRadius: '9999px',
          backgroundColor: 'rgba(254, 243, 199, 0.16)',
          border: '1px solid rgba(251, 191, 36, 0.4)',
          color: '#fef3c7'
        }}>
          CLINICAL OS
        </span>
        <span>Jivexa Health OS Demo: This platform displays simulated medical guidelines and information. In case of medical emergencies, consult a doctor immediately.</span>
      </div>

      {/* Header */}
      <header style={{
        position: 'sticky',
        top: 0,
        zIndex: 50,
        backgroundColor: 'var(--surface-glass)',
        backdropFilter: 'blur(14px)',
        WebkitBackdropFilter: 'blur(14px)',
        borderBottom: '1px solid var(--border)',
        boxShadow: '0 1px 16px rgba(15, 23, 42, 0.04)',
        minHeight: 'var(--header-height)',
        display: 'flex',
        alignItems: 'center'
      }}>
        <div className="container" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '16px' }}>
          <BrandLogo size="md" />

          {/* Desktop Nav */}
          <nav style={{ display: 'flex', alignItems: 'center', gap: '6px' }} className="sr-mobile-hide">
            <Link to="/about" className={`nav-pill-link ${location.pathname === '/about' ? 'active' : ''}`}>About</Link>
            <Link to="/how-it-works" className={`nav-pill-link ${location.pathname === '/how-it-works' ? 'active' : ''}`}>How It Works</Link>
            <Link
              to="/health-id-lookup"
              className={`nav-pill-link ${location.pathname === '/health-id-lookup' ? 'active' : ''}`}
              style={{
                color: 'var(--primary)',
                fontWeight: 700,
                display: 'inline-flex',
                alignItems: 'center',
                gap: '5px',
                backgroundColor: location.pathname === '/health-id-lookup' ? 'var(--primary-light)' : 'rgba(5, 150, 105, 0.06)',
                border: '1px solid rgba(5, 150, 105, 0.18)'
              }}
            >
              <Shield size={15} /> Health ID Lookup
            </Link>
            <Link to="/for-doctors" className={`nav-pill-link ${location.pathname === '/for-doctors' ? 'active' : ''}`}>For Doctors</Link>
            {!isPatientMvpOnly() && (
              <Link to="/for-pharmacies" className={`nav-pill-link ${location.pathname === '/for-pharmacies' ? 'active' : ''}`}>For Pharmacies</Link>
            )}
            <Link to="/faq" className={`nav-pill-link ${location.pathname === '/faq' ? 'active' : ''}`}>FAQs</Link>
            <Link to="/contact" className={`nav-pill-link ${location.pathname === '/contact' ? 'active' : ''}`}>Contact</Link>
          </nav>

          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }} className="sr-mobile-hide">
              {isAuthenticated ? (
                <>
                  <button
                    onClick={handleCTA}
                    style={{
                      background: 'var(--gradient-brand)',
                      color: 'white',
                      border: 'none',
                      borderRadius: '10px',
                      padding: '9px 18px',
                      fontWeight: 700,
                      fontSize: '0.875rem',
                      cursor: 'pointer',
                      boxShadow: 'var(--shadow-emerald-glow)',
                      transition: 'transform 0.18s ease, box-shadow 0.18s ease'
                    }}
                  >
                    Dashboard
                  </button>
                  <button
                    onClick={async () => { await logout(); navigate('/login', { replace: true }); }}
                    style={{
                      backgroundColor: 'var(--surface)',
                      color: 'var(--text-muted)',
                      border: '1px solid var(--border)',
                      borderRadius: '10px',
                      padding: '9px 16px',
                      fontWeight: 600,
                      fontSize: '0.875rem',
                      cursor: 'pointer',
                      transition: 'all 0.18s ease'
                    }}
                  >
                    Logout
                  </button>
                </>
              ) : (
                <>
                  <Link
                    to="/login"
                    className="nav-pill-link"
                    style={{ color: 'var(--text-main)', fontWeight: 650, padding: '8px 14px' }}
                  >
                    Login
                  </Link>
                  <Link
                    to="/signup"
                    style={{
                      background: 'var(--gradient-brand)',
                      color: 'white',
                      borderRadius: '10px',
                      padding: '9px 20px',
                      fontWeight: 700,
                      fontSize: '0.875rem',
                      boxShadow: 'var(--shadow-emerald-glow)',
                      border: '1px solid rgba(251, 191, 36, 0.25)',
                      transition: 'transform 0.18s ease, box-shadow 0.18s ease',
                      whiteSpace: 'nowrap'
                    }}
                  >
                    Get Started
                  </Link>
                </>
              )}
            </div>

            {/* Global Theme Toggle in Top Right */}
            <ThemeToggle />

            {/* Mobile Menu Icon */}
            <button 
              aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
              style={{ display: 'none', background: 'transparent', border: 'none', cursor: 'pointer', color: 'var(--text-main)' }} 
              className="sr-mobile-show"
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            >
              {mobileMenuOpen ? <X size={24} /> : <Menu size={24} />}
            </button>
          </div>
        </div>
      </header>


      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div style={{
          position: 'fixed',
          inset: 0,
          backgroundColor: 'var(--surface, #ffffff)',
          zIndex: 9999,
          padding: '20px 24px 28px',
          display: 'flex',
          flexDirection: 'column',
          gap: '14px',
          overflowY: 'auto',
          boxShadow: 'var(--shadow-lg)'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', paddingBottom: '12px', borderBottom: '1px solid var(--border)' }}>
            <BrandLogo size="sm" />
            <button
              onClick={() => setMobileMenuOpen(false)}
              aria-label="Close mobile menu"
              style={{
                background: 'var(--surface-raised)',
                border: '1px solid var(--border)',
                borderRadius: '10px',
                width: '36px',
                height: '36px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                cursor: 'pointer',
                color: 'var(--text-main)'
              }}
            >
              <X size={20} />
            </button>
          </div>

          <Link to="/about" onClick={() => setMobileMenuOpen(false)} style={{ fontSize: '1.08rem', fontWeight: 600, color: 'var(--text-main)', borderBottom: '1px solid var(--border)', paddingBottom: '10px' }}>About</Link>
          <Link to="/how-it-works" onClick={() => setMobileMenuOpen(false)} style={{ fontSize: '1.08rem', fontWeight: 600, color: 'var(--text-main)', borderBottom: '1px solid var(--border)', paddingBottom: '10px' }}>How It Works</Link>
          <Link to="/health-id-lookup" onClick={() => setMobileMenuOpen(false)} style={{ fontSize: '1.08rem', color: 'var(--primary)', fontWeight: 700, borderBottom: '1px solid var(--border)', paddingBottom: '10px', display: 'flex', alignItems: 'center', gap: '8px' }}>
            <Shield size={16} /> Health ID Lookup
          </Link>
          <Link to="/for-doctors" onClick={() => setMobileMenuOpen(false)} style={{ fontSize: '1.08rem', fontWeight: 600, color: 'var(--text-main)', borderBottom: '1px solid var(--border)', paddingBottom: '10px' }}>For Doctors</Link>
          {!isPatientMvpOnly() && (
            <Link to="/for-pharmacies" onClick={() => setMobileMenuOpen(false)} style={{ fontSize: '1.08rem', fontWeight: 600, color: 'var(--text-main)', borderBottom: '1px solid var(--border)', paddingBottom: '10px' }}>For Pharmacies</Link>
          )}
          <Link to="/faq" onClick={() => setMobileMenuOpen(false)} style={{ fontSize: '1.08rem', fontWeight: 600, color: 'var(--text-main)', borderBottom: '1px solid var(--border)', paddingBottom: '10px' }}>FAQs</Link>
          <Link to="/contact" onClick={() => setMobileMenuOpen(false)} style={{ fontSize: '1.08rem', fontWeight: 600, color: 'var(--text-main)', borderBottom: '1px solid var(--border)', paddingBottom: '10px' }}>Contact</Link>
          
          <div style={{ marginTop: 'auto', paddingTop: '12px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
            {isAuthenticated ? (
              <>
                <button onClick={() => { setMobileMenuOpen(false); handleCTA(); }} style={{ background: 'var(--gradient-brand)', color: 'white', border: 'none', padding: '13px', borderRadius: '12px', fontWeight: 700, width: '100%' }}>Dashboard</button>
                <button onClick={async () => { setMobileMenuOpen(false); await logout(); navigate('/login', { replace: true }); }} style={{ border: '1px solid var(--border)', backgroundColor: 'var(--surface)', color: 'var(--text-main)', padding: '13px', borderRadius: '12px', fontWeight: 600, width: '100%' }}>Logout</button>
              </>
            ) : (
              <>
                <Link to="/login" onClick={() => setMobileMenuOpen(false)} style={{ border: '1px solid var(--border)', padding: '13px', borderRadius: '12px', fontWeight: 600, textAlign: 'center', color: 'var(--text-main)' }}>Login</Link>
                <Link to="/signup" onClick={() => setMobileMenuOpen(false)} style={{ background: 'var(--gradient-brand)', color: 'white', padding: '13px', borderRadius: '12px', fontWeight: 700, textAlign: 'center' }}>Get Started</Link>
              </>
            )}
          </div>
        </div>
      )}

      {/* Main Body */}
      <main style={{ flex: 1 }}>
        {children}
      </main>

      {/* Footer */}
      <footer style={{ backgroundColor: 'var(--footer-bg)', color: 'rgba(255,255,255,0.7)', padding: '64px 0 32px 0', borderTop: '1px solid var(--border)' }}>
        <div className="container">
          <div style={{ display: 'grid', gridTemplateColumns: '1.5fr 0.85fr 0.85fr 1.8fr', gap: '36px', marginBottom: '44px' }} className="footer-grid-mobile">
            <div>
              <BrandLogo size="md" variant="light" style={{ marginBottom: '16px' }} />
              <p style={{ fontSize: '0.9rem', lineHeight: '1.6', marginBottom: '18px', maxWidth: '340px' }}>
                Combining intelligent technology, healthcare information, and patient support to help you understand and manage your health journey.
              </p>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', fontSize: '0.82rem', color: 'rgba(255,255,255,0.55)' }}>
                <div>
                  Website:{' '}
                  <a href="https://jivexahealth.com" target="_blank" rel="noopener noreferrer" style={{ color: '#5eead4', fontWeight: 600 }}>
                    https://jivexahealth.com
                  </a>
                </div>
                <div>
                  Contact Email:{' '}
                  <a href="mailto:jivexahealth@gmail.com" style={{ color: '#5eead4', fontWeight: 600 }}>
                    jivexahealth@gmail.com
                  </a>
                </div>
              </div>
            </div>

            <div>
              <h4 style={{ color: 'white', marginBottom: '16px', fontSize: '1rem' }}>Platform</h4>
              <ul style={{ listStyle: 'none', display: 'flex', flexDirection: 'column', gap: '10px', fontSize: '0.9rem' }}>
                <li><Link to="/about" className="footer-legal-link" style={{ color: 'rgba(255,255,255,0.7)' }}>About Jivexa Health</Link></li>
                <li><Link to="/how-it-works" className="footer-legal-link" style={{ color: 'rgba(255,255,255,0.7)' }}>How It Works</Link></li>
                <li><Link to="/for-doctors" className="footer-legal-link" style={{ color: 'rgba(255,255,255,0.7)' }}>For Doctors</Link></li>
                {!isPatientMvpOnly() && (
                  <li><Link to="/for-pharmacies" className="footer-legal-link" style={{ color: 'rgba(255,255,255,0.7)' }}>For Pharmacies</Link></li>
                )}
              </ul>
            </div>

            <div>
              <h4 style={{ color: 'white', marginBottom: '16px', fontSize: '1rem' }}>Resources</h4>
              <ul style={{ listStyle: 'none', display: 'flex', flexDirection: 'column', gap: '10px', fontSize: '0.9rem' }}>
                <li><Link to="/resources" className="footer-legal-link" style={{ color: 'rgba(255,255,255,0.7)' }}>Health Resources</Link></li>
                <li><Link to="/faq" className="footer-legal-link" style={{ color: 'rgba(255,255,255,0.7)' }}>FAQs</Link></li>
                <li><Link to="/contact" className="footer-legal-link" style={{ color: 'rgba(255,255,255,0.7)' }}>Contact Us</Link></li>
                <li><Link to="/legal" className="footer-legal-link" style={{ color: 'rgba(255,255,255,0.7)' }}>Legal Center</Link></li>
              </ul>
            </div>

            <div>
              <h4 style={{ color: 'white', marginBottom: '16px', fontSize: '1rem' }}>Legal &amp; Policies</h4>
              <ul
                className="footer-legal-links-grid"
                style={{
                  listStyle: 'none',
                  display: 'grid',
                  gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
                  gap: '10px 20px',
                  fontSize: '0.88rem',
                }}
              >
                <li><Link to="/terms" className="footer-legal-link" style={{ color: 'rgba(255,255,255,0.74)' }}>Terms &amp; Conditions</Link></li>
                <li><Link to="/privacy" className="footer-legal-link" style={{ color: 'rgba(255,255,255,0.74)' }}>Privacy Policy</Link></li>
                <li><Link to="/disclaimer" className="footer-legal-link" style={{ color: 'rgba(255,255,255,0.74)' }}>Medical Disclaimer</Link></li>
                <li><Link to="/refund-policy" className="footer-legal-link" style={{ color: 'rgba(255,255,255,0.74)' }}>Refund &amp; Cancellation Policy</Link></li>
                <li><Link to="/doctor-terms" className="footer-legal-link" style={{ color: 'rgba(255,255,255,0.74)' }}>Doctor Terms &amp; Conditions</Link></li>
                <li><Link to="/ai-policy" className="footer-legal-link" style={{ color: 'rgba(255,255,255,0.74)' }}>AI Usage &amp; Disclaimer Policy</Link></li>
                <li><Link to="/grievance-policy" className="footer-legal-link" style={{ color: 'rgba(255,255,255,0.74)' }}>Grievance Redressal Policy</Link></li>
                <li><Link to="/data-deletion" className="footer-legal-link" style={{ color: 'rgba(255,255,255,0.74)' }}>Data Deletion Policy</Link></li>
                <li><Link to="/cookie-policy" className="footer-legal-link" style={{ color: 'rgba(255,255,255,0.74)' }}>Cookie Policy</Link></li>
              </ul>
            </div>
          </div>

          <hr style={{ border: 'none', borderTop: '1px solid rgba(255,255,255,0.1)', margin: '32px 0' }} />

          <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '16px', fontSize: '0.8rem', color: 'rgba(255,255,255,0.5)' }}>
            <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '12px' }}>
              <p>© {new Date().getFullYear()} Jivexa Health. All rights reserved.</p>
              <span aria-hidden="true" style={{ color: 'rgba(255,255,255,0.22)' }}>•</span>
              <Link
                to="/admin/login"
                className="footer-admin-link"
                style={{
                  color: 'rgba(255,255,255,0.62)',
                  fontSize: '0.78rem',
                  fontWeight: 500,
                  textDecoration: 'none',
                  transition: 'color 0.2s ease'
                }}
              >
                Admin Login
              </Link>
            </div>
            <p style={{ maxWidth: '620px', textAlign: 'right' }} className="footer-disclaimer-mobile">
              Disclaimer: Jivexa Health is a healthcare technology platform and is not an emergency medical service. AI outputs are informational only and not medical diagnoses.
            </p>
          </div>
        </div>
      </footer>

      {/* Embedded Mobile CSS Styles */}
      <style>{`
        .footer-admin-link:hover,
        .footer-legal-link:hover { color: #34d399 !important; text-decoration: underline !important; }
        @media (max-width: 1024px) {
          .footer-grid-mobile {
            grid-template-columns: repeat(2, minmax(0, 1fr)) !important;
            gap: 32px !important;
          }
        }
        @media (max-width: 768px) {
          .sr-mobile-hide { display: none !important; }
          .sr-mobile-show { display: block !important; }
          .footer-grid-mobile {
            grid-template-columns: 1fr !important;
            gap: 32px !important;
          }
          .footer-disclaimer-mobile {
            text-align: left !important;
            max-width: 100% !important;
          }
        }
        @media (max-width: 480px) {
          .footer-legal-links-grid {
            grid-template-columns: 1fr !important;
          }
        }
      `}</style>
    </div>
  );
};

// --- DASHBOARD LAYOUT ---
export const DashboardLayout: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user, role, roles, switchActiveRole, logout } = useAuth();
  const { notifications, markNotificationAsRead } = useHealthData();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();

  const userNotifs = notifications.filter((n) => n.userId === user?.id);
  const unreadNotifs = userNotifs.filter((n) => !n.isRead);

  const isMvp = isPatientMvpOnly();

  const sidebarLinks: Record<string, { label: string; path: string; icon: React.ReactNode; comingSoon?: boolean }[]> = {
    PATIENT: isMvp ? [
      { label: 'Dashboard', path: '/patient/dashboard', icon: <Home size={18} /> },
      { label: 'Find Doctor', path: '/patient/doctors', icon: <UserCheck size={18} /> },
      { label: 'My Appointments', path: '/patient/appointments', icon: <Calendar size={18} /> },
      { label: 'Digital Health ID', path: '/patient/health-id', icon: <ShieldCheck size={18} /> },
      { label: 'JIVEXA Health AI', path: '/patient/ai-assistant', icon: <MessageSquare size={18} /> },
      { label: 'AI Report Analyzer', path: '/patient/ai-report-analyzer', icon: <FileText size={18} /> },
      { label: 'My Health Profile', path: '/patient/profile', icon: <UserIcon size={18} /> },
      { label: 'Health Records', path: '/patient/health-records', icon: <Clipboard size={18} /> },
      { label: 'Health Timeline', path: '/patient/timeline', icon: <Activity size={18} /> },
      { label: 'Settings', path: '/patient/settings', icon: <Settings size={18} /> },
    ] : [
      { label: 'Dashboard', path: '/patient/dashboard', icon: <Home size={18} /> },
      { label: 'Digital Health ID', path: '/patient/health-id', icon: <ShieldCheck size={18} /> },
      { label: 'JIVEXA Health AI Bot', path: '/patient/ai-assistant', icon: <MessageSquare size={18} /> },
      { label: 'AI Medical Report Analyzer', path: '/patient/ai-report-analyzer', icon: <FileText size={18} /> },
      { label: 'My Health Profile', path: '/patient/profile', icon: <UserIcon size={18} /> },
      { label: 'Health Records', path: '/patient/health-records', icon: <Clipboard size={18} /> },
      { label: 'Appointments', path: '/patient/appointments', icon: <Calendar size={18} /> },
      { label: 'Find Doctors', path: '/patient/doctors', icon: <UserCheck size={18} /> },
      { label: 'Medicines & Orders', path: '/patient/medicines', icon: <Pill size={18} /> },
      { label: 'Health Timeline', path: '/patient/timeline', icon: <Activity size={18} /> },
      { label: 'Settings', path: '/patient/settings', icon: <Settings size={18} /> },
    ],
    DOCTOR: user?.onboarded === false ? [
      { label: 'Complete Onboarding', path: '/doctor/onboarding', icon: <UserCheck size={18} /> },
    ] : [
      { label: 'Doctor Dashboard', path: '/doctor/dashboard', icon: <Home size={18} /> },
      { label: 'Profile & Schedule', path: '/doctor/profile', icon: <Settings size={18} /> },
    ],
    PHARMACY: [
      { label: 'Order Dashboard', path: '/pharmacy/dashboard', icon: <ListOrdered size={18} /> },
      { label: 'Pharmacy Settings', path: '/pharmacy/settings', icon: <Settings size={18} /> },
    ],
    AMBULANCE_PARTNER: [
      { label: 'Overview Dashboard', path: '/ambulance/dashboard', icon: <Home size={18} /> },
      { label: 'Emergency Requests', path: '/ambulance/requests', icon: <Siren size={18} /> },
      { label: 'Active Trips', path: '/ambulance/active-trips', icon: <Navigation size={18} /> },
      { label: 'Trip History', path: '/ambulance/history', icon: <Clock size={18} /> },
      { label: 'Driver Profile', path: '/ambulance/driver-profile', icon: <UserCheck size={18} /> },
      { label: 'Vehicle Details', path: '/ambulance/vehicle-details', icon: <ShieldCheck size={18} /> },
      { label: 'Settings', path: '/ambulance/settings', icon: <Settings size={18} /> },
    ],
    ADMIN: [
      { label: 'Admin Dashboard', path: '/admin/dashboard', icon: <Shield size={18} /> },
    ]
  };

  const activeLinks = sidebarLinks[role || 'PATIENT'] || sidebarLinks['PATIENT'];

  const getRoleLabel = () => {
    switch (role) {
      case 'ADMIN': return { bg: 'var(--error-light)', color: 'var(--error)', text: 'ADMIN SECURE' };
      case 'DOCTOR': return { bg: 'var(--secondary-light)', color: 'var(--secondary)', text: 'PRACTITIONER' };
      case 'PHARMACY': return { bg: 'var(--warning-light)', color: 'var(--warning)', text: 'PHARMACY HUB' };
      case 'AMBULANCE_PARTNER': return { bg: 'var(--error-light)', color: 'var(--error)', text: 'AMBULANCE FLEET' };
      default: return { bg: 'var(--primary-light)', color: 'var(--primary)', text: 'PATIENT CORE' };
    }
  };

  const roleLabel = getRoleLabel();

  return (
    <div style={{ display: 'flex', height: '100vh', overflow: 'hidden', backgroundColor: 'var(--background)' }}>
      {/* Desktop Sidebar */}
      <aside style={{
        width: 'var(--sidebar-width)',
        backgroundColor: 'var(--surface)',
        borderRight: '1px solid var(--border)',
        display: 'flex',
        flexDirection: 'column',
        flexShrink: 0
      }} className="sr-mobile-hide">
        <div style={{ height: 'var(--header-height)', display: 'flex', alignItems: 'center', padding: '0 14px', borderBottom: '1px solid var(--border)', gap: '8px', justifyContent: 'space-between', overflow: 'hidden' }}>
          <BrandLogo size="sm" />
          <span style={{
            fontSize: '0.58rem',
            fontWeight: 800,
            padding: '2px 7px',
            background: roleLabel.bg,
            color: roleLabel.color,
            border: '1px solid rgba(5, 150, 105, 0.16)',
            borderRadius: '9999px',
            textTransform: 'uppercase',
            letterSpacing: '0.03em',
            whiteSpace: 'nowrap',
            flexShrink: 0
          }}>
            {roleLabel.text}
          </span>
        </div>

        <div style={{ margin: '12px 12px 4px', padding: '12px 12px', borderRadius: '14px', border: '1px solid var(--border)', display: 'flex', alignItems: 'center', gap: '12px', background: 'linear-gradient(135deg, var(--surface-raised) 0%, var(--primary-light) 140%)' }}>
          <div style={{
            width: '38px',
            height: '38px',
            borderRadius: '11px',
            background: 'var(--gradient-brand)',
            color: 'white',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            fontWeight: 800,
            fontSize: '0.98rem',
            boxShadow: '0 3px 10px rgba(5, 150, 105, 0.25)',
            border: '1.5px solid rgba(251, 191, 36, 0.45)',
            flexShrink: 0
          }}>
            <span style={{ margin: 'auto' }}>{user?.name.charAt(0)}</span>
          </div>
          <div style={{ overflow: 'hidden', minWidth: 0 }}>
            <h5 style={{ fontSize: '0.86rem', fontWeight: 700, color: 'var(--text-main)', whiteSpace: 'nowrap', textOverflow: 'ellipsis', overflow: 'hidden', margin: 0 }}>{user?.name}</h5>
            <span style={{ fontSize: '0.71rem', color: 'var(--text-muted)', display: 'block', whiteSpace: 'nowrap', textOverflow: 'ellipsis', overflow: 'hidden' }}>{user?.email}</span>
          </div>
        </div>

        <nav style={{ flex: 1, padding: '10px 10px', display: 'flex', flexDirection: 'column', gap: '4px', overflowY: 'auto' }}>
          {activeLinks.map((link) => {
            const isActive = location.pathname === link.path || (link.path === '/patient/doctors' && location.pathname.startsWith('/patient/doctors/'));
            return (
              <Link 
                key={link.path} 
                to={link.path}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '12px',
                  padding: '9px 12px',
                  borderRadius: '11px',
                  color: isActive ? '#065f46' : 'var(--text-muted)',
                  background: isActive ? 'linear-gradient(90deg, rgba(5, 150, 105, 0.13) 0%, rgba(13, 148, 136, 0.06) 100%)' : 'transparent',
                  borderLeft: isActive ? '3px solid var(--primary)' : '3px solid transparent',
                  fontWeight: isActive ? 700 : 500,
                  boxShadow: isActive ? '0 1px 4px rgba(5, 150, 105, 0.08)' : 'none',
                  transition: 'all 0.18s ease'
                }}
              >
                <span style={{ color: isActive ? 'var(--primary)' : 'inherit', display: 'flex', alignItems: 'center' }}>{link.icon}</span>
                <span style={{ fontSize: '0.89rem', flex: 1 }}>{link.label}</span>
                {link.comingSoon && (
                  <span style={{
                    fontSize: '0.62rem',
                    fontWeight: 800,
                    backgroundColor: 'rgba(100, 116, 139, 0.12)',
                    color: '#64748b',
                    padding: '2px 6px',
                    borderRadius: '6px'
                  }}>
                    SOON
                  </span>
                )}
              </Link>
            );
          })}
        </nav>

        <div style={{ padding: 'var(--space-md)', borderTop: '1px solid var(--border)', display: 'flex', flexDirection: 'column', gap: '6px' }}>
          {(roles.includes('PATIENT') && roles.includes('DOCTOR') && (role === 'PATIENT' || role === 'DOCTOR')) && (
            <button
              onClick={async () => {
                const nextRole = role === 'DOCTOR' ? 'PATIENT' : 'DOCTOR';
                const res = await switchActiveRole(nextRole);
                if (res.success) {
                  navigate(nextRole === 'DOCTOR' ? '/doctor/dashboard' : '/patient/dashboard', { replace: true });
                }
              }}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '10px',
                width: '100%',
                padding: '9px 14px',
                border: '1px solid var(--border)',
                backgroundColor: '#f8fafc',
                color: 'var(--primary)',
                fontWeight: 700,
                cursor: 'pointer',
                borderRadius: 'var(--radius-sm)',
                fontSize: '0.82rem'
              }}
            >
              <ShieldCheck size={16} />
              <span>{role === 'DOCTOR' ? 'Switch to Patient View' : 'Switch to Doctor View'}</span>
            </button>
          )}
          <button 
            onClick={async () => { await logout(); navigate('/login', { replace: true }); }}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '12px',
              width: '100%',
              padding: '10px 14px',
              border: 'none',
              backgroundColor: 'transparent',
              color: 'var(--error)',
              fontWeight: 500,
              cursor: 'pointer',
              borderRadius: 'var(--radius-sm)',
              transition: 'background var(--transition-fast)'
            }}
            onMouseOver={(e) => e.currentTarget.style.backgroundColor = 'var(--error-light)'}
            onMouseOut={(e) => e.currentTarget.style.backgroundColor = 'transparent'}
          >
            <LogOut size={18} />
            <span style={{ fontSize: '0.9rem' }}>Log out</span>
          </button>
        </div>
      </aside>

      {/* Main Workspace */}
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', height: '100vh', overflow: 'hidden' }}>
        <header style={{
          height: 'var(--header-height)',
          backgroundColor: 'var(--surface-glass)',
          backdropFilter: 'blur(12px)',
          WebkitBackdropFilter: 'blur(12px)',
          borderBottom: '1px solid var(--border)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: '0 var(--space-lg)',
          position: 'relative',
          zIndex: 40
        }}>
          <div style={{ display: 'none', alignItems: 'center', gap: '12px' }} className="sr-mobile-flex">
            <button 
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              style={{ background: 'transparent', border: 'none', cursor: 'pointer', color: 'var(--text-main)' }}
            >
              <Menu size={24} />
            </button>
            <BrandLogo size="sm" />
          </div>

          <div className="sr-mobile-hide" style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <span style={{ width: '8px', height: '8px', borderRadius: '50%', backgroundColor: '#10b981', boxShadow: '0 0 8px rgba(16, 185, 129, 0.65)' }} />
            <span style={{ fontWeight: 700, color: 'var(--text-main)', fontSize: '0.92rem', letterSpacing: '-0.01em' }}>
              JIVEXA Health Operating System
            </span>
            <span className="gold-accent-pill" style={{ padding: '2px 9px', fontSize: '0.68rem' }}>
              {role === 'DOCTOR' ? 'Clinical Practitioner OS' : (isMvp ? 'Patient Health MVP' : 'Clinical Health OS')}
            </span>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
            {/* Global Theme Toggle in Top Right */}
            <ThemeToggle />

            <div style={{ position: 'relative' }}>

              <button 
                onClick={() => setNotificationsOpen(!notificationsOpen)}
                style={{
                  background: 'transparent',
                  border: 'none',
                  cursor: 'pointer',
                  color: 'var(--text-muted)',
                  padding: '8px',
                  borderRadius: '50%',
                  position: 'relative',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  transition: 'background var(--transition-fast)'
                }}
                className="hover-bg-light"
              >
                <Bell size={20} />
                {unreadNotifs.length > 0 && (
                  <span style={{
                    position: 'absolute',
                    top: '4px',
                    right: '4px',
                    backgroundColor: 'var(--error)',
                    color: 'white',
                    fontSize: '0.7rem',
                    fontWeight: 700,
                    width: '16px',
                    height: '16px',
                    borderRadius: '50%',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center'
                  }}>
                    {unreadNotifs.length}
                  </span>
                )}
              </button>

              {notificationsOpen && (
                <div style={{
                  position: 'absolute',
                  top: '100%',
                  right: 0,
                  marginTop: '12px',
                  width: '320px',
                  backgroundColor: 'var(--surface)',
                  borderRadius: 'var(--radius-md)',
                  boxShadow: 'var(--shadow-lg)',
                  border: '1px solid var(--border)',
                  zIndex: 100,
                  maxHeight: '400px',
                  overflowY: 'auto'
                }}>
                  <div style={{ padding: '16px', borderBottom: '1px solid var(--border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <h4 style={{ fontSize: '0.95rem', fontWeight: 600 }}>Notifications</h4>
                    <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>{unreadNotifs.length} unread</span>
                  </div>
                  <div>
                    {userNotifs.length === 0 ? (
                      <div style={{ padding: '24px', textAlign: 'center', color: 'var(--text-muted)', fontSize: '0.85rem' }}>
                        No notifications yet.
                      </div>
                    ) : (
                      userNotifs.map((notif) => (
                        <div 
                          key={notif.id} 
                          onClick={() => { markNotificationAsRead(notif.id); }}
                          style={{
                            padding: '12px 16px',
                            borderBottom: '1px solid var(--border)',
                            backgroundColor: notif.isRead ? 'transparent' : 'var(--primary-light)',
                            cursor: 'pointer',
                            transition: 'background var(--transition-fast)'
                          }}
                        >
                          <p style={{ fontSize: '0.85rem', color: 'var(--text-main)', marginBottom: '4px', fontWeight: notif.isRead ? 400 : 500 }}>
                            {notif.message}
                          </p>
                          <span style={{ fontSize: '0.7rem', color: 'var(--text-light)' }}>
                            {new Date(notif.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                          </span>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: '3px 10px 3px 4px', borderRadius: '20px', border: '1px solid var(--border)', backgroundColor: 'var(--surface)', boxShadow: 'var(--shadow-sm)' }}>
              <div style={{ width: '28px', height: '28px', borderRadius: '50%', background: 'linear-gradient(135deg, #059669 0%, #10b981 100%)', color: 'white', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 700, fontSize: '0.8rem', boxShadow: '0 2px 6px rgba(5, 150, 105, 0.25)' }}>
                <span>{user?.name.charAt(0)}</span>
              </div>
              <span style={{ fontSize: '0.82rem', fontWeight: 650, color: 'var(--text-main)' }} className="sr-mobile-hide">
                {user?.name}
              </span>
            </div>
          </div>
        </header>

        <main style={{ flex: 1, overflowY: 'auto', padding: 'var(--space-lg)' }} className="dashboard-main-panel">
          {children}
        </main>

        {role === 'PATIENT' && (
          <nav style={{
            display: 'none',
            height: '60px',
            backgroundColor: 'var(--surface)',
            borderTop: '1px solid var(--border)',
            justifyContent: 'space-around',
            alignItems: 'center',
            zIndex: 48
          }} className="sr-mobile-flex">
            <Link to="/patient/dashboard" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', color: location.pathname === '/patient/dashboard' ? 'var(--primary)' : 'var(--text-muted)' }}>
              <Home size={20} />
              <span style={{ fontSize: '0.65rem', marginTop: '2px', fontWeight: 500 }}>Home</span>
            </Link>
            <Link to="/patient/ai-assistant" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', color: location.pathname === '/patient/ai-assistant' ? 'var(--primary)' : 'var(--text-muted)' }}>
              <MessageSquare size={20} />
              <span style={{ fontSize: '0.65rem', marginTop: '2px', fontWeight: 500 }}>AI Chat</span>
            </Link>
            <Link to="/patient/health-records" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', color: location.pathname === '/patient/health-records' ? 'var(--primary)' : 'var(--text-muted)' }}>
              <Clipboard size={20} />
              <span style={{ fontSize: '0.65rem', marginTop: '2px', fontWeight: 500 }}>Records</span>
            </Link>
            {isPatientMvpOnly() ? (
              <Link to="/patient/ai-report-analyzer" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', color: location.pathname === '/patient/ai-report-analyzer' ? 'var(--primary)' : 'var(--text-muted)' }}>
                <FileText size={20} />
                <span style={{ fontSize: '0.65rem', marginTop: '2px', fontWeight: 500 }}>Analyze</span>
              </Link>
            ) : (
              <Link to="/patient/appointments" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', color: location.pathname === '/patient/appointments' ? 'var(--primary)' : 'var(--text-muted)' }}>
                <Calendar size={20} />
                <span style={{ fontSize: '0.65rem', marginTop: '2px', fontWeight: 500 }}>Book</span>
              </Link>
            )}
            <Link to="/patient/profile" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', color: location.pathname === '/patient/profile' ? 'var(--primary)' : 'var(--text-muted)' }}>
              <UserIcon size={20} />
              <span style={{ fontSize: '0.65rem', marginTop: '2px', fontWeight: 500 }}>Profile</span>
            </Link>
          </nav>
        )}
      </div>

      {mobileMenuOpen && (
        <div 
          style={{
            position: 'fixed',
            inset: 0,
            backgroundColor: 'rgba(15, 23, 42, 0.4)',
            backdropFilter: 'blur(2px)',
            zIndex: 200,
            display: 'flex'
          }}
          onClick={() => setMobileMenuOpen(false)}
        >
          <div 
            style={{
              width: '280px',
              backgroundColor: 'var(--surface)',
              height: '100%',
              display: 'flex',
              flexDirection: 'column',
              boxShadow: 'var(--shadow-xl)',
              animation: 'slideRight 0.25s ease'
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div style={{ height: 'var(--header-height)', display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '0 var(--space-md)', borderBottom: '1px solid var(--border)' }}>
              <div onClick={() => setMobileMenuOpen(false)}>
                <BrandLogo size="sm" />
              </div>
              <button 
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                aria-label="Close navigation menu"
                style={{ background: 'transparent', border: 'none', cursor: 'pointer', color: 'var(--text-muted)' }}
              >
                <X size={20} />
              </button>
            </div>

            <div style={{ padding: '16px', display: 'flex', alignItems: 'center', gap: '12px', borderBottom: '1px solid var(--border)' }}>
              <div style={{ width: '36px', height: '36px', borderRadius: '50%', backgroundColor: 'var(--primary-light)', color: 'var(--primary)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 600 }}>
                <span style={{ margin: 'auto' }}>{user?.name.charAt(0)}</span>
              </div>
              <div style={{ overflow: 'hidden' }}>
                <h5 style={{ fontSize: '0.85rem', whiteSpace: 'nowrap', textOverflow: 'ellipsis', overflow: 'hidden' }}>{user?.name}</h5>
                <span style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>{roleLabel.text}</span>
              </div>
            </div>

            <nav style={{ flex: 1, padding: '12px', display: 'flex', flexDirection: 'column', gap: '4px', overflowY: 'auto' }}>
              {activeLinks.map((link) => {
                const isActive = location.pathname === link.path;
                return (
                  <Link 
                    key={link.path} 
                    to={link.path}
                    onClick={() => setMobileMenuOpen(false)}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '12px',
                      padding: '10px 14px',
                      borderRadius: 'var(--radius-sm)',
                      color: isActive ? 'var(--primary)' : 'var(--text-muted)',
                      backgroundColor: isActive ? 'var(--primary-light)' : 'transparent',
                      fontWeight: isActive ? 600 : 500
                    }}
                  >
                    {link.icon}
                    <span style={{ fontSize: '0.9rem', flex: 1 }}>{link.label}</span>
                    {link.comingSoon && (
                      <span style={{
                        fontSize: '0.62rem',
                        fontWeight: 800,
                        backgroundColor: 'rgba(100, 116, 139, 0.12)',
                        color: '#64748b',
                        padding: '2px 6px',
                        borderRadius: '6px'
                      }}>
                        SOON
                      </span>
                    )}
                  </Link>
                );
              })}
            </nav>

            <div style={{ padding: '16px', borderTop: '1px solid var(--border)' }}>
              <button 
                onClick={async () => { setMobileMenuOpen(false); await logout(); navigate('/login', { replace: true }); }}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '12px',
                  width: '100%',
                  padding: '10px 14px',
                  border: 'none',
                  backgroundColor: 'transparent',
                  color: 'var(--error)',
                  fontWeight: 500,
                  cursor: 'pointer'
                }}
              >
                <LogOut size={18} />
                <span style={{ fontSize: '0.9rem' }}>Log out</span>
              </button>
            </div>
          </div>
        </div>
      )}

      <style>{`
        .hover-bg-light:hover { background-color: var(--surface-raised); }
        @media (max-width: 768px) {
          .sr-mobile-hide { display: none !important; }
          .sr-mobile-flex { display: flex !important; }
          .dashboard-main-panel {
            padding: var(--space-md) !important;
            padding-bottom: 80px !important;
          }
        }
        @keyframes slideRight {
          from { transform: translateX(-100%); }
          to { transform: translateX(0); }
        }
      `}</style>
    </div>
  );
};
