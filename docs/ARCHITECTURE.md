# Architecture

```
 Browser (React)
   │  login / register page  ──► Cloudflare Turnstile widget ──► one-time token
   ▼
 Express API (one origin: serves the React build and /api)
   │
   ├─ helmet (security headers, CSP allows only the Turnstile host)   CORS allow-list   JSON body limit 10 KB
   ├─ rate limits  (API 300/min · login 50/15 min · register 30/h · emergency requests)
   ├─ Turnstile verification   login + register only   ── siteverify ──► Cloudflare      (fails closed)
   ├─ denyByDefault            every /api route needs a session except 4 public routes
   ├─ authenticateJWT          verify token, reload user from DB, active?, role claim == DB role
   ├─ requireRole / requireAdmin
   ├─ authorizeStudentAccess / authorizeDoctorAccess / emergency-grant check
   ├─ controllers ──► MongoDB Atlas
   └─ auditService ──► auditLogs ──► securityMonitor (rules) ──► SECURITY_ALERT ──► admin Security dashboard
```

Public routes: `POST /auth/login`, `POST /auth/register`, `GET /auth/config`, `GET /health`. Everything else, including unknown routes, answers 401 without a session.

## Who does what

| Function | Performed by | Where |
|---|---|---|
| Bot / abuse protection on login and registration | **Cloudflare Turnstile** (challenge) + **Express** (verification) | `components/TurnstileWidget.jsx`, `middleware/turnstile.js` |
| Rate limiting | Express | `app.js` |
| Password check | Express + bcrypt (cost 12) | `authController` |
| Session | Express + JWT (HS256, issuer/audience pinned, 1 h default) | `tokenService`, `middleware/auth.js` |
| Separate login per role | Express (`portal` check) + React | `authController.login`, `pages/Login.jsx` |
| Deny by default | Express | `denyByDefault`, `routes/index.js` |
| Role-based access | Express | `requireRole`, `requireAdmin` |
| Resource-level access (own record, assigned student, emergency grant) | Express | `authorizeStudentAccess`, `authorizeDoctorAccess`, `emergencyController` |
| Audit log | Express → MongoDB | `auditService`, `AuditLog` |
| Suspicious-activity rules | Express | `securityMonitor` |
| Database access control | MongoDB Atlas | credentials + IP allow-list |
| Screens and redirects (UX only, not security) | React | `ProtectedRoute`, `AccessDenied` |

## Request flows

**Login.** `GET /auth/config` → widget → token → `POST /auth/login {portal, email, password, turnstileToken}` → rate limit → Turnstile verified → bcrypt → active? → role equals portal? → JWT. Any failure stops there; Turnstile and password failures are audited (`TURNSTILE_FAILED`, `LOGIN_FAILED`).

**Student → own record (STU001 → STU001).** JWT ✅ → `requireRole('student')` ✅ → `authorizeStudentAccess` (`STU001` = own ID) ✅ → 200, audit `VIEW_HEALTH_RECORD / STU001 / SUCCESS`.

**Student → another student (STU001 → STU002).** … → `authorizeStudentAccess` ⛔ 403, audit `VIEW_HEALTH_RECORD / STU002 / DENIED`. Five in ten minutes raise `REPEATED_ACCESS_DENIED`.

**Doctor → assigned student:** 200. **Doctor → unassigned or unknown student:** the same 403 (IDs cannot be enumerated). Three different denied IDs in ten minutes raise `DOCTOR_RECORD_PROBING`.

**Doctor → emergency access (unassigned student).** Request with a reason → checks (role, feature on, student exists and is not theirs, no active grant, ≤ 2 active, ≤ 5 per day) → read-only grant for 30 min → every view audited → expiry or admin revoke ⛔. It never unlocks notes, prescriptions or normal routes, and covers exactly one student.

**Student or doctor → admin area:** `requireAdmin` ⛔ 403 `ROLE_VIOLATION`; the React route shows Access Denied. Admin routes return counts and identifiers, never medical content.

**No / invalid / expired token:** 401 `UNAUTHORIZED_API_REQUEST`.

## Audit and monitoring

```
 any decision point ──► logAudit() ──► auditLogs (append-only, sanitized) ──► securityMonitor.evaluate() ──► rule fires? ──► SECURITY_ALERT
```

Entry fields: `userId`, `userCode` (STU001/DOC001), `userEmail`, `role`, `action`, `resource`, `targetId`, `result` (SUCCESS / FAILURE / DENIED / ALERT), `severity`, `ip`, `userAgent`, `createdAt`, small sanitized `details`.
Never stored: passwords, tokens (including Turnstile tokens), JWT or Turnstile secrets, medical content, emergency-access reason text.

| Rule | Fires when (defaults) | Severity |
|---|---|---|
| `BRUTE_FORCE_LOGIN` | ≥ 5 failed logins for one e-mail in 10 min | HIGH (CRITICAL at ≥ 10) |
| `CREDENTIAL_STUFFING` | failed logins for ≥ 5 e-mails from one IP in 10 min | HIGH |
| `BOT_CHALLENGE_FAILURES` | ≥ 10 failed Turnstile checks from one IP in 10 min | MEDIUM |
| `REPEATED_ACCESS_DENIED` | ≥ 5 denied requests by one user in 10 min | HIGH |
| `DOCTOR_RECORD_PROBING` | a doctor denied on ≥ 3 different students in 10 min | HIGH |
| `BULK_RECORD_ACCESS` | ≥ 20 record views by one user in 5 min | MEDIUM |
| `UNAUTHENTICATED_FLOOD` | ≥ 10 unauthenticated requests from one IP in 5 min | MEDIUM |
| `EMERGENCY_ACCESS_FREQUENT` | ≥ 3 emergency grants by one doctor in 24 h | MEDIUM |

Thresholds are environment variables. The same rule and subject alerts at most once per cooldown (10 min).
