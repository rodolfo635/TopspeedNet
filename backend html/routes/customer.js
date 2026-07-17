const express = require('express');
const router = express.Router();
const jwt = require('jsonwebtoken');
const pool = require('../config/db');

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
      'SELECT id, fullname, email, phone, auto_renew, status, created_at FROM customers WHERE id = ? LIMIT 1',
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

router.post('/customer/buy-package', authenticate, async (req, res) => {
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
