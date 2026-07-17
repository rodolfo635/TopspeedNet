const express = require('express');
const router = express.Router();
const paymentController = require('../controllers/paymentController');
const { requireVerifiedEmail } = require('../middleware/requireVerifiedEmail');

router.post('/customer/pay', paymentController.authenticate, requireVerifiedEmail, paymentController.initiatePayment);
router.get('/customer/payment-status/:checkoutRequestId', paymentController.authenticate, paymentController.paymentStatus);

module.exports = router;
