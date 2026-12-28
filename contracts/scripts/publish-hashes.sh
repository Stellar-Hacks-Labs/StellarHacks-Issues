#!/usr/bin/env bash
# Turn a Wasm directory into the release hash manifest CI attaches to a tag.
#
# Usage:
#   ./scripts/publish-hashes.sh <wasm-dir> <release-tag> [out.json]

set -euo pipefail

dir="${1:?usage: publish-hashes.sh <wasm-dir> <release-tag> [out.json]}"
tag="${2:?usage: publish-hashes.sh <wasm-dir> <release-tag> [out.json]}"
out="${3:-hashes.json}"

core="$dir/hackathon_core.wasm"
vault="$dir/prize_vault.wasm"

for f in "$core" "$vault"; do
  if [[ ! -f "$f" ]]; then
    echo "missing: $f" >&2
    exit 1
  fi
done

python3 - "$out" "$tag" "$core" "$vault" <<'PY'
import hashlib, json, sys, pathlib, datetime

out, tag, core, vault = sys.argv[1:5]

def digest(path: str) -> str:
    return hashlib.sha256(pathlib.Path(path).read_bytes()).hexdigest()

doc = {
    "release_tag": tag,
    "built_at": datetime.datetime.now(datetime.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
    "contracts": {
        "hackathon-core": {
            "wasm_file": "hackathon_core.wasm",
            "wasm_hash": digest(core),
        },
        "prize-vault": {
            "wasm_file": "prize_vault.wasm",
            "wasm_hash": digest(vault),
        },
    },
}
pathlib.Path(out).write_text(json.dumps(doc, indent=2) + "\n")
print(f"Wrote {out}")
print(json.dumps(doc, indent=2))
PY
