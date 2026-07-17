async function sendPasswordResetEmail({ to, fullname, resetUrl, expiresMinutes }) {
  // Placeholder email delivery hook; replace with SMTP/provider integration in production.
  console.log('Password reset email queued', {
    to,
    fullname,
    resetUrl,
    expiresMinutes
  });
  return true;
}

module.exports = {
  sendPasswordResetEmail
};
