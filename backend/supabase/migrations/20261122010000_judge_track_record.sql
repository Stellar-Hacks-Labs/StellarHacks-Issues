-- Public judge track record: actions readable without sealed scores, and a
-- display-name opt-out that leaves the address record untouched.
--
-- Builder profiles already split written identity from derived history
-- (docs/decisions.md §8). Judges need the same: recusals and disqualification
-- votes live only in the event log as XDR today, so a rebuildable projection
-- puts the public fields beside the other derived tables. Sealed scorecards
-- stay sealed; only revealed scores and these public actions feed a profile.

alter table public.profiles
  add column if not exists hide_display_name boolean not null default false;

comment on column public.profiles.hide_display_name is
  'Opt-out: public pages omit the display name while username and linked addresses stay.';

grant update (hide_display_name) on public.profiles to authenticated;

create table public.judge_actions (
  contract_id public.contract_address not null,
  ledger bigint not null,
  event_index integer not null,
  name text not null,
  judge public.stellar_address,
  team_id integer not null,
  upheld boolean,

  primary key (contract_id, ledger, event_index),
  constraint judge_actions_name_known check (
    name in ('JudgeRecused', 'DisqualificationApproved', 'DisqualificationResolved')
  ),
  constraint judge_actions_team_positive check (team_id > 0),
  constraint judge_actions_upheld_only_on_resolve check (
    (name = 'DisqualificationResolved' and upheld is not null)
    or (name <> 'DisqualificationResolved' and upheld is null)
  ),
  constraint judge_actions_judge_required check (
    (name = 'DisqualificationResolved' and judge is null)
    or (name <> 'DisqualificationResolved' and judge is not null)
  )
);

comment on table public.judge_actions is
  'Derived. Public judge acts: recusals and disqualification votes, rebuilt from chain_events.';

create index judge_actions_by_judge on public.judge_actions (judge)
  where judge is not null;

create index judge_actions_by_team on public.judge_actions (contract_id, team_id, name);

alter table public.judge_actions enable row level security;

grant select on public.judge_actions to anon, authenticated;
grant select, insert, update, delete on public.judge_actions to service_role;

create policy "judge actions are readable by anyone"
  on public.judge_actions for select to anon, authenticated using (true);
