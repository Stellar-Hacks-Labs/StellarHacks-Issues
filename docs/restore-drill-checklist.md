# Quarterly restore drill

A restore nobody has tried is a hope. Once a quarter a maintainer restores the
production backup into a fresh Supabase project, proves the data is whole, and
records how long each step took. Procedure details are in
`docs/backup-and-restore.md`; this page is the checklist and the log.

**Status: no live drill has been performed yet.** The tooling and runbook exist;
the first drill needs a maintainer with access to the production project and a
second, empty Supabase project. The table at the bottom is deliberately blank.

## Before

- [ ] A fresh Supabase project exists, same region and plan as production, with
      nothing in it. Name it `stelhacks-drill-<yyyy-qN>`.
- [ ] A second empty database exists for the rebuild scratch target (a local
      Postgres or another empty project with migrations applied).
- [ ] The `age` private key is reachable by two maintainers.
- [ ] The newest `db-backup` artifact exists, is under 36 hours old, and its
      sha256 verifies.
- [ ] Supabase backup and PITR settings still match the table in
      `docs/backup-and-restore.md`; any change is noted in the log.
- [ ] The indexer is paused, or the run is accepted as racing it.
- [ ] A stopwatch or a terminal with timestamps is running.

## Restore

- [ ] Schema applied to the fresh project (`supabase db push`).
- [ ] Newest dump decrypted and loaded.
- [ ] A managed backup or PITR restore into a second fresh project also tried
      (alternate quarters are enough).
- [ ] Row counts match production for every table, `scorecards` and `ballots`
      first.
- [ ] Role tests pass against the restored project
      (`cd backend/supabase/tests && npm test`).
- [ ] Storage buckets noted as not restored, or restored if a sync exists.

## Rebuild and compare

- [ ] `src/drill/main.ts` run with the restored database as the reference and
      the empty scratch database as the target. Exit status 0.
- [ ] If it exited 1, every differing table is explained and filed as an
      issue before the drill is called done.
- [ ] `--rpc` run for one recent hackathon inside the retention window; exit 0.
- [ ] The restored indexer was started against the new project and
      `--detect-gaps` ran clean or listed the expected outage window.

## After

- [ ] Fresh project deleted, and the keys of any project created for the drill
      revoked.
- [ ] Timings and findings recorded below, and a pull request opened with the
      log entry.
- [ ] Anything that took longer than the target, or needed a step the runbook
      does not mention, fixed in `docs/backup-and-restore.md` in the same pull
      request.

## Targets

Starting points for the first drill, to be replaced by the measured numbers:

| Measure | Target |
|---|---|
| Database back and serving (recovery time) | under 2 hours |
| Data lost, managed backup or PITR | under 5 minutes |
| Data lost, encrypted dump | under 24 hours |

## Drill log

Fill one row per drill. Leave a column empty if the step was not run; do not
estimate.

| Quarter | Date | Maintainers | Backup used | Backup age | Production size | Decrypt | Schema push | Data load | Auth restore | Counts check | Role tests | Rebuild + compare | Exit status | Total | Notes / issues filed |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| | | | | | | | | | | | | | | | |

The first row will also record the Supabase plan, region and PITR retention
that were actually in force.
