# Security test checklist

Legend: **A** automated, offline (no database, no internet) · **B** automated, needs your running API + seeded MongoDB (and internet for Turnstile's dummy-key verification) · **UI** manual in the browser · **C** manual with real Turnstile keys.

```bash
cd backend
npm run test:offline            # A: 29 tests: Turnstile middleware, detection rules, log sanitizer, emergency policy
npm run seed && npm run dev     # then, in another terminal (set DEMO_MODE_ENABLED=true first to include the demo test):
npm test                        # B: full API suite
```
Re-running `npm test` can hit the login rate limit (50 / 15 min) or the emergency cap (5 / day per doctor): restart the API and run `npm run seed`.

## 1. Authentication
| # | Check | Expected | Type |
|---|---|---|---|
| 1.1 | Login on each role's own portal | 200 + token | B |
| 1.2 | Wrong password | 401, audit `LOGIN_FAILED` | B |
| 1.3 | Correct password on the wrong portal | 403, no token, audit `ROLE_VIOLATION` | B |
| 1.4 | Missing / invalid `portal`; NoSQL-operator body | 400 | B |
| 1.5 | Logout | 200, audit `LOGOUT` | B |
| 1.6 | Expired JWT | 401 "Session expired" | B |
| 1.7 | Missing JWT on every protected route (even unknown ones) | 401 | B |
| 1.8 | Tampered, `alg:none`, forged role claim, foreign issuer/audience | 401 | B |
| 1.9 | Disabled account with a still-valid token | 401 immediately | B |
| 1.10 | Passwords stored as bcrypt hashes | `$2…$12$…` | B |

## 2. Cloudflare Turnstile
| # | Check | Expected | Type |
|---|---|---|---|
| 2.1 | Valid token: request continues; Cloudflare is called with secret, token and visitor IP | pass | A |
| 2.2 | Missing, empty, non-string, object token (`{"$ne":1}`) | 400, Cloudflare never called | A |
| 2.3 | Token longer than 2048 characters | 400, Cloudflare never called | A |
| 2.4 | Cloudflare rejects (invalid / expired / already used) | 403, reason audited | A |
| 2.5 | Token and secret never appear in the audit log | none | A |
| 2.6 | Cloudflare unreachable or returns 500 | **503** (fails closed) | A |
| 2.7 | Token minted for another form (`register` used on `login`), or no action reported | 403 | A |
| 2.8 | Hostname allow-list | mismatch → 403 | A |
| 2.9 | Dummy test keys skip action/hostname checks; disabled passes through | as stated | A |
| 2.10 | Startup guards: keys missing; dummy keys in production; off in production without the latch | refuses to start | A (script) |
| 2.11 | Repeated Turnstile failures from one IP | `BOT_CHALLENGE_FAILURES` alert | A |
| 2.12 | `GET /api/auth/config` is public and never contains the secret key | pass | B |
| 2.13 | Login and registration without a token | 400, `TURNSTILE_FAILED` audited, nothing created | B |
| 2.14 | Browser: login and registration pages show the widget; the button stays disabled until it passes | visible | UI |
| 2.15 | Browser: after a failed login the widget resets and must be passed again | resets | UI |
| 2.16 | Dummy secret `2x0000000000000000000000000000000AA`: every login/registration | 403 "Security check failed" | UI |
| 2.17 | Block `challenges.cloudflare.com` in the browser | "security check could not load" message, button disabled | UI |
| 2.18 | Real keys, hostname in the widget's list | login works | C |
| 2.19 | Real keys, page served from a hostname NOT in the widget's list | widget errors / 403 | C |
| 2.20 | Replaying a captured token on a second request | 403 (single use) | C |
| 2.21 | Security status card shows Bot Protection: ACTIVE (real keys) / DEGRADED (dummy) / INACTIVE (off) | matches | B + UI |

## 3. Authorization
| # | Check | Expected | Type |
|---|---|---|---|
| 3.1 | Student → own record | 200 | B |
| 3.2 | Student → another student (also lower-case ID, a new student's ID) | 403, no data | B |
| 3.3 | Doctor → assigned student | 200 | B |
| 3.4 | Doctor → unassigned student (read, note, prescription) | 403 | B |
| 3.5 | Doctor → unknown student | **403, identical to unassigned** | B |
| 3.6 | Student → admin / doctor API; doctor → admin / student API | 403 | B |
| 3.7 | Admin → admin functions | 200 / 201 | B |
| 3.8 | Admin → medical content; admin lists contain no blood group, allergies, appointment reasons | 403 / absent | B |
| 3.9 | Browser: student or doctor opens `/admin` | Access Denied page | UI |
| 3.10 | Browser: doctor opens an unassigned student's URL | Access Denied with "Request emergency access" | UI |
| 3.11 | API responses carry `Cache-Control: no-store` | present | B |

## 4. Monitoring
| # | Check | Expected | Type |
|---|---|---|---|
| 4.1 | Denied access is audited: user, role, attempted action, target, result, time, IP; no secrets | `VIEW_HEALTH_RECORD / STU002 / DENIED` | B |
| 4.2 | Login success and failure logged | `LOGIN_SUCCESS`, `LOGIN_FAILED` | B |
| 4.3 | 5 failed logins | `BRUTE_FORCE_LOGIN` alert; row "Suspicious" | A + B |
| 4.4 | Repeated denials; doctor probing 3 students | `REPEATED_ACCESS_DENIED`; `DOCTOR_RECORD_PROBING` (HIGH) | A + B |
| 4.5 | Bulk views, unauthenticated flood, credential stuffing, bot challenges, emergency frequency | alerts | A |
| 4.6 | One alert per rule and subject per cooldown; old events ignored | no duplicates | A |
| 4.7 | Security dashboard APIs are admin-only | 403 / 401 | B |
| 4.8 | Admin → Security dashboard shows stats, chart, alerts, failed logins, denied requests, access events, emergency grants | visible | UI |

## 5. Emergency access and demo
| # | Check | Expected | Type |
|---|---|---|---|
| 5.1 | Reason too short; own student; unknown student; non-doctor | 400 / 400 / 400 / 403 | B |
| 5.2 | Valid request; second request for the same student | 201 ACTIVE; 400 | B |
| 5.3 | View with grant is read-only; normal routes, notes, prescriptions, other students stay 403 | as stated | B |
| 5.4 | Audit has GRANTED / USED / DENIED, without the reason text; admin sees the reason and revokes; access stops | yes | B |
| 5.5 | Expiry, daily and concurrent caps, reason rules | enforced | A |
| 5.6 | Demo mode is off unless `DEMO_MODE_ENABLED=true`, admin-only; all 7 scenarios match | 7 / 7 | B + UI |

## Results (fill in after running)

| Suite | Result | Notes |
|---|---|---|
| `npm run test:offline` (A) | **29 / 29 passed** | Run while building this version. |
| Startup guard script (2.10) | **7 / 7 behaved as designed** | Run while building this version. |
| `npm test` (B) | **Not yet run** | Needs MongoDB, which was not available while building. |
| Browser checks (UI) and real-key checks (C) | **Not yet run** | The frontend was not built or run while developing. |
