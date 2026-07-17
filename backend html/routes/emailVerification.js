const express = require('express');
const router = express.Router();
const emailVerificationController = require('../controllers/emailVerificationController');

router.post('/email/send-verification', emailVerificationController.authenticate, emailVerificationController.sendVerification);
router.get('/email/verify/:token', emailVerificationController.verifyEmail);
router.post('/email/resend', emailVerificationController.authenticate, emailVerificationController.resendVerification);

module.exports = router;
