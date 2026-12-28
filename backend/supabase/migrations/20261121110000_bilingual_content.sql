-- What an event says about itself, in more than one language.
--
-- The interface is bilingual and the text an organizer writes was not. Adding a
-- second language to the text raises a question the interface never had to
-- answer: when the two versions disagree, which one did the organizer promise?
-- That is settled before registration opens and checkable afterwards, so one
-- language is declared authoritative per event and the constitution's
-- `metadata_hash` is taken over that language's text alone. The recipe is in
-- `sdk/src/content.ts` and the digest it must reach is pinned in
-- `fixtures/content-metadata.sha256`.
--
-- Nothing here is on chain and nothing here is a rule. The structured rules are
-- in the constitution and read from the contract; this is the prose around
-- them. A translation is deliberately outside the hash, so one can be added or
-- corrected after the lock without that looking like a change to the rules.
--
-- Layout, chosen so the authoritative text has exactly one home:
--   * `hackathons.description` and the new `hackathons.rules` hold the text in
--     `hackathons.content_language`. Existing rows keep working untouched.
--   * `hackathon_translations` holds the same two fields in any other language.
--   * `track_descriptions` holds one description per track and language,
--     authoritative language included, because tracks had no prose column at
--     all.

alter table public.hackathons
  add column if not exists content_language text not null default 'en',
  add column if not exists rules text;

alter table public.hackathons
  drop constraint if exists hackathons_content_language_known,
  drop constraint if exists hackathons_rules_length;

alter table public.hackathons
  add constraint hackathons_content_language_known check (content_language in ('en', 'tr')),
  add constraint hackathons_rules_length check (char_length(rules) <= 20000);

comment on column public.hackathons.content_language is
  'The language the organizer declared authoritative. Only this language''s text is hashed into the constitution''s metadata_hash.';

comment on column public.hackathons.rules is
  'The rules in prose, written in content_language. The structured rules are in the constitution; this is the explanation around them.';

-- Existing events were written in English by default. The default is a
-- statement about the past, not a rule for the future: the create form asks.

create table if not exists public.hackathon_translations (
  contract_id public.contract_address not null,
  language text not null,
  description text,
  rules text,
  updated_at timestamptz not null default now(),

  primary key (contract_id, language),
  constraint hackathon_translations_language_known check (language in ('en', 'tr')),
  constraint hackathon_translations_description_length check (char_length(description) <= 20000),
  constraint hackathon_translations_rules_length check (char_length(rules) <= 20000)
);

comment on table public.hackathon_translations is
  'An event''s description and rules in a language that is not authoritative. Never hashed; a row in the authoritative language is ignored by readers and by the digest.';

create table if not exists public.track_descriptions (
  contract_id public.contract_address not null,
  track text not null,
  language text not null,
  description text not null,
  updated_at timestamptz not null default now(),

  primary key (contract_id, track, language),
  constraint track_descriptions_language_known check (language in ('en', 'tr')),
  constraint track_descriptions_track_length check (char_length(track) between 1 and 32),
  constraint track_descriptions_length check (char_length(description) between 1 and 2000)
);

comment on table public.track_descriptions is
  'What a track is about, per language. The row in the event''s authoritative language is part of the hashed content; the others are translations.';

create trigger hackathon_translations_touch_updated_at
  before update on public.hackathon_translations
  for each row execute function public.touch_updated_at();

create trigger track_descriptions_touch_updated_at
  before update on public.track_descriptions
  for each row execute function public.touch_updated_at();

-- The declared language is part of what the lock committed to ---------------

-- From the Funding phase on, the constitution is frozen and its metadata digest
-- was taken over text in one particular language. Relabelling the event
-- afterwards would leave a page claiming a different language than the one the
-- hash covers, so the label is refused rather than trusted. The text itself
-- stays editable on purpose: whether it still matches the digest is something
-- the event page shows, and a reader can check it, which is a better guarantee
-- than a refusal a service role could route around.
create or replace function public.hold_content_language()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.content_language is distinct from old.content_language
     and exists (
       select 1 from public.hackathon_state
       where contract_id = old.contract_id and phase >= 1
     )
  then
    raise exception 'the authoritative language is fixed once the rules are locked'
      using errcode = '23514';
  end if;

  return new;
end;
$$;

create trigger hackathons_hold_content_language
  before update on public.hackathons
  for each row execute function public.hold_content_language();

-- Access, in the pattern of the event page itself ----------------------------

alter table public.hackathon_translations enable row level security;
alter table public.track_descriptions enable row level security;

grant select on public.hackathon_translations, public.track_descriptions
  to anon, authenticated, service_role;
grant insert, update, delete on public.hackathon_translations, public.track_descriptions
  to authenticated, service_role;

create policy "a translation is readable by anyone"
  on public.hackathon_translations for select to anon, authenticated using (true);

create policy "a track description is readable by anyone"
  on public.track_descriptions for select to anon, authenticated using (true);

create policy "an organizer writes their own translations"
  on public.hackathon_translations for insert to authenticated
  with check (public.is_organizer(contract_id));

create policy "an organizer edits their own translations"
  on public.hackathon_translations for update to authenticated
  using (public.is_organizer(contract_id))
  with check (public.is_organizer(contract_id));

create policy "an organizer removes their own translations"
  on public.hackathon_translations for delete to authenticated
  using (public.is_organizer(contract_id));

create policy "an organizer writes their own track descriptions"
  on public.track_descriptions for insert to authenticated
  with check (public.is_organizer(contract_id));

create policy "an organizer edits their own track descriptions"
  on public.track_descriptions for update to authenticated
  using (public.is_organizer(contract_id))
  with check (public.is_organizer(contract_id));

create policy "an organizer removes their own track descriptions"
  on public.track_descriptions for delete to authenticated
  using (public.is_organizer(contract_id));
