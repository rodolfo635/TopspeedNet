const pool = require('../config/db');

async function requireVerifiedEmail(req, res, next) {
  const userId = req.user?.id;
  if (!userId) {
    return res.status(401).json({ error: 'Unauthorized' });
  }

  try {
    const [rows] = await pool.execute(
      'SELECT email_verified FROM customers WHERE id = ? LIMIT 1',
      [userId]
    );

    if (!rows || rows.length === 0) {
      return res.status(404).json({ error: 'Customer not found' });
    }

    if (Number(rows[0].email_verified) !== 1) {
      return res.status(403).json({ error: 'Email verification required' });
    }

    return next();
  } catch (err) {
    console.error('Verified email check error', err);
    return res.status(500).json({ error: 'Server error' });
  }
}

module.exports = {
  requireVerifiedEmail
};
