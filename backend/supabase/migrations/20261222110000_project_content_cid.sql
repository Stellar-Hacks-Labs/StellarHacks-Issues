-- Content CID for independently pinned submission metadata.
--
-- The chain already stores a digest and a URI. Once the write-up is pinned to
-- IPFS-compatible storage, the CID is recorded here so the proof page can show
-- where to fetch it without asking the project API for the body. The digest
-- stays authoritative; the CID is how a stranger finds the bytes.

alter table public.projects
  add column if not exists content_cid text;

comment on column public.projects.content_cid is
  'IPFS CID of the pinned metadata package (no ipfs:// prefix). Null until pinned.';

create index if not exists projects_content_cid_idx
  on public.projects (content_cid)
  where content_cid is not null;
