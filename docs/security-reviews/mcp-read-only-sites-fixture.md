# MCP read-only list-sites fixture

This unmounted contract checks that a server-built actor context is bound to one workspace and includes the exact read scope. It forwards that identity to a test reader, rejects mixed-tenant results, projects only allowlisted site fields, and does not expose internal exceptions. There is no MCP endpoint, authentication, API key, DB reader, network access, or use of customer data. Negative tests exercise cross-tenant and missing-scope decisions.

Before the fixture can inform a live transport, verify current protocol and client requirements, use the existing tenant membership guard for each read, bind authentication and revocation to the caller, and cap and paginate results. The draft's marketing page remains a coming-soon page. This slice omits metrics and links until the data and methodology are approved. No actions, billing or provider access are included.
