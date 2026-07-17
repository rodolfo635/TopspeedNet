/* eslint-disable no-console */

const BASE_URL = process.env.BASE_URL || 'http://localhost:3000';

function randomSuffix() {
  return `${Date.now()}${Math.floor(Math.random() * 1000)}`;
}

async function requestJson(path, options = {}) {
  const res = await fetch(`${BASE_URL}${path}`, options);
  const text = await res.text();
  let body;
  try {
    body = text ? JSON.parse(text) : {};
  } catch (err) {
    body = { raw: text };
  }
  return { ok: res.ok, status: res.status, body };
}

function assert(condition, label, detail) {
  if (!condition) {
    const message = detail ? `${label}: ${detail}` : label;
    throw new Error(message);
  }
}

async function main() {
  const runId = randomSuffix();
  const user = {
    fullname: `E2E User ${runId}`,
    email: `e2e_${runId}@example.com`,
    phone: '0712345678',
    password: 'Pass1234!'
  };

  const checks = [];

  const registerRes = await requestJson('/api/register', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(user)
  });
  checks.push({ step: 'Register customer', ok: registerRes.ok, status: registerRes.status });
  assert(registerRes.ok, 'Register customer failed', JSON.stringify(registerRes.body));

  const loginRes = await requestJson('/api/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: user.email, password: user.password })
  });
  checks.push({ step: 'Customer login', ok: loginRes.ok, status: loginRes.status });
  assert(loginRes.ok, 'Customer login failed', JSON.stringify(loginRes.body));

  const customerToken = loginRes.body.token;
  const customerId = loginRes.body.user && loginRes.body.user.id;
  assert(customerToken, 'Missing customer JWT token');

  const packagesRes = await requestJson('/api/packages');
  checks.push({ step: 'Load packages', ok: packagesRes.ok, status: packagesRes.status });
  assert(packagesRes.ok, 'Package load failed', JSON.stringify(packagesRes.body));
  assert(Array.isArray(packagesRes.body) && packagesRes.body.length > 0, 'No packages available');

  const selectedPackage = packagesRes.body[0];

  const stkPushRes = await requestJson('/api/mpesa/stkpush', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${customerToken}`
    },
    body: JSON.stringify({ packageId: selectedPackage.id, phone: user.phone })
  });
  checks.push({ step: 'Initiate STK Push', ok: stkPushRes.ok, status: stkPushRes.status });
  assert(stkPushRes.ok, 'STK push initiation failed', JSON.stringify(stkPushRes.body));

  const checkoutRequestId = stkPushRes.body.checkoutRequestId;
  const merchantRequestId = stkPushRes.body.merchantRequestId;
  assert(checkoutRequestId, 'Missing checkoutRequestId from STK initiation');

  const pendingStatusRes = await requestJson(`/api/customer/payment-status/${encodeURIComponent(checkoutRequestId)}`, {
    headers: { Authorization: `Bearer ${customerToken}` }
  });
  checks.push({ step: 'Payment pending status check', ok: pendingStatusRes.ok, status: pendingStatusRes.status });
  assert(pendingStatusRes.ok, 'Payment status lookup failed', JSON.stringify(pendingStatusRes.body));
  assert(String(pendingStatusRes.body.status).toLowerCase() === 'pending', 'Payment not pending after STK initiation');

  const fakeReceipt = `E2E${runId}`;
  const callbackPayload = {
    Body: {
      stkCallback: {
        MerchantRequestID: merchantRequestId,
        CheckoutRequestID: checkoutRequestId,
        ResultCode: 0,
        ResultDesc: 'The service request is processed successfully.',
        CallbackMetadata: {
          Item: [
            { Name: 'Amount', Value: Number(selectedPackage.price) || 1 },
            { Name: 'MpesaReceiptNumber', Value: fakeReceipt },
            { Name: 'PhoneNumber', Value: 254712345678 }
          ]
        }
      }
    }
  };

  const callbackRes = await requestJson('/api/mpesa/callback', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(callbackPayload)
  });
  checks.push({ step: 'Daraja callback simulation', ok: callbackRes.ok, status: callbackRes.status });
  assert(callbackRes.ok, 'Callback processing failed', JSON.stringify(callbackRes.body));

  const paidStatusRes = await requestJson(`/api/customer/payment-status/${encodeURIComponent(checkoutRequestId)}`, {
    headers: { Authorization: `Bearer ${customerToken}` }
  });
  checks.push({ step: 'Payment paid status check', ok: paidStatusRes.ok, status: paidStatusRes.status });
  assert(paidStatusRes.ok, 'Payment post-callback status lookup failed', JSON.stringify(paidStatusRes.body));
  assert(String(paidStatusRes.body.status).toLowerCase() === 'completed', 'Payment status did not move to completed/paid');
  assert(
    (paidStatusRes.body.receipt_number || paidStatusRes.body.mpesa_receipt) === fakeReceipt,
    'M-Pesa receipt not saved correctly'
  );

  const activePkgRes = await requestJson('/api/customer/active-package', {
    headers: { Authorization: `Bearer ${customerToken}` }
  });
  checks.push({ step: 'Customer active package check', ok: activePkgRes.ok, status: activePkgRes.status });
  assert(activePkgRes.ok, 'Active package lookup failed', JSON.stringify(activePkgRes.body));
  assert(activePkgRes.body && activePkgRes.body.status === 'Active', 'Customer package not activated');
  assert(Number(activePkgRes.body.package_id) === Number(selectedPackage.id), 'Activated package mismatch');

  const expiresAt = new Date(activePkgRes.body.expires_at).getTime();
  const activatedAt = new Date(activePkgRes.body.activated_at || Date.now()).getTime();
  const expectedMs = Number(selectedPackage.duration_hours || 0) * 60 * 60 * 1000;
  const deltaMs = Math.abs((expiresAt - activatedAt) - expectedMs);
  assert(Number.isFinite(expiresAt), 'Invalid expires_at timestamp on active package');
  assert(deltaMs <= 10 * 60 * 1000, 'Expiry calculation deviates from package duration by more than 10 minutes');

  const firstActivatedAt = activePkgRes.body.activated_at;
  const firstExpiresAt = activePkgRes.body.expires_at;

  const duplicateCallbackRes = await requestJson('/api/mpesa/callback', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(callbackPayload)
  });
  checks.push({ step: 'Duplicate callback idempotency check', ok: duplicateCallbackRes.ok, status: duplicateCallbackRes.status });
  assert(duplicateCallbackRes.ok, 'Duplicate callback was not acknowledged', JSON.stringify(duplicateCallbackRes.body));

  const activePkgAfterDuplicateRes = await requestJson('/api/customer/active-package', {
    headers: { Authorization: `Bearer ${customerToken}` }
  });
  checks.push({ step: 'No duplicate activation after replay', ok: activePkgAfterDuplicateRes.ok, status: activePkgAfterDuplicateRes.status });
  assert(activePkgAfterDuplicateRes.ok, 'Could not reload active package after duplicate callback', JSON.stringify(activePkgAfterDuplicateRes.body));
  assert(activePkgAfterDuplicateRes.body.activated_at === firstActivatedAt, 'Duplicate callback changed activation timestamp');
  assert(activePkgAfterDuplicateRes.body.expires_at === firstExpiresAt, 'Duplicate callback changed expiry timestamp');

  const adminLoginRes = await requestJson('/api/admin/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username: 'admin', password: 'admin123' })
  });
  checks.push({ step: 'Admin login', ok: adminLoginRes.ok, status: adminLoginRes.status });
  assert(adminLoginRes.ok, 'Admin login failed', JSON.stringify(adminLoginRes.body));

  const adminToken = adminLoginRes.body.token;
  const adminPaymentsRes = await requestJson('/api/admin/payments', {
    headers: { Authorization: `Bearer ${adminToken}` }
  });
  checks.push({ step: 'Admin payments visibility', ok: adminPaymentsRes.ok, status: adminPaymentsRes.status });
  assert(adminPaymentsRes.ok, 'Admin payments lookup failed', JSON.stringify(adminPaymentsRes.body));

  const foundPayment = Array.isArray(adminPaymentsRes.body)
    ? adminPaymentsRes.body.find((p) => p.checkout_request_id === checkoutRequestId)
    : null;

  assert(foundPayment, 'Admin payments does not include test payment');
  assert(String(foundPayment.status).toLowerCase() === 'completed', 'Admin sees non-final payment status');

  const report = {
    runId,
    summary: {
      customerId,
      packageId: selectedPackage.id,
      checkoutRequestId,
      merchantRequestId,
      receipt: fakeReceipt,
      initialStatus: pendingStatusRes.body.status,
      finalStatus: paidStatusRes.body.status,
      activePackageExpiresAt: activePkgRes.body.expires_at,
      resultCode: callbackPayload.Body.stkCallback.ResultCode,
      resultDesc: callbackPayload.Body.stkCallback.ResultDesc
    },
    checks
  };

  console.log(JSON.stringify(report, null, 2));
}

main().catch((err) => {
  console.error('E2E_TEST_FAILED');
  console.error(err && err.stack ? err.stack : err);
  process.exit(1);
});
