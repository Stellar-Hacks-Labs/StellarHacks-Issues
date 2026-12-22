#!/usr/bin/env bash
# Print SHA-256 digests for every Wasm under a directory, sorted by filename.
#
# Usage:
#   ./scripts/hash-wasm.sh <dir>
#
# Output format matches sha256sum so `sha256sum --check` can consume it.

set -euo pipefail

dir="${1:?usage: hash-wasm.sh <dir>}"

if [[ ! -d "$dir" ]]; then
  echo "not a directory: $dir" >&2
  exit 1
fi

find "$dir" -maxdepth 1 -type f -name '*.wasm' -print0 \
  | sort -z \
  | xargs -0 sha256sum
