#!/usr/bin/env bash
# Post-deploy verification: on-chain Wasm must match the release hashes.
#
# Fetches each deployed contract's Wasm from mainnet, hashes it, and compares
# against docs/mainnet-deployment.json (or DEPLOYMENT_FILE). Exits non-zero on
# any mismatch or missing address — that is the acceptance criterion.
#
# Optional env:
#   DEPLOYMENT_FILE   default: docs/mainnet-deployment.json
#   STELLAR_RPC_URL   default: https://mainnet.sorobanrpc.com
#   STELLAR_NETWORK_PASSPHRASE

set -euo pipefail

root="$(cd "$(dirname "$0")/../.." && pwd)"
deployment="${DEPLOYMENT_FILE:-"$root/docs/mainnet-deployment.json"}"
rpc="${STELLAR_RPC_URL:-https://mainnet.sorobanrpc.com}"
passphrase="${STELLAR_NETWORK_PASSPHRASE:-Public Global Stellar Network ; September 2015}"
tmpdir="$(mktemp -d)"
trap 'rm -rf "$tmpdir"' EXIT

if [[ ! -f "$deployment" ]]; then
  echo "deployment file missing: $deployment" >&2
  exit 1
fi

python3 - "$deployment" <<'PY' >"$tmpdir/expected.json"
import json, sys
doc = json.load(open(sys.argv[1]))
out = {"release_tag": doc.get("release_tag"), "contracts": {}}
for name, entry in doc["contracts"].items():
    address = entry.get("address")
    expected = entry.get("wasm_hash")
    if not address:
        raise SystemExit(f"refusing to verify: {name} has no address in {sys.argv[1]}")
    if not expected:
        raise SystemExit(f"refusing to verify: {name} has no wasm_hash in {sys.argv[1]}")
    out["contracts"][name] = {"address": address, "wasm_hash": expected}
json.dump(out, sys.stdout)
PY

mismatches=0
checked=0

while IFS=$'\t' read -r name address expected; do
  dest="$tmpdir/${name}.wasm"
  echo "Fetching $name at $address…"
  stellar contract fetch \
    --id "$address" \
    --rpc-url "$rpc" \
    --network-passphrase "$passphrase" \
    --out-file "$dest"

  got="$(sha256sum "$dest" | awk '{print $1}')"
  checked=$((checked + 1))

  if [[ "$got" == "$expected" ]]; then
    echo "  ok  $name  $got"
  else
    echo "  MISMATCH  $name" >&2
    echo "    expected  $expected" >&2
    echo "    on-chain  $got" >&2
    mismatches=$((mismatches + 1))
  fi
done < <(python3 - "$tmpdir/expected.json" <<'PY'
import json, sys
doc = json.load(open(sys.argv[1]))
for name, entry in sorted(doc["contracts"].items()):
    print(f"{name}\t{entry['address']}\t{entry['wasm_hash']}")
PY
)

tag="$(python3 -c 'import json,sys; print(json.load(open(sys.argv[1]))["release_tag"])' "$tmpdir/expected.json")"
echo
echo "Release tag: $tag"
echo "Checked $checked contract(s)."

if [[ "$mismatches" -ne 0 ]]; then
  echo "Verification failed: $mismatches mismatch(es)." >&2
  exit 1
fi

echo "Verification passed: on-chain Wasm hashes match the release."
