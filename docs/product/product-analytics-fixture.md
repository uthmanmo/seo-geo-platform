# X20 internal product analytics fixture

The first offline slice accepts only one of three candidate milestone names, with no identifiers, free-text values or event properties. Unlike ordinary funnel property validation, there is nowhere to attach a name, email, IP, URL or other user content. It is unmounted and does not log rejects or raw inputs. This is separate from customer GA4.

Do not trust an inbound event to prove the milestone. A later caller must tie each milestone to a verified server-side state change and decide how to prevent duplicate counts. Before any collection, confirm purposes, retention, dashboard access and disclosure. No DB, live event, external analytics vendor or customer output is included.
