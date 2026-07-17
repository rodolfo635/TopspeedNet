const pool = require('../config/db');
const paymentController = require('./paymentController');
const { queryStkPush } = require('../services/mpesaService');

exports.stkPush = paymentController.initiatePayment;
exports.callback = paymentController.mpesaCallback;

exports.query = async (req, res) => {
  const checkoutRequestId = (req.body && req.body.checkoutRequestId) || req.query.checkoutRequestId;
  if (!checkoutRequestId) {
    return res.status(400).json({ error: 'checkoutRequestId is required' });
  }

  try {
    const [payments] = await pool.execute(
      `
      SELECT id, customer_id, package_id, amount, phone, status, receipt_number, mpesa_receipt, checkout_request_id, merchant_request_id, created_at, updated_at
      FROM payments
      WHERE checkout_request_id = ? AND customer_id = ?
      LIMIT 1
      `,
      [checkoutRequestId, req.user.id]
    );

    if (!payments || payments.length === 0) {
      return res.status(404).json({ error: 'Payment not found' });
    }

    const payment = payments[0];

    // Avoid unnecessary remote queries after final state is reached.
    if (payment.status === 'completed' || payment.status === 'failed') {
      return res.json({
        status: payment.status,
        receipt_number: payment.receipt_number || payment.mpesa_receipt || null,
        payment
      });
    }

    const mpesaResult = await queryStkPush(checkoutRequestId);
    const resultCodeRaw = mpesaResult.ResultCode;
    const resultCode = Number(resultCodeRaw);

    if (resultCodeRaw !== undefined && !Number.isNaN(resultCode)) {
      let mappedStatus = 'pending';
      if (resultCode === 0) mappedStatus = 'completed';
      if (resultCode === 1032 || resultCode === 1 || resultCode === 2001) mappedStatus = 'failed';

      if (mappedStatus !== payment.status) {
        await pool.execute(
          'UPDATE payments SET status = ?, mpesa_response = ?, updated_at = NOW() WHERE id = ?',
          [mappedStatus, JSON.stringify(mpesaResult), payment.id]
        );
        payment.status = mappedStatus;
      }
    }

    return res.json({ status: payment.status, payment, mpesaResult });
  } catch (err) {
    console.error('M-Pesa query error', err);
    return res.status(500).json({ error: 'Server error' });
  }
};
