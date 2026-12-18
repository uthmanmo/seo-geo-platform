# Security review: log redaction and health endpoints (T0.13 part 1)

Scope: `packages/core/src/log.ts`, `apps/web/lib/{health,logger}.ts`, `/api/healthz`, `/api/readyz`. Reviewer: the author, not independent.

## What it adds

- `createLogger`: one JSON line per event to a sink function. Fixed fields (level, time, msg) are written last, so a caller cannot overwrite them. Levels filter.
- Redaction runs on every field and the message before the line is written:
  - by key: any key whose lower-cased name contains password, secret, token, authorization, cookie, api key, credential, private key, session, otp, dsn, database url, email, phone, ip hash, cvv or card is replaced (`sessions_count` is allowed);
  - by value: Bearer tokens, URLs with a user and password, JWTs, GitHub, Stripe and Slack style tokens, email addresses and hex strings of 40 or more characters;
  - Errors keep name and redacted message only, never the stack. Cycles and depth over 6 are cut. Strings over 2000 characters are cut.
- `/api/healthz`: 200 `{"status":"ok"}`, no database call. `/api/readyz`: runs `select 1` on the shared pool with a 2 second limit; any failure or timeout is 503 `{"status":"unavailable"}`. The log receives only `probe_failed` or `probe_timeout`, never driver error details. The caller still sees the fixed body. Both are `no-store` and dynamic (checked in `next build`: both routes show as dynamic).

## Negative tests

- Redaction: nested, array and header cases; credential-shaped text in a message; hex hashes; Error without stack; cycles and deep objects; field names that try to overwrite level, time or msg.
- Health: DB rejects with a connection string in the error (fixed 503 body, log has `probe_failed` and no driver error); DB never answers (503 with local `probe_timeout`); a real pg pool pointed at a refused port gives 503 and the fixture password is absent from the log.
- Real server (`next build`, `next start` without a reachable database): `/api/healthz` 200, `/api/readyz` 503, security headers present on both.

## Known gaps

- Key-name redaction is a deny list: a secret under an innocent key name in free text is only caught if it looks like a known token shape. Callers should still not log request bodies.
- The logger is not yet used by the auth, tenancy or credits code (they log nothing today). Wiring request ids into it is part 2.
- No Sentry and no uptime monitor yet. Both need an external account or an outbound connection, so they wait for the user's decision (T0.13 part 2).
- `/api/readyz` is public and cheap; it has no rate limit. It reveals only up or down.

## WO-X10 worker queue error logging

The runtime worker still emits a local `queue error` event, but the listener does not send the error object, message, name or driver metadata to the logger. Synthetic tests assert that connection details are not logged and that a failing sink cannot take down the listener. Queue installation, retry policy, worker startup and external monitoring are unchanged.

## WO-X10 offline correlation fixture

A test-only readiness probe generates a fresh server-side UUID and adds it to the no-store response header. For failures, a fixed 503 and one local structured log share that ID. The fixture accepts no request, caller ID, header or ambient log fields, and never passes the probe error to the logger. Tests exercise a synthetic error that a credential-shape filter would not catch, plus distinct IDs and no failure log on success. The request ID and correlation behavior are not mounted on the actual health routes. The DB timeout policy is unchanged. Before mounting any correlation, verify proxy/header handling and route contracts; choose the monitor and alert owner separately. No tracking provider or alert is connected.
