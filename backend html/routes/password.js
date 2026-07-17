const express = require('express');
const router = express.Router();
const passwordController = require('../controllers/passwordController');

router.post('/password/forgot', passwordController.forgotPassword);
router.post('/password/reset', passwordController.resetPassword);
router.get('/password/verify/:token', passwordController.verifyToken);

module.exports = router;
