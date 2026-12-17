# RCA — barberia-staff: "un cliente non l'ha ricevuta" (client did not receive the login/access email)

Deployment: barberia-staff (https://barberia-staff.emergent.host)
Active run: 1fe3f491-cebd-476f-b53f-1d4c0f5ad855 (initial, success). App is LIVE and healthy (GET /health = 200).

## Summary
No app, env, key, domain, or config fault was found that would prevent the login/verification email.
The verification/"access" email is sent by the **Emergent-managed Clerk** service (NOT the app's own
Resend/Emergent email path in backend/emailer.py — that path serves appointment reminders only).
The Clerk production instance is active and accepting verification-send requests. A separate, real
problem was found: the appointment-reminder cron is not firing in production.

## What was checked (all 5 requested items)

### 1. Clerk production instance — ACTIVE, no errors
- CLERK_PUBLISHABLE_KEY in prod is NOT the preview pk_test key (list_secrets matches_expected=false vs
  the preview `.env` pk_test...), i.e. a real production key is in place.
- clerk_auth.py serves the `/api/__clerk` relay only when the key is `pk_live_` (_is_production()). Logs
  show the proxy returning 200 for client/environment/sessions/sign_ups → prod Clerk instance is LIVE.
- `GET /api/clerk/config` = 200; no 401 / invalid-publishable-key / wrong-domain errors in 24h of logs.
- Allowed origin/domain: the relay sets Clerk-Proxy-Url = https://<x-forwarded-host>/api/__clerk, i.e.
  the app's own public host barberia-staff.emergent.host — correct, no domain mismatch observed.
- Verification email trigger: `POST .../sign_ups/.../prepare_verification` returns **200** (Clerk accepted
  the send). ONE occurrence returned **429 Too Many Requests** — a client who requested the code repeatedly
  was rate-limited by Clerk; that resend sent no email.
- Actual mailbox delivery (inbox vs spam, Clerk sending-domain reputation) happens on Clerk's side and is
  NOT observable from the deployment.

### 2. Emergent managed email env vars — present, but NOT the login-email path
- EMERGENT_EMAIL_KEY present & non-empty; SHOP_EMAIL and ADMIN_EMAIL present (lofficinadelbarbiere@gmail.com).
- emailer.py send_email posts to INTEGRATION_PROXY_URL/api/v1/email/send with X-Email-Key. This path is
  invoked ONLY by run_reminders() (appointment reminders) via the cron — it does NOT send login/verification
  emails.
- No send_email success/failure log lines in the last 24h — because the reminder path is never reached (see #4).
  So the app-side email path is UNEXERCISED in prod: no evidence of auth error / rejected sender / unverified
  domain, and no evidence of success either.

### 3. APP_URL / email link base — CORRECT
- Prod APP_URL matches https://barberia-staff.emergent.host (list_secrets matches_expected=true). Not localhost,
  not the preview host. (The preview backend/.env still shows the old preview URL, but the prod secret is correct.)
- Reminder email links (_reminder_html) actually use the request's x-forwarded-host, which resolves to the public
  domain — correct.

### 4. Cron reminders webhook — NOT FIRING (real issue)
- Zero `POST /api/cron/reminders` requests in the last 24h / ~6h of pod uptime. A `*/5 * * * *` schedule
  (.emergent/crons.yml) should produce ~70+ calls in that window.
- The endpoint itself is correct and healthy: routers/notify.py cron_reminders requires `Authorization: Bearer
  WEBHOOK_CRON_SECRET` (401 on mismatch), dedupes by X-Webhook-Id, acks 202/"accepted", backgrounds run_reminders.
  WEBHOOK_CRON_SECRET is present & non-empty.
- Because the cron never hits the backend, run_reminders never runs → appointment-reminder emails are not going
  out at all. This is a platform cron-delivery/registration issue, not app code.

### 5. EMERGENT_PUSH_KEY — set, NOT placeholder
- Prod value does NOT equal the literal "placeholder" from the preview .env (list_secrets matches_expected=false).
  A real production value is present.

## Root cause (for the reported symptom)
The missing login/verification email is NOT caused by any app/env/key/domain defect — all are correct and Clerk
is live and accepting sends. For a single client, the most likely causes are: (a) Clerk rate-limiting repeated
resend attempts (a 429 was observed), (b) the message landing in the recipient's spam/junk or being filtered by
their mail provider, or (c) Clerk's default sending-domain deliverability. These are outside the deployment and
cannot be confirmed from here.

Separately confirmed: the appointment-reminder cron is not firing in production, so reminder emails are not being
sent (distinct from the reported login-email issue).

## Fixes
1. [User] Verify the specific recipient: confirm the exact email address used, have the client check spam/junk, and
   request a fresh code WITHOUT repeatedly pressing resend (repeated attempts hit Clerk's rate limit → 429, no email).
2. [Platform] Investigate/restore cron delivery: no POST /api/cron/reminders is reaching the backend despite the
   */5 schedule in .emergent/crons.yml — appointment reminders are silently not sending.
3. [Platform/Clerk] For recurring non-delivery, review Clerk email delivery logs for the affected address and
   consider configuring a verified custom sending domain on the Emergent-managed Clerk instance to improve inbox
   deliverability.

## Nothing to change in the app source
No source/manifest fix applies. The login email is Clerk-managed; the app env, keys, APP_URL, and cron endpoint
are all correct.
