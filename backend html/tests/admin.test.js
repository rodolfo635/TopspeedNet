const request = require('supertest');
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');

jest.mock('../config/db', () => ({
  execute: jest.fn(),
  query: jest.fn()
}));

const db = require('../config/db');
const app = require('../app');

const adminToken = jwt.sign({ id: 1, username: 'admin' }, process.env.ADMIN_JWT_SECRET);

function authHeader() {
  return { Authorization: `Bearer ${adminToken}` };
}

describe('Admin API', () => {
  test('logs in admin', async () => {
    const passwordHash = await bcrypt.hash('AdminPass123!', 10);
    db.execute.mockResolvedValueOnce([[{ id: 1, username: 'admin', fullname: 'Admin User', password: passwordHash }]]);

    const res = await request(app)
      .post('/api/admin/login')
      .send({ username: 'admin', password: 'AdminPass123!' });

    expect(res.status).toBe(200);
    expect(res.body.token).toBeTruthy();
  });

  test('creates package', async () => {
    db.execute.mockResolvedValueOnce([{ insertId: 33 }]);

    const res = await request(app)
      .post('/api/admin/packages')
      .set(authHeader())
      .send({ package_name: 'Business Pro', price: 3500, duration: '30 days', duration_hours: 720, is_featured: true });

    expect(res.status).toBe(201);
    expect(res.body.id).toBe(33);
  });

  test('updates package', async () => {
    db.execute.mockResolvedValueOnce([{ affectedRows: 1 }]);

    const res = await request(app)
      .put('/api/admin/packages/33')
      .set(authHeader())
      .send({ price: 3600, description: 'Updated package' });

    expect(res.status).toBe(200);
    expect(res.body.message).toBe('Package updated');
  });

  test('views payments', async () => {
    db.execute.mockResolvedValueOnce([[{ id: 900, status: 'completed', amount: 1000 }]]);

    const res = await request(app)
      .get('/api/admin/payments')
      .set(authHeader());

    expect(res.status).toBe(200);
    expect(Array.isArray(res.body)).toBe(true);
    expect(res.body[0].status).toBe('completed');
  });

  test('views customers', async () => {
    db.query.mockResolvedValueOnce([[{ Field: 'status' }]]);
    db.execute.mockResolvedValueOnce([[{ id: 5, fullname: 'Client One', status: 'active' }]]);

    const res = await request(app)
      .get('/api/admin/customers')
      .set(authHeader());

    expect(res.status).toBe(200);
    expect(Array.isArray(res.body)).toBe(true);
    expect(res.body[0].fullname).toBe('Client One');
  });

  test('returns revenue analytics datasets', async () => {
    db.execute
      .mockResolvedValueOnce([[{ daily_revenue: 1200 }]])
      .mockResolvedValueOnce([[{ weekly_revenue: 5400 }]])
      .mockResolvedValueOnce([[{ monthly_revenue: 22000 }]])
      .mockResolvedValueOnce([[{ package_id: 2, package_name: 'Weekly', purchases: 11 }]])
      .mockResolvedValueOnce([[{ trend_date: '2026-07-16', revenue: 800 }]])
      .mockResolvedValueOnce([[{ package_id: 2, package_name: 'Weekly', purchases: 11, revenue: 5400 }]]);

    db.query
      .mockResolvedValueOnce([[{ total_customers: 78 }]])
      .mockResolvedValueOnce([[{ active_customers: 34 }]])
      .mockResolvedValueOnce([[{ trend_date: '2026-07-16', new_customers: 6 }]]);

    const res = await request(app)
      .get('/api/admin/reports')
      .set(authHeader());

    expect(res.status).toBe(200);
    expect(Array.isArray(res.body.revenue_trend)).toBe(true);
    expect(res.body.revenue_trend.length).toBe(7);
    expect(Array.isArray(res.body.customer_growth)).toBe(true);
    expect(Array.isArray(res.body.package_popularity)).toBe(true);
    expect(res.body.package_popularity[0]).toEqual(
      expect.objectContaining({ package_name: 'Weekly', purchases: 11, revenue: 5400 })
    );
  });
});
