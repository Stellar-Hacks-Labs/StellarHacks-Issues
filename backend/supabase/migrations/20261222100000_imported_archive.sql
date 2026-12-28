-- Imported hackathon galleries, kept apart from anything the chain wrote.
--
-- Organizers moving onto StelHacks bring past Devpost events with them. Those
-- events never had a constitution, a ranking or a vault, so they must not land
-- in `hackathons`: a row there is named by a contract address, and an imported
-- page that borrowed one would be presenting history as an on-chain result.
--
-- Identity is the source pair, not the title. A re-run updates the same
-- project when Devpost edits a tagline, rather than inserting a second copy.

create table public.imported_hackathons (
  id uuid primary key default gen_random_uuid(),
  provider text not null,
  source_id text not null,
  slug extensions.citext not null unique,
  name text not null,
  tagline text,
  source_url text not null,
  imported_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint imported_hackathons_provider_known check (provider in ('devpost', 'dorahacks')),
  constraint imported_hackathons_source_unique unique (provider, source_id),
  constraint imported_hackathons_slug_shape check (slug::text ~ '^[a-z0-9][a-z0-9-]{2,59}$'),
  constraint imported_hackathons_name_length check (char_length(name) between 1 and 120),
  constraint imported_hackathons_source_https check (source_url ~ '^https://')
);

comment on table public.imported_hackathons is
  'A gallery imported from another platform. Read-only archive: not a hackathon that ran on chain.';

create trigger imported_hackathons_touch_updated_at
  before update on public.imported_hackathons
  for each row execute function public.touch_updated_at();

create table public.imported_projects (
  id uuid primary key default gen_random_uuid(),
  hackathon_id uuid not null references public.imported_hackathons (id) on delete cascade,
  source_id text not null,
  slug text not null,
  title text not null,
  summary text,
  source_url text not null,
  repository_url text,
  demo_url text,
  live_url text,
  tracks text[] not null default '{}',
  listed_prizes text[] not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint imported_projects_source_unique unique (hackathon_id, source_id),
  constraint imported_projects_slug_unique unique (hackathon_id, slug),
  constraint imported_projects_title_length check (char_length(title) between 1 and 120),
  constraint imported_projects_source_https check (source_url ~ '^https://')
);

comment on table public.imported_projects is
  'A project copied from an imported gallery. listed_prizes are labels from the source, not a ranking.';

create trigger imported_projects_touch_updated_at
  before update on public.imported_projects
  for each row execute function public.touch_updated_at();

create table public.imported_members (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.imported_projects (id) on delete cascade,
  handle text not null,
  github_username text,

  constraint imported_members_handle_unique unique (project_id, handle)
);

comment on table public.imported_members is
  'Public handles the source published for a team. github_username is what a claim is matched against.';

-- A claim joins a signed-in profile to an imported project after the session
-- proved a GitHub login that the source listed. It is not a chain membership
-- and it does not appear in the hackathons a wallet entered.
create table public.imported_claims (
  project_id uuid not null references public.imported_projects (id) on delete cascade,
  profile_id uuid not null references public.profiles (id) on delete cascade,
  github_username text not null,
  claimed_at timestamptz not null default now(),

  primary key (project_id, profile_id)
);

comment on table public.imported_claims is
  'A builder attached their profile to an imported entry after verifying a linked GitHub account.';

alter table public.imported_hackathons enable row level security;
alter table public.imported_projects enable row level security;
alter table public.imported_members enable row level security;
alter table public.imported_claims enable row level security;

grant select on public.imported_hackathons, public.imported_projects,
  public.imported_members, public.imported_claims to anon, authenticated;
grant select, insert, update, delete on public.imported_hackathons, public.imported_projects,
  public.imported_members, public.imported_claims to service_role;

create policy "an imported hackathon is readable by anyone"
  on public.imported_hackathons for select to anon, authenticated using (true);

create policy "an imported project is readable by anyone"
  on public.imported_projects for select to anon, authenticated using (true);

create policy "an imported member is readable by anyone"
  on public.imported_members for select to anon, authenticated using (true);

create policy "an imported claim is readable by anyone"
  on public.imported_claims for select to anon, authenticated using (true);

-- No client write policies. Imports go through the service role job; claims
-- go through the route that checks the GitHub identity on the session.
