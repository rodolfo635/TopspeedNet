const request = require('supertest');
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');

jest.mock('../config/db', () => ({
  execute: jest.fn(),
  query: jest.fn()
}));

const db = require('../config/db');
const app = require('../app');

const token = jwt.sign({ id: 3, email: 'cust@example.com', fullname: 'Customer One' }, process.env.JWT_SECRET);

function authHeader() {
  return { Authorization: `Bearer ${token}` };
}

describe('Customer API', () => {
  test('updates customer profile', async () => {
    db.execute
      .mockResolvedValueOnce([[]])
      .mockResolvedValueOnce([{ affectedRows: 1 }])
      .mockResolvedValueOnce([[{
        id: 3,
        fullname: 'Customer Updated',
        email: 'updated@example.com',
        phone: '0700111222',
        auto_renew: 1,
        status: 'active'
      }]]);

    const res = await request(app)
      .patch('/api/customer/profile')
      .set(authHeader())
      .send({ fullname: 'Customer Updated', email: 'updated@example.com', phone: '254700111222' });

    expect(res.status).toBe(200);
    expect(res.body.message).toBe('Profile updated successfully');
    expect(res.body.profile.phone).toBe('0700111222');
  });

  test('changes customer password', async () => {
    const currentPasswordHash = await bcrypt.hash('CurrentPass1!', 10);
    db.execute
      .mockResolvedValueOnce([[{ id: 3, password: currentPasswordHash }]])
      .mockResolvedValueOnce([{ affectedRows: 1 }]);

    const res = await request(app)
      .patch('/api/customer/change-password')
      .set(authHeader())
      .send({ currentPassword: 'CurrentPass1!', newPassword: 'NewPass123!', confirmPassword: 'NewPass123!' });

    expect(res.status).toBe(200);
    expect(res.body.message).toBe('Password changed successfully');
  });

  test('returns payment history', async () => {
    db.execute.mockResolvedValueOnce([[
      {
        id: 101,
        amount: 1500,
        phone: '254700111222',
        status: 'completed',
        checkout_request_id: 'ws_CO_123',
        mpesa_receipt: 'ABC123',
        package_name: 'Weekly Plan'
      }
    ]]);

    const res = await request(app)
      .get('/api/customer/payments?limit=20')
      .set(authHeader());

    expect(res.status).toBe(200);
    expect(Array.isArray(res.body)).toBe(true);
    expect(res.body[0].status).toBe('completed');
  });

  test('returns active package', async () => {
    db.execute.mockResolvedValueOnce([[{
      id: 88,
      package_id: 4,
      package_name: 'Monthly Plan',
      status: 'Active',
      duration_hours: 720
    }]]);

    const res = await request(app)
      .get('/api/customer/active-package')
      .set(authHeader());

    expect(res.status).toBe(200);
    expect(res.body.package_name).toBe('Monthly Plan');
  });

  test('blocks package purchase for unverified email', async () => {
    db.execute.mockResolvedValueOnce([[{ email_verified: 0 }]]);

    const res = await request(app)
      .post('/api/customer/buy-package')
      .set(authHeader())
      .send({ packageId: 4 });

    expect(res.status).toBe(403);
    expect(res.body.error).toBe('Email verification required');
  });
});
