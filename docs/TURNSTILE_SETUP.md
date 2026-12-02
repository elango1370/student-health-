# Cloudflare Turnstile setup

Turnstile is Cloudflare's CAPTCHA alternative. In this project it protects the two public, abuse-prone forms: **login** (all three portals)
and **student registration**. It does not replace passwords, sessions or role checks. It stops scripts and bots from hammering those forms.

Turnstile works on any website. You do **not** need to move your domain or DNS to Cloudflare, and nothing about this app is proxied by Cloudflare.
The widget runs in the visitor's browser and the *server* confirms each result with Cloudflare.

```
Browser                         Your server (Express)                    Cloudflare
  │ 1. GET /api/auth/config  ─────────►  { enabled, siteKey }                │
  │ 2. widget loads, visitor passes ────────────────────────────────────────►│
  │◄──────────────────────────────────── one-time token ─────────────────────│
  │ 3. POST /api/auth/login { …, turnstileToken } ─►                          │
  │                                       4. POST siteverify {secret, token, ip} ─►
  │                                       ◄─ { success, action, hostname, … } ─
  │                                       5. success? continue to password check
  │◄──── 400 / 403 / 503 otherwise                                            │
```

## A. Local development (no Cloudflare account needed)

`backend/.env.example` already contains Cloudflare's **dummy test keys**:

```
TURNSTILE_ENABLED=true
TURNSTILE_SITE_KEY=1x00000000000000000000AA
TURNSTILE_SECRET_KEY=1x0000000000000000000000000000000AA
```

With these the widget appears on the login and registration pages and every challenge passes. Your server needs **internet access**, because it
still calls Cloudflare's verification endpoint. The dummy keys are refused when `NODE_ENV=production`.

Want to see a failure? Cloudflare's test keys can also force one:

| Setting | Effect |
|---|---|
| `TURNSTILE_SECRET_KEY=2x0000000000000000000000000000000AA` (restart the API) | every verification is rejected, so every login/registration gets **403 "Security check failed"** |
| `TURNSTILE_SITE_KEY=2x00000000000000000000AB` | the widget itself always blocks the visitor |

To switch the check off completely while developing: `TURNSTILE_ENABLED=false`.

## B. Real keys (production)

1. Sign in at <https://dash.cloudflare.com> (create a free account if needed; enable 2FA on it).
2. In the sidebar open **Turnstile** and choose **Add widget** (older dashboards: *Add site*).
3. **Widget name:** e.g. `Student Health Records`.
4. **Hostname management:** add the hostname(s) where the login page is served, e.g. `health.example.com`. Add `localhost` too if you want the real keys to work on your own machine.
5. **Widget mode:** *Managed* is the recommended default (Cloudflare decides whether to show an interaction). Leave pre-clearance off.
6. Create it, then copy the **Site Key** (public) and **Secret Key** (private).
7. Put them in `backend/.env`:

```
NODE_ENV=production
TURNSTILE_ENABLED=true
TURNSTILE_SITE_KEY=<site key>
TURNSTILE_SECRET_KEY=<secret key>
TURNSTILE_ALLOWED_HOSTNAMES=health.example.com
```

8. Restart the API. The start-up log should say `Bot protection (Cloudflare Turnstile): ON`, and the admin **Security dashboard → Security status** card should show
   *Bot Protection (Turnstile)* as **ACTIVE** (it shows **DEGRADED** while dummy keys are in use, and **INACTIVE** if the check is off).

Cloudflare's dashboard labels change from time to time; look for the equivalent if a name differs. The secret key is shown in the dashboard and can be rotated there.
Treat it like a password: it lives only in `backend/.env`, never in the frontend, never in git.

## What the server checks

| Check | Result if it fails |
|---|---|
| Token present, a string, ≤ 2048 characters | **400** "Please complete the security check" / generic message |
| Cloudflare's `siteverify` says `success: true` (token genuine, unexpired (5 min), not used before) | **403** "Security check failed" |
| The token was minted for the same form (`action` = `login` or `register`) | **403** (real keys only) |
| Hostname reported by Cloudflare is in `TURNSTILE_ALLOWED_HOSTNAMES` (if set) | **403** (real keys only) |
| Cloudflare reachable within 5 seconds | otherwise **503**: the request is refused, never waved through (fails closed) |

* The check runs **before** the password check, so a failed challenge costs no database or bcrypt work.
* Tokens are single-use, so the widget is reset after every failed attempt.
* Failures are audited as `TURNSTILE_FAILED` (reason and Cloudflare error codes only; the token and secret are never logged).
  Ten failures from one IP in ten minutes raise a `BOT_CHALLENGE_FAILURES` alert on the Security dashboard.
* The browser learns the site key from `GET /api/auth/config`. There is no key in the frontend build, so it can never drift from the server's.
* The Express security headers allow exactly what the widget needs: its script, its iframe and its verification calls on `https://challenges.cloudflare.com`.

## Troubleshooting

| Symptom | Likely cause |
|---|---|
| Server exits: *Turnstile is enabled but … keys are missing* | Add the `TURNSTILE_*` lines from `.env.example`, or set `TURNSTILE_ENABLED=false`. |
| Server exits in production about dummy keys / Turnstile | Use a real widget's keys; or knowingly set `ALLOW_NO_TURNSTILE=true` with `TURNSTILE_ENABLED=false`. |
| Widget never appears, "security check could not load" | Content blocker or firewall blocking `challenges.cloudflare.com`; or a custom CSP removed it. |
| Every login says 503 "temporarily unavailable" | The server cannot reach `challenges.cloudflare.com` (no internet / firewall). |
| 403 right after a correct widget pass, real keys | Hostname not in the widget's hostname list or `TURNSTILE_ALLOWED_HOSTNAMES`; or wrong secret key. |
| 403 on a second attempt | Tokens are single use. The page resets the widget; wait for the new check to pass. |
