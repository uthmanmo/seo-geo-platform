# Ownership Check site binding

The existing server action resolves actor and workspace from server context, and passes the selected site together with the challenge ID. The service requires a pending challenge for that exact site in the current workspace. It also refuses an archived site before running a proof lookup. The same generic response covers a missing or out-of-scope selection; it does not reveal another site's details.

This does not alter the proof verifier, transport, role policy, rate limiter, expiry or database write guard. Tests call the actual server action and service with mocked proof and database boundaries. Selected-site and archived refusals do not call the proof transport or write an outcome. The synthetic file and tag paths still record matching and nonmatching results as before. No external site, provider, credential, data, new permission or release is involved. This is an authored review, not an independent security audit.
