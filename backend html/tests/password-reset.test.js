const request = require('supertest');
const bcrypt = require('bcrypt');

jest.mock('../config/db', () => ({
  execute: jest.fn(),
  query: jest.fn()
}));

jest.mock('../services/emailService', () => ({
  sendPasswordResetEmail: jest.fn().mockResolvedValue(true)
}));

const db = require('../config/db');
const emailService = require('../services/emailService');
const app = require('../app');

describe('Forgot Password', () => {
  test('returns success for registered email', async () => {
    db.execute.mockResolvedValueOnce([[{ id: 10, fullname: 'Jane Doe', email: 'jane@example.com' }]])
      .mockResolvedValueOnce([{ affectedRows: 1 }])
      .mockResolvedValueOnce([{ insertId: 5 }]);

    const res = await request(app)
      .post('/api/password/forgot')
      .send({ email: 'jane@example.com' });

    expect(res.status).toBe(200);
    expect(res.body.message).toContain('If the email exists');
    expect(emailService.sendPasswordResetEmail).toHaveBeenCalledTimes(1);
  });

  test('returns generic response for unknown email', async () => {
    db.execute.mockResolvedValueOnce([[]]);

    const res = await request(app)
      .post('/api/password/forgot')
      .send({ email: 'unknown@example.com' });

    expect(res.status).toBe(200);
    expect(res.body.message).toContain('If the email exists');
    expect(emailService.sendPasswordResetEmail).not.toHaveBeenCalled();
  });

  test('creates one reset token', async () => {
    db.execute.mockResolvedValueOnce([[{ id: 10, fullname: 'Jane Doe', email: 'jane@example.com' }]])
      .mockResolvedValueOnce([{ affectedRows: 1 }])
      .mockResolvedValueOnce([{ insertId: 5 }]);

    await request(app)
      .post('/api/password/forgot')
      .send({ email: 'jane@example.com' });

    const insertCalls = db.execute.mock.calls.filter((call) => call[0].includes('INSERT INTO password_reset_tokens'));
    expect(insertCalls.length).toBe(1);
  });

  test('token expires after configured time', async () => {
    process.env.PASSWORD_RESET_TTL_MINUTES = '15';

    db.execute.mockResolvedValueOnce([[{ id: 10, fullname: 'Jane Doe', email: 'jane@example.com' }]])
      .mockResolvedValueOnce([{ affectedRows: 1 }])
      .mockResolvedValueOnce([{ insertId: 5 }]);

    await request(app)
      .post('/api/password/forgot')
      .send({ email: 'jane@example.com' });

    const insertCall = db.execute.mock.calls.find((call) => call[0].includes('INSERT INTO password_reset_tokens'));
    const expiresAt = new Date(insertCall[1][2]).getTime();
    const now = Date.now();
    const diffMinutes = (expiresAt - now) / (60 * 1000);

    expect(diffMinutes).toBeGreaterThanOrEqual(14);
    expect(diffMinutes).toBeLessThanOrEqual(16);

    delete process.env.PASSWORD_RESET_TTL_MINUTES;
  });
});

describe('Reset Password', () => {
  test('accepts valid token', async () => {
    const future = new Date(Date.now() + 10 * 60 * 1000);
    db.execute.mockResolvedValueOnce([[{ id: 1, customer_id: 10, used: 0, expires_at: future }]])
      .mockResolvedValueOnce([{ affectedRows: 1 }])
      .mockResolvedValueOnce([{ affectedRows: 1 }]);

    const res = await request(app)
      .post('/api/password/reset')
      .send({ token: 'raw-token', newPassword: 'NewStrong123!', confirmPassword: 'NewStrong123!' });

    expect(res.status).toBe(200);
    expect(res.body.message).toContain('Password has been reset');
  });

  test('rejects expired token', async () => {
    const past = new Date(Date.now() - 10 * 60 * 1000);
    db.execute.mockResolvedValueOnce([[{ id: 1, customer_id: 10, used: 0, expires_at: past }]]);

    const res = await request(app)
      .post('/api/password/reset')
      .send({ token: 'raw-token', newPassword: 'NewStrong123!', confirmPassword: 'NewStrong123!' });

    expect(res.status).toBe(400);
    expect(res.body.error).toContain('Invalid or expired token');
  });

  test('rejects reused token', async () => {
    const future = new Date(Date.now() + 10 * 60 * 1000);
    db.execute.mockResolvedValueOnce([[{ id: 1, customer_id: 10, used: 1, expires_at: future }]]);

    const res = await request(app)
      .post('/api/password/reset')
      .send({ token: 'raw-token', newPassword: 'NewStrong123!', confirmPassword: 'NewStrong123!' });

    expect(res.status).toBe(400);
    expect(res.body.error).toContain('Invalid or expired token');
  });

  test('updates bcrypt password hash', async () => {
    const future = new Date(Date.now() + 10 * 60 * 1000);
    db.execute.mockResolvedValueOnce([[{ id: 1, customer_id: 10, used: 0, expires_at: future }]])
      .mockResolvedValueOnce([{ affectedRows: 1 }])
      .mockResolvedValueOnce([{ affectedRows: 1 }]);

    await request(app)
      .post('/api/password/reset')
      .send({ token: 'raw-token', newPassword: 'NewStrong123!', confirmPassword: 'NewStrong123!' });

    const updatePasswordCall = db.execute.mock.calls.find((call) => call[0].includes('UPDATE customers SET password = ?'));
    const storedHash = updatePasswordCall[1][0];

    expect(storedHash).not.toBe('NewStrong123!');
    await expect(bcrypt.compare('NewStrong123!', storedHash)).resolves.toBe(true);
  });
});
