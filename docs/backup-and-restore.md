# Backup and restore

What is backed up, where, how long it is kept, and how to bring the database
back. The restore drill that proves this works is
`docs/restore-drill-checklist.md`.

## What lives in the database

The authority rule from `backend/README.md` decides how much each part matters:

| Data | Source of truth | If it is lost |
|---|---|---|
| `chain_events`, `chain_reads` | The chain, but only while RPC and contract state still serve it | Re-readable from RPC inside its retention window; **not recoverable once Soroban entries and RPC history have expired**. This is the one part that needs a real backup (Decision 22). |
| `hackathon_state`, `participants`, `team_members`, `submissions`, `scores`, `results`, `payments` | `chain_events` + `chain_reads` | Rebuilt by the indexer. Disposable. |
| `scorecards`, `ballots` | Nothing else. Signed leaves, tlock ciphertext while judging | Lost entries cannot be recreated. A judge or voter holds their receipt, and the published root proves the omission, but the content is gone. |
| Organizer and team text, profiles, wallet links, moderation, notifications | People typed it | Lost. |
| Storage objects (avatars, art, decks) | The uploader | Not in a database dump. See "Not covered". |

The sealed tables hold ciphertext until the Drand round for the judging
deadline, and the backup copies it as it is. Neither dump nor restore needs the
sealer key, and the key must never be stored with a backup (`SEALER_SECRET_KEY`
lives in the sealer's environment only).

## Backup configuration

Three layers, from fastest to recover to most independent.

### 1. Supabase managed backups (configured in the dashboard)

Not expressible as code in this repository; a maintainer sets and records it.

| Setting | Required value | Where |
|---|---|---|
| Daily backups | On (retention depends on the plan; record it) | Project settings, Database, Backups |
| Point in time recovery | On, retention 7 days | Same page, "Point in Time" add on |
| Region | Recorded in the drill log, so a restore targets the same one | Project settings |

Record the actual plan and retention in the drill log below the checklist after
each drill; the table above is the intended state, not evidence of it.

### 2. Scheduled encrypted dump (as code)

`.github/workflows/db-backup.yml` runs daily at 03:17 UTC and on demand. It
dumps the `public` and `auth` schemas with `pg_dump --format=custom`, pipes the
stream into `age` so no plaintext copy touches disk, and uploads the result as an
artifact kept for 30 days.

It stays inert until a maintainer sets:

| Name | Kind | Notes |
|---|---|---|
| `BACKUP_DATABASE_URL` | secret | A read only role, through the **session pooler** URL (runners have no IPv6) |
| `BACKUP_AGE_RECIPIENT` | secret | An `age` public key. Keep the private key offline with at least two maintainers |
| `BACKUP_PG_MAJOR` | variable | `pg_dump` major version, not older than the server. Default 17 |

Create the read only role once, in the SQL editor:

```sql
create role backup_reader login password '<generated>' bypassrls;
grant usage on schema public, auth to backup_reader;
grant select on all tables in schema public, auth to backup_reader;
```

`bypassrls` is needed because the sealed tables have no policy a client role
passes; the role can read but not write anything.

Verify an artifact before trusting it:

```bash
sha256sum -c stelhacks-<stamp>.dump.age.sha256
age -d -i key.txt stelhacks-<stamp>.dump.age > restore.dump
pg_restore --list restore.dump | head
```

### 3. Off account copy

Artifacts expire with the repository settings and live in the same GitHub
account. Quarterly, at the drill, a maintainer copies the newest verified
`.dump.age` file to storage owned by someone other than the project's cloud
account and records where. No automation is shipped for this because it needs a
credential this repository should not hold.

### Not covered

* **Storage objects** (avatar, art and deck buckets). `pg_dump` saves their
  metadata rows, not the files. They are re-uploadable by their owners; if that
  is not acceptable, add a bucket sync as a follow up.
* **Edge function and project secrets.** Kept in the secret manager, not here.
* **Dump and restore of `auth`** across projects has caveats (see Supabase's
  documentation on restoring to a new project); the drill is where they are
  found, not this page.

## Restore runbook

Decide first which situation applies.

| Situation | Use |
|---|---|
| Bad write in the last 7 days, project healthy | PITR to a moment just before it (dashboard) |
| Project damaged or gone, recent managed backup exists | Restore the managed backup, or PITR, into the project or a new one |
| Managed backups unavailable | Restore the encrypted dump into a **new** project |
| Only the derived tables are wrong | No restore. Rebuild: `docs/indexer-recovery.md` and `--rebuild` |

Never restore over a database you have not first copied. If production is still
serving, restore into a new project, check it, then switch the environment
variables.

### Restore a dump into a fresh project

1. **Create the project** in the same region and plan. Note its database URL
   (direct connection if you have IPv6, otherwise the session pooler).
2. **Apply the schema**: from `backend/`, `supabase link --project-ref <new>`
   then `supabase db push`. The migrations create every table, role grant and
   policy; the dump is then data only.
3. **Decrypt** the newest verified dump: `age -d -i key.txt <file>.dump.age > restore.dump`.
4. **Load the data** in one transaction, so a failure leaves nothing behind. This
   exact invocation has not been exercised against a Supabase project yet; the
   first drill is where it is confirmed or corrected:

   ```bash
   pg_restore --data-only --single-transaction --no-owner --schema=public \
     --dbname "$NEW_DB_URL" --exit-on-error restore.dump
   ```

   Restore `auth` the way the Supabase documentation describes for your CLI
   version; record what you did in the drill log.
5. **Check row counts** against the source for every table
   (`select count(*) ...`), starting with `scorecards` and `ballots`.
6. **Prove the projections**: the derived tables must equal a rebuild from the
   log. From `backend/indexer/`:

   ```bash
   DRILL_REFERENCE_DB_URL="$NEW_DB_URL" \
   DRILL_TARGET_DB_URL="$EMPTY_SCRATCH_DB_URL" \
     npx tsx src/drill/main.ts --events-file <log export>.json
   ```

   See "Rebuilding projections from the chain" below. A mismatch means the
   restored projections or the restored log are wrong; the report names the rows.
7. **Run the role tests** against the new project:
   `cd backend/supabase/tests && npm test`.
8. **Switch over**: update `SUPABASE_URL`, the anon and service role keys in the
   frontend, indexer, sealer, clock and reviewer environments, then restart the
   long lived services. Run `indexer <contract id> --detect-gaps` to see what
   the chain produced during the outage and `--reingest` anything inside RPC's
   window (`docs/indexer-recovery.md`).
9. **Revoke** the old project's keys.

### After a restore: the sealed tables

Entries accepted after the backup and before the outage are gone from the
database. Each came with a receipt signed by the sealer. If the published root
exists, `omitted()` in the sealer (`backend/sealer/README.md`) shows exactly
which receipts no longer have a leaf. Tell those participants; do not recreate
entries.

## Rebuilding projections from the chain

`backend/indexer/src/drill/main.ts` rebuilds every projection into an **empty**
database from a log and compares it table by table with a reference database.
The reference is opened read only. It never has a default target, refuses a
target that is not empty or that is the reference, and exits non zero on any
difference.

```bash
cd backend/indexer
export DRILL_TARGET_DB_URL=postgres://...scratch...   # empty, migrations applied
export DRILL_REFERENCE_DB_URL=postgres://...          # what to compare against
npx tsx src/drill/main.ts --events-file log.json       # a log file: { events, reads }
npx tsx src/drill/main.ts --rpc --contract <id>        # or read the chain directly
```

| Exit | Meaning |
|---|---|
| 0 | Every compared table matches |
| 1 | At least one table differs; the report lists missing, unexpected and changed rows with the differing columns |
| 2 | Refused or failed (target not empty, target is the reference, schema missing, connection error) |

What it compares: the log (`chain_events`, `chain_reads`) and the seven
projections, using the columns listed in `src/drill/tables.ts`. Rows are hashed
column by column as text, in primary key order. No column is treated as
volatile, because every compared column is a function of the log (timestamps
are ledger close times, not wall clock). Bookkeeping that records the indexer's
own work (`indexer_cursor`, `indexer_gaps`, `indexer_consistency_checks`) is
not compared.

Two limits to know:

* **`--rpc` can only see RPC's retention window.** For a hackathon older than
  that, the source is a log file exported from the durable log. That file is
  only as trustworthy as the copy it came from, so the check "rebuild equals
  production" holds for the projections but is circular for the log itself;
  `--rpc` over the window is the independent check for the log.
* **A live reference moves.** Run it with the indexer paused, or expect rows
  that arrived mid run to appear as missing.

A synthetic log and a local end to end run, for trying the tool without a
Supabase project:

```bash
cd backend/indexer
PGADMIN_URL=postgres://user@127.0.0.1:5432/postgres drill/local-drill.sh
```

That run proves the tool, not a restore. Its reference is seeded by the same
code it checks, so the match is by construction; the tampered reference in step 3
is what shows the diff report and exit code work.
