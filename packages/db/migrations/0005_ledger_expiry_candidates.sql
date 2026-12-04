-- 0005: the reservation expiry job has no workspace context, so it needs a way to find stale
-- reservations across workspaces. This returns ids only (no amounts, no users) and changes nothing.
-- Each reservation is then expired inside its own workspace transaction under the ledger lock.
set local role app_owner;

create policy owner_all on credit_reservations to app_owner using (true) with check (true);

create function ledger_expired_reservations(p_limit integer)
  returns table (workspace_id uuid, reservation_id uuid)
  language sql stable security definer
  set search_path = pg_catalog, public
  as $$
    select r.workspace_id, r.id from public.credit_reservations r
    where r.status = 'held' and r.expires_at <= now()
    order by r.expires_at, r.id
    limit least(greatest(p_limit, 1), 1000)
  $$;

revoke all on function ledger_expired_reservations(integer) from public;
grant execute on function ledger_expired_reservations(integer) to app_user;
