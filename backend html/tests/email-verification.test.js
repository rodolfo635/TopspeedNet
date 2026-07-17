const request = require('supertest');
const jwt = require('jsonwebtoken');

jest.mock('../config/db', () => ({
  execute: jest.fn(),
  query: jest.fn()
}));

jest.mock('../services/emailService', () => ({
  sendPasswordResetEmail: jest.fn().mockResolvedValue(true),
  sendVerificationEmail: jest.fn().mockResolvedValue(true)
}));

const db = require('../config/db');
const app = require('../app');

const token = jwt.sign({ id: 3, email: 'verify@example.com', fullname: 'Verify User' }, process.env.JWT_SECRET);

function authHeader() {
  return { Authorization: `Bearer ${token}` };
}

describe('Email Verification', () => {
  test('creates verification token', async () => {
    db.execute
      .mockResolvedValueOnce([[{ id: 3, fullname: 'Verify User', email: 'verify@example.com', email_verified: 0 }]])
      .mockResolvedValueOnce([{ affectedRows: 1 }])
      .mockResolvedValueOnce([{ insertId: 1 }]);

    const res = await request(app)
      .post('/api/email/send-verification')
      .set(authHeader());

    expect(res.status).toBe(200);
    expect(res.body.message).toContain('Verification email sent');
    const insertCall = db.execute.mock.calls.find((call) => call[0].includes('INSERT INTO email_verification_tokens'));
    expect(insertCall).toBeTruthy();
  });

  test('unknown token rejected', async () => {
    db.execute.mockResolvedValueOnce([[]]);

    const res = await request(app).get('/api/email/verify/unknown-token');

    expect(res.status).toBe(400);
    expect(res.body.error).toContain('Invalid or expired token');
  });

  test('expired token rejected', async () => {
    const expired = new Date(Date.now() - 60000);
    db.execute.mockResolvedValueOnce([[{ id: 1, customer_id: 3, used: 0, expires_at: expired, email_verified: 0 }]]);

    const res = await request(app).get('/api/email/verify/expired-token');

    expect(res.status).toBe(400);
    expect(res.body.error).toContain('Invalid or expired token');
  });

  test('already used token rejected', async () => {
    const validFuture = new Date(Date.now() + 60000);
    db.execute.mockResolvedValueOnce([[{ id: 1, customer_id: 3, used: 1, expires_at: validFuture, email_verified: 0 }]]);

    const res = await request(app).get('/api/email/verify/used-token');

    expect(res.status).toBe(400);
    expect(res.body.error).toContain('Invalid or expired token');
  });

  test('marks email verified', async () => {
    const validFuture = new Date(Date.now() + 60000);
    db.execute
      .mockResolvedValueOnce([[{ id: 1, customer_id: 3, used: 0, expires_at: validFuture, email_verified: 0 }]])
      .mockResolvedValueOnce([{ affectedRows: 1 }])
      .mockResolvedValueOnce([{ affectedRows: 1 }]);

    const res = await request(app).get('/api/email/verify/valid-token');

    expect(res.status).toBe(200);
    expect(res.body.message).toContain('Email verified successfully');
  });

  test('cannot verify twice', async () => {
    const validFuture = new Date(Date.now() + 60000);
    db.execute.mockResolvedValueOnce([[{ id: 1, customer_id: 3, used: 0, expires_at: validFuture, email_verified: 1 }]]);

    const res = await request(app).get('/api/email/verify/already-verified-token');

    expect(res.status).toBe(409);
    expect(res.body.error).toContain('already verified');
  });
});
