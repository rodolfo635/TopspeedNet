const jwt = require('jsonwebtoken');
const pool = require('../config/db');
const { hashToken } = require('../utils/token');
const { createAndSendVerificationToken } = require('../services/emailVerificationService');

const JWT_SECRET = process.env.JWT_SECRET || 'secret123';

function authenticate(req, res, next) {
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
}

function isExpired(expiresAt) {
  return new Date(expiresAt).getTime() <= Date.now();
}

async function getCustomerById(customerId) {
  const [rows] = await pool.execute(
    'SELECT id, fullname, email, email_verified FROM customers WHERE id = ? LIMIT 1',
    [customerId]
  );
  return rows && rows.length > 0 ? rows[0] : null;
}

exports.authenticate = authenticate;

exports.sendVerification = async (req, res) => {
  try {
    const customer = await getCustomerById(req.user.id);
    if (!customer) {
      return res.status(404).json({ error: 'Customer not found' });
    }

    if (Number(customer.email_verified) === 1) {
      return res.json({ message: 'Email is already verified.' });
    }

    await createAndSendVerificationToken(customer);
    return res.json({ message: 'Verification email sent.' });
  } catch (err) {
    console.error('Send verification email error', err);
    return res.status(500).json({ error: 'Server error' });
  }
};

exports.resendVerification = async (req, res) => {
  try {
    const customer = await getCustomerById(req.user.id);
    if (!customer) {
      return res.status(404).json({ error: 'Customer not found' });
    }

    if (Number(customer.email_verified) === 1) {
      return res.json({ message: 'Email is already verified.' });
    }

    await createAndSendVerificationToken(customer);
    return res.json({ message: 'Verification email resent.' });
  } catch (err) {
    console.error('Resend verification error', err);
    return res.status(500).json({ error: 'Server error' });
  }
};

exports.verifyEmail = async (req, res) => {
  const rawToken = String(req.params?.token || '').trim();
  if (!rawToken) {
    return res.status(400).json({ error: 'Token is required' });
  }

  try {
    const tokenHash = hashToken(rawToken);
    const [rows] = await pool.execute(
      `
      SELECT evt.id, evt.customer_id, evt.used, evt.expires_at, c.email_verified
      FROM email_verification_tokens evt
      JOIN customers c ON c.id = evt.customer_id
      WHERE evt.token_hash = ?
      LIMIT 1
      `,
      [tokenHash]
    );

    if (!rows || rows.length === 0) {
      return res.status(400).json({ error: 'Invalid or expired token' });
    }

    const record = rows[0];
    if (Number(record.email_verified) === 1) {
      return res.status(409).json({ error: 'Email is already verified' });
    }

    if (Number(record.used) === 1 || isExpired(record.expires_at)) {
      return res.status(400).json({ error: 'Invalid or expired token' });
    }

    await pool.execute(
      'UPDATE customers SET email_verified = 1, email_verified_at = NOW() WHERE id = ?',
      [record.customer_id]
    );
    await pool.execute(
      'UPDATE email_verification_tokens SET used = 1 WHERE id = ?',
      [record.id]
    );

    return res.json({ message: 'Email verified successfully' });
  } catch (err) {
    console.error('Verify email error', err);
    return res.status(500).json({ error: 'Server error' });
  }
};
