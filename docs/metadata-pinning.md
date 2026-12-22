# Metadata pinning

Submission digests are anchored on chain. The write-up and artwork used to live
only in Supabase storage. They are now also pinned to IPFS-compatible storage
so an independent verifier can recompute the digest without the StelHacks API.

## Package layout

Each pin is a directory addressed by one CID:

| Path | Role |
|---|---|
| `metadata.json` | Exact UTF-8 bytes that were SHA-256'd for the on-chain digest |
| `pin.json` | Format marker, digest echo, asset path map |
| `assets/*` | Logo, banner, deck and other binaries when available |

`metadata.json` uses the same sparse, sorted-key JSON the submit form hashes in
the browser (`title`, `summary`, `description`, `contract_address`,
`repository`, `live`, `video`, `deck`).

## Pluggable backends

Configured with `PINNING_BACKEND`:

| Value | Behaviour |
|---|---|
| _(unset)_ | Public Supabase `pins` bucket when service role is present |
| `ipfs-http` | Kubo `/api/v0/add` (`IPFS_API_URL`) |
| `web3-storage` | web3.storage / Storacha upload (`WEB3_STORAGE_TOKEN`) |
| `memory` | In-process only (tests / dry runs) |

Gateway base for proof links and the verifier: `IPFS_GATEWAY_URL`, or the
Supabase public object URL for the `pins` bucket.

## Freeze path

1. Submit form builds the sparse field map and its digest.
2. `POST /api/pin` pins the package and returns `cid` + `ipfs://` URI.
3. `submit_project` stores the digest and that URI on chain.
4. `POST /api/project` records `content_cid` beside the write-up.

## Independent check

```bash
cd sdk
npm run build
npx stelhacks-verify C… --network testnet --ipfs-gateway "$IPFS_GATEWAY_URL"
```

The CLI emits `submission.hash.<team>` when the on-chain URI is `ipfs://…`.
It fetches `metadata.json` from the gateway, hashes it, and compares to the
published digest. Offline fixtures can include a `submissions` array and inject
a custom fetch in tests.

## Backfill (testnet)

```bash
cd frontend
node --experimental-strip-types scripts/backfill-pins.mts --dry-run
node --experimental-strip-types scripts/backfill-pins.mts --contract C…
```

Writes `content_cid` for projects that lack one. Revising the on-chain URI to
`ipfs://` still requires a team wallet call to `submit_project`.

## Decision

Closes open decision 4 in `docs/decisions.md`: metadata is hosted on
IPFS-compatible storage with a pluggable pin backend, while Supabase remains the
operational mirror for the gallery.
