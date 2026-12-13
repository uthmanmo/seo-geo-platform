# Fictional social campaign desk

The in-memory desk uses fixture-supplied author and reviewer roles for one exact workspace and campaign. A separate reviewer can mark only the exact draft ready for manual review. Edits require a new review. Tests reject foreign campaign and workspace, cross-desk and stale targets, reused review and unauthorized edits.

This does not authenticate users, implement RLS or approve a post. There is no network, model, provider, storage, route, export, file upload, schedule or send capability. No real workspace notes belong in this fixture. Any future customer surface needs separate tenant and consent review.
