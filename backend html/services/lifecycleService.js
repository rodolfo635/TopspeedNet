const pool = require('../config/db');
const { sendStkPush } = require('./mpesaService');
const { queryStkPush } = require('./mpesaService');
const { notifyCustomer } = require('./notificationService');

const notifyBeforeHours = Number(process.env.EXPIRY_NOTIFY_HOURS || 6);
const renewBeforeMinutes = Number(process.env.AUTO_RENEW_BEFORE_MINUTES || 15);
const reconciliationBatchSize = Number(process.env.PENDING_RECONCILE_BATCH_SIZE || 5);
const reconcileMinAgeSeconds = Number(process.env.PENDING_RECONCILE_MIN_AGE_SECONDS || 30);
const reconcileMaxAgeHours = Number(process.env.PENDING_RECONCILE_MAX_AGE_HOURS || 24);

function isDarajaCheckoutId(value) {
  return /^ws_CO_/i.test(String(value || '').trim());
}

async function markExpiredPackages() {
  const [result] = await pool.execute(
    `
    UPDATE customer_packages
    SET status = 'Expired'
    WHERE status = 'Active' AND expires_at <= NOW()
    `
  );
  return result.affectedRows || 0;
}

async function notifyExpiringPackages() {
  const [rows] = await pool.execute(
    `
    SELECT cp.id, cp.expires_at, cp.package_name, c.fullname, c.phone, c.email
    FROM customer_packages cp
    JOIN customers c ON c.id = cp.customer_id
    WHERE cp.status = 'Active'
      AND cp.expires_at > NOW()
      AND cp.expires_at <= DATE_ADD(NOW(), INTERVAL ? HOUR)
      AND cp.notified_expiry = 0
    `,
    [notifyBeforeHours]
  );

  for (const row of rows) {
    const expiresAt = new Date(row.expires_at).toLocaleString();
    const message = `Hi ${row.fullname}, your TopSpeed Net package ${row.package_name} expires at ${expiresAt}. Renew to stay connected.`;
    await notifyCustomer({
      phone: row.phone,
      email: row.email,
      subject: 'Package Expiry Reminder',
      message
    });

    await pool.execute('UPDATE customer_packages SET notified_expiry = 1 WHERE id = ?', [row.id]);
  }

  return rows.length;
}

async function triggerAutoRenewals() {
  const [rows] = await pool.execute(
    `
    SELECT
      cp.id AS customer_package_id,
      cp.customer_id,
      cp.package_id,
      cp.package_name,
      cp.price,
      c.fullname,
      c.phone,
      c.email
    FROM customer_packages cp
    JOIN customers c ON c.id = cp.customer_id
    WHERE cp.status = 'Active'
      AND c.auto_renew = 1
      AND cp.renewal_triggered_at IS NULL
      AND cp.expires_at <= DATE_ADD(NOW(), INTERVAL ? MINUTE)
    `,
    [renewBeforeMinutes]
  );

  let triggered = 0;

  for (const row of rows) {
    try {
      const response = await sendStkPush(
        row.phone,
        row.price,
        `TopSpeedNet_${row.customer_id}`,
        `Auto renew ${row.package_name}`
      );

      const merchantRequestId = response.MerchantRequestID || response.merchantRequestId || `MRID-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      const checkoutRequestId = response.CheckoutRequestID || response.checkoutRequestId || `CRID-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

      await pool.execute(
        `
        INSERT INTO payments (customer_id, package_id, amount, phone, merchant_request_id, checkout_request_id, status, mpesa_response)
        VALUES (?, ?, ?, ?, ?, ?, 'pending', ?)
        `,
        [row.customer_id, row.package_id, row.price, row.phone, merchantRequestId, checkoutRequestId, JSON.stringify(response)]
      );

      await pool.execute(
        'UPDATE customer_packages SET renewal_triggered_at = NOW() WHERE id = ?',
        [row.customer_package_id]
      );

      await notifyCustomer({
        phone: row.phone,
        email: row.email,
        subject: 'Auto-Renewal Triggered',
        message: `Hi ${row.fullname}, we sent an M-Pesa STK push to renew your ${row.package_name} package.`
      });

      triggered += 1;
    } catch (err) {
      console.error('Auto-renew trigger error', err.message || err);
    }
  }

  return triggered;
}

async function activatePaymentPackage(payment) {
  const [pkgRows] = await pool.execute(
    'SELECT package_name, duration, duration_hours, price FROM packages WHERE id = ? LIMIT 1',
    [payment.package_id]
  );
  if (!pkgRows || pkgRows.length === 0) {
    throw new Error(`Package not found for payment ${payment.id}`);
  }

  const pkg = pkgRows[0];
  const expiresAt = new Date(Date.now() + Number(pkg.duration_hours || 0) * 60 * 60 * 1000);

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

async function reconcilePendingPayments() {
  const summary = { checked: 0, completed: 0, failed: 0, pending: 0, errors: 0, rateLimited: false };
  const batchSize = Math.max(1, Math.min(20, Number.isFinite(reconciliationBatchSize) ? reconciliationBatchSize : 5));
  const newestEligible = new Date(Date.now() - (Math.max(0, reconcileMinAgeSeconds) * 1000));
  const oldestEligible = new Date(Date.now() - (Math.max(1, reconcileMaxAgeHours) * 60 * 60 * 1000));

  const [rows] = await pool.execute(
    `
    SELECT id, customer_id, package_id, checkout_request_id
    FROM payments
    WHERE status = 'pending'
      AND checkout_request_id IS NOT NULL
      AND checkout_request_id <> ''
      AND created_at <= ?
      AND created_at >= ?
    ORDER BY created_at ASC
    LIMIT ${batchSize}
    `,
    [newestEligible, oldestEligible]
  );

  for (const payment of rows) {
    summary.checked += 1;
    try {
      if (!isDarajaCheckoutId(payment.checkout_request_id)) {
        await pool.execute(
          'UPDATE payments SET status = ?, mpesa_response = ?, updated_at = NOW() WHERE id = ? AND status = \'pending\'',
          ['failed', JSON.stringify({ reason: 'Invalid checkout_request_id format for Daraja reconcile' }), payment.id]
        );
        summary.failed += 1;
        continue;
      }

      const mpesaResult = await queryStkPush(payment.checkout_request_id);
      const rawCode = mpesaResult && mpesaResult.ResultCode;
      const resultCode = Number(rawCode);
      let mappedStatus = 'pending';

      if (rawCode !== undefined && !Number.isNaN(resultCode)) {
        if (resultCode === 0) mappedStatus = 'completed';
        if (resultCode === 1032 || resultCode === 1 || resultCode === 2001) mappedStatus = 'failed';
      }

      if (mappedStatus === 'completed') {
        const [updateResult] = await pool.execute(
          'UPDATE payments SET status = ?, mpesa_response = ?, updated_at = NOW() WHERE id = ? AND status = \'pending\'',
          ['completed', JSON.stringify(mpesaResult), payment.id]
        );
        if (updateResult && updateResult.affectedRows > 0) {
          await activatePaymentPackage(payment);
          summary.completed += 1;
        }
        continue;
      }

      if (mappedStatus === 'failed') {
        await pool.execute(
          'UPDATE payments SET status = ?, mpesa_response = ?, updated_at = NOW() WHERE id = ? AND status = \'pending\'',
          ['failed', JSON.stringify(mpesaResult), payment.id]
        );
        summary.failed += 1;
        continue;
      }

      await pool.execute(
        'UPDATE payments SET mpesa_response = ?, updated_at = NOW() WHERE id = ? AND status = \'pending\'',
        [JSON.stringify(mpesaResult), payment.id]
      );
      summary.pending += 1;
    } catch (err) {
      const status = err?.response?.status;
      if (status === 429) {
        summary.rateLimited = true;
        break;
      }
      summary.errors += 1;
      console.error('Pending payment reconcile error', {
        paymentId: payment.id,
        checkoutRequestId: payment.checkout_request_id,
        message: err?.message || err
      });
    }
  }

  return summary;
}

async function runLifecycleCycle() {
  const expired = await markExpiredPackages();
  const reminded = await notifyExpiringPackages();
  const autoRenewTriggered = await triggerAutoRenewals();
  const reconciledPayments = await reconcilePendingPayments();

  return { expired, reminded, autoRenewTriggered, reconciledPayments };
}

module.exports = { runLifecycleCycle };
