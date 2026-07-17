const pool = require('../config/db');
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');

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
    const [result] = await pool.execute(
      'INSERT INTO customers (fullname, email, phone, password) VALUES (?, ?, ?, ?)',
      [fullname, email, phone, hashed]
    );

    return res.status(201).json({ message: 'Registered', id: result.insertId });
  } catch (err) {
    console.error('Register error', err);
    return res.status(500).json({ error: 'Server error' });
  }
};

exports.login = async (req, res) => {
  const { email, password } = req.body || {};
  if (!email || !password) return res.status(400).json({ error: 'Missing email or password' });

  try {
    const [rows] = await pool.execute('SELECT id, fullname, email, password FROM customers WHERE email = ?', [email]);
    if (!rows || rows.length === 0) return res.status(401).json({ error: 'Invalid credentials' });

    const user = rows[0];
    const ok = await bcrypt.compare(password, user.password);
    if (!ok) return res.status(401).json({ error: 'Invalid credentials' });

    const token = jwt.sign({ id: user.id, email: user.email, fullname: user.fullname }, JWT_SECRET, { expiresIn: '7d' });

    return res.json({ token, user: { id: user.id, email: user.email, fullname: user.fullname } });
  } catch (err) {
    console.error('Login error', err);
    return res.status(500).json({ error: 'Server error' });
  }
};
