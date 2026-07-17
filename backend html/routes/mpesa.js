const express = require('express');
const router = express.Router();
const mpesaController = require('../controllers/mpesaController');
const paymentController = require('../controllers/paymentController');
const { requireVerifiedEmail } = require('../middleware/requireVerifiedEmail');

router.post('/mpesa/stkpush', paymentController.authenticate, requireVerifiedEmail, mpesaController.stkPush);
router.post('/mpesa/callback', mpesaController.callback);
router.post('/mpesa-express-simulate', mpesaController.callback);
router.post('/mpesa/query', paymentController.authenticate, mpesaController.query);

module.exports = router;
