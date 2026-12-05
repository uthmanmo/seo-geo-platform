set local role app_owner;
-- 0016: Z1.2 site ownership check hardening. New rules on sv_ tables only, nothing else touched.
-- 1. Only the job (no user) or an owner or admin may change a verification row. Before this a plain
--    member could set status = 'verified' on a pending row (the site row stayed protected, but the
--    row would have lied).
-- 2. A site domain must not end in an all-digit label, so an IP address cannot be added as a site
--    (a raw address is never a verifiable domain, and the fetcher refuses it anyway).

alter policy sv_site_verifications_update on sv_site_verifications to app_user
  using (
    workspace_id = nullif(current_setting('app.workspace_id', true), '')::uuid
    and (nullif(current_setting('app.user_id', true), '') is null
         or current_member_role() in ('owner', 'admin'))
  )
  with check (workspace_id = nullif(current_setting('app.workspace_id', true), '')::uuid);

alter table sv_sites add constraint sv_sites_domain_not_ip check (domain::text !~ '\.[0-9]+$');
