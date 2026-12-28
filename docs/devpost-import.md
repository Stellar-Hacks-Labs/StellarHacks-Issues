# Devpost import

Organizers moving onto StelHacks can bring a public Devpost gallery with them. The import writes a read-only archive. It does not create a hackathon, a ranking or a payment.

## What is imported

A JSON export, a CSV export, or a public gallery page. Each record keeps the source URL. Projects carry public team handles, links and tracks. Prize names from Devpost are stored as labels from that gallery.

## Where it appears

`/archive` and `/archive/[slug]` are separate from `/hackathons`. Every archive page says the gallery was imported and is not an on-chain result.

## Claiming

A builder claims an imported entry after the session holds a GitHub identity whose login matches a handle the source published. A typed GitHub field on the profile is not enough.

## The job

```bash
cd frontend
node --experimental-strip-types scripts/import-devpost.mts \
  --file lib/import/fixtures/gallery.json \
  --source https://stellar-ledger.devpost.com/ \
  --dry-run
```

`--dry-run` maps the gallery and prints creates, updates and unchanged rows without writing. `--checkpoint` records progress so a stopped fetch resumes. `--interval-ms` pauses between projects when the source is a live URL. Re-running the same source updates rows keyed by `(provider, source_id)` rather than inserting duplicates.

DoraHacks is a later adapter onto the same archive shape (`lib/import/archive.ts`).
