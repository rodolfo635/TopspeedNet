const pool = require('../config/db');
const { generateResetToken, hashToken } = require('../utils/token');
const { sendVerificationEmail } = require('./emailService');

function getVerificationTtlMinutes() {
  const ttl = Number(process.env.EMAIL_VERIFICATION_TTL_MINUTES || 1440);
  return Number.isFinite(ttl) && ttl > 0 ? ttl : 1440;
}

function getFrontendBaseUrl() {
  return process.env.FRONTEND_BASE_URL || 'http://localhost:3000';
}

async function createAndSendVerificationToken(customer) {
  const ttlMinutes = getVerificationTtlMinutes();
  const rawToken = generateResetToken();
  const tokenHash = hashToken(rawToken);
  const expiresAt = new Date(Date.now() + ttlMinutes * 60 * 1000);

  await pool.execute(
    'UPDATE email_verification_tokens SET used = 1 WHERE customer_id = ? AND used = 0',
    [customer.id]
  );

  await pool.execute(
    'INSERT INTO email_verification_tokens (customer_id, token_hash, expires_at, used) VALUES (?, ?, ?, 0)',
    [customer.id, tokenHash, expiresAt]
  );

  const verifyUrl = `${getFrontendBaseUrl()}/verify-email.html?token=${encodeURIComponent(rawToken)}`;
  await sendVerificationEmail({
    to: customer.email,
    fullname: customer.fullname,
    verifyUrl,
    expiresMinutes: ttlMinutes
  });

  return {
    expiresAt,
    ttlMinutes
  };
}

module.exports = {
  createAndSendVerificationToken,
  getVerificationTtlMinutes
};
