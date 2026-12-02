# Student Health Record System (with Cloudflare Turnstile)

A student health-record platform with a separate login portal for **students, doctors and administrators**, strict backend authorization,
audit logging with rule-based alerts, bounded emergency access, and **Cloudflare Turnstile** bot protection on login and registration.

| Layer | Technology |
|---|---|
| Frontend | React 18 + Vite, Tailwind CSS 3, React Router, Axios |
| Backend | Node.js + Express 4 (JavaScript) |
| Database | MongoDB Atlas via Mongoose |
| Authentication | bcrypt password hashes + signed JWT sessions |
| Bot protection | **Cloudflare Turnstile** (widget in the browser, verification on the server) |

Documents: [`docs/TURNSTILE_SETUP.md`](docs/TURNSTILE_SETUP.md) · [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) · [`docs/SECURITY_TESTS.md`](docs/SECURITY_TESTS.md) · [`docs/DEMO_SCRIPT.md`](docs/DEMO_SCRIPT.md)

## What changed in this version

**Added:** Cloudflare Turnstile on login (all three portals) and registration. The server verifies every token with Cloudflare, fails closed, binds tokens to the form,
audits failures, and raises an alert on repeated failures. The browser learns the site key from the API, so no key is baked into the frontend.

**Removed:** the Cloudflare Zero Trust / Cloudflare Access integration: Access token validation, Cloudflare-identity binding, the tunnel/Access setup guide and `cloudflared` example,
the "Zero Trust Protected" banner, the Zero Trust Security Center page and status card, the Cloudflare identity and Ray ID audit fields, and the Zero Trust branding.
The app is no longer gated by Cloudflare Access, so it is reachable directly: serve it over HTTPS (see Production).

**Kept** (these are ordinary application security, not Cloudflare features): per-role portals, JWT, deny-by-default API, role and resource authorization, audit log, rule-based alerts,
the admin Security dashboard (its status card is now a plain "Security status" card), emergency access and demo mode.
The Zero Trust wording is gone from them. If you also want these removed, say so.

**Migrating an existing `.env`:** keep `MONGODB_URI` and `JWT_SECRET`. Delete the `CF_ACCESS_*` and `ALLOW_NO_CF_ACCESS` lines. Add the `TURNSTILE_*` lines from `backend/.env.example`
(dummy test keys for development). The server tells you exactly what is missing if you forget.

## How Turnstile is integrated

```
Login/Register page ─ GET /api/auth/config ─► { enabled, siteKey }
        │ widget (challenges.cloudflare.com) ─► one-time token
        ▼
POST /api/auth/login | /register   { …, turnstileToken }
        │ rate limit → Turnstile verification → (login: password, portal, JWT)
        ▼
Server ─► POST https://challenges.cloudflare.com/turnstile/v0/siteverify { secret, response, remoteip }
```

* **The server always verifies.** A token is just a string until Cloudflare confirms it is genuine, unexpired and unused. The secret key never leaves the server.
* **Before the password check**, so a failed challenge costs no database or bcrypt work.
* **Fails closed:** Cloudflare unreachable or slow (5 s) means 503, never "let it through". Bad or missing token: 400/403.
* **Action binding:** a token minted for `register` cannot be replayed on `login`. Optional hostname allow-list (`TURNSTILE_ALLOWED_HOSTNAMES`). Both apply to real keys.
* **Audited:** `TURNSTILE_FAILED` (reason and Cloudflare error codes; never the token or secret). Ten failures from one IP in ten minutes raise `BOT_CHALLENGE_FAILURES`.
* **Production guards:** production refuses to start with Turnstile off (unless `ALLOW_NO_TURNSTILE=true`) or with Cloudflare's dummy keys.
* **Honest status:** the admin Security status card shows Bot Protection as ACTIVE (real keys), DEGRADED (dummy keys: every challenge passes) or INACTIVE (off).

Setup, real-key creation, testing failures and troubleshooting: [`docs/TURNSTILE_SETUP.md`](docs/TURNSTILE_SETUP.md).

## Security layers

| Layer | What it does |
|---|---|
| Turnstile | Stops scripted abuse of login and registration |
| Rate limits | API 300/min, login 50 / 15 min, registration 30 / h, emergency requests capped |
| bcrypt + JWT | Hashed passwords (cost 12); sessions signed with a pinned algorithm, issuer and audience; user reloaded from the database on every request (disabled accounts stop at once) |
| Per-role portals | `/login/student`, `/login/doctor`, `/login/admin`; a correct password on the wrong portal is refused |
| Deny by default | Every `/api` route needs a session except `POST /auth/login`, `POST /auth/register`, `GET /auth/config`, `GET /health`; unknown routes answer 401 |
| Role authorization | `requireRole`, `requireAdmin`; the role comes from the database, never the request |
| Resource authorization | Students: own record only. Doctors: assigned students only. Unknown and unassigned students get the same 403 (no ID enumeration) |
| Least privilege | Admins see counts and identifiers, never medical fields, prescriptions or appointment reasons |
| Audit log | Append-only, sanitized; user, role, action, target, result, IP, time. No passwords, tokens or medical content |
| Monitoring | Rule-based alerts: brute force, credential stuffing, repeated denials, doctor probing, bulk access, bot-challenge failures, unauthenticated floods, frequent emergency access |
| Emergency access | A doctor can request read-only access to one unassigned student for 30 minutes, with a reason; capped per day; audited; admins review and revoke |

Roles: **Student** (own profile, record, prescriptions, vaccinations, appointments), **Doctor** (assigned students; notes, history, vaccinations, prescriptions, appointments), **Admin** (users, doctors, assignments, statistics, Security dashboard, audit log, emergency-access review; no medical content).

## Quick start (local)

```bash
# install
cd backend  && npm install
cd ../frontend && npm install

# environment
cp backend/.env.example  backend/.env      # set MONGODB_URI and JWT_SECRET; the Turnstile dummy keys are already filled in
cp frontend/.env.example frontend/.env     # VITE_API_URL=/api (Vite proxies /api to :5000)

# data and run
cd backend  && npm run seed && npm run dev   # terminal 1: http://localhost:5000
cd frontend && npm run dev                   # terminal 2: http://localhost:5173
```

MongoDB Atlas: free M0 cluster → database user → allow your IP → `mongodb+srv://USER:PASS@cluster.mongodb.net/student_health?retryWrites=true&w=majority`
(include the database name before the `?`). `JWT_SECRET`: `node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"`.
The dummy Turnstile keys need the server to have internet access (it still calls Cloudflare). No internet or no widget wanted: `TURNSTILE_ENABLED=false`.

Seed logins (development only; use the matching portal):

| Portal | Email | Password | ID |
|---|---|---|---|
| Admin | `admin@school.test` | `Admin@12345` | |
| Doctor | `doctor@school.test` | `Doctor@12345` | DOC001 (assigned STU001) |
| Doctor | `doctor2@school.test` | `Doctor@12345` | DOC002 (assigned STU002) |
| Student | `student@school.test` | `Student@12345` | STU001 |
| Student | `student2@school.test` | `Student@12345` | STU002 |

For a presentation set `DEMO_MODE_ENABLED=true`, run `npm run seed`, restart, and use **Admin → Demo Mode** ([`docs/DEMO_SCRIPT.md`](docs/DEMO_SCRIPT.md)).

## Environment variables

| Variable | Purpose | Default / example |
|---|---|---|
| `PORT`, `NODE_ENV` | server | `5000`, `development` |
| `MONGODB_URI` | **required** Atlas connection string | |
| `JWT_SECRET` | **required**, 32+ characters | |
| `JWT_EXPIRES_IN` | session lifetime | `1h` |
| `CORS_ORIGIN` | only for a frontend on a different origin | `http://localhost:5173` |
| `TURNSTILE_ENABLED` | bot check on login/registration | `true` |
| `TURNSTILE_SITE_KEY` | public key, served to the browser by `/api/auth/config` | dummy `1x00000000000000000000AA` |
| `TURNSTILE_SECRET_KEY` | **private** key, used only to call Cloudflare | dummy `1x0000000000000000000000000000000AA` |
| `TURNSTILE_ALLOWED_HOSTNAMES` | optional hostname allow-list (real keys) | |
| `ALLOW_NO_TURNSTILE` | let production run with Turnstile off | `false` |
| `TRUST_PROXY` | proxy hops for the client IP (1 behind one reverse proxy) | empty |
| `SERVE_FRONTEND` | Express serves `frontend/dist` | `true` in production |
| `SECURITY_MONITORING_ENABLED`, `MONITOR_*`, `ALERT_COOLDOWN_MINUTES` | detection rules | see `.env.example` |
| `EMERGENCY_ACCESS_ENABLED`, `EMERGENCY_*` | break-glass limits | on, 30 min, 2 active, 5 per day |
| `DEMO_MODE_ENABLED` | admin demonstration mode | `false` |
| `AUDIT_RETENTION_DAYS` | audit TTL (0 keeps everything) | `0` |
| `SEED_*_EMAIL`, `SEED_*_PASSWORD` | override seed accounts | optional |
| frontend `VITE_API_URL` | API base URL | `/api` |

## Production

1. Create a Turnstile widget with your real hostname and put its keys in `backend/.env` ([`docs/TURNSTILE_SETUP.md`](docs/TURNSTILE_SETUP.md)). Set `TURNSTILE_ALLOWED_HOSTNAMES`.
2. Build the frontend: `cd frontend && echo VITE_API_URL=/api > .env && npm ci && npm run build`.
3. `backend/.env`: `NODE_ENV=production`, `MONGODB_URI`, a fresh `JWT_SECRET`, `JWT_EXPIRES_IN=1h`, real Turnstile keys, `DEMO_MODE_ENABLED=false`, `TRUST_PROXY=1` if behind a reverse proxy.
4. `cd backend && npm ci --omit=dev && node src/server.js` (use pm2 or systemd).
5. **Serve over HTTPS.** Put a reverse proxy or hosting platform with TLS in front of the Node process. Without Cloudflare Access there is nothing else restricting who can reach the server.
6. Atlas: remove `0.0.0.0/0` and allow only the server's outbound IP.
7. Create real accounts (admin via a one-off seed with strong `SEED_*_PASSWORD` values, doctors from the admin portal). Never use the demo passwords.

## Testing

```bash
cd backend
npm run test:offline     # 29 tests: Turnstile middleware, detection rules, sanitizer, emergency policy. No DB or internet.
npm test                 # API suite against a running, seeded server
```
Full checklist with expected results: [`docs/SECURITY_TESTS.md`](docs/SECURITY_TESTS.md).

**Status when this was written:** the 29 offline tests pass and the startup guards were checked. The database-backed API suite, the browser checks and tests with real Turnstile keys
have **not been run** (they need your MongoDB, a built frontend and a Cloudflare account). Treat this as "implemented and unit-tested", not "verified end to end", until you have.

## Limitations

* Turnstile reduces automated abuse. It is not authentication and does not stop a determined human, so it complements passwords and rate limits rather than replacing them.
* With the dummy keys every challenge passes (the status card says DEGRADED). Use real keys in production; the server refuses dummy keys there.
* Turnstile needs the browser to reach `challenges.cloudflare.com` and the server to reach Cloudflare's verification endpoint. If the server cannot, logins fail closed (503).
* Removing Cloudflare Access means the app has no identity gate in front of it. Run it behind HTTPS and keep the other layers on.
* The JWT is stored in `localStorage` (readable by XSS; mitigated by a strict CSP and a 1 h lifetime). JWTs are stateless: logout discards the token client-side and it stays valid until expiry, though disabling an account is immediate.
* Detection is simple counters: it can miss slow attacks and can false-positive on shared IPs. Alerts appear in the dashboard only.
* The audit log is append-only by API design; someone with direct database access could still alter it. Emergency-access reasons are visible to admins.
* Demo mode replays scenarios through a private copy of the API as seeded demo accounts. Keep it off in production.
* No app-level MFA, account lockout or field-level encryption.

## Project structure

```
README.md
docs/        TURNSTILE_SETUP.md  ARCHITECTURE.md  SECURITY_TESTS.md  DEMO_SCRIPT.md
backend/
  .env.example  package.json
  src/
    server.js  app.js
    config/        env.js  db.js
    middleware/    auth.js  turnstile.js  errorHandler.js
    models/        User  Student  Doctor  HealthRecord  Prescription  Appointment  AuditLog  EmergencyAccess  Counter
    controllers/   auth  student  doctor  admin  adminSecurity  emergency  appointment  prescription  security  demo
    routes/        index.js  auth  student  doctor  admin  appointment  prescription  security
    services/      auditService  securityMonitor  accessService  tokenService  healthRecordService  emergencyPolicy  demoHarness
    utils/         ApiError  asyncHandler  constants  validate  sanitize  seed.js
  tests/           turnstile.test.js  monitoring.test.js  security.test.js
frontend/
  .env.example  package.json  vite.config.js  tailwind.config.js  postcss.config.js  index.html
  src/
    main.jsx  App.jsx  index.css
    context/       AuthContext  ToastContext
    hooks/         useFetch  useAuthConfig
    services/      api  endpoints
    components/    ui  ProtectedRoute  AccessDenied  TurnstileWidget  SecurityStatusCard  HealthRecordView  charts
    layouts/       DashboardLayout
    pages/         Landing  LoginChooser  Login  Register  NotFound
    pages/student/ StudentDashboard  MyProfile  MyHealthRecord  Vaccinations
    pages/doctor/  DoctorDashboard  AssignedStudents  StudentHealthRecord  AddMedicalRecord  EmergencyAccess  EmergencyRecord
    pages/admin/   AdminDashboard  SecurityDashboard  AuditLogs  DemoMode  UserManagement  StudentManagement  DoctorManagement  Assignments  SystemOverview
    pages/shared/  AppointmentsPage  PrescriptionsPage
```
