#!/usr/bin/env bash
# Prepare mainnet upload and deploy transactions for operator signing.
#
# This script never signs and never submits. It builds (or reuses) the Wasm,
# writes unsigned XDR for each upload and each deploy, and records expected
# hashes plus the release tag in a deployment file the operator fills in after
# broadcasting.
#
# Required env:
#   STELLAR_ACCOUNT   Operator public key (G…) or stellar identity name
#   RELEASE_TAG       Git tag this build corresponds to (e.g. v0.1.0)
#
# Optional env:
#   STELLAR_RPC_URL              default: https://mainnet.sorobanrpc.com
#   STELLAR_NETWORK_PASSPHRASE   default: Public Global Stellar Network ; September 2015
#   WASM_DIR                     prebuilt Wasm directory (skips cargo build)
#   DEPLOYMENT_FILE              default: docs/mainnet-deployment.json (repo root)
#   OUT_DIR                      default: contracts/out/mainnet-txs

set -euo pipefail

root="$(cd "$(dirname "$0")/../.." && pwd)"
contracts="$root/contracts"

account="${STELLAR_ACCOUNT:?STELLAR_ACCOUNT (operator G… or identity) is required}"
tag="${RELEASE_TAG:?RELEASE_TAG is required}"
rpc="${STELLAR_RPC_URL:-https://mainnet.sorobanrpc.com}"
passphrase="${STELLAR_NETWORK_PASSPHRASE:-Public Global Stellar Network ; September 2015}"
wasm_dir="${WASM_DIR:-}"
out_dir="${OUT_DIR:-"$contracts/out/mainnet-txs"}"
deployment="${DEPLOYMENT_FILE:-"$root/docs/mainnet-deployment.json"}"

mkdir -p "$out_dir"

if [[ -z "$wasm_dir" ]]; then
  echo "Building Wasm with the pinned toolchain…"
  (
    cd "$contracts"
    rustup show >/dev/null
    cargo build --release --target wasm32v1-none --locked
  )
  wasm_dir="$contracts/target/wasm32v1-none/release"
fi

core_wasm="$wasm_dir/hackathon_core.wasm"
vault_wasm="$wasm_dir/prize_vault.wasm"

for f in "$core_wasm" "$vault_wasm"; do
  if [[ ! -f "$f" ]]; then
    echo "missing Wasm: $f" >&2
    exit 1
  fi
done

core_hash="$(sha256sum "$core_wasm" | awk '{print $1}')"
vault_hash="$(sha256sum "$vault_wasm" | awk '{print $1}')"

echo "hackathon-core  $core_hash"
echo "prize-vault     $vault_hash"

network_args=(--rpc-url "$rpc" --network-passphrase "$passphrase")

prepare_upload() {
  local name="$1" wasm="$2"
  local dest="$out_dir/upload-${name}.xdr"
  echo "Preparing upload transaction for $name…"
  stellar contract upload \
    --wasm "$wasm" \
    --source-account "$account" \
    "${network_args[@]}" \
    --build-only \
    >"$dest"
  echo "  wrote $dest"
}

prepare_deploy() {
  local name="$1" hash="$2"
  local dest="$out_dir/deploy-${name}.xdr"
  echo "Preparing deploy transaction for $name…"
  stellar contract deploy \
    --wasm-hash "$hash" \
    --source-account "$account" \
    "${network_args[@]}" \
    --build-only \
    >"$dest"
  echo "  wrote $dest"
}

prepare_upload "hackathon-core" "$core_wasm"
prepare_upload "prize-vault" "$vault_wasm"
prepare_deploy "hackathon-core" "$core_hash"
prepare_deploy "prize-vault" "$vault_hash"

# Deployment file: addresses and tx hashes stay null until the operator signs,
# submits, and records them. Verification reads the hashes and fails on drift.
python3 - "$deployment" "$tag" "$core_hash" "$vault_hash" "$account" "$out_dir" <<'PY'
import json, sys, pathlib, datetime

path, tag, core_hash, vault_hash, account, out_dir = sys.argv[1:7]
out = pathlib.Path(out_dir)

def b64(name: str) -> str:
    return out.joinpath(name).read_text().strip()

doc = {
    "network": "mainnet",
    "network_passphrase": "Public Global Stellar Network ; September 2015",
    "release_tag": tag,
    "prepared_at": datetime.datetime.now(datetime.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
    "operator": account,
    "contracts": {
        "hackathon-core": {
            "wasm_file": "hackathon_core.wasm",
            "wasm_hash": core_hash,
            "address": None,
            "upload_tx": None,
            "deploy_tx": None,
            "unsigned_upload_xdr": b64("upload-hackathon-core.xdr"),
            "unsigned_deploy_xdr": b64("deploy-hackathon-core.xdr"),
        },
        "prize-vault": {
            "wasm_file": "prize_vault.wasm",
            "wasm_hash": vault_hash,
            "address": None,
            "upload_tx": None,
            "deploy_tx": None,
            "unsigned_upload_xdr": b64("upload-prize-vault.xdr"),
            "unsigned_deploy_xdr": b64("deploy-prize-vault.xdr"),
        },
    },
    "notes": (
        "Sign each unsigned_*_xdr with the operator key (stellar lab, ledger, "
        "or `stellar tx sign`), submit with `stellar tx send`, then fill "
        "address / upload_tx / deploy_tx. Run scripts/mainnet-verify.sh; it "
        "fails on any Wasm hash mismatch."
    ),
}

pathlib.Path(path).parent.mkdir(parents=True, exist_ok=True)
pathlib.Path(path).write_text(json.dumps(doc, indent=2) + "\n")
print(f"Wrote deployment file to {path}")
PY

echo
echo "Next steps:"
echo "  1. Sign and submit the four XDR files under $out_dir"
echo "  2. Record resulting addresses and tx hashes in $deployment"
echo "  3. Run: RELEASE_TAG=$tag ./contracts/scripts/mainnet-verify.sh"
echo "  4. Refresh docs/releases/current.json and the proof page inputs"
