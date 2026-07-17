const pool = require('../config/db');
const jwt = require('jsonwebtoken');
const { sendStkPush, formatPhone } = require('../services/mpesaService');

const JWT_SECRET = process.env.JWT_SECRET || 'secret123';

exports.authenticate = (req, res, next) => {
  const auth = req.headers.authorization;
  if (!auth || !auth.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Missing authorization token' });
  }

  const token = auth.slice(7);
  try {
    const payload = jwt.verify(token, JWT_SECRET);
    req.user = payload;
    next();
  } catch (err) {
    return res.status(401).json({ error: 'Invalid token' });
  }
};

exports.initiatePayment = async (req, res) => {
  const { packageId, phone } = req.body || {};
  if (!packageId || !phone) return res.status(400).json({ error: 'Package ID and phone are required' });

  const normalizedPhone = formatPhone(phone);
  if (!/^254\d{9}$/.test(normalizedPhone)) {
    return res.status(400).json({ error: 'Invalid phone number. Use 07XXXXXXXX, 01XXXXXXXX, or 2547XXXXXXXX.' });
  }

  try {
    const [packages] = await pool.execute('SELECT id, package_name, price, duration, duration_hours FROM packages WHERE id = ?', [packageId]);
    if (!packages || packages.length === 0) return res.status(404).json({ error: 'Package not found' });

    const pkg = packages[0];
    const accountRef = `TopSpeedNet_${req.user.id}`;
    const transactionDesc = `Buy ${pkg.package_name}`;
    const response = await sendStkPush(normalizedPhone, pkg.price, accountRef, transactionDesc);

    const merchantRequestId = response.MerchantRequestID || response.merchantRequestId || `MRID-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const checkoutRequestId = response.CheckoutRequestID || response.checkoutRequestId || `CRID-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

    console.log('M-Pesa STK initiated', {
      customerId: req.user.id,
      packageId: pkg.id,
      merchantRequestId,
      checkoutRequestId
    });

    await pool.execute(
      'INSERT INTO payments (customer_id, package_id, amount, phone, merchant_request_id, checkout_request_id, status, mpesa_response) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
      [req.user.id, pkg.id, pkg.price, normalizedPhone, merchantRequestId, checkoutRequestId, 'pending', JSON.stringify(response)]
    );

    return res.json({
      message: 'Payment initiated. Check your phone for the STK Push.',
      merchantRequestId,
      checkoutRequestId,
      status: 'pending',
      response,
      payment: {
        customer_id: req.user.id,
        package_id: pkg.id,
        amount: pkg.price,
        phone: normalizedPhone,
        package_name: pkg.package_name
      }
    });
  } catch (err) {
    const upstreamStatus = err?.response?.status;
    const upstreamBody = err?.response?.data;
    console.error('Payment initiation error', {
      message: err?.message,
      upstreamStatus,
      upstreamBody
    });

    if (upstreamBody) {
      return res.status(502).json({
        error: 'M-Pesa request failed',
        upstreamStatus,
        upstreamBody
      });
    }

    res.status(500).json({ error: 'Server error' });
  }
};

exports.paymentStatus = async (req, res) => {
  const { checkoutRequestId } = req.params;
  if (!checkoutRequestId) {
    return res.status(400).json({ error: 'Checkout request ID is required' });
  }

  try {
    const [rows] = await pool.execute(
      `
      SELECT id, customer_id, package_id, amount, phone, status, receipt_number, mpesa_receipt, checkout_request_id, merchant_request_id, created_at, updated_at
      FROM payments
      WHERE checkout_request_id = ? AND customer_id = ?
      LIMIT 1
      `,
      [checkoutRequestId, req.user.id]
    );

    if (!rows || rows.length === 0) {
      return res.status(404).json({ error: 'Payment not found' });
    }

    res.json(rows[0]);
  } catch (err) {
    console.error('Payment status error', err);
    res.status(500).json({ error: 'Server error' });
  }
};

exports.mpesaCallback = async (req, res) => {
  const callback = req.body;
  console.log('M-Pesa callback received', callback);

  try {
    const stkCallback = callback && callback.Body ? callback.Body.stkCallback : null;
    if (!stkCallback) {
      return res.status(400).json({ error: 'Invalid callback payload' });
    }

    const checkoutRequestId = stkCallback.CheckoutRequestID;
    const merchantRequestId = stkCallback.MerchantRequestID;
    const resultCode = Number(stkCallback.ResultCode);
    const resultDesc = stkCallback.ResultDesc || '';
    const callbackData = stkCallback.CallbackMetadata;

    if (!checkoutRequestId && !merchantRequestId) {
      return res.status(400).json({ error: 'Missing callback identifiers' });
    }

    const [payments] = await pool.execute(
      'SELECT * FROM payments WHERE checkout_request_id = ? OR merchant_request_id = ? LIMIT 1',
      [checkoutRequestId || '', merchantRequestId || '']
    );
    if (!payments || payments.length === 0) {
      return res.status(404).json({ error: 'Payment record not found' });
    }

    const payment = payments[0];

    // Idempotency guard: if this payment was already completed, acknowledge safely.
    if (payment.status === 'completed') {
      console.log('M-Pesa callback duplicate ignored', {
        paymentId: payment.id,
        merchantRequestId,
        checkoutRequestId,
        resultCode,
        resultDesc,
        mpesaReceiptNumber: payment.receipt_number || payment.mpesa_receipt || null
      });
      return res.json({ ResultCode: 0, ResultDesc: 'Accepted (idempotent)' });
    }

    let status = 'failed';
    let receiptNumber = null;

    if (resultCode === 0 && callbackData) {
      const items = callbackData.Item.reduce((acc, item) => {
        acc[item.Name] = item.Value;
        return acc;
      }, {});
      receiptNumber = items.MpesaReceiptNumber || items.ReceiptNumber || null;
      status = 'completed';
    }

    console.log('M-Pesa callback parsed', {
      paymentId: payment.id,
      merchantRequestId,
      checkoutRequestId,
      resultCode,
      resultDesc,
      mpesaReceiptNumber: receiptNumber
    });

    await pool.execute(
      'UPDATE payments SET status = ?, receipt_number = ?, mpesa_receipt = ?, mpesa_response = ?, updated_at = NOW() WHERE id = ?',
      [status, receiptNumber, receiptNumber, JSON.stringify(callback), payment.id]
    );

    if (status === 'completed') {
      const pkgRows = await pool.execute('SELECT package_name, duration, duration_hours, price FROM packages WHERE id = ?', [payment.package_id]);
      const pkg = pkgRows[0][0];
      const expiresAt = new Date(Date.now() + pkg.duration_hours * 60 * 60 * 1000);

      await pool.execute(
        `
        UPDATE customer_packages
        SET status = 'Expired'
        WHERE customer_id = ? AND status = 'Active'
        `,
        [payment.customer_id]
      );

      await pool.execute(
        `
        INSERT INTO customer_packages (customer_id, package_id, package_name, price, duration, duration_hours, activated_at, expires_at, status, purchased_at)
        VALUES (?, ?, ?, ?, ?, ?, NOW(), ?, 'Active', NOW())
        `,
        [payment.customer_id, payment.package_id, pkg.package_name, pkg.price, pkg.duration, pkg.duration_hours, expiresAt]
      );
    }

    res.json({ ResultCode: 0, ResultDesc: 'Accepted' });
  } catch (err) {
    console.error('M-Pesa callback error', err);
    res.status(500).json({ error: 'Server error' });
  }
};
