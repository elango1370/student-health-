/**
 * Demo harness: a private, loopback-only copy of the REAL API (same routes, same middleware, same audit logging),
 * used by "Security Demonstration Mode" to replay access scenarios as the seeded demo accounts.
 * Events it creates are flagged details.demo = true. Requests need a per-process random key, so nothing else can use this port.
 */
const crypto = require('crypto');
const http = require('http');
const express = require('express');
const { errorHandler } = require('../middleware/errorHandler');

const key = crypto.randomBytes(24).toString('hex');
let baseUrl = null;

const sameKey = (given) => {
  const a = Buffer.from(String(given || ''));
  const b = Buffer.from(key);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
};

exports.key = () => key;

exports.start = async () => {
  if (baseUrl) return baseUrl;
  const app = express();
  app.use(express.json({ limit: '10kb' }));
  app.use((req, res, next) => {
    if (!sameKey(req.get('x-demo-key'))) return res.status(404).end();
    req.demoHarness = true;
    return next();
  });
  app.use('/api', require('../routes'));
  app.use(errorHandler);

  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  server.unref(); // never keeps the process alive
  baseUrl = `http://127.0.0.1:${server.address().port}`;
  return baseUrl;
};
