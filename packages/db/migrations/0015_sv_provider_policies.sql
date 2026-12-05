set local role app_owner;
-- 0015: Z0.6 provisional switch triggers (ADR-009 decision 3, addendum ب-5 sv_provider_policies, 0.4).
-- One row per (category, trigger). A trigger only raises a notice for the owner: `notify_only` is
-- forced true by a check, so nothing here can switch a provider or spend money.
-- No number is invented: a threshold of NULL means "not set", and an unset trigger never fires.
-- That is the most conservative default there is. The owner sets a value by a written message.
-- Rows are labelled provisional and say who set the value ('unset', 'assistant_proposal', 'owner').
-- Global table, read-only for app_user, nothing seeded, no DELETE grant.

create table sv_provider_policies (
  id uuid primary key default gen_random_uuid(),
  category text not null check (category in (
    'crawl', 'performance', 'owned_data', 'keyword_metrics', 'question_source', 'serp', 'backlink',
    'schema_validation', 'llm', 'answer_engine', 'arabic_nlp', 'report_renderer', 'notification', 'infra')),
  trigger_key text not null check (trigger_key in ('TRG-CLIENTS', 'TRG-MRR', 'TRG-USAGE', 'TRG-QUALITY', 'TRG-RISK')),
  threshold numeric(18, 4) check (threshold is null or threshold >= 0),
  unit text check (unit is null or length(unit) between 1 and 40),
  provisional boolean not null default true,
  set_by text not null default 'unset' check (set_by in ('unset', 'assistant_proposal', 'owner')),
  notify_only boolean not null default true check (notify_only),
  updated_at timestamptz not null default now(),
  unique (category, trigger_key),
  -- A value needs a unit and a source, and an unset row has neither.
  check ((threshold is null) = (unit is null)),
  check ((threshold is null) = (set_by = 'unset')),
  -- Only the owner's number is final.
  check (set_by = 'owner' or provisional)
);

revoke all on sv_provider_policies from public;
revoke all on sv_provider_policies from app_user;
grant select on sv_provider_policies to app_user;
