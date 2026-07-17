require('dotenv').config();
const express = require('express');
const path = require('path');
const fs = require('fs');
const cors = require('cors');
const { runLifecycleCycle } = require('./services/lifecycleService');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(cors());

const staticDir = path.join(__dirname, '..', 'frontend html');
console.log('staticDir', staticDir);
console.log('static files', fs.readdirSync(staticDir));
app.use(express.static(staticDir));

app.use((req, res, next) => {
  console.log('>>> REQ', req.method, req.path);
  next();
});

const authRoutes = require('./routes/auth');
const customerRoutes = require('./routes/customer');
const paymentRoutes = require('./routes/payments');
const mpesaRoutes = require('./routes/mpesa');
const adminRoutes = require('./routes/admin');

console.log('authRoutes stack len', authRoutes.stack?.length);
console.log('customerRoutes stack len', customerRoutes.stack?.length);
console.log('paymentRoutes stack len', paymentRoutes.stack?.length);
console.log('mpesaRoutes stack len', mpesaRoutes.stack?.length);
console.log('adminRoutes stack len', adminRoutes.stack?.length);

app.use('/api', authRoutes);
app.use('/api', customerRoutes);
app.use('/api', paymentRoutes);
app.use('/api', mpesaRoutes);
app.use('/api', adminRoutes);

app.post('/api/testpost', (req, res) => {
  res.json({ ok: true, received: req.body });
});

app.get('/debug-static', (req, res) => {
  res.json({ staticDir, files: fs.readdirSync(staticDir) });
});

app.get('/debug-routes', (req, res) => {
  const router = app.router || app._router;
  const stack = router && Array.isArray(router.stack) ? router.stack : [];
  const routes = [];

  stack.forEach((layer) => {
    if (layer.route) {
      routes.push({ path: layer.route.path, methods: layer.route.methods });
    } else if (layer.name === 'router' && layer.handle && layer.handle.stack) {
      layer.handle.stack.forEach((handler) => {
        if (handler.route) {
          routes.push({ path: handler.route.path, methods: handler.route.methods });
        }
      });
    }
  });

  res.json({
    routerType: router ? 'present' : 'missing',
    stackLength: stack.length,
    routes
  });
});

app.get('/api/hello', (req, res) => {
  res.json({ message: 'Hello from backend' });
});

app.get('/api/products', (req, res) => {
  res.json([
    { id: 1, name: 'Product A', price: 120, image: 'https://via.placeholder.com/200?text=Product+A' },
    { id: 2, name: 'Product B', price: 250, image: 'https://via.placeholder.com/200?text=Product+B' },
    { id: 3, name: 'Product C', price: 75, image: 'https://via.placeholder.com/200?text=Product+C' }
  ]);
});

app.get('/', (req, res) => {
  res.sendFile(path.join(staticDir, 'index.html'));
});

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
