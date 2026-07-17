const request = require('supertest');
const jwt = require('jsonwebtoken');

jest.mock('../config/db', () => ({
  execute: jest.fn(),
  query: jest.fn()
}));

jest.mock('../services/mpesaService', () => ({
  sendStkPush: jest.fn(),
  queryStkPush: jest.fn(),
  formatPhone: jest.fn()
}));

const db = require('../config/db');
const mpesaService = require('../services/mpesaService');
const app = require('../app');

const token = jwt.sign({ id: 5, email: 'pay@example.com' }, process.env.JWT_SECRET);

function authHeader() {
  return { Authorization: `Bearer ${token}` };
}

describe('Payments API', () => {
  test('initiates customer payment', async () => {
    mpesaService.formatPhone.mockReturnValue('254700123456');
    mpesaService.sendStkPush.mockResolvedValue({
      MerchantRequestID: 'MID123',
      CheckoutRequestID: 'ws_CO_555'
    });

    db.execute
      .mockResolvedValueOnce([[{ email_verified: 1 }]])
      .mockResolvedValueOnce([[{
        id: 2,
        package_name: 'Daily Plan',
        price: 300,
        duration: '1 day',
        duration_hours: 24
      }]])
      .mockResolvedValueOnce([{ affectedRows: 1 }]);

    const res = await request(app)
      .post('/api/customer/pay')
      .set(authHeader())
      .send({ packageId: 2, phone: '0700123456' });

    expect(res.status).toBe(200);
    expect(res.body.status).toBe('pending');
    expect(res.body.checkoutRequestId).toBe('ws_CO_555');
  });

  test('returns payment status for checkout request', async () => {
    db.execute.mockResolvedValueOnce([[{
      id: 900,
      customer_id: 5,
      package_id: 2,
      amount: 300,
      status: 'pending',
      checkout_request_id: 'ws_CO_555'
    }]]);

    const res = await request(app)
      .get('/api/customer/payment-status/ws_CO_555')
      .set(authHeader());

    expect(res.status).toBe(200);
    expect(res.body.id).toBe(900);
    expect(res.body.status).toBe('pending');
  });
});
