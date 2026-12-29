const express = require('express');
const router = express.Router();
const {
  adminSetupSuperAdmin,
  adminLogin,
  adminGetMe,
  adminLogout,
  getAdminOverview,
  getAdminDatabaseHealth,
  listPatients,
  getPatientDetail,
  updatePatientStatus,
  listDoctorsAdminDetailed,
  listPendingDoctorsAdmin,
  approveDoctorAdmin,
  rejectDoctorAdmin,
  getDoctorDetailAdmin,
  adminVerifyDoctor,
  updateDoctorStatusAdmin,
  listAppointmentsAdmin,
  getAppointmentDetailAdmin,
  getHealthRecordsOversight,
  listMedicalReportsMetadataAdmin,
  getAiMonitoring,
  listSupportTicketsAdmin,
  respondSupportTicketAdmin,
  listPlatformNotificationsAdmin,
  createPlatformNotificationAdmin,
  markNotificationReadAdmin,
  deleteNotificationAdmin,
  getAdminAnalytics,
  getSecurityLogsAdmin,
  getRolesAndAdmins,
  createAdditionalAdmin,
  updateAdminRoleOrStatus,
  listUnifiedUsersAdmin,
  getUnifiedUserDetailAdmin,
  manageUserRoleAdmin,
  deleteUserAdmin,
  getSystemSettingsAdmin,
  updateSystemSettingsAdmin
} = require('../controllers/adminController');
const { adminListUsers, adminUpdateUserStatus, adminGetMetrics } = require('../controllers/doctorController');
const { updateAppointment } = require('../controllers/appointmentController');
const { protect, optionalProtect, authorize, authorizeAdminPermission } = require('../middleware/authMiddleware');

// Public rate-limited Admin Authentication endpoints (+ strictly one-time gated setup)
router.post('/auth/setup', adminSetupSuperAdmin);
router.post('/auth/login', adminLogin);
router.post('/auth/logout', optionalProtect, adminLogout);

// All routes below require authenticated ADMIN JWT
router.use(protect, authorize('ADMIN'));

router.get('/auth/me', adminGetMe);

// Overview, Dashboard Stats, Database Health & Backward-compatible Admin endpoints
router.get('/overview', authorizeAdminPermission('overview:read'), getAdminOverview);
router.get('/dashboard/stats', authorizeAdminPermission('overview:read'), getAdminOverview);
router.get('/health', authorizeAdminPermission('overview:read'), getAdminDatabaseHealth);
router.get('/metrics', authorizeAdminPermission('overview:read'), adminGetMetrics);
router.get('/users', authorizeAdminPermission('overview:read'), listUnifiedUsersAdmin);
router.get('/users/:id', authorizeAdminPermission('overview:read'), getUnifiedUserDetailAdmin);
router.patch('/users/:id/roles', manageUserRoleAdmin);
router.delete('/users/:id', authorizeAdminPermission('users:delete'), deleteUserAdmin);
router.patch('/users/:id/status', authorizeAdminPermission('patients:status'), adminUpdateUserStatus);

// Patients
router.get('/patients', authorizeAdminPermission('patients:read'), listPatients);
router.get('/patients/:id', authorizeAdminPermission('patients:read'), getPatientDetail);
router.patch('/patients/:id/status', authorizeAdminPermission('patients:status'), updatePatientStatus);

// Doctors & Verification
router.get('/doctors', authorizeAdminPermission('doctors:read'), listDoctorsAdminDetailed);
router.get('/doctors/pending', authorizeAdminPermission('doctors:read'), listPendingDoctorsAdmin);
router.get('/doctors/:id', authorizeAdminPermission('doctors:read'), getDoctorDetailAdmin);
router.patch('/doctors/:id/verify', authorizeAdminPermission('doctors:verify'), adminVerifyDoctor);
router.patch('/doctors/:id/approve', authorizeAdminPermission('doctors:verify'), approveDoctorAdmin);
router.patch('/doctors/:id/reject', authorizeAdminPermission('doctors:verify'), rejectDoctorAdmin);
router.patch('/doctors/:id/status', authorizeAdminPermission('doctors:verify'), updateDoctorStatusAdmin);

// Appointments
router.get('/appointments', authorizeAdminPermission('appointments:read'), listAppointmentsAdmin);
router.get('/appointments/:id', authorizeAdminPermission('appointments:read'), getAppointmentDetailAdmin);
router.patch('/appointments/:id/status', authorizeAdminPermission('appointments:write'), updateAppointment);

// Health Records & Medical Reports Metadata Oversight
router.get('/health-records-oversight', authorizeAdminPermission('health_records:read'), getHealthRecordsOversight);
router.get('/reports', authorizeAdminPermission('health_records:read'), listMedicalReportsMetadataAdmin);

// AI & Gemini Monitoring
router.get('/ai-monitoring', authorizeAdminPermission('ai:read'), getAiMonitoring);

// Support & Complaints
router.get('/support/tickets', authorizeAdminPermission('support:read'), listSupportTicketsAdmin);
router.patch('/support/tickets/:id', authorizeAdminPermission('support:write'), respondSupportTicketAdmin);

// Platform Notifications
router.get('/notifications', authorizeAdminPermission('notifications:read'), listPlatformNotificationsAdmin);
router.post('/notifications', authorizeAdminPermission('notifications:write'), createPlatformNotificationAdmin);
router.patch('/notifications/:id/read', authorizeAdminPermission('notifications:read'), markNotificationReadAdmin);
router.delete('/notifications/:id', authorizeAdminPermission('notifications:write'), deleteNotificationAdmin);

// Analytics
router.get('/analytics', authorizeAdminPermission('analytics:read'), getAdminAnalytics);

// Security & Audit Logs
router.get('/security-logs', authorizeAdminPermission('security_logs:read'), getSecurityLogsAdmin);

// Roles & Permissions (Creation & mutation strictly Super Admin)
router.get('/roles', authorizeAdminPermission('overview:read'), getRolesAndAdmins);
router.post('/roles/admins', createAdditionalAdmin);
router.patch('/roles/admins/:id', updateAdminRoleOrStatus);

// System Settings
router.get('/settings', authorizeAdminPermission('settings:read'), getSystemSettingsAdmin);
router.patch('/settings', authorizeAdminPermission('settings:write'), updateSystemSettingsAdmin);

module.exports = router;
