-- Public bucket for pinned submission packages.
--
-- Layout: pins/{cid}/metadata.json, pin.json, assets/*. A stranger fetches
-- through the storage public URL; the independent verifier does not need the
-- project API. Inserts go through the service role from the pin route.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'pins',
  'pins',
  true,
  26214400,
  null
)
on conflict (id) do update
set public = excluded.public;

drop policy if exists "pins are publicly readable" on storage.objects;
create policy "pins are publicly readable"
  on storage.objects for select
  using (bucket_id = 'pins');

drop policy if exists "service role writes pins" on storage.objects;
create policy "service role writes pins"
  on storage.objects for insert
  with check (bucket_id = 'pins');

drop policy if exists "service role updates pins" on storage.objects;
create policy "service role updates pins"
  on storage.objects for update
  using (bucket_id = 'pins');
