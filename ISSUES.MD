# Issues

Append-only log of issues worked in this fork.

## #61 — Profiles: Judge track record across hackathons

- Branch: `feat/judge-track-record`
- Public judge profile metrics from recorded data only: hackathons judged, on-time scorecards, quorum participation, conflict declarations, appeals upheld against.
- Display-name opt-out keeps username and linked addresses; every count links to its source proof record.
- Aggregation covered by unit tests; indexer projects `judge_actions` for rebuildable public acts.

## #11 — Proof: Export a self-contained evidence bundle for a completed hackathon

- Branch: `feat/evidence-bundle-export`
- Adds a deterministic zip export from `chain_events` and `chain_reads`, a proof-page download control, and an SDK offline check over the hash manifest.
- Sealed, unrevealed inputs are redacted and never shipped in the archive.
