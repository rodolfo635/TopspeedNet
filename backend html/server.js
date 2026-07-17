require('dotenv').config();
const app = require('./app');
const { runLifecycleCycle } = require('./services/lifecycleService');

const PORT = process.env.PORT || 3000;

app.listen(PORT, () => {
  console.log(`Server is running on http://localhost:${PORT}`);

  const intervalMs = Number(process.env.LIFECYCLE_INTERVAL_MS || 5 * 60 * 1000);

  runLifecycleCycle()
    .then((summary) => console.log('Lifecycle cycle summary', summary))
    .catch((err) => console.error('Initial lifecycle cycle error', err.message || err));

  setInterval(async () => {
    try {
      const summary = await runLifecycleCycle();
      const shouldLog =
        summary.expired ||
        summary.reminded ||
        summary.autoRenewTriggered ||
        summary.reconciledPayments?.completed ||
        summary.reconciledPayments?.failed;

      if (shouldLog) {
        console.log('Lifecycle cycle summary', summary);
      }
    } catch (err) {
      console.error('Lifecycle cycle error', err.message || err);
    }
  }, intervalMs);
});
