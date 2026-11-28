const express = require('express');
const router = express.Router();
const { createUserSupportTicket, getMySupportTickets } = require('../controllers/adminController');
const { protect } = require('../middleware/authMiddleware');

router.use(protect);
router.post('/tickets', createUserSupportTicket);
router.get('/tickets/my', getMySupportTickets);

module.exports = router;
