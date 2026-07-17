const bcrypt = require('bcrypt');
const pool = require('../config/db');
const { generateResetToken, hashToken } = require('../utils/token');
const { sendPasswordResetEmail } = require('../services/emailService');

const GENERIC_FORGOT_MESSAGE = 'If the email exists, a reset link has been sent.';

function getResetTtlMinutes() {
  const value = Number(process.env.PASSWORD_RESET_TTL_MINUTES || 30);
  return Number.isFinite(value) && value > 0 ? value : 30;
}

function getFrontendBaseUrl() {
  return process.env.FRONTEND_BASE_URL || 'http://localhost:3000';
}

function isTokenExpired(expiresAt) {
  return new Date(expiresAt).getTime() <= Date.now();
}

exports.forgotPassword = async (req, res) => {
  const email = String(req.body?.email || '').trim().toLowerCase();
  if (!email) {
    return res.status(400).json({ error: 'Email is required' });
  }

  try {
    const [customers] = await pool.execute(
      'SELECT id, fullname, email FROM customers WHERE email = ? LIMIT 1',
      [email]
    );

    if (!customers || customers.length === 0) {
      return res.json({ message: GENERIC_FORGOT_MESSAGE });
    }

    const customer = customers[0];
    const ttlMinutes = getResetTtlMinutes();
    const rawToken = generateResetToken();
    const tokenHash = hashToken(rawToken);
    const expiresAt = new Date(Date.now() + ttlMinutes * 60 * 1000);

    // Keep only one active reset token per customer.
    await pool.execute(
      'UPDATE password_reset_tokens SET used = 1 WHERE customer_id = ? AND used = 0',
      [customer.id]
    );

    await pool.execute(
      'INSERT INTO password_reset_tokens (customer_id, token_hash, expires_at, used) VALUES (?, ?, ?, 0)',
      [customer.id, tokenHash, expiresAt]
    );

    const resetUrl = `${getFrontendBaseUrl()}/reset-password.html?token=${encodeURIComponent(rawToken)}`;
    await sendPasswordResetEmail({
      to: customer.email,
      fullname: customer.fullname,
      resetUrl,
      expiresMinutes: ttlMinutes
    });

    return res.json({ message: GENERIC_FORGOT_MESSAGE });
  } catch (err) {
    console.error('Forgot password error', err);
    return res.status(500).json({ error: 'Server error' });
  }
};

exports.verifyToken = async (req, res) => {
  const rawToken = String(req.params?.token || '').trim();
  if (!rawToken) {
    return res.status(400).json({ error: 'Token is required' });
  }

  try {
    const tokenHash = hashToken(rawToken);
    const [rows] = await pool.execute(
      'SELECT id, used, expires_at FROM password_reset_tokens WHERE token_hash = ? LIMIT 1',
      [tokenHash]
    );

    if (!rows || rows.length === 0) {
      return res.status(400).json({ error: 'Invalid or expired token' });
    }

    const tokenRow = rows[0];
    if (Number(tokenRow.used) === 1 || isTokenExpired(tokenRow.expires_at)) {
      return res.status(400).json({ error: 'Invalid or expired token' });
    }

    return res.json({ valid: true });
  } catch (err) {
    console.error('Verify reset token error', err);
    return res.status(500).json({ error: 'Server error' });
  }
};

exports.resetPassword = async (req, res) => {
  const rawToken = String(req.body?.token || '').trim();
  const newPassword = String(req.body?.newPassword || '');
  const confirmPassword = String(req.body?.confirmPassword || '');

  if (!rawToken || !newPassword || !confirmPassword) {
    return res.status(400).json({ error: 'token, newPassword, and confirmPassword are required' });
  }

  if (newPassword !== confirmPassword) {
    return res.status(400).json({ error: 'Password confirmation does not match' });
  }

  if (newPassword.length < 8) {
    return res.status(400).json({ error: 'Password must be at least 8 characters long' });
  }

  try {
    const tokenHash = hashToken(rawToken);
    const [rows] = await pool.execute(
      'SELECT id, customer_id, used, expires_at FROM password_reset_tokens WHERE token_hash = ? LIMIT 1',
      [tokenHash]
    );

    if (!rows || rows.length === 0) {
      return res.status(400).json({ error: 'Invalid or expired token' });
    }

    const tokenRow = rows[0];
    if (Number(tokenRow.used) === 1 || isTokenExpired(tokenRow.expires_at)) {
      return res.status(400).json({ error: 'Invalid or expired token' });
    }

    const passwordHash = await bcrypt.hash(newPassword, 10);
    await pool.execute('UPDATE customers SET password = ? WHERE id = ?', [passwordHash, tokenRow.customer_id]);
    await pool.execute('UPDATE password_reset_tokens SET used = 1 WHERE id = ?', [tokenRow.id]);

    return res.json({ message: 'Password has been reset successfully' });
  } catch (err) {
    console.error('Reset password error', err);
    return res.status(500).json({ error: 'Server error' });
  }
};
