-- A proved GitHub login, distinct from the free-text handle on a profile.
--
-- `profiles.github_username` is something somebody typed. A row here is the
-- outcome of an OAuth link: the person signed in as that login, and only the
-- verifier that watched the callback may write the row. Submission verification
-- reads this table when it asks whether a repository belongs to the team, so a
-- client that could invent a login here could invent ownership of any public
-- repository.

create table public.github_links (
  github_id text primary key,
  login extensions.citext not null unique,
  profile_id uuid not null references public.profiles (id) on delete cascade,
  verified_at timestamptz not null default now(),

  constraint github_links_login_shape check (
    login::text ~ '^[A-Za-z0-9](?:[A-Za-z0-9]|-(?=[A-Za-z0-9])){0,38}$'
  )
);

create index github_links_by_profile on public.github_links (profile_id);

comment on table public.github_links is
  'Proved ownership of a GitHub login. Written only by the OAuth link verifier, never by a client.';

alter table public.github_links enable row level security;

grant select on public.github_links to anon, authenticated;
grant select, insert, delete on public.github_links to service_role;

create policy "github links are readable by anyone"
  on public.github_links for select
  to anon, authenticated
  using (true);

-- No insert, update or delete policy for any client role. A client that could
-- write here could claim any login, and every repository badge in the product
-- reads this table.

-- Freeze-time standing for a project's repository, stored beside the write-up
-- so a judge page can show the badge without re-asking GitHub. The digest on
-- chain carries the same boolean inside SubmissionMetadata; this column is the
-- readable copy and the place the freeze job updates when it re-checks.
alter table public.projects
  add column repository_verified boolean,
  add column repository_verified_login text,
  add column repository_verified_at timestamptz;

comment on column public.projects.repository_verified is
  'Whether a team member''s linked GitHub login controlled the repository at the last check (submit or freeze).';
comment on column public.projects.repository_verified_login is
  'The linked login that matched, when one did.';
comment on column public.projects.repository_verified_at is
  'When the standing was last checked against GitHub.';
