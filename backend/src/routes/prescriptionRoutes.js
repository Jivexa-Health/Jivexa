const express = require('express');
const router = express.Router();
const {
  createPrescription,
  getPrescriptions,
  getPrescriptionById,
  updatePrescription
} = require('../controllers/prescriptionController');
const { protect, authorize } = require('../middleware/authMiddleware');

// All prescription routes require authentication
router.use(protect);

router.post('/', authorize('DOCTOR', 'ADMIN'), createPrescription);
router.get('/', authorize('PATIENT', 'DOCTOR', 'ADMIN'), getPrescriptions);
router.get('/:id', authorize('PATIENT', 'DOCTOR', 'ADMIN'), getPrescriptionById);
router.patch('/:id', authorize('DOCTOR', 'ADMIN'), updatePrescription);

module.exports = router;
