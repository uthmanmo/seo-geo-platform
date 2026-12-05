set local role app_owner;
-- 0014: Z0.5 score configs (addendum ب-5 sv_demand_index_configs, execution plan Z0).
-- Versioned weights for each score (site health, AEO readiness, demand index and so on).
-- Global table, read-only for app_user, nothing seeded: every number is config, labelled
-- provisional until the owner confirms it, and none is invented here.
-- A version is a draft until activated. Once it is active or retired its weights never change:
-- a new version is added instead (so every stored score can name the exact version that made it).
-- No DELETE grant.

create table sv_score_configs (
  id uuid primary key default gen_random_uuid(),
  score_key text not null check (score_key ~ '^[a-z][a-z0-9_]{1,63}$'),
  version integer not null check (version >= 1),
  status text not null default 'draft' check (status in ('draft', 'active', 'retired')),
  -- Object of name -> non-negative number.
  weights jsonb not null
    check (jsonb_typeof(weights) = 'object'
           and not jsonb_path_exists(weights, '$.* ? (@.type() != "number" || @ < 0)')),
  formula_note text not null check (length(formula_note) between 1 and 1000),
  provisional boolean not null default true,
  created_at timestamptz not null default now(),
  activated_at timestamptz,
  unique (score_key, version),
  check ((status = 'draft') = (activated_at is null))
);
-- One active version per score.
create unique index sv_score_configs_active_idx on sv_score_configs (score_key) where status = 'active';

create function sv_score_configs_guard() returns trigger
  language plpgsql
  set search_path = pg_catalog, public
  as $$
  begin
    if old.status <> 'draft' and (
         new.weights is distinct from old.weights
         or new.formula_note is distinct from old.formula_note
         or new.score_key is distinct from old.score_key
         or new.version is distinct from old.version) then
      raise exception 'an activated score config is immutable, add a new version' using errcode = '23514';
    end if;
    if old.status = 'retired' and new.status <> 'retired' then
      raise exception 'a retired score config cannot be reactivated' using errcode = '23514';
    end if;
    if old.status = 'active' and new.status = 'draft' then
      raise exception 'an active score config cannot go back to draft' using errcode = '23514';
    end if;
    return new;
  end
  $$;
create trigger sv_score_configs_guard_trg before update on sv_score_configs
  for each row execute function sv_score_configs_guard();

revoke all on sv_score_configs from public;
revoke all on sv_score_configs from app_user;
grant select on sv_score_configs to app_user;
