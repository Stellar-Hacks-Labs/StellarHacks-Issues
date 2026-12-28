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

## #77 — Gallery: Post-event project showcase with embeds

- Branch: `feat/project-showcase`
- Adds a filterable showcase for closed public hackathons, click-to-load demo videos, Open Graph share cards and an embeddable no-script widget.
- Only fields the gallery already shows are read; nothing is requested from a video host before play.

## #55 — Import: DoraHacks BUIDL import adapter

- Branch: `feat/dorahacks-import`
- Maps a DoraHacks hackathon/BUIDL export onto the shared archive shape, with tracks, bounties and public handles.
- Imported records stay labelled as imported and not on-chain; recorded fixtures cover the mapping and the claim check.

## #54 — Import: Devpost project import adapter

- Branch: `feat/devpost-import`
- Imports a public Devpost gallery or export onto read-only archive pages labelled as imported and not on chain.
- Re-running the job updates rows keyed by source id; builders claim an entry after a verified GitHub login matches a published handle.

## #53 — Identity: Create passkey smart wallets for participants without an existing Stellar wallet

- Branch: `feat/passkey-wallets`
- Adds a self-built WebAuthn account, a sponsored create flow after Google sign-in, and passkey signing for register, team, submit, vote and claim.
- Linking still requires a challenge the caller can sign; a smart wallet the user does not control cannot be attached.

## #64 — Release: Mainnet deployment pipeline with reproducible contract builds

- Branch: `feat/mainnet-deploy-pipeline`
- Pinned container build, dual-build CI that publishes Wasm hashes per release tag, mainnet prepare/verify scripts, proof page Wasm hash + release tag, runbook.

## #63 — Metadata: Pin submission metadata to IPFS-compatible storage

- Branch: `feat/ipfs-metadata-pin`
- Pluggable pinning backends; pin canonical metadata JSON + assets on submit freeze; record CID with hash; verifier `submission.hash.<team>`; proof page independent fetch URL; testnet backfill script.

## #62 — Identity: GitHub account verification for submissions

- Branch: `feat/github-verification`
- Optional GitHub OAuth link on profiles (`github_links`); submission ownership check against repo owner/collaborators; badge by default; constitution `require_verified_repository` gate; freeze-time re-check hashed into `SubmissionMetadata.repository_verified`.
