const fs = require('fs');
const path = require('path');
const express = require('express');
const helmet = require('helmet');
const cors = require('cors');
const morgan = require('morgan');
const rateLimit = require('express-rate-limit');
const { corsOrigins, isProd, trustProxy, serveFrontend } = require('./config/env');
const { notFound, errorHandler } = require('./middleware/errorHandler');

const app = express();
if (trustProxy) app.set('trust proxy', trustProxy);

const limiter = (windowMs, limit, message, extra = {}) =>
  rateLimit({ windowMs, limit, standardHeaders: true, legacyHeaders: false, message: { message }, ...extra });

app.use(
  helmet({
    contentSecurityPolicy: {
      directives: {
        'default-src': ["'self'"],
        // Cloudflare Turnstile: its script, its challenge iframe, and its verification calls
        'script-src': ["'self'", 'https://challenges.cloudflare.com'],
        'frame-src': ['https://challenges.cloudflare.com'],
        'style-src': ["'self'", 'https://fonts.googleapis.com'],
        'font-src': ["'self'", 'https://fonts.gstatic.com'],
        'img-src': ["'self'", 'data:'],
        'connect-src': [
  "'self'",
  'https://challenges.cloudflare.com',
  'https://student-health-rj8t.onrender.com'
],
        'frame-ancestors': ["'none'"],
      },
    },
  })
);
app.use(
  cors({
    origin(origin, cb) {
      // Same-origin requests (the recommended deployment) carry no Origin header at all.
      if (!origin || corsOrigins.includes(origin)) return cb(null, true);
      return cb(Object.assign(new Error('Origin not allowed by CORS'), { status: 403 }));
    },
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'],
    allowedHeaders: ['Content-Type', 'Authorization'],
    credentials: false, // the API uses a Bearer header, never cookies
    maxAge: 600,
  })
);
app.use(express.json({ limit: '10kb' }));
if (!isProd) app.use(morgan('dev'));

// Health data must never be cached by browsers or proxies.
app.use('/api', (_req, res, next) => {
  res.set('Cache-Control', 'no-store');
  next();
});

// Rate limits: general API, password guessing, account creation, and break-glass requests.
app.use('/api', limiter(60 * 1000, 300, 'Too many requests. Slow down.'));
app.use('/api/auth/login', limiter(15 * 60 * 1000, 50, 'Too many attempts. Try again later.'));
app.use('/api/auth/register', limiter(60 * 60 * 1000, 30, 'Too many registrations. Try again later.'));
app.use('/api/doctors/emergency-access', limiter(60 * 60 * 1000, 30, 'Too many emergency access requests.', { skip: (req) => req.method !== 'POST' }));

app.get('/api/health', (_req, res) => res.status(200).json({ status: 'ok' }));

// Deny by default, then authentication, roles and resource checks (see routes/index.js)
app.use('/api', require('./routes'));

// Optional: serve the built React app from the same origin as the API (recommended: no CORS needed).
const distDir = path.join(__dirname, '../../frontend/dist');
if (serveFrontend && fs.existsSync(path.join(distDir, 'index.html'))) {
  app.use(express.static(distDir, { index: false, maxAge: '1h' }));
  app.get('*', (_req, res) => {
    res.set('Cache-Control', 'no-store');
    res.sendFile(path.join(distDir, 'index.html'));
  });
} else if (serveFrontend) {
  console.warn('SERVE_FRONTEND is on but frontend/dist was not found. Run "npm run build" in frontend/.');
}

app.use(notFound);
app.use(errorHandler);

module.exports = app;
