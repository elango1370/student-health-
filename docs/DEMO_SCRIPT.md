# Presentation flow (about 8 minutes)

**Before you start:** `DEMO_MODE_ENABLED=true` in `backend/.env`, `npm run seed`, start backend and frontend. Keep an admin window and a private window.
Seed logins are in the README. The dummy Turnstile keys are fine for a demo (the Security status card will say so, honestly).

| Min | Show | Say |
|---|---|---|
| 0-1 | Landing page → **Log in** | "Health records are sensitive. The first line of defence is on the login page itself." |
| 1-2 | `/login`: three portals. Open the student portal and point at the **Turnstile widget**; note the button is disabled until it passes | "Cloudflare Turnstile tells humans from scripts without a puzzle. The server verifies every token with Cloudflare, so a made-up token is worthless." |
| 2-3 | Log in as a student; try the same account at the **admin** portal | "Each role has its own login. A correct password on the wrong portal is refused." |
| 3-4 | *(optional)* Set `TURNSTILE_SECRET_KEY=2x0000000000000000000000000000000AA`, restart, try to log in | "Cloudflare's test key forces failure: 403, and the failure is logged." Restore the key afterwards. |
| 4-5 | Admin → **Demo Mode** → **Run all scenarios** | Walk through 1-7: own record ALLOWED; another student's DENIED; doctor assigned ALLOWED, unassigned DENIED; student at the admin API DENIED; no token DENIED; repeated attempts → **ALERT**. Show the "stopped by" layer and the audit record each time. |
| 5-7 | Admin → **Security dashboard** | Stats, chart, the **SECURITY ALERT**, denied requests (STU001 → STU002 → DENIED), failed logins, and the **Security status** card (Bot Protection, Authentication, Roles, Resources, Audit, Monitoring). "Detection is plain rules, no machine learning." |
| 7-8 | Doctor → unassigned student → Access Denied → **Request emergency access** → open the record; back in admin: reason → **Revoke** | "Read-only, one student, 30 minutes, reason required, limited per day, fully audited." |

**If asked "does Turnstile secure the whole app?"** No. It stops automated abuse of the login and registration forms. Passwords, sessions, role checks and record-level checks still do the real access control.

**Reset between rehearsals:** `npm run seed` (wipes data, including audit logs and emergency grants).
