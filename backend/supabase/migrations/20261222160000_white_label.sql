-- Presentation and hostnames for a white-labelled hackathon.
--
-- Neither table decides a result. A theme changes how a page looks, and a
-- domain changes which host opens it. The proof and the constitution stay on
-- the canonical StelHacks record, which is why neither table has a column that
-- could hide that link.

create table if not exists public.hackathon_themes (
  contract_id text primary key,
  logo_url text,
  ink text not null,
  paper text not null,
  accent text not null,
  display_font text not null,
  body_font text not null,
  updated_at timestamptz not null default now(),
  constraint hackathon_themes_ink check (ink ~ '^#[0-9a-f]{6}$'),
  constraint hackathon_themes_paper check (paper ~ '^#[0-9a-f]{6}$'),
  constraint hackathon_themes_accent check (accent ~ '^#[0-9a-f]{6}$'),
  constraint hackathon_themes_logo check (logo_url is null or char_length(logo_url) <= 2048)
);

create table if not exists public.custom_domains (
  host text primary key,
  contract_id text not null,
  target_kind text not null,
  target_slug text,
  target_organizer text,
  token text not null,
  verified boolean not null default false,
  created_at timestamptz not null default now(),
  constraint custom_domains_kind check (target_kind in ('hackathon', 'organizer')),
  constraint custom_domains_target check (
    (target_kind = 'hackathon' and target_slug is not null and target_organizer is null)
    or (target_kind = 'organizer' and target_organizer is not null and target_slug is null)
  )
);

alter table public.hackathon_themes enable row level security;
alter table public.custom_domains enable row level security;

grant select on public.hackathon_themes to anon, authenticated;
grant select on public.custom_domains to anon, authenticated;
grant insert, update, delete on public.hackathon_themes to service_role;
grant insert, update, delete on public.custom_domains to service_role;

drop policy if exists hackathon_themes_public_read on public.hackathon_themes;
create policy hackathon_themes_public_read on public.hackathon_themes
  for select to anon, authenticated using (true);

drop policy if exists custom_domains_public_read on public.custom_domains;
create policy custom_domains_public_read on public.custom_domains
  for select to anon, authenticated using (true);
