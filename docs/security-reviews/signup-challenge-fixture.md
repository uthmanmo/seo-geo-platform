# X03 signup challenge: offline evidence fixture

This unmounted decision helper checks the success signal, exact hostname and signup action of synthetic challenge evidence. It leaves an existing closed-signup decision closed. Mismatch, absence and refusal all produce a generic retry outcome. Tests exercise a different hostname and action, missing setup, a failed response, and a valid response while signup is closed.

This code does not verify a token or claim a valid real challenge. Before wiring a live adapter, verify the current provider contract, approve its account and allowed domains, validate responses only on the server, and test replay, required verification, outage and timeout handling with the approved settings. Never trust client-declared success or use this fixture as authentication. No credentials, provider calls, account creation, or flag changes.
