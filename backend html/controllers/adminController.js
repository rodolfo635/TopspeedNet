const pool = require('../config/db');
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');

const JWT_SECRET = process.env.ADMIN_JWT_SECRET || process.env.JWT_SECRET || 'secret123';

exports.authenticateAdmin = (req, res, next) => {
  const auth = req.headers.authorization;
  if (!auth || !auth.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Missing authorization token' });
  }

  const token = auth.slice(7);
  try {
    const payload = jwt.verify(token, JWT_SECRET);
    req.admin = payload;
    next();
  } catch (err) {
    return res.status(401).json({ error: 'Invalid token' });
  }
};

exports.login = async (req, res) => {
  const { username, password } = req.body || {};
  if (!username || !password) return res.status(400).json({ error: 'Missing username or password' });

  try {
    const [rows] = await pool.execute('SELECT id, username, fullname, password FROM admins WHERE username = ?', [username]);
    if (!rows || rows.length === 0) return res.status(401).json({ error: 'Invalid credentials' });

    const admin = rows[0];
    const valid = await bcrypt.compare(password, admin.password);
    if (!valid) return res.status(401).json({ error: 'Invalid credentials' });

    const token = jwt.sign({ id: admin.id, username: admin.username, fullname: admin.fullname }, JWT_SECRET, { expiresIn: '7d' });
    return res.json({ token, admin: { id: admin.id, username: admin.username, fullname: admin.fullname } });
  } catch (err) {
    console.error('Admin login error', err);
    res.status(500).json({ error: 'Server error' });
  }
};

exports.listPackages = async (req, res) => {
  try {
    const [rows] = await pool.query('SELECT id, package_name, price, duration, duration_hours, description, is_featured FROM packages ORDER BY is_featured DESC, price ASC');
    res.json(rows);
  } catch (err) {
    console.error('Admin list packages error', err);
    res.status(500).json({ error: 'Server error' });
  }
};

exports.createPackage = async (req, res) => {
  const { package_name, price, duration, duration_hours, description, is_featured } = req.body || {};
  if (!package_name || !price) return res.status(400).json({ error: 'Name and price required' });

  try {
    const [result] = await pool.execute(
      'INSERT INTO packages (package_name, price, duration, duration_hours, description, is_featured) VALUES (?, ?, ?, ?, ?, ?)',
      [package_name, price, duration || '', duration_hours || 24, description || '', is_featured ? 1 : 0]
    );
    res.status(201).json({ id: result.insertId });
  } catch (err) {
    console.error('Admin create package error', err);
    res.status(500).json({ error: 'Server error' });
  }
};

exports.updatePackage = async (req, res) => {
  const { id } = req.params;
  const { package_name, price, duration, duration_hours, description, is_featured } = req.body || {};

  const updates = [];
  const values = [];

  if (package_name !== undefined) {
    updates.push('package_name = ?');
    values.push(package_name);
  }
  if (price !== undefined) {
    updates.push('price = ?');
    values.push(price);
  }
  if (duration !== undefined) {
    updates.push('duration = ?');
    values.push(duration);
  }
  if (duration_hours !== undefined) {
    updates.push('duration_hours = ?');
    values.push(duration_hours);
  }
  if (description !== undefined) {
    updates.push('description = ?');
    values.push(description);
  }
  if (is_featured !== undefined) {
    updates.push('is_featured = ?');
    values.push(is_featured ? 1 : 0);
  }

  if (updates.length === 0) {
    return res.status(400).json({ error: 'No fields provided for update' });
  }

  try {
    values.push(id);
    await pool.execute(`UPDATE packages SET ${updates.join(', ')} WHERE id = ?`, values);
    res.json({ message: 'Package updated' });
  } catch (err) {
    console.error('Admin update package error', err);
    res.status(500).json({ error: 'Server error' });
  }
};

exports.deletePackage = async (req, res) => {
  const { id } = req.params;
  try {
    await pool.execute('DELETE FROM packages WHERE id = ?', [id]);
    res.json({ message: 'Package deleted' });
  } catch (err) {
    console.error('Admin delete package error', err);
    res.status(500).json({ error: 'Server error' });
  }
};

exports.listCustomers = async (req, res) => {
  const search = (req.query.search || '').trim();
  try {
    const [statusCols] = await pool.query("SHOW COLUMNS FROM customers LIKE 'status'");
    const hasStatusColumn = statusCols && statusCols.length > 0;
    const statusSelect = hasStatusColumn ? 'c.status AS status' : "'active' AS status";

    const sql = `
      SELECT
        c.id,
        c.fullname,
        c.email,
        c.phone,
        ${statusSelect},
        c.created_at,
        cp.package_name AS active_package_name,
        cp.expires_at AS active_package_expires_at
      FROM customers c
      LEFT JOIN customer_packages cp
        ON cp.id = (
          SELECT cp2.id
          FROM customer_packages cp2
          WHERE cp2.customer_id = c.id
            AND cp2.expires_at > NOW()
          ORDER BY cp2.expires_at DESC
          LIMIT 1
        )
      WHERE (? = '' OR c.fullname LIKE ? OR c.email LIKE ? OR c.phone LIKE ?)
      ORDER BY c.created_at DESC
    `;
    const likeTerm = `%${search}%`;
    const [rows] = await pool.execute(sql, [search, likeTerm, likeTerm, likeTerm]);
    res.json(rows);
  } catch (err) {
    console.error('Admin list customers error', err);
    res.status(500).json({ error: 'Server error' });
  }
};

exports.updateCustomerStatus = async (req, res) => {
  const { id } = req.params;
  const { status } = req.body || {};
  if (!['active', 'suspended'].includes(status)) {
    return res.status(400).json({ error: 'Invalid status' });
  }

  try {
    const [statusCols] = await pool.query("SHOW COLUMNS FROM customers LIKE 'status'");
    if (!statusCols || statusCols.length === 0) {
      await pool.query("ALTER TABLE customers ADD COLUMN status ENUM('active','suspended') DEFAULT 'active'");
    }

    await pool.execute('UPDATE customers SET status = ? WHERE id = ?', [status, id]);
    res.json({ message: 'Customer status updated' });
  } catch (err) {
    console.error('Admin update customer status error', err);
    res.status(500).json({ error: 'Server error' });
  }
};

exports.listPayments = async (req, res) => {
  const status = (req.query.status || '').trim();
  const customerId = (req.query.customer_id || '').trim();

  try {
    const [rows] = await pool.execute(`
      SELECT p.id, p.customer_id, c.fullname AS customer_name, p.package_id, pkg.package_name, p.amount, p.phone, p.merchant_request_id, p.checkout_request_id, p.receipt_number, p.mpesa_receipt, p.status, p.created_at
      FROM payments p
      LEFT JOIN customers c ON p.customer_id = c.id
      LEFT JOIN packages pkg ON p.package_id = pkg.id
      WHERE (? = '' OR p.status = ?)
        AND (? = '' OR p.customer_id = ?)
      ORDER BY p.created_at DESC
    `, [status, status, customerId, customerId]);
    res.json(rows);
  } catch (err) {
    console.error('Admin list payments error', err);
    res.status(500).json({ error: 'Server error' });
  }
};

exports.reports = async (req, res) => {
  try {
    const paidStatuses = ['completed', 'paid', 'Paid'];
    const dayWindow = 7;

    const toDateKey = (value) => new Date(value).toISOString().slice(0, 10);
    const buildLastNDates = (days) => {
      const result = [];
      for (let offset = days - 1; offset >= 0; offset -= 1) {
        const date = new Date();
        date.setHours(0, 0, 0, 0);
        date.setDate(date.getDate() - offset);
        result.push(date.toISOString().slice(0, 10));
      }
      return result;
    };

    const [dailyRows] = await pool.execute(
      `SELECT COALESCE(SUM(amount), 0) AS daily_revenue FROM payments WHERE DATE(created_at) = CURDATE() AND status IN (?, ?, ?)`,
      paidStatuses
    );

    const [weeklyRows] = await pool.execute(
      `SELECT COALESCE(SUM(amount), 0) AS weekly_revenue FROM payments WHERE YEARWEEK(created_at, 1) = YEARWEEK(CURDATE(), 1) AND status IN (?, ?, ?)`,
      paidStatuses
    );

    const [monthlyRows] = await pool.execute(
      `SELECT COALESCE(SUM(amount), 0) AS monthly_revenue FROM payments WHERE YEAR(created_at) = YEAR(CURDATE()) AND MONTH(created_at) = MONTH(CURDATE()) AND status IN (?, ?, ?)`,
      paidStatuses
    );

    const [customerRows] = await pool.query('SELECT COUNT(*) AS total_customers FROM customers');

    const [activeCustomerRows] = await pool.query(`
      SELECT COUNT(DISTINCT customer_id) AS active_customers
      FROM customer_packages
      WHERE status = 'Active' AND expires_at > NOW()
    `);

    const [popularRows] = await pool.execute(
      `
      SELECT p.package_id, pkg.package_name, COUNT(*) AS purchases
      FROM payments p
      LEFT JOIN packages pkg ON pkg.id = p.package_id
      WHERE p.status IN (?, ?, ?)
      GROUP BY p.package_id, pkg.package_name
      ORDER BY purchases DESC
      LIMIT 1
      `,
      paidStatuses
    );

    const [revenueTrendRows] = await pool.execute(
      `
      SELECT DATE(created_at) AS trend_date, COALESCE(SUM(amount), 0) AS revenue
      FROM payments
      WHERE created_at >= DATE_SUB(CURDATE(), INTERVAL ? DAY)
        AND status IN (?, ?, ?)
      GROUP BY DATE(created_at)
      ORDER BY DATE(created_at) ASC
      `,
      [dayWindow - 1, ...paidStatuses]
    );

    const [customerGrowthRows] = await pool.query(
      `
      SELECT DATE(created_at) AS trend_date, COUNT(*) AS new_customers
      FROM customers
      WHERE created_at >= DATE_SUB(CURDATE(), INTERVAL ${dayWindow - 1} DAY)
      GROUP BY DATE(created_at)
      ORDER BY DATE(created_at) ASC
      `
    );

    const [packagePopularityRows] = await pool.execute(
      `
      SELECT p.package_id, pkg.package_name, COUNT(*) AS purchases, COALESCE(SUM(p.amount), 0) AS revenue
      FROM payments p
      LEFT JOIN packages pkg ON pkg.id = p.package_id
      WHERE p.status IN (?, ?, ?)
      GROUP BY p.package_id, pkg.package_name
      ORDER BY purchases DESC, revenue DESC
      LIMIT 5
      `,
      paidStatuses
    );

    const dateAxis = buildLastNDates(dayWindow);
    const revenueMap = new Map(
      (revenueTrendRows || []).map((row) => [toDateKey(row.trend_date), Number(row.revenue || 0)])
    );
    const customerMap = new Map(
      (customerGrowthRows || []).map((row) => [toDateKey(row.trend_date), Number(row.new_customers || 0)])
    );

    const revenue_trend = dateAxis.map((date) => ({ date, revenue: revenueMap.get(date) || 0 }));
    const customer_growth = dateAxis.map((date) => ({ date, new_customers: customerMap.get(date) || 0 }));
    const package_popularity = (packagePopularityRows || []).map((row) => ({
      package_id: row.package_id,
      package_name: row.package_name,
      purchases: Number(row.purchases || 0),
      revenue: Number(row.revenue || 0)
    }));

    res.json({
      daily_revenue: Number(dailyRows[0].daily_revenue || 0),
      weekly_revenue: Number(weeklyRows[0].weekly_revenue || 0),
      monthly_revenue: Number(monthlyRows[0].monthly_revenue || 0),
      total_customers: Number(customerRows[0].total_customers || 0),
      active_customers: Number(activeCustomerRows[0].active_customers || 0),
      revenue_trend,
      customer_growth,
      package_popularity,
      most_popular_package: popularRows[0]
        ? {
            package_id: popularRows[0].package_id,
            package_name: popularRows[0].package_name,
            purchases: Number(popularRows[0].purchases || 0)
          }
        : null
    });
  } catch (err) {
    console.error('Admin reports error', err);
    res.status(500).json({ error: 'Server error' });
  }
};
