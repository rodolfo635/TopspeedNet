const axios = require('axios');

const MPESA_ENV = process.env.MPESA_ENV || 'sandbox';
const CONSUMER_KEY = process.env.MPESA_CONSUMER_KEY || '';
const CONSUMER_SECRET = process.env.MPESA_CONSUMER_SECRET || '';
const SHORT_CODE = process.env.MPESA_SHORTCODE || '';
const PASSKEY = process.env.MPESA_PASSKEY || '';
const CALLBACK_URL = process.env.MPESA_CALLBACK_URL || 'http://localhost:3000/api/mpesa/callback';

function isConfiguredSecret(value, placeholderFragments) {
  if (!value) return false;
  const normalized = String(value).trim().toLowerCase();
  if (!normalized) return false;
  return !placeholderFragments.some((fragment) => normalized.includes(fragment));
}

function hasValidMpesaCredentials() {
  return (
    isConfiguredSecret(CONSUMER_KEY, ['your_consumer_key', 'consumer_key_here']) &&
    isConfiguredSecret(CONSUMER_SECRET, ['your_consumer_secret', 'consumer_secret_here']) &&
    isConfiguredSecret(SHORT_CODE, ['your_shortcode']) &&
    isConfiguredSecret(PASSKEY, ['your_passkey', 'passkey_here'])
  );
}

const authUrl = MPESA_ENV === 'production'
  ? 'https://api.safaricom.co.ke/oauth/v1/generate?grant_type=client_credentials'
  : 'https://sandbox.safaricom.co.ke/oauth/v1/generate?grant_type=client_credentials';

const stkUrl = MPESA_ENV === 'production'
  ? 'https://api.safaricom.co.ke/mpesa/stkpush/v1/processrequest'
  : 'https://sandbox.safaricom.co.ke/mpesa/stkpush/v1/processrequest';

const stkQueryUrl = MPESA_ENV === 'production'
  ? 'https://api.safaricom.co.ke/mpesa/stkpushquery/v1/query'
  : 'https://sandbox.safaricom.co.ke/mpesa/stkpushquery/v1/query';

async function getToken() {
  if (!CONSUMER_KEY || !CONSUMER_SECRET) return null;
  const credentials = Buffer.from(`${CONSUMER_KEY}:${CONSUMER_SECRET}`).toString('base64');
  const response = await axios.get(authUrl, { headers: { Authorization: `Basic ${credentials}` } });
  return response.data.access_token;
}

function formatPhone(phone) {
  const digits = phone.replace(/[^0-9]/g, '');
  if (digits.length === 10 && digits.startsWith('0')) return `254${digits.slice(1)}`;
  if (digits.length === 9 && (digits.startsWith('7') || digits.startsWith('1'))) return `254${digits}`;
  if (digits.length === 12 && digits.startsWith('254')) return digits;
  return digits;
}

function getTimestamp() {
  const now = new Date();
  const year = now.getFullYear();
  const month = `${now.getMonth() + 1}`.padStart(2, '0');
  const day = `${now.getDate()}`.padStart(2, '0');
  const hour = `${now.getHours()}`.padStart(2, '0');
  const minute = `${now.getMinutes()}`.padStart(2, '0');
  const second = `${now.getSeconds()}`.padStart(2, '0');
  return `${year}${month}${day}${hour}${minute}${second}`;
}

async function sendStkPush(phone, amount, accountRef, transactionDesc) {
  const formattedPhone = formatPhone(phone);
  if (!/^254\d{9}$/.test(formattedPhone)) {
    throw new Error('Invalid phone number format. Use 2547XXXXXXXX or 2541XXXXXXXX.');
  }
  const usingRealMpesa = hasValidMpesaCredentials();

  console.log('M-Pesa runtime config', {
    env: MPESA_ENV,
    shortcode: SHORT_CODE,
    callback: CALLBACK_URL,
    usingRealMpesa
  });

  if (!usingRealMpesa) {
    return {
      merchantRequestId: `MRID-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      checkoutRequestId: `CRID-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      message: 'M-Pesa credentials are missing; this is a local stub response.'
    };
  }

  const timestamp = getTimestamp();
  const password = Buffer.from(`${SHORT_CODE}${PASSKEY}${timestamp}`).toString('base64');
  const token = await getToken();
  if (!token) {
    throw new Error('Could not obtain M-Pesa access token');
  }

  const requestData = {
    BusinessShortCode: SHORT_CODE,
    Password: password,
    Timestamp: timestamp,
    TransactionType: 'CustomerPayBillOnline',
    Amount: Math.ceil(amount),
    PartyA: formattedPhone,
    PartyB: SHORT_CODE,
    PhoneNumber: formattedPhone,
    CallBackURL: CALLBACK_URL,
    AccountReference: accountRef,
    TransactionDesc: transactionDesc
  };

  const response = await axios.post(stkUrl, requestData, {
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json'
    }
  });

  return response.data;
}

async function queryStkPush(checkoutRequestId) {
  if (!checkoutRequestId) {
    throw new Error('CheckoutRequestID is required');
  }

  if (!hasValidMpesaCredentials()) {
    return {
      CheckoutRequestID: checkoutRequestId,
      ResultCode: '1032',
      ResultDesc: 'M-Pesa credentials are missing; this is a local stub query response.'
    };
  }

  const timestamp = getTimestamp();
  const password = Buffer.from(`${SHORT_CODE}${PASSKEY}${timestamp}`).toString('base64');
  const token = await getToken();
  if (!token) {
    throw new Error('Could not obtain M-Pesa access token');
  }

  const response = await axios.post(
    stkQueryUrl,
    {
      BusinessShortCode: SHORT_CODE,
      Password: password,
      Timestamp: timestamp,
      CheckoutRequestID: checkoutRequestId
    },
    {
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json'
      }
    }
  );

  return response.data;
}

module.exports = { sendStkPush, queryStkPush, formatPhone };
