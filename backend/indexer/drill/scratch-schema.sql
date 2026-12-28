-- The tables the rebuild drill reads and writes, and nothing else.
--
-- For a plain local Postgres that has no Supabase roles, no auth schema and no
-- PostgREST. Against a real scratch Supabase project do not use this file: run
-- `supabase db push` so the drill rebuilds into the schema production has. The
-- drill's own preflight compares column names with what it needs, so a drift
-- between this file and `backend/supabase/migrations/` fails loudly instead of
-- comparing the wrong thing.

create domain public.contract_address as text check (value ~ '^C[A-Z2-7]{55}$');
create domain public.stellar_address as text check (value ~ '^[GC][A-Z2-7]{55}$');

create table public.chain_events (
  contract_id public.contract_address not null,
  ledger bigint not null,
  event_index integer not null,
  name text not null,
  payload jsonb not null,
  occurred_at timestamptz not null,
  primary key (contract_id, ledger, event_index)
);

create table public.chain_reads (
  contract_id public.contract_address not null,
  ledger bigint not null,
  kind text not null,
  key text not null default '',
  data jsonb not null,
  primary key (contract_id, ledger, kind, key)
);

create table public.hackathon_state (
  contract_id public.contract_address primary key,
  organizer public.stellar_address not null,
  constitution_hash bytea not null,
  phase smallint not null,
  visibility smallint not null,
  prize_asset public.contract_address,
  vault_id public.contract_address,
  observed_at_ledger bigint not null,
  judges public.stellar_address[] not null default '{}'
);

create table public.participants (
  contract_id public.contract_address not null,
  address public.stellar_address not null,
  approved_at_ledger bigint not null,
  primary key (contract_id, address)
);

create table public.team_members (
  contract_id public.contract_address not null,
  team_id integer not null,
  address public.stellar_address not null,
  joined_at_ledger bigint not null,
  primary key (contract_id, team_id, address)
);

create table public.submissions (
  contract_id public.contract_address not null,
  team_id integer not null,
  track text not null,
  metadata_hash bytea not null,
  uri text not null,
  submitted_at timestamptz not null,
  updated_at timestamptz not null,
  status smallint not null,
  reason_hash bytea,
  primary key (contract_id, team_id)
);

create table public.scores (
  contract_id public.contract_address not null,
  team_id integer not null,
  judge public.stellar_address not null,
  weighted integer not null,
  revealed_at_ledger bigint not null,
  primary key (contract_id, team_id, judge)
);

create table public.results (
  contract_id public.contract_address not null,
  track text not null,
  rank integer not null,
  team_id integer not null,
  final_score integer not null,
  judge_average integer not null,
  community integer not null,
  decided_by smallint not null,
  primary key (contract_id, track, rank)
);

create table public.payments (
  contract_id public.contract_address not null,
  track text not null,
  rank integer not null,
  recipient public.stellar_address not null,
  amount numeric(39, 0) not null,
  kind smallint not null,
  ledger bigint not null,
  tx_hash bytea not null,
  primary key (contract_id, track, rank, recipient)
);
