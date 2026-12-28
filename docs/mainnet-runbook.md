# Mainnet deployment runbook

How a release tag becomes Wasm hashes anybody can rebuild, then unsigned
transactions an operator signs, then a deployment file the proof page can show.

Nothing here signs with a hot key in CI. The pipeline stops at prepared XDR; the
operator's own signing setup finishes the job.

## What must already be true

- The contracts build byte-for-byte through `contracts/Dockerfile` (pinned by
  `contracts/rust-toolchain.toml` and `Cargo.lock`).
- A git tag of the form `v*` or `contracts-v*` has been pushed, so
  `.github/workflows/release-wasm.yml` has published `hashes.json` and the two
  Wasm files on the GitHub Release.
- Two independent container builds of that tag printed identical digests. The
  workflow fails the release if they do not.
- The operator account is funded on mainnet and reachable as a Stellar identity
  or as a `G…` public key.

## 1. Rebuild and check the published hashes

```bash
cd contracts
git checkout <tag>
./scripts/build-container.sh /tmp/wasm-1
./scripts/build-container.sh /tmp/wasm-2
diff <(cut -d' ' -f1 /tmp/wasm-1/hashes.txt | sort) \
     <(cut -d' ' -f1 /tmp/wasm-2/hashes.txt | sort)
# Must be empty. Then compare to the release asset:
curl -fsSL -o /tmp/hashes.json \
  "https://github.com/Stellar-Hacks-Labs/StellarHacks-Issues/releases/download/<tag>/hashes.json"
python3 -c "import json; print(json.load(open('/tmp/hashes.json')))"
```

Update `docs/releases/current.json` from the release `hashes.json` so the proof
page shows the Wasm hash and release tag for this cut.

## 2. Prepare unsigned mainnet transactions

```bash
export STELLAR_ACCOUNT=G…          # or a stellar identity name
export RELEASE_TAG=v0.1.0
# Optional: reuse the container output instead of a local cargo build
export WASM_DIR=/tmp/wasm-1

./contracts/scripts/mainnet-prepare.sh
```

This writes:

- `contracts/out/mainnet-txs/upload-*.xdr` and `deploy-*.xdr`
- `docs/mainnet-deployment.json` with expected Wasm hashes, the release tag, and
  the unsigned XDR embedded for the signing desk

It does not sign and does not submit.

## 3. Operator signing and broadcast

For each XDR file, in order (both uploads before either deploy):

```bash
# Example with a local identity that holds the operator key:
stellar tx sign --sign-with-key <identity> < upload-hackathon-core.xdr \
  | stellar tx send --rpc-url https://mainnet.sorobanrpc.com \
      --network-passphrase "Public Global Stellar Network ; September 2015"
```

Hardware / Lab flows are fine: any path that signs the envelope and submits it.
Record each resulting transaction hash and, after the deploys, the contract
addresses into `docs/mainnet-deployment.json` (`upload_tx`, `deploy_tx`,
`address`). Clear or leave the `unsigned_*_xdr` fields once submitted; they are
no longer needed for verification.

## 4. Post-deploy verification

```bash
./contracts/scripts/mainnet-verify.sh
```

The script fetches each contract's Wasm from mainnet, hashes it, and compares to
the digests in the deployment file. **Any mismatch exits non-zero.** That is the
gate before calling the release done.

## 5. Proof page

The transparency record at `/hackathons/[slug]/proof` reads
`docs/releases/current.json` (via `frontend/lib/wasm-release.ts`) and shows:

- the release tag
- the `hackathon-core` Wasm hash

After a mainnet cut, that file must carry the tag and hashes from the GitHub
Release so a reader can rebuild the tag and compare without trusting the site.

## Failure modes

| Symptom | Likely cause | What to do |
|---|---|---|
| Two container builds disagree | Host drift outside the Dockerfile, or an unpinned tool | Do not publish; fix the Dockerfile / toolchain pin and retag |
| `mainnet-prepare` cannot simulate | RPC unreachable or account unknown to the network | Check `STELLAR_RPC_URL` and that the operator account exists on mainnet |
| `mainnet-verify` mismatches | Wrong Wasm uploaded, or deployment file points at an old release | Re-fetch on-chain Wasm, compare to `hashes.json` for the intended tag; redeploy only by uploading the correct Wasm (instances are not upgradable) |
| Proof page shows `unreleased` | `docs/releases/current.json` still has `"release_tag": null` | Copy the published `hashes.json` into that file after the tag workflow finishes |

## Related files

| Path | Role |
|---|---|
| `contracts/rust-toolchain.toml` | Pinned compiler and wasm target |
| `contracts/Dockerfile` | Host pin for reproducible builds |
| `contracts/scripts/build-container.sh` | Local / CI entry point for the container build |
| `contracts/scripts/mainnet-prepare.sh` | Unsigned txs + deployment file |
| `contracts/scripts/mainnet-verify.sh` | On-chain hash check (fails on mismatch) |
| `.github/workflows/release-wasm.yml` | Dual build + publish on tag |
| `docs/mainnet-deployment.json` | Addresses, hashes, txs for mainnet |
| `docs/releases/current.json` | What the proof page shows |
