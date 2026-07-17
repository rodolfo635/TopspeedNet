const express = require('express');
const path = require('path');
const fs = require('fs');
const cors = require('cors');

const authRoutes = require('./routes/auth');
const customerRoutes = require('./routes/customer');
const paymentRoutes = require('./routes/payments');
const mpesaRoutes = require('./routes/mpesa');
const adminRoutes = require('./routes/admin');
const passwordRoutes = require('./routes/password');
const emailVerificationRoutes = require('./routes/emailVerification');

const app = express();

function getAllowedOrigins() {
  const fromEnv = String(process.env.CORS_ORIGINS || '')
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);

  if (fromEnv.length > 0) {
    return fromEnv;
  }

  if (process.env.NODE_ENV === 'production') {
    return ['https://rodolfo635.github.io', 'https://rodolfo635.github.io/TopspeedNet'];
  }

  return ['http://localhost:3000', 'http://127.0.0.1:3000'];
}

const allowedOrigins = getAllowedOrigins();

const corsOptions = {
  origin(origin, callback) {
    if (!origin) {
      return callback(null, true);
    }

    const isAllowed = allowedOrigins.some((allowed) =>
      origin === allowed || origin.startsWith(`${allowed}/`)
    );

    if (isAllowed) {
      return callback(null, true);
    }

    return callback(new Error('CORS origin denied'));
  }
};

app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(cors(corsOptions));

const staticDir = path.join(__dirname, '..', 'frontend html');

if (process.env.NODE_ENV !== 'test') {
  console.log('staticDir', staticDir);
  console.log('static files', fs.readdirSync(staticDir));
}

app.use(express.static(staticDir));

if (process.env.NODE_ENV !== 'test') {
  app.use((req, res, next) => {
    console.log('>>> REQ', req.method, req.path);
    next();
  });

  console.log('authRoutes stack len', authRoutes.stack?.length);
  console.log('customerRoutes stack len', customerRoutes.stack?.length);
  console.log('paymentRoutes stack len', paymentRoutes.stack?.length);
  console.log('mpesaRoutes stack len', mpesaRoutes.stack?.length);
  console.log('adminRoutes stack len', adminRoutes.stack?.length);
  console.log('passwordRoutes stack len', passwordRoutes.stack?.length);
  console.log('emailVerificationRoutes stack len', emailVerificationRoutes.stack?.length);
}

app.use('/api', authRoutes);
app.use('/api', customerRoutes);
app.use('/api', paymentRoutes);
app.use('/api', mpesaRoutes);
app.use('/api', adminRoutes);
app.use('/api', passwordRoutes);
app.use('/api', emailVerificationRoutes);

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

module.exports = app;
