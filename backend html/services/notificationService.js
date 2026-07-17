const axios = require('axios');

const SMS_WEBHOOK_URL = process.env.SMS_WEBHOOK_URL || '';
const EMAIL_WEBHOOK_URL = process.env.EMAIL_WEBHOOK_URL || '';

async function sendSms(phone, message) {
  if (!phone) return { sent: false, reason: 'missing phone' };

  if (!SMS_WEBHOOK_URL) {
    console.log(`[SMS STUB] to=${phone} message=${message}`);
    return { sent: false, reason: 'sms webhook not configured' };
  }

  try {
    await axios.post(SMS_WEBHOOK_URL, { phone, message });
    return { sent: true };
  } catch (err) {
    console.error('SMS send error', err.message || err);
    return { sent: false, reason: 'sms send failed' };
  }
}

async function sendEmail(email, subject, message) {
  if (!email) return { sent: false, reason: 'missing email' };

  if (!EMAIL_WEBHOOK_URL) {
    console.log(`[EMAIL STUB] to=${email} subject=${subject} message=${message}`);
    return { sent: false, reason: 'email webhook not configured' };
  }

  try {
    await axios.post(EMAIL_WEBHOOK_URL, { email, subject, message });
    return { sent: true };
  } catch (err) {
    console.error('Email send error', err.message || err);
    return { sent: false, reason: 'email send failed' };
  }
}

async function notifyCustomer({ phone, email, subject, message }) {
  const [smsResult, emailResult] = await Promise.all([
    sendSms(phone, message),
    sendEmail(email, subject || 'TopSpeed Net Notification', message)
  ]);

  return { sms: smsResult, email: emailResult };
}

module.exports = { sendSms, sendEmail, notifyCustomer };
