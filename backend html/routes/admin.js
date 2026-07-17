const express = require('express');
const router = express.Router();
const adminController = require('../controllers/adminController');

router.post('/admin/login', adminController.login);
router.get('/admin/packages', adminController.authenticateAdmin, adminController.listPackages);
router.post('/admin/packages', adminController.authenticateAdmin, adminController.createPackage);
router.put('/admin/packages/:id', adminController.authenticateAdmin, adminController.updatePackage);
router.delete('/admin/packages/:id', adminController.authenticateAdmin, adminController.deletePackage);
router.get('/admin/customers', adminController.authenticateAdmin, adminController.listCustomers);
router.patch('/admin/customers/:id/status', adminController.authenticateAdmin, adminController.updateCustomerStatus);
router.get('/admin/payments', adminController.authenticateAdmin, adminController.listPayments);
router.get('/admin/reports', adminController.authenticateAdmin, adminController.reports);

module.exports = router;
