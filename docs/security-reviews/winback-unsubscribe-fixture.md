# Win-back unsubscribe decision fixture

WO-X08, offline only. [RFC 8058](https://www.rfc-editor.org/rfc/rfc8058.html) sections 3.1 and 3.2 separate a confirmed HTTPS POST carrying the one-click field from a GET. This fixture takes already-decoded synthetic fields, requires exactly `List-Unsubscribe=One-Click` on POST, and never treats the field itself as consent or proof. A future transport must implement the encodings, size limits, HTTPS, proof validation and non-redirecting response separately. A manual GET confirmation flow is also separate.

A fictional proof and one current snapshot must bind to the same recipient and `trial-winback` stream. Missing or ambiguous trust yields no proposal. Already suppressed is a no-op. A proposed suppression carries the snapshot revision so later persistence can compare it atomically; this fixture neither writes nor defines token lifetime, key rotation, retry behavior or how a new opt-in should interact with links from older messages.

Tests cover the positive proposal, already suppressed, a GET, malformed or duplicate fields, missing or mismatched proof and stream, and untrustworthy snapshots. The module is not part of a route or provider. No customer data, credentials, token, new header, email or change of consent is produced. The existing template preview headers are not evidence of supported one-click transport or live mail.
