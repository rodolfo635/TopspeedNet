const request = require('supertest');
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');

jest.mock('../config/db', () => ({
  execute: jest.fn(),
  query: jest.fn()
}));

const db = require('../config/db');
const app = require('../app');

describe('Authentication API', () => {
  test('registers a customer', async () => {
    db.execute
      .mockResolvedValueOnce([[]])
      .mockResolvedValueOnce([{ insertId: 11 }])
      .mockResolvedValueOnce([{ affectedRows: 1 }])
      .mockResolvedValueOnce([{ insertId: 99 }]);

    const res = await request(app).post('/api/register').send({
      fullname: 'Jane Doe',
      email: 'jane@example.com',
      phone: '0700000000',
      password: 'Password123!'
    });

    expect(res.status).toBe(201);
    expect(res.body).toEqual(expect.objectContaining({ id: 11, emailVerificationRequired: true }));
  });

  test('logs in and returns a valid JWT', async () => {
    const passwordHash = await bcrypt.hash('Password123!', 10);
    db.execute.mockResolvedValueOnce([[{
      id: 7,
      fullname: 'Jane Doe',
      email: 'jane@example.com',
      password: passwordHash,
      email_verified: 1,
      email_verified_at: new Date()
    }]]);

    const res = await request(app).post('/api/login').send({
      email: 'jane@example.com',
      password: 'Password123!'
    });

    expect(res.status).toBe(200);
    expect(res.body.token).toBeTruthy();

    const decoded = jwt.verify(res.body.token, process.env.JWT_SECRET);
    expect(decoded.id).toBe(7);
    expect(decoded.email).toBe('jane@example.com');
    expect(decoded.email_verified).toBe(true);
  });

  test('rejects login with invalid password', async () => {
    const passwordHash = await bcrypt.hash('Password123!', 10);
    db.execute.mockResolvedValueOnce([[{
      id: 7,
      fullname: 'Jane Doe',
      email: 'jane@example.com',
      password: passwordHash,
      email_verified: 0,
      email_verified_at: null
    }]]);

    const res = await request(app).post('/api/login').send({
      email: 'jane@example.com',
      password: 'WrongPassword'
    });

    expect(res.status).toBe(401);
    expect(res.body.error).toBe('Invalid credentials');
  });
});
