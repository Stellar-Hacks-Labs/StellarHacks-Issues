-- Guidance for judges, and a practice round before judging opens.
--
-- Guidance is part of what the rules lock commits to. It is hashed into the
-- constitution's `metadata_hash` with the rest of the authoritative text; the
-- recipe is in `sdk/src/content.ts`. Its shape is `{track: {criterion: {text,
-- anchors: [{score, example}]}}}`. An edit after the lock is not refused, for
-- the reason given in the bilingual content migration: the pages compare it
-- with the digest and say when it no longer matches.

alter table public.hackathons
  add column if not exists judging_guidance jsonb;

alter table public.hackathons
  add constraint hackathons_judging_guidance_shape check (
    judging_guidance is null
    or (jsonb_typeof(judging_guidance) = 'object' and octet_length(judging_guidance::text) <= 500000)
  );

comment on column public.hackathons.judging_guidance is
  'What judges should look for, by track and criterion, in content_language. Hashed into metadata_hash.';

-- Calibration ---------------------------------------------------------------

-- Practice marks are kept away from everything that decides a result. They have
-- their own two tables, no view or trigger or foreign key joins those to
-- `scorecards`, `submissions` or `results`, and a sample is a link the organizer
-- pasted rather than a team, so there is no team id for a ranking to pick up.
--
-- No role a browser can hold reads either table. The site's own handler returns
-- the spread across judges once the round is closed, and never a row.

create table public.calibration_rounds (
  contract_id public.contract_address primary key,
  samples jsonb not null check (
    jsonb_typeof(samples) = 'array' and jsonb_array_length(samples) between 1 and 5
  ),
  opened_at timestamptz not null default now(),
  closed_at timestamptz
);

create table public.calibration_marks (
  contract_id public.contract_address not null
    references public.calibration_rounds (contract_id) on delete cascade,
  sample smallint not null check (sample between 0 and 4),
  judge public.stellar_address not null,
  marks jsonb not null check (jsonb_typeof(marks) = 'object'),
  marked_at timestamptz not null default now(),
  primary key (contract_id, sample, judge)
);

comment on table public.calibration_rounds is
  'One optional practice round per event. The samples are links, not entries.';

comment on table public.calibration_marks is
  'Practice marks from the calibration round. Never an input to a score, a ranking or a payout.';

alter table public.calibration_rounds enable row level security;
alter table public.calibration_marks enable row level security;
revoke all on public.calibration_rounds, public.calibration_marks from public, anon, authenticated;
grant select, insert, update, delete on public.calibration_rounds, public.calibration_marks
  to service_role;
