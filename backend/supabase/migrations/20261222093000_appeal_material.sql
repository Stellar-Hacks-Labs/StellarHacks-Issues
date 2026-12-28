create table public.appeal_material (
  contract_id public.contract_address not null,
  team_id integer not null check (team_id > 0),
  actor public.stellar_address not null,
  kind text not null check (kind in ('appeal', 'response')),
  digest text not null check (digest ~ '^[0-9a-f]{64}$'),
  manifest jsonb not null,
  files jsonb not null default '[]',
  signature text,
  created_at timestamptz not null default now(),
  primary key (contract_id, team_id, actor, kind)
);

alter table public.appeal_material enable row level security;
revoke all on public.appeal_material from public, anon, authenticated;
grant select, insert on public.appeal_material to service_role;
