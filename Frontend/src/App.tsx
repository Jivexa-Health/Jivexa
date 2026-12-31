import React from 'react';
import {
  BrowserRouter as Router,
  Routes,
  Route,
  useLocation,
  useNavigate,
  Navigate,
} from 'react-router-dom';

// Layout wrappers & Protected Route
import {
  PublicLayout,
  DashboardLayout,
  ProtectedRoute,
  SplashScreen,
} from './components/layout';

import { ErrorBoundary } from './components/common/ErrorBoundary';
import { ComingSoonView } from './components/common/ComingSoonView';
import { isPatientMvpOnly } from './config';

// Reusable UI
import { Button } from './components/ui/Button';

// Public pages
import { Home } from './pages/public/Home';
import { HealthIdLookup } from './pages/public/HealthIdLookup';

import {
  About,
  HowItWorks,
  ForDoctors as PublicForDoctors,
  ForPharmacies as PublicForPharmacies,
  FAQ,
  Contact,
  Resources,
} from './pages/public/StaticPages';

import {
  LegalHub,
  PrivacyPolicy,
  Terms,
  Disclaimer,
  RefundPolicy,
  DoctorTerms,
  AiUsagePolicy,
  GrievancePolicy,
  DataDeletionPolicy,
  CookiePolicy,
} from './pages/public/LegalPages';

// Auth Pages
import {
  Login,
  Signup,
  Verify,
  ForgotPassword,
} from './pages/auth/AuthPages';

// Patient platform views
import { PatientDashboard } from './pages/patient/Dashboard';
import { PatientHealthIdPage } from './pages/patient/HealthIdPage';
import { AIAssistantChat } from './pages/patient/AIAssistant';
import { AIReportAnalyzer } from './pages/patient/AIReportAnalyzer';
import { PatientProfileEdit } from './pages/patient/Profile';
import { HealthRecordsExplorer } from './pages/patient/HealthRecords';
import { PatientAppointments } from './pages/patient/Appointments';
import { DoctorDiscovery } from './pages/patient/Doctors';
import { DoctorProfilePage } from './pages/patient/DoctorProfile';
import { PatientMedicines } from './pages/patient/Medicines';
import { PatientHealthTimeline } from './pages/patient/HealthTimeline';
import { PatientSettings } from './pages/patient/Settings';
import { PatientAmbulanceBooking } from './pages/patient/AmbulanceBooking';

// Doctor platform views
import { DoctorDashboard } from './pages/doctor/Dashboard';
import { DoctorOnboarding } from './pages/doctor/DoctorOnboarding';
import { DoctorConsultation } from './pages/doctor/Consultation';
import { DoctorSettings } from './pages/doctor/DoctorSettings';

// Pharmacy platform views
import { PharmacyDashboard } from './pages/pharmacy/Dashboard';

// Ambulance Partner platform views
import { AmbulancePartnerDashboard } from './pages/partner/AmbulancePartnerDashboard';

// Admin platform views (Restricted — accessed only via /admin/login)
import { AdminLogin } from './pages/admin/AdminLogin';
import { AdminLayout } from './pages/admin/AdminLayout';
import { AdminOverview } from './pages/admin/AdminOverview';
import { AdminUsers } from './pages/admin/AdminUsers';
import { AdminUserDetail } from './pages/admin/AdminUserDetail';
import { AdminPatients } from './pages/admin/AdminPatients';
import { AdminDoctors } from './pages/admin/AdminDoctors';
import { AdminDoctorVerification } from './pages/admin/AdminDoctorVerification';
import { AdminAppointments } from './pages/admin/AdminAppointments';
import { AdminHealthRecords } from './pages/admin/AdminHealthRecords';
import { AdminAiMonitoring } from './pages/admin/AdminAiMonitoring';
import { AdminSupport } from './pages/admin/AdminSupport';
import { AdminNotifications } from './pages/admin/AdminNotifications';
import { AdminAnalytics } from './pages/admin/AdminAnalytics';
import { AdminSecurityLogs } from './pages/admin/AdminSecurityLogs';
import { AdminRoles } from './pages/admin/AdminRoles';
import { AdminSettings } from './pages/admin/AdminSettings';

// Backward-compatible redirect if a user lands on a legacy HashRouter URL (/#/path)
const HashLegacyRedirect: React.FC = () => {
  const navigate = useNavigate();

  React.useEffect(() => {
    if (window.location.hash && window.location.hash.startsWith('#/')) {
      const targetPath = window.location.hash.slice(1);
      navigate(targetPath, { replace: true });
    }
  }, [navigate]);

  return null;
};


// ============================================================
// SCROLL TO TOP
// ============================================================

const ScrollToTop: React.FC = () => {
  const { pathname } = useLocation();

  React.useEffect(() => {
    window.scrollTo({
      top: 0,
      behavior: 'smooth',
    });
  }, [pathname]);

  return null;
};


// ============================================================
// 404 VIEW
// ============================================================

const NotFound: React.FC = () => {
  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        minHeight: 'calc(100vh - 200px)',
        padding: '40px var(--space-md)',
        textAlign: 'center',
        gap: '16px',
      }}
    >
      <h1
        style={{
          fontSize: '4rem',
          fontWeight: 900,
          color: 'var(--primary)',
        }}
      >
        404
      </h1>

      <h2
        style={{
          fontSize: '1.5rem',
          fontWeight: 700,
        }}
      >
        Something went wrong.
      </h2>

      <p
        style={{
          color: 'var(--text-muted)',
          maxWidth: '440px',
        }}
      >
        We couldn't find the page you are looking for. It might have been
        moved, deleted, or doesn't exist.
      </p>

      <Button
        onClick={() => (window.location.href = '/')}
        style={{ marginTop: '12px' }}
      >
        Return to Safety
      </Button>
    </div>
  );
};


// ============================================================
// APP
// ============================================================

export const App: React.FC = () => {
  const [showSplash, setShowSplash] = React.useState(() => {
    return !sessionStorage.getItem('jivexa_splash_shown');
  });

  return (
    <ErrorBoundary>
      {showSplash && (
        <SplashScreen
          onComplete={() => {
            sessionStorage.setItem('jivexa_splash_shown', 'true');
            setShowSplash(false);
          }}
        />
      )}

      <Router>
        {/* Support any legacy hash-routed links seamlessly */}
        <HashLegacyRedirect />
        {/* Automatically scroll to top on route change */}
        <ScrollToTop />

        <Routes>

          {/* ================================================== */}
          {/* PUBLIC ROUTES */}
          {/* ================================================== */}

          <Route
            path="/"
            element={
              <PublicLayout>
                <Home />
              </PublicLayout>
            }
          />

          <Route
            path="/health-id-lookup"
            element={
              <PublicLayout>
                <HealthIdLookup />
              </PublicLayout>
            }
          />

          <Route
            path="/about"
            element={
              <PublicLayout>
                <About />
              </PublicLayout>
            }
          />

          <Route
            path="/how-it-works"
            element={
              <PublicLayout>
                <HowItWorks />
              </PublicLayout>
            }
          />

          <Route
            path="/for-doctors"
            element={
              <PublicLayout>
                <PublicForDoctors />
              </PublicLayout>
            }
          />

          <Route
            path="/for-pharmacies"
            element={
              <PublicLayout>
                {isPatientMvpOnly() ? (
                  <ComingSoonView 
                    moduleName="Pharmacy" 
                    category="pharmacy" 
                    customDescription="Pharmacy Hub and fulfillment network are coming soon. Jivexa is currently available for Patient AI Health testing." 
                  />
                ) : (
                  <PublicForPharmacies />
                )}
              </PublicLayout>
            }
          />

          <Route
            path="/faq"
            element={
              <PublicLayout>
                <FAQ />
              </PublicLayout>
            }
          />

          <Route
            path="/contact"
            element={
              <PublicLayout>
                <Contact />
              </PublicLayout>
            }
          />

          <Route
            path="/resources"
            element={
              <PublicLayout>
                <Resources />
              </PublicLayout>
            }
          />

          <Route
            path="/legal"
            element={
              <PublicLayout>
                <LegalHub />
              </PublicLayout>
            }
          />

          <Route
            path="/privacy"
            element={
              <PublicLayout>
                <PrivacyPolicy />
              </PublicLayout>
            }
          />
          <Route path="/privacy-policy" element={<Navigate to="/privacy" replace />} />

          <Route
            path="/terms"
            element={
              <PublicLayout>
                <Terms />
              </PublicLayout>
            }
          />
          <Route path="/terms-and-conditions" element={<Navigate to="/terms" replace />} />

          <Route
            path="/disclaimer"
            element={
              <PublicLayout>
                <Disclaimer />
              </PublicLayout>
            }
          />
          <Route path="/medical-disclaimer" element={<Navigate to="/disclaimer" replace />} />

          <Route
            path="/refund-policy"
            element={
              <PublicLayout>
                <RefundPolicy />
              </PublicLayout>
            }
          />
          <Route path="/refund-cancellation-policy" element={<Navigate to="/refund-policy" replace />} />

          <Route
            path="/doctor-terms"
            element={
              <PublicLayout>
                <DoctorTerms />
              </PublicLayout>
            }
          />

          <Route
            path="/ai-policy"
            element={
              <PublicLayout>
                <AiUsagePolicy />
              </PublicLayout>
            }
          />
          <Route path="/ai-usage-policy" element={<Navigate to="/ai-policy" replace />} />

          <Route
            path="/grievance-policy"
            element={
              <PublicLayout>
                <GrievancePolicy />
              </PublicLayout>
            }
          />
          <Route path="/grievance-redressal" element={<Navigate to="/grievance-policy" replace />} />

          <Route
            path="/data-deletion"
            element={
              <PublicLayout>
                <DataDeletionPolicy />
              </PublicLayout>
            }
          />
          <Route path="/data-deletion-policy" element={<Navigate to="/data-deletion" replace />} />

          <Route
            path="/cookie-policy"
            element={
              <PublicLayout>
                <CookiePolicy />
              </PublicLayout>
            }
          />
          <Route path="/cookies" element={<Navigate to="/cookie-policy" replace />} />


          {/* ================================================== */}
          {/* AUTH ROUTES */}
          {/* ================================================== */}

          <Route
            path="/login"
            element={
              <PublicLayout>
                <Login />
              </PublicLayout>
            }
          />

          <Route
            path="/signup"
            element={
              <PublicLayout>
                <Signup />
              </PublicLayout>
            }
          />

          <Route
            path="/verify"
            element={
              <PublicLayout>
                <Verify />
              </PublicLayout>
            }
          />

          <Route
            path="/forgot-password"
            element={
              <PublicLayout>
                <ForgotPassword />
              </PublicLayout>
            }
          />


          {/* ================================================== */}
          {/* PROTECTED PATIENT PLATFORM */}
          {/* ================================================== */}

          <Route
            path="/patient/dashboard"
            element={
              <ProtectedRoute allowedRoles={['PATIENT']}>
                <DashboardLayout>
                  <PatientDashboard />
                </DashboardLayout>
              </ProtectedRoute>
            }
          />

          <Route
            path="/patient/health-id"
            element={
              <ProtectedRoute allowedRoles={['PATIENT']}>
                <DashboardLayout>
                  <PatientHealthIdPage />
                </DashboardLayout>
              </ProtectedRoute>
            }
          />

          <Route
            path="/patient/jhid"
            element={
              <ProtectedRoute allowedRoles={['PATIENT']}>
                <DashboardLayout>
                  <PatientHealthIdPage />
                </DashboardLayout>
              </ProtectedRoute>
            }
          />

          <Route
            path="/patient/ai-assistant"
            element={
              <ProtectedRoute allowedRoles={['PATIENT']}>
                <DashboardLayout>
                  <AIAssistantChat />
                </DashboardLayout>
              </ProtectedRoute>
            }
          />

          <Route
            path="/patient/ai-report-analyzer"
            element={
              <ProtectedRoute allowedRoles={['PATIENT']}>
                <DashboardLayout>
                  <AIReportAnalyzer />
                </DashboardLayout>
              </ProtectedRoute>
            }
          />

          <Route
            path="/patient/profile"
            element={
              <ProtectedRoute allowedRoles={['PATIENT']}>
                <DashboardLayout>
                  <PatientProfileEdit />
                </DashboardLayout>
              </ProtectedRoute>
            }
          />

          <Route
            path="/patient/health-records"
            element={
              <ProtectedRoute allowedRoles={['PATIENT']}>
                <DashboardLayout>
                  <HealthRecordsExplorer />
                </DashboardLayout>
              </ProtectedRoute>
            }
          />

          <Route
            path="/patient/appointments"
            element={
              <ProtectedRoute allowedRoles={['PATIENT']}>
                <DashboardLayout>
                  <PatientAppointments />
                </DashboardLayout>
              </ProtectedRoute>
            }
          />

          <Route
            path="/patient/doctors"
            element={
              <ProtectedRoute allowedRoles={['PATIENT']}>
                <DashboardLayout>
                  <DoctorDiscovery />
                </DashboardLayout>
              </ProtectedRoute>
            }
          />

          <Route
            path="/patient/doctors/:doctorId"
            element={
              <ProtectedRoute allowedRoles={['PATIENT']}>
                <DashboardLayout>
                  <DoctorProfilePage />
                </DashboardLayout>
              </ProtectedRoute>
            }
          />

          <Route
            path="/patient/medicines"
            element={
              <ProtectedRoute allowedRoles={['PATIENT']}>
                <DashboardLayout>
                  {isPatientMvpOnly() ? (
                    <ComingSoonView 
                      moduleName="Pharmacy" 
                      category="pharmacy" 
                      customDescription="Pharmacy Hub and medicine ordering are coming soon. Jivexa is currently available for Patient AI Health testing." 
                    />
                  ) : (
                    <PatientMedicines />
                  )}
                </DashboardLayout>
              </ProtectedRoute>
            }
          />

          <Route
            path="/patient/timeline"
            element={
              <ProtectedRoute allowedRoles={['PATIENT']}>
                <DashboardLayout>
                  <PatientHealthTimeline />
                </DashboardLayout>
              </ProtectedRoute>
            }
          />
          <Route path="/patient/health-timeline" element={<Navigate to="/patient/timeline" replace />} />

          <Route
            path="/patient/settings"
            element={
              <ProtectedRoute allowedRoles={['PATIENT']}>
                <DashboardLayout>
                  <PatientSettings />
                </DashboardLayout>
              </ProtectedRoute>
            }
          />

          <Route
            path="/patient/ambulance"
            element={
              <ProtectedRoute allowedRoles={['PATIENT']}>
                <DashboardLayout>
                  {isPatientMvpOnly() ? (
                    <ComingSoonView 
                      moduleName="Emergency Assistance" 
                      category="ambulance" 
                      customDescription="Emergency Assistance and ambulance fleet dispatch are coming soon. Jivexa is currently available for Patient AI Health testing." 
                    />
                  ) : (
                    <PatientAmbulanceBooking />
                  )}
                </DashboardLayout>
              </ProtectedRoute>
            }
          />


          {/* ================================================== */}
          {/* PROTECTED AMBULANCE PARTNER PLATFORM */}
          {/* ================================================== */}

          <Route
            path="/ambulance/dashboard"
            element={
              <ProtectedRoute allowedRoles={['AMBULANCE_PARTNER']}>
                <DashboardLayout>
                  {isPatientMvpOnly() ? (
                    <ComingSoonView moduleName="Emergency Assistance" category="ambulance" />
                  ) : (
                    <AmbulancePartnerDashboard />
                  )}
                </DashboardLayout>
              </ProtectedRoute>
            }
          />

          <Route
            path="/ambulance/requests"
            element={
              <ProtectedRoute allowedRoles={['AMBULANCE_PARTNER']}>
                <DashboardLayout>
                  {isPatientMvpOnly() ? (
                    <ComingSoonView moduleName="Emergency Assistance" category="ambulance" />
                  ) : (
                    <AmbulancePartnerDashboard />
                  )}
                </DashboardLayout>
              </ProtectedRoute>
            }
          />

          <Route
            path="/ambulance/active-trips"
            element={
              <ProtectedRoute allowedRoles={['AMBULANCE_PARTNER']}>
                <DashboardLayout>
                  {isPatientMvpOnly() ? (
                    <ComingSoonView moduleName="Emergency Assistance" category="ambulance" />
                  ) : (
                    <AmbulancePartnerDashboard />
                  )}
                </DashboardLayout>
              </ProtectedRoute>
            }
          />

          <Route
            path="/ambulance/history"
            element={
              <ProtectedRoute allowedRoles={['AMBULANCE_PARTNER']}>
                <DashboardLayout>
                  {isPatientMvpOnly() ? (
                    <ComingSoonView moduleName="Emergency Assistance" category="ambulance" />
                  ) : (
                    <AmbulancePartnerDashboard />
                  )}
                </DashboardLayout>
              </ProtectedRoute>
            }
          />

          <Route
            path="/ambulance/driver-profile"
            element={
              <ProtectedRoute allowedRoles={['AMBULANCE_PARTNER']}>
                <DashboardLayout>
                  {isPatientMvpOnly() ? (
                    <ComingSoonView moduleName="Emergency Assistance" category="ambulance" />
                  ) : (
                    <AmbulancePartnerDashboard />
                  )}
                </DashboardLayout>
              </ProtectedRoute>
            }
          />

          <Route
            path="/ambulance/vehicle-details"
            element={
              <ProtectedRoute allowedRoles={['AMBULANCE_PARTNER']}>
                <DashboardLayout>
                  {isPatientMvpOnly() ? (
                    <ComingSoonView moduleName="Emergency Assistance" category="ambulance" />
                  ) : (
                    <AmbulancePartnerDashboard />
                  )}
                </DashboardLayout>
              </ProtectedRoute>
            }
          />

          <Route
            path="/ambulance/settings"
            element={
              <ProtectedRoute allowedRoles={['AMBULANCE_PARTNER']}>
                <DashboardLayout>
                  {isPatientMvpOnly() ? (
                    <ComingSoonView moduleName="Emergency Assistance" category="ambulance" />
                  ) : (
                    <AmbulancePartnerDashboard />
                  )}
                </DashboardLayout>
              </ProtectedRoute>
            }
          />

          <Route
            path="/partner/ambulance"
            element={
              <ProtectedRoute allowedRoles={['AMBULANCE_PARTNER']}>
                <DashboardLayout>
                  {isPatientMvpOnly() ? (
                    <ComingSoonView moduleName="Emergency Assistance" category="ambulance" />
                  ) : (
                    <AmbulancePartnerDashboard />
                  )}
                </DashboardLayout>
              </ProtectedRoute>
            }
          />


          {/* ================================================== */}
          {/* PROTECTED DOCTOR PLATFORM */}
          {/* ================================================== */}

          <Route
            path="/doctor/login"
            element={<Navigate to="/login" replace />}
          />

          <Route
            path="/doctor/signup"
            element={<Navigate to="/signup?role=DOCTOR" replace />}
          />

          <Route
            path="/doctor/onboarding"
            element={
              <ProtectedRoute allowedRoles={['DOCTOR']}>
                <DashboardLayout>
                  <DoctorOnboarding />
                </DashboardLayout>
              </ProtectedRoute>
            }
          />

          <Route
            path="/doctor/dashboard"
            element={
              <ProtectedRoute allowedRoles={['DOCTOR']}>
                <DashboardLayout>
                  <DoctorDashboard />
                </DashboardLayout>
              </ProtectedRoute>
            }
          />

          <Route
            path="/doctor/consultation/:appointmentId"
            element={
              <ProtectedRoute allowedRoles={['DOCTOR']}>
                <DashboardLayout>
                  <DoctorConsultation />
                </DashboardLayout>
              </ProtectedRoute>
            }
          />

          <Route
            path="/doctor/profile"
            element={
              <ProtectedRoute allowedRoles={['DOCTOR']}>
                <DashboardLayout>
                  <DoctorSettings />
                </DashboardLayout>
              </ProtectedRoute>
            }
          />

          <Route
            path="/doctor/settings"
            element={
              <ProtectedRoute allowedRoles={['DOCTOR']}>
                <DashboardLayout>
                  <DoctorSettings />
                </DashboardLayout>
              </ProtectedRoute>
            }
          />


          {/* ================================================== */}
          {/* PROTECTED PHARMACY PLATFORM */}
          {/* ================================================== */}

          <Route
            path="/pharmacy/dashboard"
            element={
              <ProtectedRoute allowedRoles={['PHARMACY']}>
                <DashboardLayout>
                  {isPatientMvpOnly() ? (
                    <ComingSoonView moduleName="Pharmacy" category="pharmacy" />
                  ) : (
                    <PharmacyDashboard />
                  )}
                </DashboardLayout>
              </ProtectedRoute>
            }
          />

          <Route
            path="/pharmacy/settings"
            element={
              <ProtectedRoute allowedRoles={['PHARMACY']}>
                <DashboardLayout>
                  {isPatientMvpOnly() ? (
                    <ComingSoonView moduleName="Pharmacy" category="pharmacy" />
                  ) : (
                    <PatientSettings />
                  )}
                </DashboardLayout>
              </ProtectedRoute>
            }
          />


          {/* ================================================== */}
          {/* PROTECTED CENTRALIZED ADMIN PLATFORM               */}
          {/* ================================================== */}

          <Route path="/admin/login" element={<AdminLogin />} />
          <Route path="/admin" element={<Navigate to="/admin/dashboard" replace />} />

          <Route
            path="/admin/dashboard"
            element={
              <ProtectedRoute allowedRoles={['ADMIN']} redirectTo="/admin/login">
                <AdminLayout>
                  <AdminOverview />
                </AdminLayout>
              </ProtectedRoute>
            }
          />

          <Route
            path="/admin/users"
            element={
              <ProtectedRoute allowedRoles={['ADMIN']} redirectTo="/admin/login">
                <AdminLayout>
                  <AdminUsers />
                </AdminLayout>
              </ProtectedRoute>
            }
          />

          <Route
            path="/admin/users/:id"
            element={
              <ProtectedRoute allowedRoles={['ADMIN']} redirectTo="/admin/login">
                <AdminLayout>
                  <AdminUserDetail />
                </AdminLayout>
              </ProtectedRoute>
            }
          />

          <Route
            path="/admin/patients"
            element={
              <ProtectedRoute allowedRoles={['ADMIN']} redirectTo="/admin/login">
                <AdminLayout>
                  <AdminPatients />
                </AdminLayout>
              </ProtectedRoute>
            }
          />

          <Route
            path="/admin/doctors"
            element={
              <ProtectedRoute allowedRoles={['ADMIN']} redirectTo="/admin/login">
                <AdminLayout>
                  <AdminDoctors />
                </AdminLayout>
              </ProtectedRoute>
            }
          />

          <Route
            path="/admin/doctor-verification"
            element={
              <ProtectedRoute allowedRoles={['ADMIN']} redirectTo="/admin/login">
                <AdminLayout>
                  <AdminDoctorVerification />
                </AdminLayout>
              </ProtectedRoute>
            }
          />

          <Route
            path="/admin/appointments"
            element={
              <ProtectedRoute allowedRoles={['ADMIN']} redirectTo="/admin/login">
                <AdminLayout>
                  <AdminAppointments />
                </AdminLayout>
              </ProtectedRoute>
            }
          />

          <Route
            path="/admin/health-records"
            element={
              <ProtectedRoute allowedRoles={['ADMIN']} redirectTo="/admin/login">
                <AdminLayout>
                  <AdminHealthRecords />
                </AdminLayout>
              </ProtectedRoute>
            }
          />

          <Route
            path="/admin/ai-monitoring"
            element={
              <ProtectedRoute allowedRoles={['ADMIN']} redirectTo="/admin/login">
                <AdminLayout>
                  <AdminAiMonitoring />
                </AdminLayout>
              </ProtectedRoute>
            }
          />

          <Route
            path="/admin/support"
            element={
              <ProtectedRoute allowedRoles={['ADMIN']} redirectTo="/admin/login">
                <AdminLayout>
                  <AdminSupport />
                </AdminLayout>
              </ProtectedRoute>
            }
          />

          <Route
            path="/admin/notifications"
            element={
              <ProtectedRoute allowedRoles={['ADMIN']} redirectTo="/admin/login">
                <AdminLayout>
                  <AdminNotifications />
                </AdminLayout>
              </ProtectedRoute>
            }
          />

          <Route
            path="/admin/analytics"
            element={
              <ProtectedRoute allowedRoles={['ADMIN']} redirectTo="/admin/login">
                <AdminLayout>
                  <AdminAnalytics />
                </AdminLayout>
              </ProtectedRoute>
            }
          />

          <Route
            path="/admin/security-logs"
            element={
              <ProtectedRoute allowedRoles={['ADMIN']} redirectTo="/admin/login">
                <AdminLayout>
                  <AdminSecurityLogs />
                </AdminLayout>
              </ProtectedRoute>
            }
          />

          <Route
            path="/admin/roles"
            element={
              <ProtectedRoute allowedRoles={['ADMIN']} redirectTo="/admin/login">
                <AdminLayout>
                  <AdminRoles />
                </AdminLayout>
              </ProtectedRoute>
            }
          />

          <Route
            path="/admin/settings"
            element={
              <ProtectedRoute allowedRoles={['ADMIN']} redirectTo="/admin/login">
                <AdminLayout>
                  <AdminSettings />
                </AdminLayout>
              </ProtectedRoute>
            }
          />


          {/* ================================================== */}
          {/* 404 REDIRECT FALLBACK */}
          {/* ================================================== */}

          <Route
            path="*"
            element={
              <PublicLayout>
                <NotFound />
              </PublicLayout>
            }
          />

        </Routes>
      </Router>
    </ErrorBoundary>
  );
};