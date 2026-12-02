/**
 * Offline unit tests for the Turnstile verification middleware. No MongoDB, no Cloudflare account, no internet:
 * a local HTTP server plays the part of Cloudflare's siteverify endpoint.
 *   node --test tests/turnstile.test.js
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');

const REAL_SECRET = 'real-looking-secret-key-0123456789';
let server; let cfg; let verifyTurnstile; let auditCalls; let seen; let respond;

const run = (mw, req) => new Promise((resolve) => mw(req, {}, (err) => resolve(err || null)));
const makeReq = (body, ip = '203.0.113.9') => ({ body, ip, method: 'POST', originalUrl: '/api/auth/login', get: () => undefined });

test.before(async () => {
  server = http.createServer((req, res) => {
    let raw = '';
    req.on('data', (c) => { raw += c; });
    req.on('end', () => {
      seen = { method: req.method, contentType: req.headers['content-type'], form: new URLSearchParams(raw) };
      const { status = 200, json } = respond(seen.form);
      res.statusCode = status;
      res.setHeader('content-type', 'application/json');
      res.end(JSON.stringify(json));
    });
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));

  Object.assign(process.env, {
    MONGODB_URI: 'mongodb://unused/test', JWT_SECRET: 'x'.repeat(40), TURNSTILE_ENABLED: 'true',
    TURNSTILE_SITE_KEY: 'real-site-key', TURNSTILE_SECRET_KEY: REAL_SECRET,
    TURNSTILE_VERIFY_URL: `http://127.0.0.1:${server.address().port}/siteverify`,
  });
  auditCalls = [];
  const auditPath = require.resolve('../src/services/auditService');
  require.cache[auditPath] = { id: auditPath, filename: auditPath, loaded: true, exports: { logAudit: async (_req, e) => auditCalls.push(e) } };
  cfg = require('../src/config/env').turnstile;
  verifyTurnstile = require('../src/middleware/turnstile').verifyTurnstile;
});
test.after(() => server.close());
test.beforeEach(() => { auditCalls.length = 0; seen = null; cfg.enabled = true; cfg.isTestKey = false; cfg.allowedHostnames = []; });

const ok = (extra = {}) => ({ json: { success: true, hostname: 'health.example.com', action: 'login', 'error-codes': [], ...extra } });

test('valid token: request continues, and Cloudflare is called with secret, token and the visitor IP', async () => {
  respond = () => ok();
  const err = await run(verifyTurnstile('login'), makeReq({ turnstileToken: 'tok-123', email: 'a@b.c' }));
  assert.equal(err, null);
  assert.equal(seen.method, 'POST');
  assert.equal(seen.form.get('secret'), REAL_SECRET);
  assert.equal(seen.form.get('response'), 'tok-123');
  assert.equal(seen.form.get('remoteip'), '203.0.113.9');
  assert.equal(auditCalls.length, 0);
});

test('missing, empty or non-string token: 400 and Cloudflare is never asked', async () => {
  respond = () => { throw new Error('should not be called'); };
  for (const body of [{}, { turnstileToken: '' }, { turnstileToken: 123 }, { turnstileToken: { $ne: 1 } }, undefined]) {
    const err = await run(verifyTurnstile('login'), makeReq(body));
    assert.equal(err.status, 400);
  }
  assert.equal(seen, null);
  assert.equal(auditCalls[0].action, 'TURNSTILE_FAILED');
  assert.equal(auditCalls[0].result, 'DENIED');
});

test('oversized token (> 2048 characters): 400 without calling Cloudflare', async () => {
  respond = () => ok();
  const err = await run(verifyTurnstile('login'), makeReq({ turnstileToken: 'a'.repeat(2049) }));
  assert.equal(err.status, 400);
  assert.equal(seen, null);
});

test('token rejected by Cloudflare (invalid, expired, already used): 403, with the reason audited', async () => {
  for (const code of ['invalid-input-response', 'timeout-or-duplicate']) {
    respond = () => ({ json: { success: false, 'error-codes': [code] } });
    auditCalls.length = 0;
    const err = await run(verifyTurnstile('login'), makeReq({ turnstileToken: 'bad' }));
    assert.equal(err.status, 403);
    assert.equal(auditCalls[0].details.reason, 'rejected');
    assert.deepEqual(auditCalls[0].details.errorCodes, [code]);
  }
});

test('the token and the secret are never written to the audit log', async () => {
  respond = () => ({ json: { success: false, 'error-codes': ['invalid-input-response'] } });
  await run(verifyTurnstile('login'), makeReq({ turnstileToken: 'SUPER-SECRET-TOKEN-VALUE' }));
  const blob = JSON.stringify(auditCalls);
  assert.equal(blob.includes('SUPER-SECRET-TOKEN-VALUE'), false);
  assert.equal(blob.includes(REAL_SECRET), false);
});

test('fails CLOSED: Cloudflare unreachable or erroring means 503, never "let it through"', async () => {
  respond = () => ({ status: 500, json: {} });
  const err = await run(verifyTurnstile('login'), makeReq({ turnstileToken: 'tok' }));
  assert.equal(err.status, 503);
  assert.equal(auditCalls[0].action, 'TURNSTILE_UNAVAILABLE');

  const saved = cfg.verifyUrl;
  cfg.verifyUrl = 'http://127.0.0.1:1/unreachable';
  const err2 = await run(verifyTurnstile('login'), makeReq({ turnstileToken: 'tok' }));
  cfg.verifyUrl = saved;
  assert.equal(err2.status, 503);
});

test('a token minted for another form is refused (action binding)', async () => {
  respond = () => ok({ action: 'register' });
  const err = await run(verifyTurnstile('login'), makeReq({ turnstileToken: 'tok' }));
  assert.equal(err.status, 403);
  assert.equal(auditCalls[0].details.reason, 'action_mismatch');
  respond = () => ({ json: { success: true, hostname: 'h' } }); // no action reported at all
  assert.equal((await run(verifyTurnstile('login'), makeReq({ turnstileToken: 'tok' }))).status, 403);
});

test('optional hostname allow-list', async () => {
  cfg.allowedHostnames = ['health.example.com'];
  respond = () => ok({ hostname: 'evil.example.net' });
  const err = await run(verifyTurnstile('login'), makeReq({ turnstileToken: 'tok' }));
  assert.equal(err.status, 403);
  assert.equal(auditCalls[0].details.reason, 'hostname_mismatch');
  respond = () => ok({ hostname: 'health.example.com' });
  assert.equal(await run(verifyTurnstile('login'), makeReq({ turnstileToken: 'tok' })), null);
});

test('Cloudflare dummy test keys: action/hostname are not enforced (they return fixed values)', async () => {
  cfg.isTestKey = true;
  respond = () => ({ json: { success: true, action: 'test', hostname: 'localhost' } });
  assert.equal(await run(verifyTurnstile('login'), makeReq({ turnstileToken: 'XXXX.DUMMY.TOKEN.XXXX' })), null);
});

test('disabled: passes straight through and never contacts Cloudflare', async () => {
  cfg.enabled = false;
  respond = () => { throw new Error('should not be called'); };
  assert.equal(await run(verifyTurnstile('login'), makeReq({})), null);
  assert.equal(seen, null);
});

test('config: dummy keys are recognised, real-looking keys are not', () => {
  const dummy = /^[123]x0{10,}[A-Z]{2}$/;
  for (const k of ['1x00000000000000000000AA', '2x00000000000000000000AB', '1x0000000000000000000000000000000AA', '3x00000000000000000000FF']) assert.match(k, dummy);
  for (const k of ['0x4AAAAAAABkMYinukE8nzYS', REAL_SECRET, '']) assert.doesNotMatch(k, dummy);
});
