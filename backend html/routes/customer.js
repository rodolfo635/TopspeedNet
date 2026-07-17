const express = require('express');
const router = express.Router();
const jwt = require('jsonwebtoken');
const bcrypt = require('bcrypt');
const pool = require('../config/db');
const { requireVerifiedEmail } = require('../middleware/requireVerifiedEmail');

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

function normalizePhone(phone) {
  const digits = String(phone || '').replace(/\D/g, '');
  if (digits.length === 10 && digits.startsWith('0')) return digits;
  if (digits.length === 12 && digits.startsWith('254')) return `0${digits.slice(3)}`;
  return digits;
}

router.get('/packages', async (req, res) => {
  try {
    const [rows] = await pool.query('SELECT id, package_name, price, duration, duration_hours, description FROM packages');
    res.json(rows);
  } catch (err) {
    console.error('Fetch packages error', err);
    res.status(500).json({ error: 'Server error' });
  }
});

router.get('/customer/active-package', authenticate, async (req, res) => {
  try {
    const [rows] = await pool.execute(
      `
      SELECT id, package_id, package_name, price, duration, duration_hours, status, expires_at
      FROM customer_packages
      WHERE customer_id = ? AND status = 'Active' AND expires_at > NOW()
      ORDER BY expires_at DESC
      LIMIT 1
      `,
      [req.user.id]
    );
    res.json(rows[0] || null);
  } catch (err) {
    console.error('Fetch active package error', err);
    res.status(500).json({ error: 'Server error' });
  }
});

router.get('/customer/profile', authenticate, async (req, res) => {
  try {
    const [rows] = await pool.execute(
      'SELECT id, fullname, email, phone, auto_renew, status, email_verified, email_verified_at, created_at FROM customers WHERE id = ? LIMIT 1',
      [req.user.id]
    );
    if (!rows || rows.length === 0) {
      return res.status(404).json({ error: 'Customer not found' });
    }
    res.json(rows[0]);
  } catch (err) {
    console.error('Fetch customer profile error', err);
    res.status(500).json({ error: 'Server error' });
  }
});

router.patch('/customer/profile', authenticate, async (req, res) => {
  const { fullname, email, phone } = req.body || {};

  if (!fullname || !email || !phone) {
    return res.status(400).json({ error: 'fullname, email, and phone are required' });
  }

  const normalizedEmail = String(email).trim().toLowerCase();
  const normalizedPhone = normalizePhone(phone);

  if (!/^\S+@\S+\.\S+$/.test(normalizedEmail)) {
    return res.status(400).json({ error: 'Invalid email format' });
  }

  if (!/^0\d{9}$/.test(normalizedPhone)) {
    return res.status(400).json({ error: 'Invalid phone number. Use 07XXXXXXXX or 01XXXXXXXX.' });
  }

  try {
    const [emailRows] = await pool.execute(
      'SELECT id FROM customers WHERE email = ? AND id <> ? LIMIT 1',
      [normalizedEmail, req.user.id]
    );
    if (emailRows && emailRows.length > 0) {
      return res.status(409).json({ error: 'Email already in use' });
    }

    await pool.execute(
      'UPDATE customers SET fullname = ?, email = ?, phone = ? WHERE id = ?',
      [String(fullname).trim(), normalizedEmail, normalizedPhone, req.user.id]
    );

    const [rows] = await pool.execute(
      'SELECT id, fullname, email, phone, auto_renew, status, email_verified, email_verified_at, created_at FROM customers WHERE id = ? LIMIT 1',
      [req.user.id]
    );

    res.json({ message: 'Profile updated successfully', profile: rows[0] });
  } catch (err) {
    console.error('Update customer profile error', err);
    res.status(500).json({ error: 'Server error' });
  }
});

router.patch('/customer/change-password', authenticate, async (req, res) => {
  const { currentPassword, newPassword, confirmPassword } = req.body || {};

  if (!currentPassword || !newPassword || !confirmPassword) {
    return res.status(400).json({ error: 'currentPassword, newPassword, and confirmPassword are required' });
  }

  if (newPassword !== confirmPassword) {
    return res.status(400).json({ error: 'New password and confirmation do not match' });
  }

  if (String(newPassword).length < 8) {
    return res.status(400).json({ error: 'New password must be at least 8 characters' });
  }

  try {
    const [rows] = await pool.execute('SELECT id, password FROM customers WHERE id = ? LIMIT 1', [req.user.id]);
    if (!rows || rows.length === 0) {
      return res.status(404).json({ error: 'Customer not found' });
    }

    const customer = rows[0];
    const matches = await bcrypt.compare(currentPassword, customer.password);
    if (!matches) {
      return res.status(401).json({ error: 'Current password is incorrect' });
    }

    const hashed = await bcrypt.hash(newPassword, 10);
    await pool.execute('UPDATE customers SET password = ? WHERE id = ?', [hashed, req.user.id]);

    res.json({ message: 'Password changed successfully' });
  } catch (err) {
    console.error('Change password error', err);
    res.status(500).json({ error: 'Server error' });
  }
});

router.patch('/customer/auto-renew', authenticate, async (req, res) => {
  const { auto_renew } = req.body || {};
  if (typeof auto_renew !== 'boolean') {
    return res.status(400).json({ error: 'auto_renew must be boolean' });
  }

  try {
    await pool.execute('UPDATE customers SET auto_renew = ? WHERE id = ?', [auto_renew ? 1 : 0, req.user.id]);
    res.json({ message: 'Auto-renew setting updated', auto_renew: auto_renew ? 1 : 0 });
  } catch (err) {
    console.error('Update auto-renew error', err);
    res.status(500).json({ error: 'Server error' });
  }
});

router.get('/customer/payments', authenticate, async (req, res) => {
  const limit = Math.max(1, Math.min(100, Number(req.query.limit) || 20));

  try {
    const [rows] = await pool.execute(
      `
      SELECT
        p.id,
        p.amount,
        p.phone,
        p.status,
        p.checkout_request_id,
        p.mpesa_receipt,
        p.receipt_number,
        p.created_at,
        pkg.package_name
      FROM payments p
      LEFT JOIN packages pkg ON pkg.id = p.package_id
      WHERE p.customer_id = ?
      ORDER BY p.created_at DESC
      LIMIT ${limit}
      `,
      [req.user.id]
    );
    res.json(rows);
  } catch (err) {
    console.error('Fetch customer payments error', err);
    res.status(500).json({ error: 'Server error' });
  }
});

router.post('/customer/buy-package', authenticate, requireVerifiedEmail, async (req, res) => {
  const { packageId } = req.body || {};
  if (!packageId) return res.status(400).json({ error: 'Package id required' });

  try {
    const [packages] = await pool.execute('SELECT id, price, duration, duration_hours, package_name FROM packages WHERE id = ?', [packageId]);
    if (!packages || packages.length === 0) return res.status(404).json({ error: 'Package not found' });

    const pkg = packages[0];
    const expiresAt = new Date(Date.now() + pkg.duration_hours * 60 * 60 * 1000);

    await pool.execute(
      `
      INSERT INTO customer_packages (customer_id, package_id, package_name, price, duration, duration_hours, activated_at, expires_at, status, purchased_at)
      VALUES (?, ?, ?, ?, ?, ?, NOW(), ?, 'Active', NOW())
      `,
      [req.user.id, pkg.id, pkg.package_name, pkg.price, pkg.duration, pkg.duration_hours, expiresAt]
    );

    res.json({ message: 'Package purchased successfully', expires_at: expiresAt });
  } catch (err) {
    console.error('Buy package error', err);
    res.status(500).json({ error: 'Server error' });
  }
});

module.exports = router;
