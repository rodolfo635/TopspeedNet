const pool = require('../config/db');
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const { createAndSendVerificationToken } = require('../services/emailVerificationService');

const JWT_SECRET = process.env.JWT_SECRET || 'secret123';

exports.register = async (req, res) => {
  const { fullname, email, phone, password } = req.body || {};
  if (!fullname || !email || !phone || !password) {
    return res.status(400).json({ error: 'Missing required fields' });
  }

  try {
    // check existing
    const [rows] = await pool.execute('SELECT id FROM customers WHERE email = ?', [email]);
    if (rows && rows.length > 0) {
      return res.status(409).json({ error: 'Email already registered' });
    }

    const hashed = await bcrypt.hash(password, 10);
    const normalizedEmail = String(email).trim().toLowerCase();
    const [result] = await pool.execute(
      'INSERT INTO customers (fullname, email, phone, password, email_verified, email_verified_at) VALUES (?, ?, ?, ?, 0, NULL)',
      [fullname, normalizedEmail, phone, hashed]
    );

    const customer = {
      id: result.insertId,
      fullname,
      email: normalizedEmail
    };

    try {
      await createAndSendVerificationToken(customer);
    } catch (sendErr) {
      console.error('Register verification email error', sendErr);
    }

    return res.status(201).json({
      message: 'Registered. Please verify your email before using all features.',
      id: result.insertId,
      emailVerificationRequired: true
    });
  } catch (err) {
    console.error('Register error', err);
    return res.status(500).json({ error: 'Server error' });
  }
};

exports.login = async (req, res) => {
  const { email, password } = req.body || {};
  if (!email || !password) return res.status(400).json({ error: 'Missing email or password' });

  try {
    const [rows] = await pool.execute(
      'SELECT id, fullname, email, password, email_verified, email_verified_at FROM customers WHERE email = ?',
      [String(email).trim().toLowerCase()]
    );
    if (!rows || rows.length === 0) return res.status(401).json({ error: 'Invalid credentials' });

    const user = rows[0];
    const ok = await bcrypt.compare(password, user.password);
    if (!ok) return res.status(401).json({ error: 'Invalid credentials' });

    const token = jwt.sign(
      {
        id: user.id,
        email: user.email,
        fullname: user.fullname,
        email_verified: Number(user.email_verified) === 1
      },
      JWT_SECRET,
      { expiresIn: '7d' }
    );

    return res.json({
      token,
      user: {
        id: user.id,
        email: user.email,
        fullname: user.fullname,
        email_verified: Number(user.email_verified) === 1,
        email_verified_at: user.email_verified_at || null
      }
    });
  } catch (err) {
    console.error('Login error', err);
    return res.status(500).json({ error: 'Server error' });
  }
};
