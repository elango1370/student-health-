/**
 * Cloudflare Turnstile verification for the public, abuse-prone endpoints (login, registration).
 *
 * The browser widget produces a one-time token. A token alone proves nothing: anybody can send any string.
 * Only Cloudflare's siteverify API can say whether a token is genuine, unexpired (5 min) and unused, so the
 * server ALWAYS calls it. The secret key never leaves the server.
 *
 * Fails closed: if Cloudflare cannot be reached the request is refused (503) rather than waved through.
 */
const { turnstile: cfg } = require('../config/env');
const ApiError = require('../utils/ApiError');
const { logAudit } = require('../services/auditService');

const MAX_TOKEN_LENGTH = 2048; // Cloudflare's documented maximum
const GENERIC = 'Security check failed. Please try again.';

async function siteverify(token, ip) {
  const body = new URLSearchParams({ secret: cfg.secretKey, response: token });
  if (ip) body.set('remoteip', ip);
  const res = await fetch(cfg.verifyUrl, { method: 'POST', body, signal: AbortSignal.timeout(5000) });
  if (!res.ok) throw new Error(`siteverify returned HTTP ${res.status}`);
  return res.json();
}

// `action` ties the token to the form that produced it (a token minted for "register" cannot be replayed on "login").
exports.verifyTurnstile = (action) => async (req, _res, next) => {
  if (!cfg.enabled) return next();

  const token = req.body && typeof req.body === 'object' ? req.body.turnstileToken : undefined;
  const deny = async (status, message, reason, extra) => {
    // Never logs the token or the secret.
    await logAudit(req, { action: 'TURNSTILE_FAILED', result: 'DENIED', resource: action, details: { reason, ...extra } });
    return next(new ApiError(status, message));
  };

  if (typeof token !== 'string' || token.length === 0) return deny(400, 'Please complete the security check', 'missing_token');
  if (token.length > MAX_TOKEN_LENGTH) return deny(400, GENERIC, 'token_too_long');

  let result;
  try {
    result = await siteverify(token, req.ip);
  } catch (err) {
    await logAudit(req, { action: 'TURNSTILE_UNAVAILABLE', result: 'FAILURE', resource: action, details: { reason: err.name === 'TimeoutError' ? 'timeout' : 'unreachable' } });
    return next(new ApiError(503, 'The security check is temporarily unavailable. Please try again shortly.'));
  }

  if (!result || result.success !== true) return deny(403, GENERIC, 'rejected', { errorCodes: result?.['error-codes'] });

  // Extra binding checks. Cloudflare's dummy test keys return fixed values here, so they are skipped for those.
  if (!cfg.isTestKey) {
    if (result.action !== action) return deny(403, GENERIC, 'action_mismatch');
    if (cfg.allowedHostnames.length > 0 && !cfg.allowedHostnames.includes(result.hostname)) return deny(403, GENERIC, 'hostname_mismatch');
  }
  return next();
};
