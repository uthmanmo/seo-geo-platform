# Site ownership recheck: offline policy review

The December 10 owner decision calls for a check every 90 days and when a proof-loss signal arrives. This slice classifies an observation using an injected clock. It makes no network or database calls and cannot change a site's status. It does not alter the manual challenge verifier.

Negative tests cover a signal without a lookup, other sites' results at the same timestamp, stale verification snapshots, invalid clock or verification dates, inactive sites and inconclusive verifier outcomes. Only a result for the exact verification snapshot can classify proof as absent or mismatched. A challenge expiry or temporary lookup error is not evidence of loss.

Before wiring any caller, bind a recheck to the tenant and the exact accepted proof without exposing its token. The fresh lookup needs to check the original proof independently of the original challenge submission deadline. Define how to handle repeated lookup failures, coordinate concurrent reverification and verify any downgrade atomically against the current stored revision. No scheduler, external lookup, state change or deletion is introduced here.

The accepted-proof fixture now shares the proof comparison with manual challenges, but does not use a challenge submission deadline that has already served its purpose. Only a trusted future caller may decide which proof was accepted; this adapter does not establish prior acceptance. Tests prove expired manual inputs never invoke lookup, and missing, mismatched and unavailable evidence remain distinct. No production call site or authority changes.
