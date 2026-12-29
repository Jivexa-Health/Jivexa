const express = require('express');
const router = express.Router();
const {
  registerUser,
  registerPatient,
  registerDoctor,
  loginUser,
  logoutUser,
  getMe,
  updateProfile,
  changePassword,
  getMyAuditLogs,
  sendOTP,
  verifyOTP,
  submitRoleVerification,
  applyForRole,
  switchActiveRole,
  forgotPassword,
  resetPasswordWithToken,
  uploadProfilePhoto,
  removeProfilePhoto,
  getUserSessions,
  revokeSession,
  revokeAllOtherSessions
} = require('../controllers/authController');
const { protect, optionalProtect } = require('../middleware/authMiddleware');
const {
  sendOtpIpLimiter,
  sendOtpEmailLimiter,
  verifyOtpIpLimiter,
  verifyOtpEmailLimiter,
  authEndpointIpLimiter
} = require('../middleware/rateLimitMiddleware');

// Public Auth & Email Verification routes
router.post('/signup', authEndpointIpLimiter, registerUser);
router.post('/register', authEndpointIpLimiter, registerUser);
router.post('/register/patient', authEndpointIpLimiter, registerPatient);
router.post('/register/doctor', authEndpointIpLimiter, registerDoctor);
router.post('/login', authEndpointIpLimiter, loginUser);
router.post('/logout', optionalProtect, logoutUser);
router.post('/forgot-password', sendOtpIpLimiter, forgotPassword);
router.post('/reset-password', verifyOtpIpLimiter, resetPasswordWithToken);
router.post('/send-otp', sendOtpIpLimiter, sendOtpEmailLimiter, sendOTP);
router.post('/resend-otp', sendOtpIpLimiter, sendOtpEmailLimiter, sendOTP);
router.post('/resend-verification', sendOtpIpLimiter, sendOtpEmailLimiter, sendOTP);
router.post('/verify-otp', verifyOtpIpLimiter, verifyOtpEmailLimiter, optionalProtect, verifyOTP);
router.post('/check-verification', verifyOtpIpLimiter, verifyOtpEmailLimiter, optionalProtect, verifyOTP);
router.post('/submit-verification', protect, submitRoleVerification);

// Multi-role application & active role switching (Same User ID, strictly authenticated)
router.post('/roles/apply', protect, applyForRole);
router.post('/roles/switch', protect, switchActiveRole);

// Protected Auth routes
router.get('/me', protect, getMe);
router.put('/profile', protect, updateProfile);
router.put('/change-password', protect, changePassword);
router.post('/change-password', protect, changePassword);
router.get('/audit-logs', protect, getMyAuditLogs);
router.post('/profile-photo', protect, uploadProfilePhoto);
router.delete('/profile-photo', protect, removeProfilePhoto);

// Real Active Login Sessions & Device Management routes
router.get('/sessions', protect, getUserSessions);
router.post('/sessions/revoke-others', protect, revokeAllOtherSessions);
router.post('/sessions/:sessionId/revoke', protect, revokeSession);
router.delete('/sessions/:sessionId', protect, revokeSession);

module.exports = router;
