# Readiness failure references

The existing readiness endpoint may return a 503 on probe error or timeout. It generates a fresh opaque UUID at that point, does not accept an inbound reference, and writes the same UUID to the response header and a fixed local log event alongside an allowlisted reason. The JSON body, no-store rule, 200 behavior, liveness and probe timeout are unchanged. No query, cookie, incoming header, account or probe error is copied to public output or the event. A logging exception does not block the response.

Local tests cover success, a failed and a timed-out probe, two distinct concurrent failure references, raw error omission and a broken sink. This does not add full request tracing, external log shipping, alerting or a hosted status page. This is an authored review, not an independent security audit.
