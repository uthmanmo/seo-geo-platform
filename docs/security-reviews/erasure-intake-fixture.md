# Erasure request intake: offline review-only decision

This fixture exercises the intake proposal noted in the ADR-011 execution gates. It requires server-derived evidence of a recently confirmed session and exact account binding. It makes anonymous, unconfirmed and wrong-account attempts indistinguishable and reuses an existing review only when the account matches. The only possible positive decisions are to propose or reuse a human review.

Nothing is written, registered, emailed, removed or anonymized. Before a real intake tool can be proposed, define the permitted verification method, transactional single-request handling, workload and access limits, and the legal review workflow. Any erasure or restore suppression requires separate decisions, legal approval and testing; they are not implemented or authorized by this fixture.
