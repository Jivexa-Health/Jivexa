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
  uploadProfilePhoto,
  removeProfilePhoto,
  getUserSessions,
  revokeSession,
  revokeAllOtherSessions
} = require('../controllers/authController');
const { protect } = require('../middleware/authMiddleware');

// Public Auth & Email Verification routes
router.post('/signup', registerUser);
router.post('/register', registerUser);
router.post('/register/patient', registerPatient);
router.post('/register/doctor', registerDoctor);
router.post('/login', loginUser);
router.post('/logout', logoutUser);
router.post('/send-otp', sendOTP);
router.post('/resend-otp', sendOTP);
router.post('/resend-verification', sendOTP);
router.post('/verify-otp', verifyOTP);
router.post('/check-verification', verifyOTP);
router.post('/submit-verification', submitRoleVerification);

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
