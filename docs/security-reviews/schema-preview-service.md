# Workspace Schema preview service

The unmounted service has no routes or callers and returns disabled unless a test explicitly enables it. The server validates the session and verified email, then reads the requested site under `withMember` using its existing role and RLS checks. The verified non-archived site's stored domain is the only URL boundary. Caller-provided facts still need explicit visible-content confirmation and preset validation. Audit duplicate evidence is unavailable, not a claim that no duplicate exists.

The scoped test uses a real isolated database under the non-superuser app role and a synthetic session verifier. No page crawl, Google validator, draft storage, navigation, application flag, release or production change. Next is an isolated form/preview UI with native-copy and visual review, not customer activation.
