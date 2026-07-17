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

jest.mock('../services/notificationService', () => ({
  notifyCustomer: jest.fn().mockResolvedValue(true)
}));

const db = require('../config/db');
const mpesaService = require('../services/mpesaService');
const { runLifecycleCycle } = require('../services/lifecycleService');
const app = require('../app');

const token = jwt.sign({ id: 9, email: 'mpesa@example.com' }, process.env.JWT_SECRET);

function authHeader() {
  return { Authorization: `Bearer ${token}` };
}

function callbackPayload() {
  return {
    Body: {
      stkCallback: {
        MerchantRequestID: 'MID999',
        CheckoutRequestID: 'ws_CO_999',
        ResultCode: 0,
        ResultDesc: 'Success',
        CallbackMetadata: {
          Item: [
            { Name: 'MpesaReceiptNumber', Value: 'UG123XYZ' }
          ]
        }
      }
    }
  };
}

describe('M-Pesa API', () => {
  test('initiates STK push via mpesa route', async () => {
    mpesaService.formatPhone.mockReturnValue('254701000000');
    mpesaService.sendStkPush.mockResolvedValue({
      MerchantRequestID: 'MID999',
      CheckoutRequestID: 'ws_CO_999'
    });

    db.execute
      .mockResolvedValueOnce([[{ email_verified: 1 }]])
      .mockResolvedValueOnce([[{ id: 12, package_name: 'Starter', price: 500, duration: '1 day', duration_hours: 24 }]])
      .mockResolvedValueOnce([{ affectedRows: 1 }]);

    const res = await request(app)
      .post('/api/mpesa/stkpush')
      .set(authHeader())
      .send({ packageId: 12, phone: '0701000000' });

    expect(res.status).toBe(200);
    expect(res.body.checkoutRequestId).toBe('ws_CO_999');
  });

  test('processes callback and activates package', async () => {
    db.execute
      .mockResolvedValueOnce([[{ id: 77, status: 'pending', customer_id: 9, package_id: 12 }]])
      .mockResolvedValueOnce([{ affectedRows: 1 }])
      .mockResolvedValueOnce([[{ package_name: 'Starter', duration: '1 day', duration_hours: 24, price: 500 }]])
      .mockResolvedValueOnce([{ affectedRows: 1 }])
      .mockResolvedValueOnce([{ affectedRows: 1 }]);

    const res = await request(app)
      .post('/api/mpesa/callback')
      .send(callbackPayload());

    expect(res.status).toBe(200);
    expect(res.body.ResultCode).toBe(0);
  });

  test('handles duplicate callback idempotently', async () => {
    db.execute.mockResolvedValueOnce([[{ id: 77, status: 'completed', receipt_number: 'UG123XYZ' }]]);

    const res = await request(app)
      .post('/api/mpesa/callback')
      .send(callbackPayload());

    expect(res.status).toBe(200);
    expect(res.body.ResultDesc).toContain('idempotent');
  });

  test('reconciles pending payment to completed', async () => {
    mpesaService.queryStkPush.mockResolvedValue({ ResultCode: 0, ResultDesc: 'Success' });

    db.execute
      .mockResolvedValueOnce([{ affectedRows: 0 }])
      .mockResolvedValueOnce([[]])
      .mockResolvedValueOnce([[]])
      .mockResolvedValueOnce([[{ id: 10, customer_id: 9, package_id: 12, checkout_request_id: 'ws_CO_123456' }]])
      .mockResolvedValueOnce([{ affectedRows: 1 }])
      .mockResolvedValueOnce([[{ package_name: 'Starter', duration: '1 day', duration_hours: 24, price: 500 }]])
      .mockResolvedValueOnce([{ affectedRows: 1 }])
      .mockResolvedValueOnce([{ affectedRows: 1 }]);

    const summary = await runLifecycleCycle();

    expect(summary.reconciledPayments.completed).toBe(1);
    expect(mpesaService.queryStkPush).toHaveBeenCalledWith('ws_CO_123456');
  });
});
